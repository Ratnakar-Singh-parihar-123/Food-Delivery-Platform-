import mongoose from "mongoose";
import Razorpay from "razorpay";
import EventBooking from "../models/EventBooking.js";
import EventSettlement from "../models/EventSettlement.js";
import Vendor from "../models/vendor.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  getRazorpayGatewayStatus,
} from "../services/paymentService.js";
import {
  confirmEventTransferFromProvider,
  materializeEventSettlements,
  newEventTransferAttemptId,
  syncEventBookingSettlementStatus,
} from "../services/eventSettlementService.js";

const SETTLEMENT_STATUSES = new Set([
  "pending",
  "approved",
  "processing",
  "completed",
  "failed",
  "cancelled",
]);

const validateDateRange = (startDate, endDate) => {
  const range = {};
  if (startDate) {
    range.$gte = new Date(startDate);
    if (!Number.isFinite(range.$gte.getTime())) {
      throw new ApiError(400, "Invalid startDate");
    }
  }
  if (endDate) {
    range.$lte = new Date(endDate);
    if (!Number.isFinite(range.$lte.getTime())) {
      throw new ApiError(400, "Invalid endDate");
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      range.$lte.setUTCHours(23, 59, 59, 999);
    }
  }
  if (range.$gte && range.$lte && range.$gte > range.$lte) {
    throw new ApiError(400, "startDate must be on or before endDate");
  }
  return range;
};

const settlementPopulate = [
  {
    path: "eventBookingId",
    select: "eventType customEventType dateKey startTime guestCount status packageSnapshot",
  },
  { path: "vendorId", select: "businessName" },
  { path: "customerId", select: "firstName lastName email phone" },
  { path: "approvedBy", select: "firstName lastName email" },
  { path: "attempts.initiatedBy", select: "firstName lastName email" },
];

const auditActor = (admin) => ({
  id: admin._id,
  type: "admin",
  name: `${admin.firstName || ""} ${admin.lastName || ""}`.trim(),
  email: admin.email || "",
});

