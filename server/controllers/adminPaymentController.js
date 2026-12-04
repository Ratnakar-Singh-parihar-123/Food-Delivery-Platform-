import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import Payment from "../models/payment.js";
import VendorSettlement from "../models/VendorSettlement.js";
import RiderEarning from "../models/RiderEarning.js";
import RiderPayout from "../models/RiderPayout.js";
import Rider from "../models/rider.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import FinancialLedger from "../models/FinancialLedger.js";
import EventBooking from "../models/EventBooking.js";
import EventSettlement from "../models/EventSettlement.js";
import Refund from "../models/Refund.js";
import Order from "../models/order.js";
import Vendor from "../models/vendor.js";
import TiffinHouse from "../models/TiffinHouse.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  createRefundRequest,
  processRefundRequest,
  getRazorpayGatewayStatus,
} from "../services/paymentService.js";
import Razorpay from "razorpay";
import mongoose from "mongoose";
import { materializeEventSettlements } from "../services/eventSettlementService.js";

const toNumber = (value) => Number(value || 0);

const getDateMatch = (startDate, endDate) => {
  const match = {};
  if (startDate) {
    match.$gte = new Date(startDate);
    if (!Number.isFinite(match.$gte.getTime())) {
      throw new ApiError(400, "Invalid startDate");
    }
  }
  if (endDate) {
    match.$lte = new Date(endDate);
    if (!Number.isFinite(match.$lte.getTime())) {
      throw new ApiError(400, "Invalid endDate");
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      match.$lte.setUTCHours(23, 59, 59, 999);
    }
  }
  if (match.$gte && match.$lte && match.$gte > match.$lte) {
    throw new ApiError(400, "startDate must be on or before endDate");
  }
  return Object.keys(match).length ? { createdAt: match } : {};
};

