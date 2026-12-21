import mongoose from "mongoose";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import RoomReservationSettlement from "../models/RoomReservationSettlement.js";

export const confirmRoomReservationTransferFromProvider = async (providerTransfer) => {
  if (
    !providerTransfer?.id ||
    ![
      "processed",
      "failed",
      "reversed",
      "partially_reversed",
    ].includes(providerTransfer.status)
  ) {
    return null;
  }
  const transferMatches = [
    { "attempts.transferId": providerTransfer.id },
    ...(providerTransfer.reference_id
      ? [{ "attempts.referenceId": providerTransfer.reference_id }]
      : []),
  ];
  const candidate = await RoomReservationSettlement.findOne({
    $or: transferMatches,
  });
  if (!candidate) return null;
  const attempt = candidate.attempts.find(
    (item) =>
      item.transferId === providerTransfer.id ||
      item.referenceId === providerTransfer.reference_id,
  );
  if (!attempt) return null;
  const isReversal = ["reversed", "partially_reversed"].includes(
    providerTransfer.status,
  );
  if (
    (isReversal &&
      !["completed", "partially_reversed"].includes(attempt.status)) ||
    (!isReversal && attempt.status !== "processing")
  ) {
    return candidate;
  }

  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      if (providerTransfer.status === "processed") {
        const payablePaise = Math.max(
          candidate.grossAmountPaise -
            candidate.commissionPaise -
            candidate.refundAmountPaise,
          0,
        );
        const settledAmountPaise = candidate.settledAmountPaise + attempt.amountPaise;
        if (settledAmountPaise > payablePaise) {
          throw new Error("Provider transfer exceeds room reservation payable balance");
        }
        const remainingSettlementPaise = payablePaise - settledAmountPaise;
        updated = await RoomReservationSettlement.findOneAndUpdate(
          {
            _id: candidate._id,
            status: "processing",
            "attempts.attemptId": attempt.attemptId,
            "attempts.status": "processing",
          },
          {
            $inc: { settledAmountPaise: attempt.amountPaise },
            $set: {
              remainingSettlementPaise,
              status: remainingSettlementPaise === 0 ? "completed" : "approved",
              failureReason: "",
              failedAt: null,
              completedAt: remainingSettlementPaise === 0 ? new Date() : null,
              "attempts.$.status": "completed",
              "attempts.$.transferId": providerTransfer.id,
              "attempts.$.processedAt": new Date(),
              "attempts.$.failureReason": "",
            },
          },
          { returnDocument: "after", session },
        );
        if (!updated) return;
        await FinancialLedgerEntry.updateOne(
          { idempotencyKey: `room-reservation-settlement:${candidate._id}:${attempt.attemptId}` },
          {
            $setOnInsert: {
              idempotencyKey: `room-reservation-settlement:${candidate._id}:${attempt.attemptId}`,
              entryType: "room_reservation_settlement",
              direction: "debit",
              amountPaise: attempt.amountPaise,
              vendorId: candidate.vendorId,
              roomReservationId: candidate.roomReservationId,
              roomSettlementId: candidate._id,
              providerReference: providerTransfer.id,
              description: "Provider-confirmed room reservation transfer",
            },
          },
          { upsert: true, session },
        );
      } else if (providerTransfer.status === "failed") {
        updated = await RoomReservationSettlement.findOneAndUpdate(
          {
            _id: candidate._id,
            status: "processing",
            "attempts.attemptId": attempt.attemptId,
            "attempts.status": "processing",
          },
          {
            $set: {
              status: "failed",
              failureReason: providerTransfer.failure_reason || "Provider transfer failed",
              failedAt: new Date(),
              "attempts.$.status": "failed",
              "attempts.$.transferId": providerTransfer.id,
              "attempts.$.failureReason": providerTransfer.failure_reason || "Provider transfer failed",
              "attempts.$.processedAt": new Date(),
            },
          },
          { returnDocument: "after", session },
        );
      } else {
        const totalReversedPaise = Number(
          providerTransfer.amount_reversed || attempt.amountPaise,
        );
        const priorReversedPaise = attempt.reversedAmountPaise || 0;
        const reversalPaise = totalReversedPaise - priorReversedPaise;
        if (
          !Number.isSafeInteger(totalReversedPaise) ||
          totalReversedPaise < 1 ||
          totalReversedPaise > attempt.amountPaise
        ) {
          throw new Error("Provider reversal exceeds room reservation settled balance");
        }
        if (reversalPaise <= 0) return;
        if (reversalPaise > candidate.settledAmountPaise) {
          throw new Error("Provider reversal exceeds room reservation settled balance");
        }
        const settledAmountPaise = candidate.settledAmountPaise - reversalPaise;
        const remainingSettlementPaise = Math.max(
          candidate.grossAmountPaise -
            candidate.commissionPaise -
            candidate.refundAmountPaise -
            settledAmountPaise,
          0,
        );
        updated = await RoomReservationSettlement.findOneAndUpdate(
          {
            _id: candidate._id,
            attempts: {
              $elemMatch: {
                attemptId: attempt.attemptId,
                status: { $in: ["completed", "partially_reversed"] },
                $or: [
                  { reversedAmountPaise: priorReversedPaise },
                  { reversedAmountPaise: { $exists: false } },
                ],
              },
            },
            settledAmountPaise: { $gte: reversalPaise },
          },
          {
            $inc: { settledAmountPaise: -reversalPaise },
            $set: {
              remainingSettlementPaise,
              status: remainingSettlementPaise > 0 ? "approved" : "reversed",
              "attempts.$.status":
                totalReversedPaise === attempt.amountPaise
                  ? "reversed"
                  : "partially_reversed",
              "attempts.$.reversedAmountPaise": totalReversedPaise,
              "attempts.$.transferId": providerTransfer.id,
              "attempts.$.processedAt": new Date(),
              completedAt: null,
            },
          },
          { returnDocument: "after", session },
        );
        if (!updated) return;
        await FinancialLedgerEntry.updateOne(
          {
            idempotencyKey: `room-reservation-settlement-reversal:${providerTransfer.id}:${totalReversedPaise}`,
          },
          {
            $setOnInsert: {
              idempotencyKey: `room-reservation-settlement-reversal:${providerTransfer.id}:${totalReversedPaise}`,
              entryType: "room_reservation_settlement_reversal",
              direction: "credit",
              amountPaise: reversalPaise,
              vendorId: candidate.vendorId,
              roomReservationId: candidate.roomReservationId,
              roomSettlementId: candidate._id,
              providerReference: providerTransfer.id,
              description: "Provider-confirmed room reservation transfer reversal",
            },
          },
          { upsert: true, session },
        );
      }
    });
  } finally {
    await session.endSession();
  }
  return updated || RoomReservationSettlement.findById(candidate._id);
};
