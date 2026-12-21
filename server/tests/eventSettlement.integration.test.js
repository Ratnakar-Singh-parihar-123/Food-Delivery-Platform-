import assert from "node:assert/strict";
import mongoose from "mongoose";
import EventBooking from "../models/EventBooking.js";
import EventSettlement from "../models/EventSettlement.js";
import {
  confirmEventTransferFromProvider,
  ensureEventSettlement,
} from "../services/eventSettlementService.js";

const uri = process.env.MONGODB_REPLICA_URI;
if (!uri) {
  throw new Error(
    "Set MONGODB_REPLICA_URI to an isolated local MongoDB replica-set test database",
  );
}
const databaseName = new URL(uri).pathname.slice(1).split("/")[0];
if (!databaseName.startsWith("foodmitra_test")) {
  throw new Error("Integration tests require a database name beginning with foodmitra_test");
}

const createBooking = async ({ paymentStatus = "paid", refundAmountPaise = 0 } = {}) => {
  const bookingId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();
  const amountPaise = 10000;
  const booking = await EventBooking.create({
    _id: bookingId,
    vendor: vendorId,
    customer: customerId,
    eventType: "birthday_party",
    dateKey: "2026-10-10",
    startTime: "18:00",
    durationMinutes: 120,
    guestCount: 20,
    packageSnapshot: { name: "Integration package" },
    status: paymentStatus === "refunded" ? "expired" : "completed",
    payment: {
      status: paymentStatus,
      amountPaise,
      razorpayPaymentId: `pay_${bookingId}`,
      paidAt: new Date("2026-10-01T12:00:00.000Z"),
    },
    financialSnapshot: {
      grossAmountPaise: amountPaise,
      commissionType: "percentage",
      commissionRateBps: 1250,
      commissionPaise: paymentStatus === "paid" ? 1250 : 0,
      vendorPayablePaise: paymentStatus === "paid" ? 8750 : 0,
      refundAmountPaise,
      paymentStatus,
      settlementStatus: "pending",
      capturedAt: new Date("2026-10-01T12:00:00.000Z"),
    },
  });
  return booking;
};

const claimTransfer = async (settlementId, amountPaise, attemptId) => {
  const referenceId = `EVT-${attemptId}`;
  const idempotencyKey = `integration-${attemptId}`;
  const claimed = await EventSettlement.findOneAndUpdate(
    {
      _id: settlementId,
      status: "approved",
      remainingSettlementPaise: { $gte: amountPaise },
    },
    {
      $set: { status: "processing" },
      $push: {
        attempts: {
          attemptId,
          idempotencyKey,
          amountPaise,
          referenceId,
          initiatedBy: new mongoose.Types.ObjectId(),
          initiatedAt: new Date(),
          status: "processing",
        },
      },
    },
    { returnDocument: "after" },
  );
  return { claimed, referenceId };
};