// Overview
export const getPaymentOverview = asyncHandler(async (req, res) => {
  const dateMatch = getDateMatch(req.query.startDate, req.query.endDate);
  const eventDateMatch = dateMatch.createdAt
    ? { "financialSnapshot.capturedAt": dateMatch.createdAt }
    : {};
  await materializeEventSettlements({
    ...(eventDateMatch ? eventDateMatch : {}),
  });
  const [
    paymentSummary,
    vendorPayable,
    riderPayable,
    platformCommission,
    eventFinancials,
    eventSettlementStatuses,
    refunds,
    settlements,
  ] = await Promise.all([
    Payment.aggregate([
      ...(Object.keys(dateMatch).length ? [{ $match: dateMatch }] : []),
      {
        $group: {
          _id: null,
          totalCollected: {
            $sum: {
              $cond: [
                { $in: ["$status", ["captured", "partially_refunded", "refunded"]] },
                "$amount",
                0,
              ],
            },
          },
          successfulPayments: {
            $sum: {
              $cond: [
                { $in: ["$status", ["captured", "partially_refunded", "refunded"]] },
                1,
                0,
              ],
            },
          },
          failedPayments: {
            $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
          },
        },
      },
    ]),
    VendorSettlement.aggregate([
      {
        $match: {
          ...dateMatch,
          status: { $in: ["pending", "eligible", "processing", "held"] },
        },
      },
      { $group: { _id: null, total: { $sum: "$netPayable" } } },
    ]),
    RiderEarning.aggregate([
      {
        $match: {
          ...dateMatch,
          status: { $in: ["eligible", "pending"] },
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    FinancialLedger.aggregate([
      ...(Object.keys(dateMatch).length ? [{ $match: dateMatch }] : []),
      {
        $group: {
          _id: null,
          commission: { $sum: { $ifNull: ["$commissionAmount", 0] } },
          platformFees: { $sum: { $ifNull: ["$platformFeeAmount", 0] } },
          legacyUnclassified: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: [{ $type: "$commissionAmount" }, "missing"] },
                    { $eq: [{ $type: "$platformFeeAmount" }, "missing"] },
                  ],
                },
                { $ifNull: ["$platformCommission", 0] },
                0,
              ],
            },
          },
        },
      },
    ]),
    EventBooking.aggregate([
      {
        $match: {
          ...eventDateMatch,
          "payment.status": { $in: ["paid", "refunded"] },
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          grossPaise: { $sum: "$financialSnapshot.grossAmountPaise" },
          commissionPaise: { $sum: "$financialSnapshot.commissionPaise" },
          vendorPayablePaise: { $sum: "$financialSnapshot.vendorPayablePaise" },
          pendingPayablePaise: {
            $sum: {
              $cond: [
                { $in: ["$financialSnapshot.settlementStatus", ["pending", "eligible", "held"]] },
                "$financialSnapshot.vendorPayablePaise",
                0,
              ],
            },
          },
        },
      },
    ]),
    EventSettlement.aggregate([
      ...(dateMatch.createdAt
        ? [{ $match: { "financialSnapshot.capturedAt": dateMatch.createdAt } }]
        : []),
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          settledPaise: { $sum: "$settledAmountPaise" },
          remainingPaise: { $sum: "$remainingSettlementPaise" },
        },
      },
    ]),
    Refund.aggregate([
      { $match: { ...dateMatch, status: "completed" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    VendorSettlement.aggregate([
      ...(Object.keys(dateMatch).length ? [{ $match: dateMatch }] : []),
      { $group: { _id: "$status", count: { $sum: 1 }, total: { $sum: "$netPayable" } } },
    ]),
  ]);

  const settlementSummary = Object.fromEntries(
    settlements.map(({ _id, count, total }) => [_id, { count, total }]),
  );
  const eventSettlementSummary = Object.fromEntries(
    eventSettlementStatuses.map(({ _id, count, settledPaise, remainingPaise }) => [
      _id,
      {
        count,
        settled: Number(settledPaise || 0) / 100,
        remaining: Number(remainingPaise || 0) / 100,
      },
    ]),
  );
  res.status(200).json({
    success: true,
    data: {
      totalCollected: paymentSummary[0]?.totalCollected || 0,
      successfulPayments: paymentSummary[0]?.successfulPayments || 0,
      failedPayments: paymentSummary[0]?.failedPayments || 0,
      vendorPayable: vendorPayable[0]?.total || 0,
      riderPayable: riderPayable[0]?.total || 0,
      platformCommission: platformCommission[0]?.commission || 0,
      platformFees: platformCommission[0]?.platformFees || 0,
      legacyUnclassifiedPlatformAmount:
        platformCommission[0]?.legacyUnclassified || 0,
      totalPlatformRevenue:
        Number(platformCommission[0]?.commission || 0) +
        Number(platformCommission[0]?.platformFees || 0) +
        Number(eventFinancials[0]?.commissionPaise || 0) / 100,
      eventBookings: {
        count: Number(eventFinancials[0]?.count || 0),
        grossAmount: Number(eventFinancials[0]?.grossPaise || 0) / 100,
        commission: Number(eventFinancials[0]?.commissionPaise || 0) / 100,
        vendorPayable:
          Number(eventFinancials[0]?.vendorPayablePaise || 0) / 100,
        pendingSettlement:
          ["pending", "approved", "processing", "failed"].reduce(
            (total, state) =>
              total + Number(eventSettlementSummary[state]?.remaining || 0),
            0,
          ),
        settledAmount:
          Object.values(eventSettlementSummary).reduce(
            (total, item) => total + Number(item.settled || 0),
            0,
          ),
        settlementSummary: eventSettlementSummary,
      },
      refunds: refunds[0]?.total || 0,
      pendingSettlements: settlementSummary.eligible?.total || 0,
      completedSettlements: settlementSummary.paid?.total || 0,
      failedSettlements: settlementSummary.failed?.total || 0,
      settlementSummary,
    },
  });
});

// Vendor Settlements
export const getVendorSettlements = asyncHandler(async (req, res) => {
  const { status, vendorId } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (vendorId) filter.vendorId = vendorId;

  const settlements = await VendorSettlement.find(filter)
    .populate("orderId", "orderNumber status pricing")
    .sort({ createdAt: -1 })
    .lean();
  const vendorIds = settlements
    .filter((settlement) => settlement.vendorType !== "tiffinHouse")
    .map((settlement) => settlement.vendorId);
  const tiffinHouseIds = settlements
    .filter((settlement) => settlement.vendorType === "tiffinHouse")
    .map((settlement) => settlement.vendorId);
  const [vendors, tiffinHouses] = await Promise.all([
    Vendor.find({ _id: { $in: vendorIds } }).select("businessName").lean(),
    TiffinHouse.find({ _id: { $in: tiffinHouseIds } })
      .select("businessName")
      .lean(),
  ]);
  const vendorById = new Map(vendors.map((vendor) => [String(vendor._id), vendor]));
  const tiffinHouseById = new Map(
    tiffinHouses.map((house) => [String(house._id), house]),
  );
  const populatedSettlements = settlements.map((settlement) => ({
    ...settlement,
    vendorId:
      (settlement.vendorType === "tiffinHouse"
        ? tiffinHouseById
        : vendorById
      ).get(String(settlement.vendorId)) || settlement.vendorId,
  }));

  res.status(200).json({
    success: true,
    data: { settlements: populatedSettlements },
  });
});

