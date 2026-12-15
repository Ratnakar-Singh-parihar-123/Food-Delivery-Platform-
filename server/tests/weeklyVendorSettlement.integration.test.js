import assert from "node:assert/strict";
import mongoose from "mongoose";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import FinancialLedger from "../models/FinancialLedger.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import Order from "../models/order.js";
import Vendor from "../models/vendor.js";
import VendorCodLedger from "../models/VendorCodLedger.js";
import VendorSettlement from "../models/VendorSettlement.js";
import WeeklyVendorSettlement from "../models/WeeklyVendorSettlement.js";
import {
  DEFAULT_FINANCIAL_SETTINGS,
} from "../services/financialConfigurationService.js";
import { getEffectiveSettlementPreference } from "../services/vendorOperationsService.js";
import {
  applyRazorpayXPayoutUpdate,
  generateDueWeeklyVendorSettlements,
  initiateWeeklyVendorSettlement,
} from "../services/weeklyVendorSettlementService.js";
import { getWeeklySettlementWindow } from "../services/weeklySettlementSchedule.js";
import { RazorpayXPayoutError } from "../services/razorpayXPayoutService.js";

const uri = process.env.MONGODB_REPLICA_URI;
if (!uri) {
  throw new Error(
    "Set MONGODB_REPLICA_URI to an isolated local MongoDB replica-set test database",
  );
}
const databaseName = new URL(uri).pathname.slice(1).split("/")[0];
if (!databaseName.startsWith("foodmitra_test")) {
  throw new Error("Weekly settlement integration tests require an isolated foodmitra_test database");
}

const vendorId = () => new mongoose.Types.ObjectId();

const createFinancialConfig = async () => {
  const settings = {
    ...DEFAULT_FINANCIAL_SETTINGS,
    weeklySettlementEnabled: true,
    perOrderSettlementEnabled: true,
    defaultSettlementFrequency: "weekly",
    weeklySettlementDay: 1,
    settlementCutoffHour: 18,
    settlementCutoffMinute: 30,
    settlementTimezone: "Asia/Kolkata",
    minimumVendorPayoutPaise: 1000,
  };
  await FinancialConfiguration.create({
    settings,
    effectiveAt: new Date("2026-01-01T00:00:00.000Z"),
    reason: "Weekly settlement integration test configuration",
    createdBy: vendorId(),
  });
  return settings;
};

const insertOrder = async ({ vendor, method = "card", status = "delivered" }) => {
  const orderId = new mongoose.Types.ObjectId();
  await Order.collection.insertOne({
    _id: orderId,
    orderNumber: `TEST-${orderId.toString().slice(-8)}`,
    vendor,
    customer: vendorId(),
    vendorType: "vendor",
    status,
    payment: { method, status: "paid" },
  });
  return orderId;
};

const createSettlement = async ({
  vendor,
  order,
  payablePaise,
  grossPaise,
  commissionPaise,
  eligibleAt,
  settlementFrequency = "weekly",
}) => {
  const settlementId = new mongoose.Types.ObjectId();
  const paymentId = new mongoose.Types.ObjectId();
  const settlement = await VendorSettlement.create({
    _id: settlementId,
    vendorId: vendor,
    vendorType: "vendor",
    orderId: order,
    paymentId,
    settlementFrequency,
    preferenceEffectiveAt: new Date("2026-03-01T00:00:00.000Z"),
    eligibleAt,
    grossAmount: grossPaise / 100,
    grossAmountPaise: grossPaise,
    commission: commissionPaise / 100,
    commissionPaise,
    netPayable: payablePaise / 100,
    netPayablePaise: payablePaise,
    status: "eligible",
  });
  return { settlement, paymentId };
};

