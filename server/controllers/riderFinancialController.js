import mongoose from "mongoose";
import Order from "../models/order.js";
import Delivery from "../models/Delivery.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import RiderEarning from "../models/RiderEarning.js";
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
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(
    todayStart.getUTCDate() - ((todayStart.getUTCDay() + 6) % 7),
  );
  const [
    earnings,
    deliveries,
    totalOrders,
    rider,
    remittances,
    collectedToday,
    collections,
    collectionCount,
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
          },
        },
      ]),
      Delivery.countDocuments({ riderId, status: "delivered" }),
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
    ]);
  const finance = earnings[0] || {};

  res.json({
    success: true,
    data: {
      total: Number(finance.total || 0),
      today: Number(finance.today || 0),
      week: Number(finance.week || 0),
      orders: totalOrders,
      deliveries,
      rating: Number(rider?.rating?.average || 0),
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
      recentRemittances: remittances,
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