export const getVendorSettlementSummary = asyncHandler(async (req, res) => {
  const vendorId = req.vendor?._id;
  if (!vendorId) {
    throw new ApiError(403, "Vendor authentication is required");
  }
  const now = new Date();
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const weekStart = new Date(today);
  weekStart.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

  const [summary, recent, dailyHistory, financialTotals] = await Promise.all([
    VendorSettlement.aggregate([
      { $match: { vendorId: vendorId } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          total: { $sum: "$netPayable" },
          today: {
            $sum: {
              $cond: [{ $gte: ["$createdAt", today] }, "$netPayable", 0],
            },
          },
          thisWeek: {
            $sum: {
              $cond: [{ $gte: ["$createdAt", weekStart] }, "$netPayable", 0],
            },
          },
          thisMonth: {
            $sum: {
              $cond: [{ $gte: ["$createdAt", monthStart] }, "$netPayable", 0],
            },
          },
        },
      },
    ]),
    VendorSettlement.find({ vendorId })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate("orderId", "orderNumber status"),
    VendorSettlement.aggregate([
      {
        $match: {
          vendorId,
          createdAt: { $gte: new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000) },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" },
          },
          amount: { $sum: "$netPayable" },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    VendorSettlement.aggregate([
      { $match: { vendorId } },
      {
        $group: {
          _id: null,
          grossSales: { $sum: "$grossAmount" },
          platformCommission: { $sum: "$commission" },
          refundDeductions: { $sum: "$vendorRefundAmount" },
          netEarnings: { $sum: "$netPayable" },
        },
      },
    ]),
  ]);

  const summaryMap = Object.fromEntries(
    summary.map((item) => [
      item._id,
      {
        count: item.count,
        total: item.total,
        today: item.today,
        thisWeek: item.thisWeek,
        thisMonth: item.thisMonth,
      },
    ]),
  );
  const aggregateStatuses = (statuses, key) =>
    statuses.reduce((total, status) => total + Number(summaryMap[status]?.[key] || 0), 0);

  res.status(200).json({
    success: true,
    data: {
      summary: summaryMap,
      recent,
      dailyHistory,
      metrics: {
        grossSales: Number(financialTotals[0]?.grossSales || 0),
        platformCommission: Number(
          financialTotals[0]?.platformCommission || 0,
        ),
        refundDeductions: Number(financialTotals[0]?.refundDeductions || 0),
        netEarnings: Number(financialTotals[0]?.netEarnings || 0),
        today: aggregateStatuses(Object.keys(summaryMap), "today"),
        thisWeek: aggregateStatuses(Object.keys(summaryMap), "thisWeek"),
        thisMonth: aggregateStatuses(Object.keys(summaryMap), "thisMonth"),
        totalEarned: aggregateStatuses(Object.keys(summaryMap), "total"),
        pending: aggregateStatuses(
          ["pending", "eligible", "processing", "held"],
          "total",
        ),
        paid: aggregateStatuses(["paid"], "total"),
        failed: aggregateStatuses(["failed"], "total"),
      },
      totalSettled: Number(summaryMap.paid?.total || 0),
    },
  });
});

export const processVendorSettlement = asyncHandler(async (req, res) => {
  const { settlementId } = req.params;
  const candidateSettlement = await VendorSettlement.findById(settlementId);
  if (!candidateSettlement) throw new ApiError(404, "Settlement not found");
  if (!["eligible", "failed"].includes(candidateSettlement.status)) {
    throw new ApiError(400, "Settlement is not eligible for processing");
  }
  const settlementOrder = await Order.findById(candidateSettlement.orderId)
    .select("status")
    .lean();
  if (settlementOrder?.status !== "delivered") {
    throw new ApiError(
      409,
      "Settlement cannot be processed before delivery is confirmed",
    );
  }

  const gateway = getRazorpayGatewayStatus();
  if (!gateway.configured) {
    const settlement = await VendorSettlement.findOneAndUpdate(
      { _id: settlementId, status: { $in: ["eligible", "failed"] } },
      {
        $set: {
          failureReason: "Razorpay credentials are not configured",
          updatedAt: new Date(),
        },
      },
      { new: true },
    );
    if (!settlement) {
      const existing = await VendorSettlement.findById(settlementId);
      if (!existing) throw new ApiError(404, "Settlement not found");
      throw new ApiError(400, "Settlement is not eligible for processing");
    }

    await createAuditLog({
      actor: {
        id: req.admin?._id || settlement.vendorId,
        type: req.admin ? "admin" : "system",
        name: req.admin?.name || "system",
        email: req.admin?.email || "",
      },
      action: "payment",
      module: "payment",
      target: { id: settlement._id, type: "settlement", name: "Vendor settlement" },
      description: "Vendor settlement queued because provider transfer configuration is missing",
      req,
    });

    return res.status(202).json({
      success: true,
      message: "Settlement remains eligible; no provider transfer was initiated.",
      data: { settlement },
    });
  }

  const Entity =
    candidateSettlement.vendorType === "tiffinHouse" ? TiffinHouse : Vendor;
  const vendor = await Entity.findById(candidateSettlement.vendorId)
    .select(
      "+razorpayLinkedAccountId razorpayLinkedAccountVerified bankDetails.isVerified",
    )
    .lean();
  if (
    !vendor?.razorpayLinkedAccountId ||
    !vendor.razorpayLinkedAccountVerified ||
    !vendor.bankDetails?.isVerified
  ) {
    const settlement = await VendorSettlement.findById(settlementId);
    return res.status(202).json({
      success: true,
      message:
        "Settlement remains eligible until the vendor's Razorpay linked account and bank verification are confirmed.",
      data: { settlement },
    });
  }

  let settlement = await VendorSettlement.findOneAndUpdate(
    { _id: settlementId, status: { $in: ["eligible", "failed"] } },
    {
      $set: {
        status: "processing",
        failureReason: "",
        processedAt: null,
        processedBy: req.admin?._id || null,
        updatedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!settlement) {
    const existing = await VendorSettlement.findById(settlementId);
    if (!existing) throw new ApiError(404, "Settlement not found");
    throw new ApiError(400, "Settlement is not eligible for processing");
  }
  await FinancialLedger.updateOne(
    { orderId: settlement.orderId },
    { $set: { settlementStatus: "processing", updatedAt: new Date() } },
  );

  try {
    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    const transfer = await razorpay.transfers.create({
      account: vendor.razorpayLinkedAccountId,
      amount: Math.round(Number(settlement.netPayable || 0) * 100),
      currency: "INR",
      mode: "NEFT",
      purpose: "payout",
      reference_id: String(settlement._id),
      narration: `Vendor settlement for ${String(settlement.vendorId)}`,
    });

    settlement.transferId = transfer.id;
    settlement.failureReason = "";
    await settlement.save();

    if (transfer.status === "processed") {
      settlement =
        (await VendorSettlement.findOneAndUpdate(
          { _id: settlement._id, transferId: transfer.id, status: "processing" },
          {
            $set: {
              status: "paid",
              processedAt: new Date(),
              failureReason: "",
              updatedAt: new Date(),
            },
          },
          { new: true },
        )) || settlement;
      await FinancialLedger.updateOne(
        { orderId: settlement.orderId },
        { $set: { settlementStatus: "paid", updatedAt: new Date() } },
      );
    }

    await createAuditLog({
      actor: {
        id: req.admin?._id || settlement.vendorId,
        type: req.admin ? "admin" : "system",
        name: req.admin?.name || "system",
        email: req.admin?.email || "",
      },
      action: "payment",
      module: "payment",
      target: { id: settlement._id, type: "settlement", name: "Vendor settlement" },
      description:
        settlement.status === "paid"
          ? "Vendor settlement confirmed by the payment provider"
          : "Vendor transfer initiated; awaiting provider confirmation",
      req,
    });

    res
      .status(settlement.status === "paid" ? 200 : 202)
      .json({
        success: true,
        message:
          settlement.status === "paid"
            ? "Vendor settlement confirmed by the payment provider"
            : "Vendor transfer initiated; awaiting provider confirmation",
        data: { settlement, transfer },
      });
  } catch (error) {
    settlement.status = "processing";
    settlement.failureReason = error?.message || "Settlement processing failed";
    settlement.processedBy = req.admin?._id || null;
    await settlement.save();

    throw new ApiError(502, settlement.failureReason);
  }
});

// Rider Earnings & Payouts
export const getRiderEarnings = asyncHandler(async (req, res) => {
  const { riderId } = req.query;
  const filter = {};
  if (riderId) filter.riderId = riderId;

  const earnings = await RiderEarning.find(filter)
    .populate("orderId")
    .sort({ earnedAt: -1 });
  res.status(200).json({ success: true, data: { earnings } });
});

export const getRiderPayouts = asyncHandler(async (req, res) => {
  const { riderId, status } = req.query;
  const filter = {};
  if (riderId) filter.riderId = riderId;
  if (status) filter.status = status;

  const payouts = await RiderPayout.find(filter)
    .populate("riderId", "firstName lastName phone")
    .sort({ createdAt: -1 });

  res.status(200).json({ success: true, data: { payouts } });
});

export const approveRiderPayout = asyncHandler(async (req, res) => {
  const payout = await RiderPayout.findOneAndUpdate(
    { _id: req.params.payoutId, status: "pending" },
    { $set: { status: "approved", processedBy: req.admin._id } },
    { new: true },
  );
  if (!payout) {
    throw new ApiError(409, "Payout is missing or is no longer pending");
  }
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "approve",
    module: "rider_payout",
    target: { id: payout._id, type: "payout", name: String(payout._id) },
    description: "Rider payout approved; provider transfer is still required",
    req,
  });
  res.json({ success: true, data: { payout } });
});

export const processRiderPayout = asyncHandler(async (req, res) => {
  const { payoutId } = req.params;
  const payout = await RiderPayout.findById(payoutId);
  if (!payout) throw new ApiError(404, "Payout not found");

  if (payout.status !== "approved") {
    throw new ApiError(400, "Payout not approved");
  }

  throw new ApiError(
    503,
    "Rider bank payout integration is not configured. The payout remains approved and unpaid.",
  );
});

export const getRiderCashRemittances = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.riderId) filter.riderId = req.query.riderId;
  const remittances = await RiderCashRemittance.find(filter)
    .populate("riderId", "firstName lastName phone")
    .populate("processedBy", "firstName lastName email")
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(req.query.limit) || 100, 200));
  res.json({ success: true, data: { remittances } });
});