try {
  await mongoose.connect(uri);
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName, "MongoDB must be running as a replica set");
  await mongoose.connection.dropDatabase();
  await Promise.all([EventBooking.syncIndexes(), EventSettlement.syncIndexes()]);

  const booking = await createBooking();
  const [settlement, retriedSettlement] = await Promise.all([
    ensureEventSettlement(booking),
    ensureEventSettlement(booking),
  ]);
  assert.equal(String(settlement._id), String(retriedSettlement._id));
  assert.equal(
    await EventSettlement.countDocuments({ eventBookingId: booking._id }),
    1,
  );

  await EventSettlement.updateOne(
    { _id: settlement._id, status: "pending" },
    { $set: { status: "approved" } },
  );
  const firstAttemptId = new mongoose.Types.ObjectId();
  const firstClaim = await claimTransfer(
    settlement._id,
    3000,
    firstAttemptId,
  );
  assert.ok(firstClaim.claimed);
  await EventSettlement.updateOne(
    { _id: settlement._id, "attempts.attemptId": firstAttemptId },
    { $set: { "attempts.$.transferId": "tr_event_partial_1" } },
  );
  await confirmEventTransferFromProvider({
    id: "tr_event_partial_1",
    status: "processed",
    reference_id: firstClaim.referenceId,
  });
  await confirmEventTransferFromProvider({
    id: "tr_event_partial_1",
    status: "processed",
    reference_id: firstClaim.referenceId,
  });
  let saved = await EventSettlement.findById(settlement._id).lean();
  assert.equal(saved.settledAmountPaise, 3000, "duplicate callbacks do not double-settle");
  assert.equal(saved.remainingSettlementPaise, 5750);
  assert.equal(saved.status, "approved");

  const concurrentClaims = await Promise.all([
    claimTransfer(
      settlement._id,
      3000,
      new mongoose.Types.ObjectId(),
    ),
    claimTransfer(
      settlement._id,
      3000,
      new mongoose.Types.ObjectId(),
    ),
  ]);
  assert.equal(
    concurrentClaims.filter((result) => result.claimed).length,
    1,
    "only one concurrent partial transfer may claim an approved settlement",
  );
  const secondClaim = concurrentClaims.find((result) => result.claimed);
  const secondAttempt = secondClaim.claimed.attempts.at(-1);
  await EventSettlement.updateOne(
    { _id: settlement._id, "attempts.attemptId": secondAttempt.attemptId },
    { $set: { "attempts.$.transferId": "tr_event_partial_2" } },
  );
  await confirmEventTransferFromProvider({
    id: "tr_event_partial_2",
    status: "processed",
    reference_id: secondClaim.referenceId,
  });
  saved = await EventSettlement.findById(settlement._id).lean();
  assert.equal(saved.settledAmountPaise, 6000);
  assert.equal(saved.remainingSettlementPaise, 2750);
  assert.equal(saved.status, "approved");

  const finalClaim = await claimTransfer(
    settlement._id,
    saved.remainingSettlementPaise,
    new mongoose.Types.ObjectId(),
  );
  assert.ok(finalClaim.claimed);
  const finalAttempt = finalClaim.claimed.attempts.at(-1);
  await EventSettlement.updateOne(
    { _id: settlement._id, "attempts.attemptId": finalAttempt.attemptId },
    { $set: { "attempts.$.transferId": "tr_event_final" } },
  );
  await confirmEventTransferFromProvider({
    id: "tr_event_final",
    status: "processed",
    reference_id: finalClaim.referenceId,
  });
  saved = await EventSettlement.findById(settlement._id).lean();
  assert.equal(saved.settledAmountPaise, 8750);
  assert.equal(saved.remainingSettlementPaise, 0);
  assert.equal(saved.status, "completed");
  assert.equal(
    await EventSettlement.findOneAndUpdate(
      {
        _id: settlement._id,
        status: "approved",
        remainingSettlementPaise: { $gte: 1 },
      },
      { $set: { status: "processing" } },
      { returnDocument: "after" },
    ),
    null,
    "completed settlements cannot be over-settled",
  );

  const refundedBooking = await createBooking({
    paymentStatus: "refunded",
    refundAmountPaise: 10000,
  });
  const refundedSettlement = await ensureEventSettlement(refundedBooking);
  assert.equal(refundedSettlement.refundAmountPaise, 10000);
  assert.equal(refundedSettlement.remainingSettlementPaise, 0);
  assert.equal(refundedSettlement.status, "cancelled");

  const rollbackBookingId = new mongoose.Types.ObjectId();
  const session = await mongoose.startSession();
  await assert.rejects(
    session.withTransaction(async () => {
      const [rollbackBooking] = await EventBooking.create(
        [
          {
            _id: rollbackBookingId,
            vendor: new mongoose.Types.ObjectId(),
            customer: new mongoose.Types.ObjectId(),
            eventType: "birthday_party",
            dateKey: "2026-10-11",
            startTime: "18:00",
            durationMinutes: 60,
            guestCount: 10,
            packageSnapshot: { name: "Rollback package" },
            payment: {
              status: "paid",
              amountPaise: 10000,
              razorpayPaymentId: `pay_${rollbackBookingId}`,
            },
            financialSnapshot: {
              grossAmountPaise: 10000,
              commissionPaise: 1000,
              vendorPayablePaise: 9000,
              paymentStatus: "paid",
            },
          },
        ],
        { session },
      );
      await ensureEventSettlement(rollbackBooking, { session });
      throw new Error("rollback-check");
    }),
    /rollback-check/,
  );
  await session.endSession();
  assert.equal(await EventBooking.exists({ _id: rollbackBookingId }), null);
  assert.equal(
    await EventSettlement.exists({ eventBookingId: rollbackBookingId }),
    null,
    "event advance and settlement seed roll back atomically",
  );

  console.log("MongoDB replica-set event settlement integration checks passed");
} finally {
  await mongoose.disconnect();
}