const createPayableLedger = async ({
  vendor,
  order,
  paymentId,
  payablePaise,
  refundPaise = 0,
  adjustments = [],
}) => {
  const entries = [
    {
      idempotencyKey: `test:${order}:vendor-payable`,
      entryType: "vendor_payable",
      direction: "credit",
      amountPaise: payablePaise,
    },
    ...(refundPaise
      ? [{
          idempotencyKey: `test:${order}:refund-deduction`,
          entryType: "vendor_refund_deduction",
          direction: "credit",
          amountPaise: refundPaise,
        }]
      : []),
    ...adjustments.map((entry, index) => ({
      idempotencyKey: `test:${order}:adjustment:${index}`,
      entryType: "adjustment",
      ...entry,
    })),
  ];
  await FinancialLedgerEntry.insertMany(
    entries.map((entry) => ({
      ...entry,
      currency: "INR",
      orderId: order,
      paymentId,
      vendorId: vendor,
      vendorType: "vendor",
    })),
  );
};

const insertVendorForPayout = async (id, verified = true) => {
  await Vendor.collection.insertOne({
    _id: id,
    businessName: "Integration vendor",
    ownerFirstName: "Test",
    email: `vendor-${id}@example.test`,
    phone: "9000000000",
    bankDetails: {
      accountHolderName: "Test Vendor",
      accountNumber: "123456789012",
      ifscCode: "HDFC0001234",
      isVerified: verified,
      verificationStatus: verified ? "verified" : "pending",
    },
  });
};