export const confirmRiderCashRemittance = asyncHandler(async (req, res) => {
  const { remittanceId } = req.params;
  const remittance = await RiderCashRemittance.findOneAndUpdate(
    { _id: remittanceId, status: "pending" },
    { $set: { status: "processing", processedBy: req.admin._id } },
    { new: true },
  );
  if (!remittance) {
    throw new ApiError(409, "Remittance is missing or is no longer pending");
  }

  const amountPaise = remittance.amountPaise;
  const balanceUpdate = await Rider.updateOne(
    {
      _id: remittance.riderId,
      cashOutstandingPaise: { $gte: amountPaise },
      cashCollectedPaise: { $gte: amountPaise },
      cashRemittancePendingPaise: { $gte: amountPaise },
    },
    {
      $inc: {
        cashOutstandingPaise: -amountPaise,
        cashCollectedPaise: -amountPaise,
        cashRemittancePendingPaise: -amountPaise,
      },
    },
  );
  if (balanceUpdate.modifiedCount !== 1) {
    await RiderCashRemittance.updateOne(
      { _id: remittance._id, status: "processing" },
      { $set: { status: "pending", processedBy: null } },
    );
    throw new ApiError(409, "Rider cash balances do not cover this remittance");
  }

  remittance.status = "confirmed";
  remittance.processedAt = new Date();
  await remittance.save();
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "cash_remittance",
    module: "rider_finance",
    target: { id: remittance._id, type: "remittance", name: String(remittance._id) },
    description: `Confirmed rider cash remittance of ${amountPaise} paise`,
    req,
  });
  res.json({ success: true, data: { remittance } });
});

