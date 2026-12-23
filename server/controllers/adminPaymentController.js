import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import Payment from "../models/payment.js";
import VendorSettlement from "../models/VendorSettlement.js";
import RiderEarning from "../models/RiderEarning.js";
import RiderPayout from "../models/RiderPayout.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import VendorCodLedger from "../models/VendorCodLedger.js";
import FinancialLedger from "../models/FinancialLedger.js";
import EventBooking from "../models/EventBooking.js";
import EventSettlement from "../models/EventSettlement.js";
import Refund from "../models/Refund.js";
import Order from "../models/order.js";
import Vendor from "../models/vendor.js";
import TiffinHouse from "../models/TiffinHouse.js";
import WeeklyVendorSettlement from "../models/WeeklyVendorSettlement.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  createRefundRequest,
  processRefundRequest,
  getRazorpayGatewayStatus,
} from "../services/paymentService.js";
import Razorpay from "razorpay";
import mongoose from "mongoose";
import { materializeEventSettlements } from "../services/eventSettlementService.js";
import {
  initiateVendorSettlement,
  reconcileVendorSettlement,
} from "../services/vendorSettlementService.js";
import {
  approveRiderCashDeposit,
  rejectRiderCashDeposit,
} from "../services/riderFinancialService.js";
import { getEffectiveSettlementPreference } from "../services/vendorOperationsService.js";
import { getFinancialSettingsAt } from "../services/financialConfigurationService.js";
import {
  generateDueWeeklyVendorSettlements,
  initiateWeeklyVendorSettlement,
  markWeeklySettlementAttempted,
  reconcileWeeklyVendorSettlement,
} from "../services/weeklyVendorSettlementService.js";
import { getWeeklySettlementWindow } from "../services/weeklySettlementSchedule.js";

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
  const allowedStatuses = [
    "pending",
    "eligible",
    "batched",
    "processing",
    "paid",
    "failed",
    "held",
    "reversed",
    "partially_reversed",
  ];
  if (status) {
    if (!allowedStatuses.includes(status)) {
      throw new ApiError(400, "Invalid settlement status");
    }
    filter.status = status;
  }
  if (vendorId) {
    if (!mongoose.isValidObjectId(vendorId)) {
      throw new ApiError(400, "Invalid vendorId");
    }
    filter.vendorId = new mongoose.Types.ObjectId(vendorId);
  }
  const dateMatch = getDateMatch(req.query.startDate, req.query.endDate);
  if (dateMatch.createdAt) filter.createdAt = dateMatch.createdAt;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const [settlements, total] = await Promise.all([
    VendorSettlement.find(filter)
      .populate("orderId", "orderNumber status pricing")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    VendorSettlement.countDocuments(filter),
  ]);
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
    data: {
      settlements: populatedSettlements,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

const serializeWeeklyVendorSettlement = (settlement) => {
  const row = settlement.toObject?.() || settlement;
  return {
    ...row,
    payoutAttempts: (row.payoutAttempts || []).map((attempt) => ({
      attemptId: attempt.attemptId,
      providerPayoutId: attempt.providerPayoutId,
      status: attempt.status,
      failureCode: attempt.failureCode,
      failureReason: attempt.failureReason,
      createdAt: attempt.createdAt,
      completedAt: attempt.completedAt,
    })),
  };
};

export const getWeeklyVendorSettlements = asyncHandler(async (req, res) => {
  const filter = {};
  const allowedStatuses = ["eligible", "processing", "paid", "failed", "held", "reversed"];
  if (req.query.status) {
    if (!allowedStatuses.includes(req.query.status)) {
      throw new ApiError(400, "Invalid weekly settlement status");
    }
    filter.status = req.query.status;
  }
  if (req.query.vendorId) {
    if (!mongoose.isValidObjectId(req.query.vendorId)) {
      throw new ApiError(400, "Invalid vendorId");
    }
    filter.vendorId = req.query.vendorId;
  }
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const [rows, total] = await Promise.all([
    WeeklyVendorSettlement.find(filter)
      .populate("vendorId", "businessName ownerFirstName ownerLastName")
      .populate("orderBreakdown.orderId", "orderNumber status")
      .sort({ periodEnd: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    WeeklyVendorSettlement.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: {
      settlements: rows.map(serializeWeeklyVendorSettlement),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getVendorSettlementPreferences = asyncHandler(async (_req, res) => {
  const financial = await getFinancialSettingsAt();
  const vendors = await Vendor.find({ approvalStatus: "approved" })
    .select("businessName ownerFirstName ownerLastName settlementPreference settlementPreferenceEffectiveAt")
    .sort({ businessName: 1 })
    .lean();
  const settings = financial.settings;
  const nextWeeklySettlementAt = getWeeklySettlementWindow(new Date(), {
    weeklySettlementDay: settings.weeklySettlementDay,
    settlementCutoffHour: settings.settlementCutoffHour,
    settlementCutoffMinute: settings.settlementCutoffMinute,
    settlementTimezone: settings.settlementTimezone,
  }).nextSettlementAt;
  const preferences = vendors.map((vendor) => {
    const preference = vendor.settlementPreference || "inherit";
    const selected =
      preference === "inherit" ? settings.defaultSettlementFrequency : preference;
    const enabled =
      selected === "weekly"
        ? settings.weeklySettlementEnabled
        : settings.perOrderSettlementEnabled;
    const effectiveFrequency = enabled ? selected : settings.defaultSettlementFrequency;
    return {
      vendorId: vendor._id,
      businessName: vendor.businessName,
      ownerName: `${vendor.ownerFirstName || ""} ${vendor.ownerLastName || ""}`.trim(),
      preference,
      effectiveFrequency,
      effectiveAt: vendor.settlementPreferenceEffectiveAt || financial.effectiveAt,
      nextSettlementAt:
        effectiveFrequency === "weekly" ? nextWeeklySettlementAt : null,
      modes: {
        weekly: settings.weeklySettlementEnabled,
        perOrder: settings.perOrderSettlementEnabled,
      },
    };
  });
  res.json({
    success: true,
    data: {
      preferences,
      defaults: {
        frequency: settings.defaultSettlementFrequency,
        weeklySettlementDay: settings.weeklySettlementDay,
        settlementCutoffHour: settings.settlementCutoffHour,
        settlementCutoffMinute: settings.settlementCutoffMinute,
        settlementTimezone: settings.settlementTimezone,
        minimumVendorPayoutPaise: settings.minimumVendorPayoutPaise,
        modes: {
          weekly: settings.weeklySettlementEnabled,
          perOrder: settings.perOrderSettlementEnabled,
        },
      },
    },
  });
});

export const updateAdminVendorSettlementPreference = asyncHandler(async (req, res) => {
  const { frequency, reason } = req.body;
  if (!["inherit", "weekly", "per_order"].includes(frequency)) {
    throw new ApiError(400, "frequency must be inherit, weekly or per_order");
  }
  if (typeof reason !== "string" || reason.trim().length < 3) {
    throw new ApiError(400, "A reason is required for settlement preference changes");
  }
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const financial = await getFinancialSettingsAt();
  const optionEnabled =
    frequency === "weekly"
      ? financial.settings.weeklySettlementEnabled
      : frequency === "per_order"
        ? financial.settings.perOrderSettlementEnabled
        : true;
  if (!optionEnabled) {
    throw new ApiError(409, `The ${frequency} settlement option is disabled globally`);
  }
  const before = {
    frequency: vendor.settlementPreference,
    effectiveAt: vendor.settlementPreferenceEffectiveAt || null,
  };
  if (vendor.settlementPreference !== frequency) {
    vendor.settlementPreference = frequency;
    vendor.settlementPreferenceEffectiveAt = new Date();
    await vendor.save();
  }
  const settlement = await getEffectiveSettlementPreference(vendor);
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "update",
    module: "payment",
    target: { id: vendor._id, type: "vendor", name: vendor.businessName },
    description: reason.trim(),
    before,
    after: {
      frequency: vendor.settlementPreference,
      effectiveAt: vendor.settlementPreferenceEffectiveAt,
      effectiveFrequency: settlement.frequency,
    },
    req,
  });
  res.json({ success: true, data: { settlement } });
});

export const generateWeeklyVendorSettlementBatches = asyncHandler(async (req, res) => {
  const result = await generateDueWeeklyVendorSettlements();
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "create",
    module: "payment",
    description: "Admin requested generation of due weekly vendor settlement records.",
    after: {
      created: result.created,
      skipped: result.skipped,
      batchIds: result.batches.map((batch) => String(batch._id)),
    },
    req,
  });
  res.status(200).json({
    success: true,
    message: `${result.created} weekly settlement record(s) created.`,
    data: {
      created: result.created,
      skipped: result.skipped,
      settlements: result.batches.map(serializeWeeklyVendorSettlement),
    },
  });
});

export const processWeeklyVendorSettlement = asyncHandler(async (req, res) => {
  let batch;
  try {
    batch = await initiateWeeklyVendorSettlement({
      settlementId: req.params.settlementId,
      processedBy: req.admin._id,
    });
  } catch (error) {
    await markWeeklySettlementAttempted(req.params.settlementId, req.admin, req);
    if (error?.name === "RazorpayXPayoutError") {
      throw new ApiError(error.code === "provider_not_configured" ? 503 : 502, error.message);
    }
    throw error;
  }
  await markWeeklySettlementAttempted(batch._id, req.admin, req);
  res.status(batch.status === "paid" ? 200 : 202).json({
    success: true,
    message:
      batch.status === "paid"
        ? "Weekly payout confirmed by RazorpayX."
        : "Weekly payout submitted; provider confirmation is pending.",
    data: { settlement: serializeWeeklyVendorSettlement(batch) },
  });
});

export const reconcileWeeklyVendorSettlementStatus = asyncHandler(async (req, res) => {
  const settlement = await reconcileWeeklyVendorSettlement(req.params.settlementId);
  await markWeeklySettlementAttempted(settlement._id, req.admin, req);
  res.json({
    success: true,
    message: "Weekly payout status reconciled with RazorpayX.",
    data: { settlement: serializeWeeklyVendorSettlement(settlement) },
  });
});

export const downloadWeeklyVendorSettlementReport = asyncHandler(async (req, res) => {
  const batch = await WeeklyVendorSettlement.findById(req.params.settlementId)
    .populate("vendorId", "businessName")
    .populate("orderBreakdown.orderId", "orderNumber status")
    .lean();
  if (!batch) throw new ApiError(404, "Weekly settlement not found");
  const escapeCsv = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = [
    ["Vendor", "Period start", "Period end", "Order", "Gross (paise)", "Commission (paise)", "Refunds (paise)", "Adjustments (paise)", "Net payable (paise)", "Status", "Provider reference"],
    ...batch.orderBreakdown.map((item) => [
      batch.vendorId?.businessName || "",
      batch.periodStart.toISOString(),
      batch.periodEnd.toISOString(),
      item.orderId?.orderNumber || String(item.orderId?._id || item.orderId),
      item.grossAmountPaise,
      item.commissionPaise,
      item.refundAdjustmentPaise,
      item.otherAdjustmentPaise,
      item.netPayablePaise,
      batch.status,
      batch.providerReference,
    ]),
  ];
  const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
  res
    .status(200)
    .type("text/csv")
    .attachment(`weekly-vendor-settlement-${batch._id}.csv`)
    .send(csv);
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

  const [summary, recent, dailyHistory, financialTotals, weeklySettlements] = await Promise.all([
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
      .select("-attempts.linkedAccountId")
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
          gatewayFeesPaise: {
            $sum: { $ifNull: ["$gatewayFeePaise", 0] },
          },
          routeFeesPaise: {
            $sum: {
              $reduce: {
                input: { $ifNull: ["$attempts", []] },
                initialValue: 0,
                in: {
                  $add: ["$$value", { $ifNull: ["$$this.routeFeePaise", 0] }],
                },
              },
            },
          },
        },
      },
    ]),
    WeeklyVendorSettlement.find({ vendorId })
      .sort({ periodEnd: -1, createdAt: -1 })
      .limit(12)
      .populate("orderBreakdown.orderId", "orderNumber status")
      .lean(),
  ]);
  const recentWithRouteFees = recent.map((settlement) => {
    const row = settlement.toObject();
    row.routeFeePaise = (row.attempts || []).reduce(
      (total, attempt) => total + Number(attempt.routeFeePaise || 0),
      0,
    );
    return row;
  });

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
  const settlementPreference = await getEffectiveSettlementPreference(req.vendor);
  const nextSettlementDate = (() => {
    if (settlementPreference.frequency !== "weekly") return null;
    return getWeeklySettlementWindow(now, {
      weeklySettlementDay: settlementPreference.weeklyDay,
      settlementCutoffHour: settlementPreference.cutoffHour,
      settlementCutoffMinute: settlementPreference.cutoffMinute,
      settlementTimezone: settlementPreference.timezone,
    }).nextSettlementAt;
  })();

  res.status(200).json({
    success: true,
    data: {
      summary: summaryMap,
      recent: recentWithRouteFees,
      weeklySettlements: weeklySettlements.map(serializeWeeklyVendorSettlement),
      dailyHistory,
      metrics: {
        grossSales: Number(financialTotals[0]?.grossSales || 0),
        platformCommission: Number(
          financialTotals[0]?.platformCommission || 0,
        ),
        refundDeductions: Number(financialTotals[0]?.refundDeductions || 0),
        gatewayFees:
          (Number(financialTotals[0]?.gatewayFeesPaise || 0) +
            Number(financialTotals[0]?.routeFeesPaise || 0)) /
          100,
        netEarnings: Number(financialTotals[0]?.netEarnings || 0),
        today: aggregateStatuses(Object.keys(summaryMap), "today"),
        thisWeek: aggregateStatuses(Object.keys(summaryMap), "thisWeek"),
        thisMonth: aggregateStatuses(Object.keys(summaryMap), "thisMonth"),
        totalEarned: aggregateStatuses(Object.keys(summaryMap), "total"),
        pending: aggregateStatuses(
          ["pending", "eligible", "batched", "processing", "held"],
          "total",
        ),
        paid: aggregateStatuses(["paid"], "total"),
        failed: aggregateStatuses(["failed"], "total"),
      },
      totalSettled: Number(summaryMap.paid?.total || 0),
      settlementPreference,
      expectedSettlementDate: nextSettlementDate,
    },
  });
});

