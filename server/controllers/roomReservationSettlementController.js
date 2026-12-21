import mongoose from "mongoose";
import Razorpay from "razorpay";
import Vendor from "../models/vendor.js";
import RoomReservation from "../models/RoomReservation.js";
import RoomReservationSettlement from "../models/RoomReservationSettlement.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { getRazorpayGatewayStatus } from "../services/paymentService.js";
import { confirmRoomReservationTransferFromProvider } from "../services/roomReservationSettlementService.js";
import { createAuditLog } from "../services/auditLogService.js";

const SETTLEMENT_STATUSES = [
  "pending",
  "approved",
  "processing",
  "completed",
  "failed",
  "reversed",
  "cancelled",
];

export const getAdminRoomReservationSettlements = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const query = {};
  if (req.query.status) {
    if (!SETTLEMENT_STATUSES.includes(req.query.status)) {
      throw new ApiError(400, "Invalid room reservation settlement status");
    }
    query.status = req.query.status;
  }
  if (req.query.vendorId) {
    if (!mongoose.isValidObjectId(req.query.vendorId)) {
      throw new ApiError(400, "Vendor filter is invalid");
    }
    query.vendorId = req.query.vendorId;
  }
  const [settlements, total] = await Promise.all([
    RoomReservationSettlement.find(query)
      .populate("vendorId", "businessName")
      .populate("roomReservationId", "checkInDate checkOutDate roomType status customerId")
      .populate("attempts.initiatedBy", "firstName lastName email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RoomReservationSettlement.countDocuments(query),
  ]);
  res.json({
    success: true,
    data: {
      settlements,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getVendorRoomReservationSettlements = asyncHandler(async (req, res) => {
  if (req.vendor.businessType !== "hotel") {
    throw new ApiError(403, "Room settlements are available to hotels");
  }
  const settlements = await RoomReservationSettlement.find({
    vendorId: req.vendor._id,
  })
    .populate("roomReservationId", "checkInDate checkOutDate roomType status")
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  res.json({ success: true, data: { settlements } });
});

const auditActor = (admin) => ({
  id: admin._id,
  type: "admin",
  name: `${admin.firstName || ""} ${admin.lastName || ""}`.trim(),
  email: admin.email || "",
});

export const processRoomReservationSettlement = asyncHandler(async (req, res) => {
  const { settlementId } = req.params;
  const { amountPaise, idempotencyKey } = req.body || {};
  if (!mongoose.isValidObjectId(settlementId)) {
    throw new ApiError(400, "Invalid room reservation settlement reference");
  }
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) {
    throw new ApiError(400, "amountPaise must be a positive integer");
  }
  if (
    typeof idempotencyKey !== "string" ||
    idempotencyKey.trim().length < 8 ||
    idempotencyKey.trim().length > 100
  ) {
    throw new ApiError(400, "A valid idempotencyKey is required");
  }
  const normalizedKey = idempotencyKey.trim();
  const prior = await RoomReservationSettlement.findOne({
    "attempts.idempotencyKey": normalizedKey,
  }).lean();
  if (prior) {
    const attempt = prior.attempts.find((row) => row.idempotencyKey === normalizedKey);
    if (String(prior._id) !== settlementId || attempt.amountPaise !== amountPaise) {
      throw new ApiError(409, "Idempotency key was already used for a different transfer");
    }
    const statusCode = attempt.status === "processing" ? 202 : attempt.status === "failed" ? 502 : 200;
    return res.status(statusCode).json({
      success: attempt.status !== "failed",
      message: attempt.status === "processing"
        ? "This transfer is awaiting provider confirmation"
        : attempt.status === "failed"
          ? attempt.failureReason || "This transfer failed"
          : "This transfer was already processed",
      data: { settlement: prior, attempt },
    });
  }
  if (!getRazorpayGatewayStatus().configured) {
    throw new ApiError(503, "Razorpay transfer credentials are not configured");
  }
  const candidate = await RoomReservationSettlement.findById(settlementId);
  if (!candidate) throw new ApiError(404, "Room reservation settlement not found");
  if (!["pending", "approved", "failed"].includes(candidate.status)) {
    throw new ApiError(409, "Room reservation settlement is not eligible for transfer");
  }
  if (amountPaise > candidate.remainingSettlementPaise) {
    throw new ApiError(400, "Transfer amount exceeds the remaining payable balance");
  }
  const reservation = await RoomReservation.findById(candidate.roomReservationId)
    .select("status")
    .lean();
  if (reservation?.status !== "completed") {
    throw new ApiError(409, "The stay must be completed before settlement");
  }
  const vendor = await Vendor.findById(candidate.vendorId)
    .select("+razorpayLinkedAccountId razorpayLinkedAccountVerified bankDetails.isVerified")
    .lean();
  if (
    !vendor?.razorpayLinkedAccountId ||
    !vendor.razorpayLinkedAccountVerified ||
    !vendor.bankDetails?.isVerified
  ) {
    throw new ApiError(409, "Verified vendor bank and Razorpay linked account are required");
  }

  const attemptId = new mongoose.Types.ObjectId();
  const referenceId = `ROOM-${attemptId.toString()}`;
  const initiatedAt = new Date();
  const claimed = await RoomReservationSettlement.findOneAndUpdate(
    {
      _id: candidate._id,
      status: { $in: ["pending", "approved", "failed"] },
      remainingSettlementPaise: { $gte: amountPaise },
      attempts: { $not: { $elemMatch: { idempotencyKey: normalizedKey } } },
    },
    {
      $set: { status: "processing", failureReason: "", failedAt: null },
      $push: {
        attempts: {
          attemptId,
          idempotencyKey: normalizedKey,
          amountPaise,
          referenceId,
          initiatedBy: req.admin._id,
          initiatedAt,
          status: "processing",
        },
      },
    },
    { returnDocument: "after" },
  );
  if (!claimed) {
    throw new ApiError(409, "Settlement is already processing or its balance changed");
  }
  await createAuditLog({
    actor: auditActor(req.admin),
    action: "payment",
    module: "payment",
    target: { id: claimed._id, type: "room_reservation_settlement" },
    description: `Initiated room reservation transfer ${referenceId}`,
    before: { status: candidate.status },
    after: { status: "processing", amountPaise, referenceId },
    req,
  });

  let transfer;
  try {
    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    transfer = await razorpay.transfers.create({
      account: vendor.razorpayLinkedAccountId,
      amount: amountPaise,
      currency: "INR",
      mode: "NEFT",
      purpose: "payout",
      reference_id: referenceId,
      narration: `Room settlement ${String(candidate.roomReservationId).slice(-12)}`,
      notes: {
        roomReservationId: String(candidate.roomReservationId),
        roomSettlementId: String(candidate._id),
        attemptId: attemptId.toString(),
      },
    });
  } catch (error) {
    console.error("[room-reservation:settlement-transfer] Provider result inconclusive", {
      settlementId: String(candidate._id),
      referenceId,
      errorCode: error?.error?.code || error?.code,
    });
    await RoomReservationSettlement.updateOne(
      { _id: candidate._id, status: "processing", "attempts.attemptId": attemptId },
      {
        $set: {
          failureReason: "Provider response was inconclusive; reconcile before retrying",
          "attempts.$.failureReason": "Provider response was inconclusive",
        },
      },
    );
    throw new ApiError(502, "Transfer response is inconclusive; settlement remains processing");
  }

  await RoomReservationSettlement.updateOne(
    { _id: candidate._id, status: "processing", "attempts.attemptId": attemptId },
    { $set: { "attempts.$.transferId": transfer.id } },
  );
  if (["processed", "failed", "reversed", "partially_reversed"].includes(transfer.status)) {
    await confirmRoomReservationTransferFromProvider(transfer);
  }
  const settlement = await RoomReservationSettlement.findById(candidate._id).lean();
  if (transfer.status === "failed") {
    return res.status(502).json({
      success: false,
      message: settlement?.failureReason || "Room reservation transfer failed",
      data: { settlement, transfer },
    });
  }
  res.status(transfer.status === "processed" ? 200 : 202).json({
    success: true,
    message: transfer.status === "processed"
      ? "Room reservation transfer confirmed by provider"
      : "Transfer initiated; awaiting provider confirmation",
    data: { settlement, transfer },
  });
});