export const rejectRiderCashRemittance = asyncHandler(async (req, res) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (reason.length < 5) {
    throw new ApiError(400, "A rejection reason of at least 5 characters is required");
  }
  const remittance = await RiderCashRemittance.findOneAndUpdate(
    { _id: req.params.remittanceId, status: "pending" },
    {
      $set: {
        status: "rejected",
        processedBy: req.admin._id,
        processedAt: new Date(),
        failureReason: reason,
      },
    },
    { new: true },
  );
  if (!remittance) {
    throw new ApiError(409, "Remittance is missing or is no longer pending");
  }
  const balanceUpdate = await Rider.updateOne(
    {
      _id: remittance.riderId,
      cashRemittancePendingPaise: { $gte: remittance.amountPaise },
    },
    { $inc: { cashRemittancePendingPaise: -remittance.amountPaise } },
  );
  if (balanceUpdate.modifiedCount !== 1) {
    await RiderCashRemittance.updateOne(
      { _id: remittance._id, status: "rejected" },
      { $set: { status: "pending", processedBy: null, processedAt: null } },
    );
    throw new ApiError(409, "Could not release the pending remittance balance");
  }
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "cash_remittance_rejected",
    module: "rider_finance",
    target: { id: remittance._id, type: "remittance", name: String(remittance._id) },
    description: reason,
    req,
  });
  res.json({ success: true, data: { remittance } });
});