export const processVendorSettlement = asyncHandler(async (req, res) => {
  const { settlementId } = req.params;
  const result = await initiateVendorSettlement({
    settlementId,
    processedBy: req.admin?._id || null,
  });
  const { settlement, transfer, initiated } = result;
  const paid = settlement?.status === "paid";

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
    description: paid
      ? "Vendor settlement confirmed by the payment provider"
      : initiated
        ? "Vendor transfer initiated; awaiting provider confirmation"
        : "Vendor settlement held pending Route and payment verification",
    req,
  });

  res.status(paid ? 200 : 202).json({
    success: true,
    message: paid
      ? "Vendor settlement confirmed by the payment provider"
      : initiated
        ? "Vendor transfer initiated; awaiting provider confirmation"
        : "Settlement held; no provider transfer was initiated.",
    data: { settlement, transfer },
  });
});

export const reconcileVendorSettlementStatus = asyncHandler(async (req, res) => {
  const { settlement, matchedTransfers } = await reconcileVendorSettlement({
    settlementId: req.params.settlementId,
  });
  await createAuditLog({
    actor: {
      id: req.admin?._id,
      type: "admin",
      name: req.admin?.name || "Administrator",
      email: req.admin?.email || "",
    },
    action: "read",
    module: "payment",
    target: { id: settlement._id, type: "settlement", name: "Vendor settlement" },
    description:
      matchedTransfers > 0
        ? "Vendor settlement status reconciled with Razorpay"
        : "Razorpay reconciliation found no matching transfer; settlement remains unchanged",
    req,
  });
  res.json({
    success: true,
    message:
      matchedTransfers > 0
        ? "Settlement reconciled with Razorpay."
        : "No matching transfer was found. Settlement remains unchanged and is not safe to retry.",
    data: { settlement, matchedTransfers },
  });
});

