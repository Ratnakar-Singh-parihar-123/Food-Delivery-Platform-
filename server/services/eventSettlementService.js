import mongoose from "mongoose";
import EventSettlement from "../models/EventSettlement.js";
import EventBooking from "../models/EventBooking.js";
import { createAuditLog } from "./auditLogService.js";

export const calculateEventSettlementAmounts = ({
  vendorPayablePaise,
  refundAmountPaise = 0,
  settledAmountPaise = 0,
}) => {
  for (const [label, value] of Object.entries({
    vendorPayablePaise,
    refundAmountPaise,
    settledAmountPaise,
  })) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${label} must be a non-negative paise integer`);
    }
  }
  const vendorRefundAmountPaise = Math.min(
    vendorPayablePaise,
    refundAmountPaise,
  );
  const payableAfterRefundPaise = Math.max(
    vendorPayablePaise - vendorRefundAmountPaise,
    0,
  );
  if (settledAmountPaise > payableAfterRefundPaise) {
    throw new Error("Settled amount cannot exceed the payable balance");
  }
  return {
    vendorRefundAmountPaise,
    settledAmountPaise,
    remainingSettlementPaise: payableAfterRefundPaise - settledAmountPaise,
  };
};

export const buildEventSettlementSeed = (booking) => {
  if (!["paid", "refunded"].includes(booking?.payment?.status)) {
    throw new Error("Only verified event advances can be settled");
  }
  const snapshot = booking.financialSnapshot || {};
  const isRefunded = booking.payment.status === "refunded";
  const grossAmountPaise = Number(
    snapshot.grossAmountPaise || booking.payment.amountPaise || 0,
  );
  const commissionPaise = Number(snapshot.commissionPaise || 0);
  const vendorPayablePaise = Number(snapshot.vendorPayablePaise || 0);
  const commissionFixedPaise = Number(snapshot.commissionFixedPaise || 0);
  const commissionRateBps = Number(snapshot.commissionRateBps || 0);
  const taxPaise = Number(snapshot.taxPaise || 0);
  const additionalChargesPaise = Number(snapshot.additionalChargesPaise || 0);
  const refundAmountPaise = Number(
    snapshot.refundAmountPaise ||
      (isRefunded ? booking.payment.amountPaise : 0),
  );
  if (
    !Number.isSafeInteger(grossAmountPaise) ||
    !Number.isSafeInteger(commissionPaise) ||
    !Number.isSafeInteger(vendorPayablePaise) ||
    !Number.isSafeInteger(commissionFixedPaise) ||
    !Number.isSafeInteger(commissionRateBps) ||
    !Number.isSafeInteger(taxPaise) ||
    !Number.isSafeInteger(additionalChargesPaise) ||
    !Number.isSafeInteger(refundAmountPaise) ||
    grossAmountPaise < 0 ||
    commissionPaise < 0 ||
    vendorPayablePaise < 0 ||
    commissionFixedPaise < 0 ||
    commissionRateBps < 0 ||
    commissionRateBps > 10000 ||
    taxPaise < 0 ||
    additionalChargesPaise < 0 ||
    refundAmountPaise < 0 ||
    refundAmountPaise > grossAmountPaise ||
    !["percentage", "fixed"].includes(snapshot.commissionType || "percentage") ||
    commissionPaise + vendorPayablePaise > grossAmountPaise
  ) {
    throw new Error("Event financial snapshot is invalid");
  }
  const amounts = calculateEventSettlementAmounts({
    vendorPayablePaise,
    refundAmountPaise,
  });
  return {
    eventBookingId: booking._id,
    vendorId: booking.vendor,
    customerId: booking.customer,
    razorpayPaymentId: booking.payment.razorpayPaymentId,
    grossAmountPaise,
    commissionType: snapshot.commissionType || "percentage",
    commissionRateBps,
    commissionFixedPaise,
    commissionPaise,
    taxPaise,
    additionalChargesPaise,
    vendorPayablePaise,
    refundAmountPaise,
    vendorRefundAmountPaise: amounts.vendorRefundAmountPaise,
    settledAmountPaise: 0,
    remainingSettlementPaise: amounts.remainingSettlementPaise,
    financialSnapshot: {
      ...snapshot,
      grossAmountPaise,
      refundAmountPaise,
      paymentId: booking.payment.razorpayPaymentId,
      capturedAt: booking.payment.paidAt || snapshot.capturedAt,
    },
    status: amounts.remainingSettlementPaise > 0 ? "pending" : "cancelled",
  };
};

export const ensureEventSettlement = async (booking, { session } = {}) => {
  const seed = buildEventSettlementSeed(booking);
  try {
    const query = EventSettlement.findOneAndUpdate(
      { eventBookingId: booking._id },
      { $setOnInsert: seed },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
    if (session) query.session(session);
    return await query;
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existingQuery = EventSettlement.findOne({
      eventBookingId: booking._id,
    });
    if (session) existingQuery.session(session);
    const existing = await existingQuery;
    if (!existing) throw error;
    return existing;
  }
};

export const materializeEventSettlements = async (filter = {}) => {
  const bookings = await EventBooking.aggregate([
    {
      $match: {
        ...filter,
        "payment.status": { $in: ["paid", "refunded"] },
      },
    },
    {
      $lookup: {
        from: EventSettlement.collection.name,
        localField: "_id",
        foreignField: "eventBookingId",
        as: "settlement",
      },
    },
    { $match: { "settlement.0": { $exists: false } } },
    { $sort: { "financialSnapshot.capturedAt": -1 } },
    { $limit: 500 },
    { $project: { settlement: 0 } },
  ]);
  return Promise.all(bookings.map((booking) => ensureEventSettlement(booking)));
};

export const confirmEventTransferFromProvider = async (providerTransfer) => {
  if (
    !providerTransfer?.id ||
    !["processed", "failed"].includes(providerTransfer.status)
  ) {
    return null;
  }
  const transferMatch = [
    { "attempts.transferId": providerTransfer.id },
    ...(providerTransfer.reference_id
      ? [{ "attempts.referenceId": providerTransfer.reference_id }]
      : []),
  ];
  const candidate = await EventSettlement.findOne({
    $or: transferMatch,
  }).lean();
  if (!candidate) return null;
  const attempt = candidate.attempts.find(
    (item) =>
      item.transferId === providerTransfer.id ||
      item.referenceId === providerTransfer.reference_id,
  );
  if (!attempt) return null;
  if (attempt.status !== "processing") return candidate;

  const processedAt = new Date();
  let nextSettlementStatus;
  let update;
  if (providerTransfer.status === "processed") {
    const payablePaise = Math.max(
      candidate.vendorPayablePaise - candidate.vendorRefundAmountPaise,
      0,
    );
    const settledAmountPaise =
      candidate.settledAmountPaise + attempt.amountPaise;
    if (settledAmountPaise > payablePaise) {
      console.error("[event-settlement] Transfer exceeds payable balance", {
        settlementId: String(candidate._id),
        transferId: providerTransfer.id,
      });
      return null;
    }
    const remainingSettlementPaise = payablePaise - settledAmountPaise;
    nextSettlementStatus =
      remainingSettlementPaise === 0 ? "completed" : "approved";
    update = {
      $inc: { settledAmountPaise: attempt.amountPaise },
      $set: {
        remainingSettlementPaise,
        status: nextSettlementStatus,
        failureReason: "",
        completedAt:
          nextSettlementStatus === "completed" ? processedAt : null,
        failedAt: null,
        updatedAt: processedAt,
        "attempts.$.status": "completed",
        "attempts.$.transferId": providerTransfer.id,
        "attempts.$.processedAt": processedAt,
        "attempts.$.failureReason": "",
      },
    };
  } else {
    nextSettlementStatus = "failed";
    const failureReason =
      providerTransfer.failure_reason ||
      providerTransfer.status_details?.description ||
      "Event settlement transfer failed at the payment provider";
    update = {
      $set: {
        status: nextSettlementStatus,
        failureReason,
        failedAt: processedAt,
        updatedAt: processedAt,
        "attempts.$.status": "failed",
        "attempts.$.transferId": providerTransfer.id,
        "attempts.$.processedAt": processedAt,
        "attempts.$.failureReason": failureReason,
      },
    };
  }

  const result = await EventSettlement.updateOne(
    {
      _id: candidate._id,
      status: "processing",
      settledAmountPaise: candidate.settledAmountPaise,
      attempts: {
        $elemMatch: {
          $or: [
            { transferId: providerTransfer.id },
            { referenceId: attempt.referenceId },
          ],
          status: "processing",
          amountPaise: attempt.amountPaise,
        },
      },
    },
    update,
  );
  const settlement = await EventSettlement.findById(candidate._id).lean();
  if (result.modifiedCount !== 1) {
    const savedAttempt = settlement?.attempts.find(
      (item) =>
        item.transferId === providerTransfer.id ||
        item.referenceId === providerTransfer.reference_id,
    );
    return savedAttempt?.status ===
      (providerTransfer.status === "processed" ? "completed" : "failed")
      ? settlement
      : null;
  }
  await syncEventBookingSettlementStatus(
    candidate.eventBookingId,
    nextSettlementStatus,
  );
  await createAuditLog({
    actor: {
      id: candidate.vendorId,
      type: "system",
      name: "Razorpay webhook",
      email: "",
    },
    action: "payment",
    module: "payment",
    target: { id: candidate._id, type: "event_settlement" },
    description:
      providerTransfer.status === "processed"
        ? "Event settlement transfer confirmed by Razorpay"
        : "Event settlement transfer failed at Razorpay",
    before: { status: "processing" },
    after: { status: nextSettlementStatus, transferId: providerTransfer.id },
    metadata: { providerTransferId: providerTransfer.id },
  });
  return settlement;
};

export const syncEventBookingSettlementStatus = async (
  eventBookingId,
  status,
  { session } = {},
) => {
  const query = EventBooking.updateOne(
    { _id: eventBookingId },
    { $set: { "financialSnapshot.settlementStatus": status } },
  );
  if (session) query.session(session);
  return query;
};

export const newEventTransferAttemptId = () => new mongoose.Types.ObjectId();