// Refunds
export const getRefunds = asyncHandler(async (req, res) => {
  const { status, orderId } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (orderId) filter.orderId = orderId;

  const refunds = await Refund.find(filter)
    .populate("orderId")
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, data: { refunds } });
});

export const requestOrderRefund = asyncHandler(async (req, res) => {
  const { orderId, amount, reason } = req.body;
  const customerId = req.user?._id || req.user?.id;

  if (!orderId) {
    throw new ApiError(400, "Order ID is required");
  }

  const order = await Order.findOne({ _id: orderId, customer: customerId });
  if (!order) {
    throw new ApiError(404, "Order not found or does not belong to this customer");
  }

  const payment = await Payment.findOne({ orderId: order._id }).sort({ createdAt: -1 });
  if (!payment) {
    throw new ApiError(404, "Payment record not found for this order");
  }

  const refund = await createRefundRequest({
    orderId,
    paymentId: payment._id,
    amount,
    reason,
    initiatedBy: "customer",
  });

  await createAuditLog({
    actor: { id: customerId, type: "customer", name: req.user?.firstName || "Customer", email: req.user?.email || "" },
    action: "refund",
    module: "refund",
    target: { id: order._id, type: "order", name: order.orderNumber || orderId },
    description: `Refund requested for order ${order.orderNumber || orderId}`,
    req,
  });

  res.status(202).json({
    success: true,
    message: "Refund request submitted and is pending admin review",
    data: { refund },
  });
});

export const approveRefund = asyncHandler(async (req, res) => {
  const { refundId } = req.params;
  const refund = await Refund.findById(refundId);
  if (!refund) {
    throw new ApiError(404, "Refund record not found");
  }
  if (refund.status === "failed") {
    throw new ApiError(
      409,
      "Provider confirmed this refund failed. Reconcile the provider state before creating another refund.",
    );
  }

  const processed = await processRefundRequest({ refundId: refund._id, processedBy: req.admin?._id || null });

  await createAuditLog({
    actor: { id: req.admin?._id || refund._id, type: req.admin ? "admin" : "system", name: req.admin?.name || "system", email: req.admin?.email || "" },
    action: "refund",
    module: "refund",
    target: { id: refund._id, type: "refund", name: `Refund ${refund._id}` },
    description:
      processed?.status === "completed"
        ? `Refund confirmed for order ${refund.orderId}`
        : `Refund submitted for order ${refund.orderId}; provider confirmation is pending`,
    req,
  });

  res.status(processed?.status === "completed" ? 200 : 202).json({
    success: true,
    message:
      processed?.status === "completed"
        ? "Refund confirmed by the payment provider"
        : "Refund submitted; awaiting payment provider confirmation",
    data: { refund: processed },
  });
});

export const rejectRefund = asyncHandler(async (req, res) => {
  const { refundId } = req.params;
  const { reason } = req.body;
  const refund = await Refund.findById(refundId);
  if (!refund) {
    throw new ApiError(404, "Refund record not found");
  }
  if (refund.status !== "requested") {
    throw new ApiError(
      409,
      "Only refunds that have not been submitted to the provider can be rejected",
    );
  }

  refund.status = "failed";
  refund.failureReason = reason || "Refund request rejected by admin";
  refund.activePaymentKey = undefined;
  await refund.save();

  await createAuditLog({
    actor: { id: req.admin?._id || refund._id, type: req.admin ? "admin" : "system", name: req.admin?.name || "system", email: req.admin?.email || "" },
    action: "refund",
    module: "refund",
    target: { id: refund._id, type: "refund", name: `Refund ${refund._id}` },
    description: `Refund rejected for order ${refund.orderId}`,
    req,
  });

  res.status(200).json({ success: true, data: { refund } });
});