import {
  approveRiderPayoutById,
  createRiderAdjustment,
  generateWeeklyRiderPayouts,
  markRiderPayoutPaidById,
  rejectRiderPayoutById,
} from "../services/riderPayoutService.js";
import RiderWalletTransaction from "../models/RiderWalletTransaction.js";

// Rider Earnings & Payouts
export const getRiderEarnings = asyncHandler(async (req, res) => {
  const { riderId, status, earningType } = req.query;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const filter = {};
  if (riderId && mongoose.isValidObjectId(riderId)) filter.riderId = riderId;
  if (status) filter.status = status;
  if (earningType) filter.earningType = earningType;

  const [earnings, total] = await Promise.all([
    RiderEarning.find(filter)
      .populate("orderId", "orderNumber status payment.method pricing.grandTotal timeline.deliveredAt")
      .populate("riderId", "firstName lastName phone")
      .sort({ earnedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RiderEarning.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: {
      earnings,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getRiderPayouts = asyncHandler(async (req, res) => {
  const { riderId, status } = req.query;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const filter = {};
  if (riderId && mongoose.isValidObjectId(riderId)) filter.riderId = riderId;
  if (status) filter.status = status;

  const [payouts, total] = await Promise.all([
    RiderPayout.find(filter)
      .populate("riderId", "firstName lastName phone bankDetails.bankName bankDetails.ifscCode bankDetails.isVerified")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RiderPayout.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      payouts,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const approveRiderPayout = asyncHandler(async (req, res) => {
  const payout = await approveRiderPayoutById(
    req.params.payoutId,
    req.admin._id,
    req.body?.notes || "",
  );
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "approve",
    module: "rider_payout",
    target: { id: payout._id, type: "payout", name: payout.referenceId || String(payout._id) },
    description: `Rider payout approved (${payout.netPayable} INR)`,
    req,
  });
  res.json({ success: true, data: { payout } });
});

export const rejectRiderPayout = asyncHandler(async (req, res) => {
  const payout = await rejectRiderPayoutById(
    req.params.payoutId,
    req.admin._id,
    req.body?.reason || "",
  );
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "reject",
    module: "rider_payout",
    target: { id: payout._id, type: "payout", name: payout.referenceId || String(payout._id) },
    description: `Rider payout rejected and earnings released: ${payout.rejectionReason}`,
    req,
  });
  res.json({ success: true, data: { payout } });
});

export const markRiderPayoutPaid = asyncHandler(async (req, res) => {
  const payout = await markRiderPayoutPaidById(req.params.payoutId, req.admin._id, {
    paymentReference: req.body?.paymentReference,
    notes: req.body?.notes || "",
  });
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "mark_paid",
    module: "rider_payout",
    target: { id: payout._id, type: "payout", name: payout.referenceId || String(payout._id) },
    description: `Rider payout marked paid with ref ${payout.paymentReference}`,
    req,
  });
  res.json({ success: true, data: { payout } });
});

export const createAdminRiderAdjustment = asyncHandler(async (req, res) => {
  const { riderId, type, amount, description, orderId } = req.body || {};
  if (!mongoose.isValidObjectId(riderId)) {
    throw new ApiError(400, "Valid riderId is required");
  }
  const earning = await createRiderAdjustment({
    riderId,
    type,
    amountRupees: amount,
    description,
    orderId: orderId && mongoose.isValidObjectId(orderId) ? orderId : null,
    adminId: req.admin._id,
  });
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: `rider_${type}`,
    module: "rider_finance",
    target: { id: earning._id, type: "rider_earning", name: earning.referenceId },
    description: `Admin issued rider ${type} of ${earning.amount} INR: ${earning.description}`,
    req,
  });
  res.status(201).json({ success: true, data: { earning } });
});

export const getAdminRiderWallet = asyncHandler(async (req, res) => {
  const { riderId } = req.params;
  if (!mongoose.isValidObjectId(riderId)) {
    throw new ApiError(400, "Valid riderId is required");
  }
  const [summary, transactions] = await Promise.all([
    RiderEarning.aggregate([
      { $match: { riderId: new mongoose.Types.ObjectId(riderId), status: { $ne: "reversed" } } },
      {
        $group: {
          _id: "$status",
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
    ]),
    RiderWalletTransaction.find({ riderId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
  ]);
  res.json({ success: true, data: { summary, transactions } });
});

export const triggerWeeklyRiderPayoutGeneration = asyncHandler(async (req, res) => {
  const count = await generateWeeklyRiderPayouts(new Date(), { force: true });
  res.json({
    success: true,
    message: `Generated or updated ${count} rider payout(s).`,
    data: { count },
  });
});

export const downloadRiderPayoutReport = asyncHandler(async (req, res) => {
  const payout = await RiderPayout.findById(req.params.payoutId)
    .populate("riderId", "firstName lastName phone")
    .lean();
  if (!payout) throw new ApiError(404, "Rider payout not found");
  const earnings = await RiderEarning.find({ payoutId: payout._id })
    .populate("orderId", "orderNumber")
    .sort({ earnedAt: 1 })
    .lean();

  if (req.query.format === "csv") {
    const header = "Reference,Order,Type,Amount (INR),Status,Date";
    const rows = earnings.map((e) =>
      [
        e.referenceId || String(e._id),
        e.orderId?.orderNumber || "",
        e.earningType,
        e.amount,
        e.status,
        e.earnedAt ? new Date(e.earnedAt).toISOString() : "",
      ].join(","),
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="rider-payout-${payout.referenceId || payout._id}.csv"`,
    );
    return res.send([header, ...rows].join("\n"));
  }

  res.json({ success: true, data: { payout, earnings } });
});

export const processRiderPayout = asyncHandler(async (req, res) => {
  const { payoutId } = req.params;
  const payout = await RiderPayout.findById(payoutId);
  if (!payout) throw new ApiError(404, "Payout not found");

  if (payout.status !== "approved") {
    throw new ApiError(400, "Payout not approved");
  }

  if (req.body?.paymentReference) {
    const paid = await markRiderPayoutPaidById(payoutId, req.admin._id, {
      paymentReference: req.body.paymentReference,
      notes: req.body?.notes || "",
    });
    return res.json({ success: true, data: { payout: paid } });
  }

  throw new ApiError(
    503,
    "Automated bank payout (RazorpayX) is not configured. Provide a paymentReference via mark-paid after completing the manual transfer.",
  );
});

export const getRiderCashRemittances = asyncHandler(async (req, res) => {
  const filter = {};
  const allowedStatuses = ["pending", "processing", "confirmed", "rejected"];
  if (req.query.status) {
    if (!allowedStatuses.includes(req.query.status)) {
      throw new ApiError(400, "Invalid rider deposit status");
    }
    filter.status = req.query.status;
  }
  if (req.query.riderId) {
    if (!mongoose.isValidObjectId(req.query.riderId)) {
      throw new ApiError(400, "Invalid riderId");
    }
    filter.riderId = req.query.riderId;
  }
  const dateMatch = getDateMatch(req.query.startDate, req.query.endDate);
  if (dateMatch.createdAt) filter.createdAt = dateMatch.createdAt;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const [remittances, total] = await Promise.all([
    RiderCashRemittance.find(filter)
      .populate(
        "riderId",
        "firstName lastName phone cashOutstandingPaise cashRemittancePendingPaise",
      )
    .populate("processedBy", "firstName lastName email")
    .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({
        path: "allocations.collectionId",
        select: "orderId amountPaise remittedAmountPaise",
        populate: { path: "orderId", select: "orderNumber" },
      })
      .lean(),
    RiderCashRemittance.countDocuments(filter),
  ]);
  const riderIds = [
    ...new Set(
      remittances
        .filter((item) => item.status === "pending")
        .map((item) => String(item.riderId?._id || item.riderId)),
    ),
  ];
  const openCollections = riderIds.length
    ? await RiderCashCollection.find({
        riderId: { $in: riderIds },
        status: "collected",
      })
        .populate("orderId", "orderNumber")
        .sort({ collectedAt: 1 })
        .lean()
    : [];
  const collectionsByRider = new Map();
  for (const collection of openCollections) {
    const key = String(collection.riderId);
    const rows = collectionsByRider.get(key) || [];
    rows.push({
      orderId: collection.orderId?._id,
      orderNumber: collection.orderId?.orderNumber,
      outstandingPaise:
        collection.amountPaise - Number(collection.remittedAmountPaise || 0),
    });
    collectionsByRider.set(key, rows);
  }
  const enriched = remittances.map((item) => ({
    ...item,
    openCollections:
      item.status === "pending"
        ? collectionsByRider.get(String(item.riderId?._id || item.riderId)) || []
        : [],
  }));
  res.json({
    success: true,
    data: {
      remittances: enriched,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getRiderCashReport = asyncHandler(async (req, res) => {
  const dateMatch = getDateMatch(req.query.startDate, req.query.endDate);
  if (req.query.riderId && !mongoose.isValidObjectId(req.query.riderId)) {
    throw new ApiError(400, "Invalid riderId");
  }
  if (req.query.orderId && !mongoose.isValidObjectId(req.query.orderId)) {
    throw new ApiError(400, "Invalid orderId");
  }
  const riderId = req.query.riderId
    ? new mongoose.Types.ObjectId(req.query.riderId)
    : null;
  const orderId = req.query.orderId
    ? new mongoose.Types.ObjectId(req.query.orderId)
    : null;
  const collectionFilter = {
    status: { $in: ["collected", "remitted"] },
  };
  if (riderId) collectionFilter.riderId = riderId;
  if (orderId) collectionFilter.orderId = orderId;
  if (dateMatch.createdAt) collectionFilter.collectedAt = dateMatch.createdAt;

  const depositFilter = {};
  if (riderId) depositFilter.riderId = riderId;
  if (dateMatch.createdAt) depositFilter.createdAt = dateMatch.createdAt;
  const vendorLedgerFilter = {};
  if (riderId) vendorLedgerFilter.riderId = riderId;
  if (orderId) vendorLedgerFilter.orderId = orderId;
  if (dateMatch.createdAt) vendorLedgerFilter.createdAt = dateMatch.createdAt;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const skip = (page - 1) * limit;
  const [collections, total, collectionTotals, byRider, byVendor, depositTotals, dailyCollections, dailyDeposits] =
    await Promise.all([
      RiderCashCollection.find(collectionFilter)
        .populate("riderId", "firstName lastName phone")
        .populate("orderId", "orderNumber payment.method pricing.grandTotal")
        .sort({ collectedAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      RiderCashCollection.countDocuments(collectionFilter),
      RiderCashCollection.aggregate([
        { $match: collectionFilter },
        {
          $group: {
            _id: null,
            collectedPaise: { $sum: "$amountPaise" },
            outstandingPaise: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "remitted"] },
                  0,
                  {
                    $max: [
                      {
                        $subtract: [
                          "$amountPaise",
                          { $ifNull: ["$remittedAmountPaise", 0] },
                        ],
                      },
                      0,
                    ],
                  },
                ],
              },
            },
          },
        },
      ]),
      RiderCashCollection.aggregate([
        { $match: collectionFilter },
        {
          $group: {
            _id: "$riderId",
            collectedPaise: { $sum: "$amountPaise" },
            outstandingPaise: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "remitted"] },
                  0,
                  {
                    $max: [
                      {
                        $subtract: [
                          "$amountPaise",
                          { $ifNull: ["$remittedAmountPaise", 0] },
                        ],
                      },
                      0,
                    ],
                  },
                ],
              },
            },
            orderCount: { $sum: 1 },
          },
        },
        { $sort: { outstandingPaise: -1, collectedPaise: -1 } },
      ]),
      VendorCodLedger.aggregate([
        { $match: vendorLedgerFilter },
        {
          $group: {
            _id: "$vendorId",
            collectedPaise: { $sum: "$collectedAmountPaise" },
            remittedPaise: { $sum: "$remittedAmountPaise" },
            adminReceivedPaise: { $sum: "$adminReceivedAmountPaise" },
            outstandingPaise: { $sum: "$outstandingAmountPaise" },
            shortPaise: { $sum: "$shortAmountPaise" },
            excessPaise: { $sum: "$excessAmountPaise" },
            vendorPayablePaise: { $sum: "$vendorPayablePaise" },
            vendorSettledPaise: { $sum: "$vendorSettledAmountPaise" },
            orderCount: { $sum: 1 },
          },
        },
        { $sort: { outstandingPaise: -1, collectedPaise: -1 } },
      ]),
      RiderCashRemittance.aggregate([
        { $match: depositFilter },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amountPaise: { $sum: "$amountPaise" },
            shortPaise: {
              $sum: {
                $cond: [
                  { $eq: ["$discrepancyType", "short"] },
                  "$discrepancyPaise",
                  0,
                ],
              },
            },
            excessPaise: {
              $sum: {
                $cond: [
                  { $eq: ["$discrepancyType", "excess"] },
                  "$discrepancyPaise",
                  0,
                ],
              },
            },
          },
        },
      ]),
      RiderCashCollection.aggregate([
        { $match: collectionFilter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$collectedAt",
                timezone: "UTC",
              },
            },
            amountPaise: { $sum: "$amountPaise" },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      RiderCashRemittance.aggregate([
        { $match: depositFilter },
        {
          $group: {
            _id: {
              date: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "UTC",
                },
              },
              status: "$status",
            },
            amountPaise: { $sum: "$amountPaise" },
            deposits: { $sum: 1 },
          },
        },
        { $sort: { "_id.date": 1, "_id.status": 1 } },
      ]),
    ]);

  const riderIds = byRider.map((entry) => entry._id);
  const riders = riderIds.length
    ? await Rider.find({ _id: { $in: riderIds } })
        .select("firstName lastName phone")
        .lean()
    : [];
  const ridersById = new Map(riders.map((rider) => [String(rider._id), rider]));
  const vendorIds = byVendor.map((entry) => entry._id).filter(Boolean);
  const vendors = vendorIds.length
    ? await Vendor.find({ _id: { $in: vendorIds } })
        .select("businessName ownerFirstName ownerLastName")
        .lean()
    : [];
  const vendorsById = new Map(vendors.map((vendor) => [String(vendor._id), vendor]));
  const depositSummary = Object.fromEntries(
    depositTotals.map((entry) => [
      entry._id,
      {
        count: entry.count,
        amountPaise: entry.amountPaise,
        shortPaise: entry.shortPaise,
        excessPaise: entry.excessPaise,
      },
    ]),
  );
  const totals = collectionTotals[0] || {
    collectedPaise: 0,
    outstandingPaise: 0,
  };

  res.json({
    success: true,
    data: {
      summary: {
        collectedPaise: Number(totals.collectedPaise || 0),
        outstandingPaise: Number(totals.outstandingPaise || 0),
        pendingDepositPaise: Number(depositSummary.pending?.amountPaise || 0),
        verifiedDepositPaise: Number(depositSummary.confirmed?.amountPaise || 0),
        rejectedDepositPaise: Number(depositSummary.rejected?.amountPaise || 0),
        shortDepositPaise: depositTotals.reduce(
          (sum, entry) => sum + Number(entry.shortPaise || 0),
          0,
        ),
        excessDepositPaise: depositTotals.reduce(
          (sum, entry) => sum + Number(entry.excessPaise || 0),
          0,
        ),
      },
      depositSummary,
      byRider: byRider.map((entry) => ({
        ...entry,
        rider: ridersById.get(String(entry._id)) || null,
      })),
      byVendor: byVendor.map((entry) => ({
        ...entry,
        vendor: vendorsById.get(String(entry._id)) || null,
      })),
      dailyCollections,
      dailyDeposits,
      collections: collections.map((entry) => ({
        ...entry,
        outstandingPaise:
          entry.status === "remitted"
            ? 0
            : Math.max(
                entry.amountPaise - Number(entry.remittedAmountPaise || 0),
                0,
              ),
      })),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const confirmRiderCashRemittance = asyncHandler(async (req, res) => {
  const physicallyReceivedPaise =
    req.body?.physicallyReceivedPaise === undefined
      ? undefined
      : Number(req.body.physicallyReceivedPaise);
  if (
    physicallyReceivedPaise !== undefined &&
    (!Number.isSafeInteger(physicallyReceivedPaise) ||
      physicallyReceivedPaise <= 0)
  ) {
    throw new ApiError(400, "physicallyReceivedPaise must be a positive integer");
  }
  const remittance = await approveRiderCashDeposit({
    remittanceId: req.params.remittanceId,
    processedBy: req.admin._id,
    physicallyReceivedPaise,
  });
  const amountPaise = remittance.amountPaise;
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
  const remittance = await rejectRiderCashDeposit({
    remittanceId: req.params.remittanceId,
    processedBy: req.admin._id,
    reason,
  });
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
  const allowedStatuses = ["requested", "processing", "completed", "failed"];
  if (status) {
    if (!allowedStatuses.includes(status)) {
      throw new ApiError(400, "Invalid refund status");
    }
    filter.status = status;
  }
  if (orderId) {
    if (!mongoose.isValidObjectId(orderId)) {
      throw new ApiError(400, "Invalid orderId");
    }
    filter.orderId = new mongoose.Types.ObjectId(orderId);
  }
  const dateMatch = getDateMatch(req.query.startDate, req.query.endDate);
  if (dateMatch.createdAt) filter.createdAt = dateMatch.createdAt;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const [refunds, total] = await Promise.all([
    Refund.find(filter)
      .populate("orderId", "orderNumber status")
      .populate("paymentId", "razorpayPaymentId razorpayOrderId status")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Refund.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: {
      refunds,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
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