try {
  await mongoose.connect(uri);
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName, "MongoDB must be running as a replica set");
  await mongoose.connection.dropDatabase();
  await Promise.all([
    FinancialConfiguration.syncIndexes(),
    FinancialLedger.syncIndexes(),
    FinancialLedgerEntry.syncIndexes(),
    Order.syncIndexes(),
    Vendor.syncIndexes(),
    VendorCodLedger.syncIndexes(),
    VendorSettlement.syncIndexes(),
    WeeklyVendorSettlement.syncIndexes(),
  ]);

  const now = new Date("2026-03-16T13:00:01.000Z");
  const settings = await createFinancialConfig();
  const window = getWeeklySettlementWindow(now, settings);

  const switchingVendorId = vendorId();
  await Vendor.collection.insertOne({
    _id: switchingVendorId,
    businessName: "Preference switch vendor",
    settlementPreference: "per_order",
    settlementPreferenceEffectiveAt: new Date("2026-03-01T00:00:00.000Z"),
  });
  const previousPreference = await getEffectiveSettlementPreference(
    await Vendor.findById(switchingVendorId),
  );
  const previousOrder = await insertOrder({ vendor: switchingVendorId });
  const { settlement: previousModeSettlement } = await createSettlement({
    vendor: switchingVendorId,
    order: previousOrder,
    payablePaise: 1000,
    grossPaise: 1200,
    commissionPaise: 200,
    eligibleAt: new Date("2027-01-01T00:00:00.000Z"),
    settlementFrequency: previousPreference.frequency,
  });
  const preferenceChangedAt = new Date("2026-03-16T13:00:01.000Z");
  await Vendor.updateOne(
    { _id: switchingVendorId },
    {
      $set: {
        settlementPreference: "weekly",
        settlementPreferenceEffectiveAt: preferenceChangedAt,
      },
    },
  );
  const updatedPreference = await getEffectiveSettlementPreference(
    await Vendor.findById(switchingVendorId),
  );
  const futureOrder = await insertOrder({ vendor: switchingVendorId });
  const { settlement: futureModeSettlement } = await createSettlement({
    vendor: switchingVendorId,
    order: futureOrder,
    payablePaise: 1000,
    grossPaise: 1200,
    commissionPaise: 200,
    eligibleAt: new Date("2027-01-01T00:00:00.000Z"),
    settlementFrequency: updatedPreference.frequency,
  });
  assert.equal(previousModeSettlement.settlementFrequency, "per_order");
  assert.equal(futureModeSettlement.settlementFrequency, "weekly");
  assert.equal(
    (await VendorSettlement.findById(previousModeSettlement._id)).settlementFrequency,
    "per_order",
    "preference changes persist without rewriting existing settlement snapshots",
  );
  assert.equal(updatedPreference.effectiveAt.toISOString(), preferenceChangedAt.toISOString());

  const firstVendor = vendorId();
  await insertVendorForPayout(firstVendor);

  const orderOne = await insertOrder({ vendor: firstVendor });
  const { settlement: settlementOne, paymentId: paymentOne } =
    await createSettlement({
      vendor: firstVendor,
      order: orderOne,
      payablePaise: 9300,
      grossPaise: 12000,
      commissionPaise: 1800,
      eligibleAt: new Date(window.periodEnd.getTime() - 60_000),
    });
  await createPayableLedger({
    vendor: firstVendor,
    order: orderOne,
    paymentId: paymentOne,
    payablePaise: 10000,
    refundPaise: 1000,
    adjustments: [
      { direction: "credit", amountPaise: 500 },
      { direction: "debit", amountPaise: 200 },
    ],
  });

  const orderTwo = await insertOrder({ vendor: firstVendor });
  const { settlement: settlementTwo, paymentId: paymentTwo } =
    await createSettlement({
      vendor: firstVendor,
      order: orderTwo,
      payablePaise: 5000,
      grossPaise: 6000,
      commissionPaise: 1000,
      eligibleAt: new Date(window.periodEnd.getTime() - 30_000),
    });
  await createPayableLedger({
    vendor: firstVendor,
    order: orderTwo,
    paymentId: paymentTwo,
    payablePaise: 5000,
  });

  const cancelledOrder = await insertOrder({
    vendor: firstVendor,
    status: "cancelled",
  });
  const { settlement: cancelledSettlement, paymentId: cancelledPayment } =
    await createSettlement({
      vendor: firstVendor,
      order: cancelledOrder,
      payablePaise: 2000,
      grossPaise: 2500,
      commissionPaise: 500,
      eligibleAt: new Date(window.periodEnd.getTime() - 10_000),
    });
  await createPayableLedger({
    vendor: firstVendor,
    order: cancelledOrder,
    paymentId: cancelledPayment,
    payablePaise: 2000,
  });

  const codOrder = await insertOrder({ vendor: firstVendor, method: "cash" });
  const { settlement: codSettlement, paymentId: codPayment } =
    await createSettlement({
      vendor: firstVendor,
      order: codOrder,
      payablePaise: 4000,
      grossPaise: 5000,
      commissionPaise: 1000,
      eligibleAt: new Date(window.periodEnd.getTime() - 5_000),
    });
  await createPayableLedger({
    vendor: firstVendor,
    order: codOrder,
    paymentId: codPayment,
    payablePaise: 4000,
  });
  await VendorCodLedger.create({
    orderId: codOrder,
    vendorId: firstVendor,
    vendorType: "vendor",
    riderId: vendorId(),
    collectedAmountPaise: 5000,
    outstandingAmountPaise: 5000,
    vendorPayablePaise: 4000,
    collectedAt: new Date(),
    status: "collected",
  });

  const generation = await generateDueWeeklyVendorSettlements(now);
  assert.equal(generation.created, 1);
  const firstBatch = generation.batches.find(
    (batch) => String(batch.vendorId) === String(firstVendor),
  );
  assert.ok(firstBatch);
  assert.equal(firstBatch.orderBreakdown.length, 2);
  assert.equal(firstBatch.grossAmountPaise, 18000);
  assert.equal(firstBatch.commissionPaise, 2800);
  assert.equal(firstBatch.refundAdjustmentPaise, 1000);
  assert.equal(firstBatch.otherAdjustmentPaise, 300);
  assert.equal(firstBatch.netPayablePaise, 14300);
  assert.equal(firstBatch.status, "eligible");
  assert.equal((await VendorSettlement.findById(settlementOne._id)).status, "batched");
  assert.equal((await VendorSettlement.findById(settlementTwo._id)).status, "batched");
  assert.equal((await VendorSettlement.findById(cancelledSettlement._id)).status, "eligible");
  assert.equal((await VendorSettlement.findById(codSettlement._id)).status, "eligible");

  const duplicateGeneration = await Promise.all([
    generateDueWeeklyVendorSettlements(now),
    generateDueWeeklyVendorSettlements(now),
  ]);
  assert.equal(
    await WeeklyVendorSettlement.countDocuments({
      vendorId: firstVendor,
      periodKey: firstBatch.periodKey,
    }),
    1,
    "weekly vendor period uniqueness prevents duplicate batches",
  );
  assert.ok(duplicateGeneration.every((result) => result.created === 0));

  let payoutCalls = 0;
  const payoutProvider = async ({ amountPaise, referenceId }) => {
    payoutCalls += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return {
      id: "pout_weekly_integration_1",
      amountPaise,
      currency: "INR",
      status: "processed",
      mode: "NEFT",
      utr: "UTRTEST123",
      referenceId,
    };
  };
  const concurrentProcess = await Promise.allSettled([
    initiateWeeklyVendorSettlement({
      settlementId: firstBatch._id,
      processedBy: vendorId(),
      provider: payoutProvider,
      providerConfigured: true,
    }),
    initiateWeeklyVendorSettlement({
      settlementId: firstBatch._id,
      processedBy: vendorId(),
      provider: payoutProvider,
      providerConfigured: true,
    }),
  ]);
  assert.equal(payoutCalls, 1, "concurrent requests initiate only one provider payout");
  assert.equal(concurrentProcess.filter((result) => result.status === "fulfilled").length, 1);
  let paidBatch = await WeeklyVendorSettlement.findById(firstBatch._id).lean();
  assert.equal(paidBatch.status, "paid");
  assert.equal(paidBatch.providerUtr, "UTRTEST123");
  assert.equal((await VendorSettlement.findById(settlementOne._id)).status, "paid");
  assert.equal(
    await FinancialLedgerEntry.countDocuments({
      entryType: "vendor_settlement",
      settlementId: settlementOne._id,
    }),
    1,
  );
  await applyRazorpayXPayoutUpdate({
    id: paidBatch.providerPayoutId,
    reference_id: paidBatch.providerReference,
    amount: paidBatch.netPayablePaise,
    currency: "INR",
    status: "processed",
    mode: "NEFT",
    utr: "UTRTEST123",
  });
  assert.equal(
    await FinancialLedgerEntry.countDocuments({
      entryType: "vendor_settlement",
      settlementId: settlementOne._id,
    }),
    1,
    "duplicate provider callbacks do not double-post settlement ledger entries",
  );

  await VendorCodLedger.updateOne(
    { orderId: codOrder },
    {
      $set: {
        status: "admin_received",
        outstandingAmountPaise: 0,
        adminReceivedAmountPaise: 5000,
      },
    },
  );
  const followingWindowNow = new Date(window.periodEnd.getTime() + 7 * 86_400_000 + 1_000);
  const nextGeneration = await generateDueWeeklyVendorSettlements(followingWindowNow);
  const codBatch = nextGeneration.batches.find((batch) =>
    batch.orderBreakdown.some((row) => String(row.orderId) === String(codOrder)),
  );
  assert.ok(codBatch, "reconciled COD enters the next available weekly batch");
  assert.equal(codBatch.orderBreakdown.length, 1);

  const retryVendor = vendorId();
  await insertVendorForPayout(retryVendor);
  const retryOrder = await insertOrder({ vendor: retryVendor });
  const { settlement: retrySource, paymentId: retryPayment } =
    await createSettlement({
      vendor: retryVendor,
      order: retryOrder,
      payablePaise: 8000,
      grossPaise: 10000,
      commissionPaise: 2000,
      eligibleAt: new Date(window.periodEnd.getTime() - 1_000),
    });
  await createPayableLedger({
    vendor: retryVendor,
    order: retryOrder,
    paymentId: retryPayment,
    payablePaise: 8000,
  });
  const retryGeneration = await generateDueWeeklyVendorSettlements(followingWindowNow);
  const retryBatch = retryGeneration.batches.find(
    (batch) => String(batch.vendorId) === String(retryVendor),
  );
  assert.ok(retryBatch);
  await assert.rejects(
    initiateWeeklyVendorSettlement({
      settlementId: retryBatch._id,
      providerConfigured: true,
      provider: async () => {
        throw new RazorpayXPayoutError("Provider rejected the attempt", {
          code: "provider_rejected",
          definitive: true,
        });
      },
    }),
    /Provider rejected the attempt/,
  );
  assert.equal((await WeeklyVendorSettlement.findById(retryBatch._id)).status, "failed");
  assert.equal((await VendorSettlement.findById(retrySource._id)).status, "failed");
  const retried = await initiateWeeklyVendorSettlement({
    settlementId: retryBatch._id,
    providerConfigured: true,
    provider: async ({ amountPaise, referenceId }) => ({
      id: "pout_weekly_integration_retry",
      amountPaise,
      currency: "INR",
      status: "processed",
      mode: "NEFT",
      utr: "",
      referenceId,
    }),
  });
  assert.equal(retried.status, "paid");
  assert.equal(retried.payoutAttempts.length, 2);
  assert.notEqual(
    retried.payoutAttempts[0].idempotencyKey,
    retried.payoutAttempts[1].idempotencyKey,
    "a confirmed failed payout uses a new idempotency key on retry",
  );
  const staleFailure = await applyRazorpayXPayoutUpdate({
    id: "pout_weekly_integration_old_attempt",
    reference_id: retried.payoutAttempts[0].providerReference,
    amount: retried.netPayablePaise,
    currency: "INR",
    status: "failed",
  });
  assert.equal(staleFailure.status, "paid");
  assert.equal(
    (await WeeklyVendorSettlement.findById(retryBatch._id)).status,
    "paid",
    "a late failure callback from an earlier attempt cannot revert the successful retry",
  );

  const unverifiedVendor = vendorId();
  await insertVendorForPayout(unverifiedVendor, false);
  const unverifiedOrder = await insertOrder({ vendor: unverifiedVendor });
  const { settlement: unverifiedSource, paymentId: unverifiedPayment } =
    await createSettlement({
      vendor: unverifiedVendor,
      order: unverifiedOrder,
      payablePaise: 7000,
      grossPaise: 9000,
      commissionPaise: 2000,
      eligibleAt: new Date(window.periodEnd.getTime() - 1_000),
    });
  await createPayableLedger({
    vendor: unverifiedVendor,
    order: unverifiedOrder,
    paymentId: unverifiedPayment,
    payablePaise: 7000,
  });
  const unverifiedGeneration = await generateDueWeeklyVendorSettlements(
    followingWindowNow,
  );
  const unverifiedBatch = unverifiedGeneration.batches.find(
    (batch) => String(batch.vendorId) === String(unverifiedVendor),
  );
  assert.ok(unverifiedBatch);
  let unverifiedProviderCalls = 0;
  await assert.rejects(
    initiateWeeklyVendorSettlement({
      settlementId: unverifiedBatch._id,
      providerConfigured: true,
      provider: async () => {
        unverifiedProviderCalls += 1;
        return {};
      },
    }),
    /Verified vendor bank details are required/,
  );
  assert.equal(unverifiedProviderCalls, 0);
  assert.equal((await WeeklyVendorSettlement.findById(unverifiedBatch._id)).status, "eligible");
  assert.equal((await VendorSettlement.findById(unverifiedSource._id)).status, "batched");

  const belowMinimumVendor = vendorId();
  await insertVendorForPayout(belowMinimumVendor);
  const belowMinimumOrder = await insertOrder({ vendor: belowMinimumVendor });
  const { settlement: belowMinimumSource, paymentId: belowMinimumPayment } =
    await createSettlement({
      vendor: belowMinimumVendor,
      order: belowMinimumOrder,
      payablePaise: 500,
      grossPaise: 1000,
      commissionPaise: 500,
      eligibleAt: new Date(window.periodEnd.getTime() - 1_000),
    });
  await createPayableLedger({
    vendor: belowMinimumVendor,
    order: belowMinimumOrder,
    paymentId: belowMinimumPayment,
    payablePaise: 500,
  });
  await generateDueWeeklyVendorSettlements(followingWindowNow);
  assert.equal(
    await WeeklyVendorSettlement.countDocuments({ vendorId: belowMinimumVendor }),
    0,
    "balances below the configured minimum stay eligible and carry forward",
  );
  assert.equal((await VendorSettlement.findById(belowMinimumSource._id)).status, "eligible");

  console.log("Weekly vendor settlement integration tests passed");
} finally {
  await mongoose.connection.dropDatabase().catch(() => {});
  await mongoose.disconnect().catch(() => {});
}