// Reconciliation
export const getReconciliation = asyncHandler(async (req, res) => {
  const [captured, refunded, transferred, pending] = await Promise.all([
    Payment.aggregate([
      { $match: { status: "captured" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    Refund.aggregate([
      { $match: { status: "completed" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    VendorSettlement.aggregate([
      { $match: { status: "paid" } },
      { $group: { _id: null, total: { $sum: "$netPayable" } } },
    ]),
    VendorSettlement.aggregate([
      { $match: { status: { $in: ["eligible", "processing"] } } },
      { $group: { _id: null, total: { $sum: "$netPayable" } } },
    ]),
  ]);

  res.status(200).json({
    success: true,
    data: {
      capturedAmount: captured[0]?.total || 0,
      refundedAmount: refunded[0]?.total || 0,
      transferredAmount: transferred[0]?.total || 0,
      pendingAmount: pending[0]?.total || 0,
    },
  });
});

// Payment Analytics
export const getPaymentAnalytics = asyncHandler(async (req, res) => {
  const { startDate, endDate, vendorId, status } = req.query;
  const match = getDateMatch(startDate, endDate);
  if (vendorId) {
    if (!mongoose.Types.ObjectId.isValid(vendorId)) {
      throw new ApiError(400, "Invalid vendorId");
    }
    match.vendorId = new mongoose.Types.ObjectId(vendorId);
  }
  const paymentStatuses = [
    "created",
    "pending",
    "authorized",
    "captured",
    "partially_refunded",
    "refunded",
    "failed",
  ];
  if (status && !paymentStatuses.includes(status)) {
    throw new ApiError(400, "Invalid payment status filter");
  }
  if (status) match.status = status;

  const [totals, statusBreakdown, paymentMethodBreakdown, dateWise] = await Promise.all([
    Payment.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalPayments: { $sum: 1 },
          totalCollected: {
            $sum: {
              $cond: [
                { $in: ["$status", ["captured", "partially_refunded", "refunded"]] },
                "$amount",
                0,
              ],
            },
          },
          successful: {
            $sum: {
              $cond: [
                { $in: ["$status", ["captured", "partially_refunded", "refunded"]] },
                1,
                0,
              ],
            },
          },
          failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
          refunded: { $sum: { $cond: [{ $eq: ["$status", "refunded"] }, 1, 0] } },
        },
      },
    ]),
    Payment.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          total: { $sum: "$amount" },
        },
      },
    ]),
    Payment.aggregate([
      { $match: match },
      { $group: { _id: "$paymentMethod", count: { $sum: 1 }, total: { $sum: "$amount" } } },
    ]),
    Payment.aggregate([
      { $match: match },
      {
        $project: {
          date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          amount: "$amount",
          status: "$status",
        },
      },
      {
        $group: {
          _id: "$date",
          count: { $sum: 1 },
          totalCollected: {
            $sum: {
              $cond: [
                { $in: ["$status", ["captured", "partially_refunded", "refunded"]] },
                "$amount",
                0,
              ],
            },
          },
          successful: {
            $sum: {
              $cond: [
                { $in: ["$status", ["captured", "partially_refunded", "refunded"]] },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const summary = totals[0] || {
    totalPayments: 0,
    totalCollected: 0,
    successful: 0,
    failed: 0,
    refunded: 0,
  };

  const settlementMatch = {
    ...getDateMatch(startDate, endDate),
    status: { $in: ["pending", "eligible", "processing", "held", "paid", "failed"] },
  };
  if (vendorId) settlementMatch.vendorId = new mongoose.Types.ObjectId(vendorId);
  const eventMatch = {
    ...(match.createdAt
      ? { "financialSnapshot.capturedAt": match.createdAt }
      : {}),
    ...(vendorId ? { vendor: new mongoose.Types.ObjectId(vendorId) } : {}),
    "payment.status": { $in: ["paid", "refunded"] },
  };
  const eventPaymentStatus = {
    captured: "paid",
    partially_refunded: "partially_refunded",
    refunded: "refunded",
  }[status];
  if (status) {
    eventMatch["financialSnapshot.paymentStatus"] =
      eventPaymentStatus || "__no_matching_status__";
  }
  await materializeEventSettlements({
    ...(match.createdAt
      ? { "financialSnapshot.capturedAt": match.createdAt }
      : {}),
    ...(vendorId ? { vendor: new mongoose.Types.ObjectId(vendorId) } : {}),
  });
  const eventSettlementMatch = {
    ...(match.createdAt
      ? { "financialSnapshot.capturedAt": match.createdAt }
      : {}),
    ...(vendorId ? { vendorId: new mongoose.Types.ObjectId(vendorId) } : {}),
    ...(status ? { "financialSnapshot.paymentStatus": eventMatch["financialSnapshot.paymentStatus"] } : {}),
  };
  const [
    refundTotal,
    settlementSummary,
    vendorPayable,
    platformFinancials,
    eventFinancials,
    eventSettlementStatuses,
  ] =
    await Promise.all([
      Refund.aggregate([
        { $match: { ...getDateMatch(startDate, endDate), status: "completed" } },
        {
          $lookup: {
            from: Payment.collection.name,
            localField: "paymentId",
            foreignField: "_id",
            as: "payment",
          },
        },
        { $unwind: "$payment" },
        ...(vendorId ? [{ $match: { "payment.vendorId": new mongoose.Types.ObjectId(vendorId) } }] : []),
        ...(status ? [{ $match: { "payment.status": status } }] : []),
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      VendorSettlement.aggregate([
        { $match: settlementMatch },
        { $group: { _id: "$status", count: { $sum: 1 }, total: { $sum: "$netPayable" } } },
      ]),
      VendorSettlement.aggregate([
        { $match: { ...settlementMatch, status: { $in: ["pending", "eligible", "processing", "held"] } } },
        { $group: { _id: null, total: { $sum: "$netPayable" } } },
      ]),
      FinancialLedger.aggregate([
        {
          $match: {
            ...(match.createdAt
              ? { "financialSnapshot.capturedAt": match.createdAt }
              : {}),
            ...(vendorId ? { vendorId: new mongoose.Types.ObjectId(vendorId) } : {}),
          },
        },
        {
          $group: {
            _id: null,
            commission: { $sum: { $ifNull: ["$commissionAmount", 0] } },
            platformFees: { $sum: { $ifNull: ["$platformFeeAmount", 0] } },
            legacyUnclassified: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: [{ $type: "$commissionAmount" }, "missing"] },
                      { $eq: [{ $type: "$platformFeeAmount" }, "missing"] },
                    ],
                  },
                  { $ifNull: ["$platformCommission", 0] },
                  0,
                ],
              },
            },
          },
        },
      ]),
      EventBooking.aggregate([
        { $match: eventMatch },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            grossPaise: { $sum: "$financialSnapshot.grossAmountPaise" },
            commissionPaise: { $sum: "$financialSnapshot.commissionPaise" },
            vendorPayablePaise: { $sum: "$financialSnapshot.vendorPayablePaise" },
            pendingPayablePaise: {
              $sum: {
                $cond: [
                  { $in: ["$financialSnapshot.settlementStatus", ["pending", "eligible", "held"]] },
                  "$financialSnapshot.vendorPayablePaise",
                  0,
                ],
              },
            },
          },
        },
      ]),
      EventSettlement.aggregate([
        { $match: eventSettlementMatch },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            settledPaise: { $sum: "$settledAmountPaise" },
            remainingPaise: { $sum: "$remainingSettlementPaise" },
          },
        },
      ]),
    ]);
  const settlements = Object.fromEntries(
    settlementSummary.map(({ _id, count, total }) => [_id, { count, total }]),
  );
  const eventSettlementSummary = Object.fromEntries(
    eventSettlementStatuses.map(({ _id, count, settledPaise, remainingPaise }) => [
      _id,
      {
        count,
        settled: Number(settledPaise || 0) / 100,
        remaining: Number(remainingPaise || 0) / 100,
      },
    ]),
  );

  res.status(200).json({
    success: true,
    data: {
      summary,
      statusBreakdown: statusBreakdown || [],
      paymentMethodBreakdown: paymentMethodBreakdown || [],
      dateWise: dateWise || [],
      refunds: refundTotal[0]?.total || 0,
      vendorPayable: vendorPayable[0]?.total || 0,
      platformCommission: platformFinancials[0]?.commission || 0,
      platformFees: platformFinancials[0]?.platformFees || 0,
      legacyUnclassifiedPlatformAmount:
        platformFinancials[0]?.legacyUnclassified || 0,
      eventBookings: {
        count: Number(eventFinancials[0]?.count || 0),
        grossAmount: Number(eventFinancials[0]?.grossPaise || 0) / 100,
        commission: Number(eventFinancials[0]?.commissionPaise || 0) / 100,
        vendorPayable:
          Number(eventFinancials[0]?.vendorPayablePaise || 0) / 100,
        pendingSettlement:
          ["pending", "approved", "processing", "failed"].reduce(
            (total, state) =>
              total + Number(eventSettlementSummary[state]?.remaining || 0),
            0,
          ),
        settledAmount:
          Object.values(eventSettlementSummary).reduce(
            (total, item) => total + Number(item.settled || 0),
            0,
          ),
        settlementSummary: eventSettlementSummary,
      },
      settlements,
      completedSettlements: settlements.paid?.total || 0,
      failedSettlements: settlements.failed?.total || 0,
      pendingSettlements:
        Number(settlements.pending?.total || 0) +
        Number(settlements.eligible?.total || 0) +
        Number(settlements.processing?.total || 0) +
        Number(settlements.held?.total || 0),
    },
  });
});
