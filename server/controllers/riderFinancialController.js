import mongoose from "mongoose";
import Order from "../models/order.js";
import Delivery from "../models/Delivery.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import RiderEarning from "../models/RiderEarning.js";
import RiderPayout from "../models/RiderPayout.js";
import RiderWalletTransaction from "../models/RiderWalletTransaction.js";
import { getFinancialSettingsAt } from "../services/financialConfigurationService.js";
import { fromPaise } from "../utils/money.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  captureRiderCashSettlementFromProvider,
  createRiderCashSettlementOrder,
  submitRiderCashDeposit,
} from "../services/riderFinancialService.js";
import { verifyPaymentSignature } from "../services/paymentService.js";
import { ApiError } from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

export const getRiderEarnings = asyncHandler(async (req, res) => {
  const riderId = new mongoose.Types.ObjectId(req.user.id);
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 50);
  const skip = (page - 1) * limit;
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(
    todayStart.getUTCDate() - ((todayStart.getUTCDay() + 6) % 7),
  );
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [
    earnings,
    deliveries,
    todayDeliveries,
    totalOrders,
    rider,
    remittances,
    collectedToday,
    collections,
    collectionCount,
    recentEarnings,
    earningsCount,
    recentPayouts,
    recentTransactions,
    financialConfig,
  ] = await Promise.all([
    RiderEarning.aggregate([
      { $match: { riderId, status: { $ne: "reversed" } } },
      {
        $group: {
          _id: null,
          total: { $sum: "$amount" },
          today: {
            $sum: {
              $cond: [{ $gte: ["$earnedAt", todayStart] }, "$amount", 0],
            },
          },
          week: {
            $sum: {
              $cond: [{ $gte: ["$earnedAt", weekStart] }, "$amount", 0],
            },
          },
          month: {
            $sum: {
              $cond: [{ $gte: ["$earnedAt", monthStart] }, "$amount", 0],
            },
          },
          eligible: {
            $sum: {
              $cond: [{ $eq: ["$status", "eligible"] }, "$amount", 0],
            },
          },
          pendingPayout: {
            $sum: {
              $cond: [{ $eq: ["$status", "pending"] }, "$amount", 0],
            },
          },
          paidOut: {
            $sum: {
              $cond: [{ $eq: ["$status", "paid"] }, "$amount", 0],
            },
          },
          codEarnings: {
            $sum: {
              $cond: [{ $eq: ["$paymentMethod", "cash"] }, "$amount", 0],
            },
          },
          onlineEarnings: {
            $sum: {
              $cond: [{ $eq: ["$paymentMethod", "online"] }, "$amount", 0],
            },
          },
          incentives: {
            $sum: {
              $cond: [
                { $in: ["$earningType", ["bonus", "incentive"]] },
                "$amount",
                0,
              ],
            },
          },
          penalties: {
            $sum: {
              $cond: [{ $eq: ["$earningType", "penalty"] }, "$amount", 0],
            },
          },
        },
      },
    ]),
    Delivery.countDocuments({ riderId, status: "delivered" }),
    Delivery.countDocuments({
      riderId,
      status: "delivered",
      deliveredAt: { $gte: todayStart },
    }),
    Order.countDocuments({ rider: riderId }),
    Rider.findById(riderId).select(
      "rating.average cashOutstandingPaise cashReservedPaise cashCollectedPaise cashRemittancePendingPaise",
    ),
    RiderCashRemittance.find({ riderId })
      .select("-idempotencyKey")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    RiderCashCollection.aggregate([
      {
        $match: {
          riderId,
          status: { $in: ["collected", "remitted"] },
          collectedAt: { $gte: todayStart },
        },
      },
      { $group: { _id: null, amountPaise: { $sum: "$amountPaise" } } },
    ]),
    RiderCashCollection.find({
      riderId,
      status: { $in: ["collected", "remitted"] },
    })
      .sort({ collectedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("orderId", "orderNumber pricing.grandTotal")
      .lean(),
    RiderCashCollection.countDocuments({
      riderId,
      status: { $in: ["collected", "remitted"] },
    }),
    RiderEarning.find({ riderId })
      .sort({ earnedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("orderId", "orderNumber payment.method pricing.grandTotal timeline.deliveredAt")
      .lean(),
    RiderEarning.countDocuments({ riderId }),
    RiderPayout.find({ riderId }).sort({ createdAt: -1 }).limit(10).lean(),
    RiderWalletTransaction.find({ riderId })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    getFinancialSettingsAt(now),
  ]);

  const finance = earnings[0] || {};
  const settings = financialConfig?.settings || {};
  const availableBalance = Math.max(0, Number(finance.eligible || 0));

  res.json({
    success: true,
    data: {
      total: Number(finance.total || 0),
      today: Number(finance.today || 0),
      week: Number(finance.week || 0),
      month: Number(finance.month || 0),
      eligible: availableBalance,
      availableWalletBalance: availableBalance,
      pendingPayout: Number(finance.pendingPayout || 0),
      paidOut: Number(finance.paidOut || 0),
      codEarnings: Number(finance.codEarnings || 0),
      onlineEarnings: Number(finance.onlineEarnings || 0),
      incentives: Number(finance.incentives || 0),
      penalties: Number(finance.penalties || 0),
      orders: totalOrders,
      deliveries,
      todayDeliveries,
      rating: Number(rider?.rating?.average || 0),
      earningRateConfig: {
        baseRupees: fromPaise(settings.riderBaseDeliveryPaise || 0),
        perKmRupees: fromPaise(settings.riderPerKmPaise || 0),
        minimumRupees: fromPaise(settings.riderMinimumDeliveryPaise || 0),
        incentivePerDeliveryRupees: fromPaise(
          settings.riderIncentivePerDeliveryPaise || 0,
        ),
        payoutMinimumRupees: fromPaise(settings.riderPayoutMinimumPaise || 0),
        payoutHoldDays: settings.riderPayoutHoldDays ?? 0,
        payoutDayOfWeek: settings.riderPayoutDayOfWeek ?? 1,
        distanceDefinition: "vendor_to_customer",
      },
      cash: {
        outstandingPaise: Number(rider?.cashOutstandingPaise || 0),
        reservedPaise: Number(rider?.cashReservedPaise || 0),
        collectedPaise: Number(rider?.cashCollectedPaise || 0),
        remittancePendingPaise: Number(rider?.cashRemittancePendingPaise || 0),
        collectedTodayPaise: Number(collectedToday[0]?.amountPaise || 0),
        availableForDepositPaise: Math.max(
          Number(rider?.cashOutstandingPaise || 0) -
            Number(rider?.cashRemittancePendingPaise || 0),
          0,
        ),
      },
      cashCollections: collections.map((collection) => ({
        ...collection,
        outstandingPaise: Math.max(
          collection.amountPaise - Number(collection.remittedAmountPaise || 0),
          0,
        ),
      })),
      cashCollectionsPagination: {
        page,
        limit,
        total: collectionCount,
        pages: Math.ceil(collectionCount / limit),
      },
      earningsHistory: recentEarnings,
      earningsPagination: {
        page,
        limit,
        total: earningsCount,
        pages: Math.ceil(earningsCount / limit),
      },
      recentPayouts,
      recentTransactions,
      recentRemittances: remittances,
    },
  });
});

export const getRiderWalletTransactions = asyncHandler(async (req, res) => {
  const riderId = new mongoose.Types.ObjectId(req.user.id);
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const filter = { riderId };
  if (req.query.type) filter.type = req.query.type;
  if (req.query.direction && ["credit", "debit"].includes(req.query.direction)) {
    filter.direction = req.query.direction;
  }

  const [transactions, total] = await Promise.all([
    RiderWalletTransaction.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("orderId", "orderNumber")
      .populate("payoutId", "referenceId status periodStart periodEnd")
      .lean(),
    RiderWalletTransaction.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      transactions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getRiderPayoutHistory = asyncHandler(async (req, res) => {
  const riderId = new mongoose.Types.ObjectId(req.user.id);
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 50);
  const filter = { riderId };
  if (req.query.status) filter.status = req.query.status;

  const [payouts, total] = await Promise.all([
    RiderPayout.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RiderPayout.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      payouts,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const submitRiderCashRemittance = asyncHandler(async (req, res) => {
  const amountPaise = Number(req.body?.amountPaise);
  const reference =
    typeof req.body?.reference === "string" ? req.body.reference.trim() : "";
  const notes =
    typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
  const idempotencyKey =
    typeof req.body?.idempotencyKey === "string"
      ? req.body.idempotencyKey.trim()
      : req.get("Idempotency-Key")?.trim();
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new ApiError(400, "amountPaise must be a positive integer");
  }
  if (reference.length > 120 || notes.length > 300) {
    throw new ApiError(400, "Reference or notes exceed the allowed length");
  }
  if (
    typeof idempotencyKey !== "string" ||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)
  ) {
    throw new ApiError(400, "A valid idempotencyKey is required");
  }

  const result = await submitRiderCashDeposit({
    riderId: req.user.id,
    amountPaise,
    reference,
    notes,
    idempotencyKey,
  });
  if (!result.alreadySubmitted) {
    await createAuditLog({
      actor: {
        id: req.user.id,
        type: "rider",
        name: req.user.name || req.user.fullName || "Rider",
        email: req.user.email || "",
      },
      action: "cash_deposit_submitted",
      module: "rider_finance",
      target: {
        id: result.remittance._id,
        type: "cash_deposit",
        name: String(result.remittance._id),
      },
      description: `Rider submitted COD cash deposit of ${amountPaise} paise for verification`,
      req,
    });
  }

  res.status(result.alreadySubmitted ? 200 : 201).json({
    success: true,
    message: result.alreadySubmitted
      ? "Deposit request already submitted"
      : "Cash deposit submitted for admin verification",
    data: { remittance: result.remittance },
  });
});

export const createRiderCashSettlementPaymentOrder = asyncHandler(
  async (req, res) => {
    const amountPaise = Number(req.body?.amountPaise);
    const idempotencyKey =
      typeof req.body?.idempotencyKey === "string"
        ? req.body.idempotencyKey.trim()
        : req.get("Idempotency-Key")?.trim();
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new ApiError(400, "amountPaise must be a positive integer");
    }
    if (
      typeof idempotencyKey !== "string" ||
      !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)
    ) {
      throw new ApiError(400, "A valid idempotencyKey is required");
    }

    const result = await createRiderCashSettlementOrder({
      riderId: req.user.id,
      amountPaise,
      idempotencyKey,
    });
    if (!result.alreadySubmitted) {
      await createAuditLog({
        actor: {
          id: req.user.id,
          type: "rider",
          name: req.user.name || req.user.fullName || "Rider",
          email: req.user.email || "",
        },
        action: "payment",
        module: "payment",
        target: {
          id: result.remittance._id,
          type: "rider_cod_settlement",
          name: String(result.remittance._id),
        },
        description: `Rider created an online COD settlement order for ${amountPaise} paise`,
        req,
      });
    }
    res.status(result.alreadySubmitted ? 200 : 201).json({
      success: true,
      data: {
        remittance: result.remittance,
        payment: {
          keyId: process.env.RAZORPAY_KEY_ID,
          razorpayOrderId: result.order.id,
          amount: result.order.amount,
          currency: result.order.currency || "INR",
        },
      },
    });
  },
);

export const verifyRiderCashSettlementPayment = asyncHandler(
  async (req, res) => {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } =
      req.body || {};
    if (
      !razorpayOrderId ||
      !razorpayPaymentId ||
      !verifyPaymentSignature(
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      )
    ) {
      throw new ApiError(400, "Invalid COD settlement payment signature");
    }
    const remittance = await RiderCashRemittance.findOne({
      _id: req.params.remittanceId,
      riderId: req.user.id,
      settlementMethod: "razorpay",
      providerOrderId: razorpayOrderId,
    });
    if (!remittance) {
      throw new ApiError(404, "COD settlement payment was not found");
    }
    const captured = await captureRiderCashSettlementFromProvider({
      id: razorpayPaymentId,
      order_id: razorpayOrderId,
    });
    if (!captured) {
      throw new ApiError(404, "COD settlement payment was not found");
    }
    const updated = await RiderCashRemittance.findById(remittance._id).lean();
    await createAuditLog({
      actor: {
        id: req.user.id,
        type: "rider",
        name: req.user.name || req.user.fullName || "Rider",
        email: req.user.email || "",
      },
      action: "payment",
      module: "payment",
      target: {
        id: updated._id,
        type: "rider_cod_settlement",
        name: String(updated._id),
      },
      description: "Rider COD settlement payment verified by Razorpay",
      req,
    });
    res.json({
      success: true,
      message: "COD settlement payment verified",
      data: { remittance: updated },
    });
  },
);