export const getAdminEventSettlements = asyncHandler(async (req, res) => {
  const { status, paymentStatus, vendorId, startDate, endDate } = req.query;
  if (status && !SETTLEMENT_STATUSES.has(status)) {
    throw new ApiError(400, "Invalid event settlement status");
  }
  if (
    paymentStatus &&
    !["paid", "partially_refunded", "refunded", "failed"].includes(paymentStatus)
  ) {
    throw new ApiError(400, "Invalid event payment status");
  }
  if (vendorId && !mongoose.isValidObjectId(vendorId)) {
    throw new ApiError(400, "Invalid vendorId");
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const filter = {};
  if (status) filter.status = status;
  if (paymentStatus) {
    filter["financialSnapshot.paymentStatus"] = paymentStatus;
  }
  if (vendorId) filter.vendorId = vendorId;
  const dateRange = validateDateRange(startDate, endDate);
  if (Object.keys(dateRange).length) {
    filter["financialSnapshot.capturedAt"] = dateRange;
  }
  await materializeEventSettlements({
    ...(vendorId ? { vendor: vendorId } : {}),
    ...(Object.keys(dateRange).length
      ? { "financialSnapshot.capturedAt": dateRange }
      : {}),
  });

  const [settlements, total] = await Promise.all([
    EventSettlement.find(filter)
      .populate(settlementPopulate)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    EventSettlement.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: {
      settlements,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getVendorEventSettlements = asyncHandler(async (req, res) => {
  const { status, paymentStatus, startDate, endDate } = req.query;
  if (status && !SETTLEMENT_STATUSES.has(status)) {
    throw new ApiError(400, "Invalid event settlement status");
  }
  if (
    paymentStatus &&
    !["paid", "partially_refunded", "refunded", "failed"].includes(paymentStatus)
  ) {
    throw new ApiError(400, "Invalid event payment status");
  }
  const filter = { vendorId: req.vendor._id };
  if (status) filter.status = status;
  if (paymentStatus) {
    filter["financialSnapshot.paymentStatus"] = paymentStatus;
  }
  const dateRange = validateDateRange(startDate, endDate);
  if (Object.keys(dateRange).length) {
    filter["financialSnapshot.capturedAt"] = dateRange;
  }
  await materializeEventSettlements({
    vendor: req.vendor._id,
    ...(Object.keys(dateRange).length
      ? { "financialSnapshot.capturedAt": dateRange }
      : {}),
  });

  const settlements = await EventSettlement.find(filter)
    .populate(settlementPopulate[0])
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  res.json({ success: true, data: { settlements } });
});

export const approveEventSettlement = asyncHandler(async (req, res) => {
  const { settlementId } = req.params;
  if (!mongoose.isValidObjectId(settlementId)) {
    throw new ApiError(400, "Invalid settlementId");
  }
  const candidate = await EventSettlement.findById(settlementId);
  if (!candidate) throw new ApiError(404, "Event settlement not found");
  if (candidate.status === "approved") {
    return res.json({ success: true, data: { settlement: candidate } });
  }
  if (!["pending", "failed"].includes(candidate.status)) {
    throw new ApiError(409, "Event settlement cannot be approved from its current state");
  }
  const booking = await EventBooking.findById(candidate.eventBookingId)
    .select("status payment.status")
    .lean();
  if (booking?.status !== "completed") {
    throw new ApiError(409, "Complete the event before approving its settlement");
  }
  const settlement = await EventSettlement.findOneAndUpdate(
    {
      _id: settlementId,
      status: { $in: ["pending", "failed"] },
      remainingSettlementPaise: { $gt: 0 },
    },
    {
      $set: {
        status: "approved",
        approvedBy: req.admin._id,
        approvedAt: new Date(),
        failureReason: "",
        failedAt: null,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  if (!settlement) {
    throw new ApiError(409, "Settlement balance changed; refresh and try again");
  }
  await syncEventBookingSettlementStatus(settlement.eventBookingId, "approved");
  await createAuditLog({
    actor: auditActor(req.admin),
    action: "approve",
    module: "payment",
    target: { id: settlement._id, type: "event_settlement" },
    description: "Approved event advance settlement after event completion",
    before: { status: candidate.status },
    after: { status: settlement.status, remainingSettlementPaise: settlement.remainingSettlementPaise },
    req,
  });
  res.json({ success: true, data: { settlement } });
});

export const processEventSettlement = asyncHandler(async (req, res) => {
  const { settlementId } = req.params;
  const amountPaise = req.body?.amountPaise;
  const idempotencyKey = req.body?.idempotencyKey;
  if (!mongoose.isValidObjectId(settlementId)) {
    throw new ApiError(400, "Invalid settlementId");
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
  const normalizedIdempotencyKey = idempotencyKey.trim();
  const priorRequest = await EventSettlement.findOne({
    "attempts.idempotencyKey": normalizedIdempotencyKey,
  }).lean();
  if (priorRequest) {
    const priorAttempt = priorRequest.attempts.find(
      (attempt) => attempt.idempotencyKey === normalizedIdempotencyKey,
    );
    if (
      String(priorRequest._id) !== settlementId ||
      priorAttempt.amountPaise !== amountPaise
    ) {
      throw new ApiError(409, "Idempotency key was already used for a different transfer");
    }
    return res
      .status(priorAttempt.status === "processing" ? 202 : priorAttempt.status === "failed" ? 502 : 200)
      .json({
        success: priorAttempt.status !== "failed",
        message:
          priorAttempt.status === "processing"
            ? "This transfer request is already being processed"
            : priorAttempt.status === "failed"
              ? priorAttempt.failureReason || "This transfer request failed"
              : "This transfer request was already processed",
        data: { settlement: priorRequest, attempt: priorAttempt },
      });
  }
  if (!getRazorpayGatewayStatus().configured) {
    throw new ApiError(503, "Razorpay transfer credentials are not configured");
  }
  const candidate = await EventSettlement.findById(settlementId);
  if (!candidate) throw new ApiError(404, "Event settlement not found");
  if (candidate.status !== "approved") {
    const sameRequest = await EventSettlement.findOne({
      _id: settlementId,
      "attempts.idempotencyKey": normalizedIdempotencyKey,
    }).lean();
    const sameAttempt = sameRequest?.attempts.find(
      (attempt) => attempt.idempotencyKey === normalizedIdempotencyKey,
    );
    if (sameAttempt?.amountPaise === amountPaise) {
      return res.status(sameAttempt.status === "processing" ? 202 : 200).json({
        success: true,
        message:
          sameAttempt.status === "processing"
            ? "This transfer request is already being processed"
            : "This transfer request was already processed",
        data: { settlement: sameRequest, attempt: sameAttempt },
      });
    }
    throw new ApiError(409, "Only approved event settlements can be processed");
  }
  if (amountPaise > candidate.remainingSettlementPaise) {
    throw new ApiError(400, "Settlement amount exceeds the remaining payable balance");
  }
  const vendor = await Vendor.findById(candidate.vendorId)
    .select("+razorpayLinkedAccountId razorpayLinkedAccountVerified bankDetails.isVerified")
    .lean();
  if (
    !vendor?.razorpayLinkedAccountId ||
    !vendor.razorpayLinkedAccountVerified ||
    !vendor.bankDetails?.isVerified
  ) {
    throw new ApiError(409, "Vendor bank and Razorpay linked account must be verified");
  }

  const attemptId = newEventTransferAttemptId();
  const referenceId = `EVT-${attemptId.toString()}`;
  const initiatedAt = new Date();
  const claimed = await EventSettlement.findOneAndUpdate(
    {
      _id: settlementId,
      status: "approved",
      remainingSettlementPaise: { $gte: amountPaise },
      attempts: { $not: { $elemMatch: { idempotencyKey: normalizedIdempotencyKey } } },
    },
    {
      $set: { status: "processing", failureReason: "", updatedAt: initiatedAt },
      $push: {
        attempts: {
          attemptId,
          idempotencyKey: normalizedIdempotencyKey,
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
    const alreadyClaimed = await EventSettlement.findOne({
      _id: settlementId,
      "attempts.idempotencyKey": normalizedIdempotencyKey,
    }).lean();
    if (alreadyClaimed) {
      const attempt = alreadyClaimed.attempts.find(
        (item) => item.idempotencyKey === normalizedIdempotencyKey,
      );
      if (attempt?.amountPaise !== amountPaise) {
        throw new ApiError(409, "Idempotency key was already used for a different transfer");
      }
      return res.status(202).json({
        success: true,
        message: "This transfer request is already being processed",
        data: { settlement: alreadyClaimed, attempt },
      });
    }
    throw new ApiError(409, "Settlement is already processing or its balance changed");
  }
  await syncEventBookingSettlementStatus(claimed.eventBookingId, "processing");
  await createAuditLog({
    actor: auditActor(req.admin),
    action: "payment",
    module: "payment",
    target: { id: claimed._id, type: "event_settlement" },
    description: `Initiated event settlement transfer ${referenceId}`,
    before: { status: "approved" },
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
      narration: `Event settlement ${String(claimed.eventBookingId).slice(-12)}`,
      notes: {
        eventBookingId: String(claimed.eventBookingId),
        settlementId: String(claimed._id),
        attemptId: attemptId.toString(),
      },
    });
  } catch (error) {
    console.error("[event-settlement:transfer-initiation] Provider result is inconclusive", {
      settlementId: String(claimed._id),
      referenceId,
      errorCode: error?.error?.code || error?.code,
    });
    await EventSettlement.updateOne(
      { _id: claimed._id, status: "processing", "attempts.attemptId": attemptId },
      {
        $set: {
          failureReason:
            "Provider response was inconclusive; reconcile the transfer before retrying",
          "attempts.$.failureReason": "Provider response was inconclusive",
          updatedAt: new Date(),
        },
      },
    );
    throw new ApiError(
      502,
      "Transfer response is inconclusive; settlement remains processing to prevent duplicate payment",
    );
  }

  const linked = await EventSettlement.updateOne(
    { _id: claimed._id, status: "processing", "attempts.attemptId": attemptId },
    {
      $set: {
        "attempts.$.transferId": transfer.id,
        updatedAt: new Date(),
      },
    },
  );
  if (linked.modifiedCount !== 1) {
    const reconciled = await EventSettlement.findOne({
      _id: claimed._id,
      "attempts.attemptId": attemptId,
      "attempts.transferId": transfer.id,
    }).lean();
    if (!reconciled) {
      throw new ApiError(409, "Transfer was created but could not be linked to its settlement record");
    }
  }
  if (transfer.status === "processed" || transfer.status === "failed") {
    await confirmEventTransferFromProvider(transfer);
  }
  const settlement = await EventSettlement.findById(claimed._id).lean();
  if (transfer.status === "failed") {
    return res.status(502).json({
      success: false,
      message: settlement?.failureReason || "Event settlement transfer failed",
      data: { settlement, transfer },
    });
  }
  res.status(transfer.status === "processed" ? 200 : 202).json({
    success: true,
    message:
      transfer.status === "processed"
        ? "Event settlement transfer confirmed"
        : "Transfer initiated; awaiting provider confirmation",
    data: { settlement, transfer },
  });
});

export const cancelEventSettlement = asyncHandler(async (req, res) => {
  const { settlementId } = req.params;
  if (!mongoose.isValidObjectId(settlementId)) {
    throw new ApiError(400, "Invalid settlementId");
  }
  const existing = await EventSettlement.findById(settlementId);
  if (!existing) throw new ApiError(404, "Event settlement not found");
  if (existing.status === "cancelled") {
    return res.json({ success: true, data: { settlement: existing } });
  }
  const settlement = await EventSettlement.findOneAndUpdate(
    {
      _id: settlementId,
      status: { $in: ["pending", "approved"] },
      settledAmountPaise: 0,
    },
    {
      $set: {
        status: "cancelled",
        cancelledBy: req.admin._id,
        cancelledAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  if (!settlement) {
    throw new ApiError(409, "Only unpaid pending or approved settlements can be cancelled");
  }
  await syncEventBookingSettlementStatus(settlement.eventBookingId, "cancelled");
  await createAuditLog({
    actor: auditActor(req.admin),
    action: "update",
    module: "payment",
    target: { id: settlement._id, type: "event_settlement" },
    description: "Cancelled event settlement before any transfer was completed",
    after: { status: settlement.status },
    req,
  });
  res.json({ success: true, data: { settlement } });
});
