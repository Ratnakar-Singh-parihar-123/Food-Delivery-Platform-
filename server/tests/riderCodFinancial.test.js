import assert from "node:assert/strict";
import mongoose from "mongoose";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import VendorCodLedger from "../models/VendorCodLedger.js";
import {
  allocateDepositToCollections,
  markCashCollectedForOrder,
  reserveCashForOrder,
  captureRiderCashSettlementFromProvider,
  createRiderCashSettlementOrder,
  failRiderCashSettlementFromProvider,
  submitRiderCashDeposit,
} from "../services/riderFinancialService.js";

const originalMethods = [];
const replace = (object, key, value) => {
  originalMethods.push([object, key, object[key]]);
  object[key] = value;
};
const restore = () => {
  for (const [object, key, original] of originalMethods.splice(0).reverse()) {
    object[key] = original;
  }
};

const withTransactionMock = () => ({
  withTransaction: async (callback) => callback(),
  endSession: async () => {},
});

const testConcurrentCodReservationsAllowOnlyOne = async () => {
  const riderId = "rider-cod-test";
  const riderBalance = {
    cashOutstandingPaise: 0,
    cashReservedPaise: 0,
    cashRemittancePendingPaise: 0,
  };
  const reservations = new Map();
  replace(mongoose, "startSession", async () => withTransactionMock());
  replace(FinancialConfiguration, "findOne", () => ({
    sort: () => ({
      lean: async () => ({
        settings: { riderCashLimitPaise: 70000 },
      }),
    }),
  }));
  replace(RiderCashCollection, "findOne", async ({ orderId }) => reservations.get(orderId) || null);
  replace(RiderCashCollection, "create", async ([data]) => {
    const reservation = { ...data, _id: `cash-${data.orderId}` };
    reservations.set(data.orderId, reservation);
    return [reservation];
  });
  replace(Rider, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter._id), riderId);
    if (
      riderBalance.cashOutstandingPaise !== 0 ||
      riderBalance.cashReservedPaise !== 0 ||
      riderBalance.cashRemittancePendingPaise !== 0
    ) {
      return null;
    }
    riderBalance.cashReservedPaise += update.$inc.cashReservedPaise;
    return { ...riderBalance };
  });

  try {
    const orders = ["cod-order-a", "cod-order-b"].map((id) => ({
      _id: id,
      payment: { method: "cash", status: "pending" },
      pricing: { grandTotal: 25 },
    }));
    const results = await Promise.allSettled(
      orders.map((order) => reserveCashForOrder(order, riderId)),
    );
    assert.equal(
      results.filter((result) => result.status === "fulfilled").length,
      1,
      JSON.stringify(results),
    );
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    assert.equal(riderBalance.cashReservedPaise, 2500);
    assert.equal(reservations.size, 1);
    assert.equal(
      await reserveCashForOrder(
        {
          _id: "prepaid-order",
          payment: { method: "online", status: "paid" },
          pricing: { grandTotal: 25 },
        },
        riderId,
      ),
      null,
    );
  } finally {
    restore();
  }
};

const testPartialDepositAllocatesOldestCollectionsFirst = async () => {
  const collections = [
    {
      _id: "collection-oldest",
      amountPaise: 1000,
      remittedAmountPaise: 0,
      status: "collected",
    },
    {
      _id: "collection-next",
      amountPaise: 1000,
      remittedAmountPaise: 0,
      status: "collected",
    },
  ];
  replace(RiderCashCollection, "find", () => ({
    sort: () => ({
      session: async () => collections,
    }),
  }));
  replace(RiderCashCollection, "updateOne", async (filter, update) => {
    const collection = collections.find((entry) => entry._id === filter._id);
    if (!collection || collection.status !== filter.status) {
      return { modifiedCount: 0 };
    }
    collection.remittedAmountPaise += update.$inc.remittedAmountPaise;
    if (update.$set) Object.assign(collection, update.$set);
    return { modifiedCount: 1 };
  });
  replace(VendorCodLedger, "updateOne", async () => ({ modifiedCount: 1 }));

  try {
    const allocations = await allocateDepositToCollections({
      riderId: "rider-cod-test",
      amountPaise: 1500,
      session: {},
      remittedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    assert.deepEqual(
      allocations.map(({ collectionId, amountPaise }) => [collectionId, amountPaise]),
      [
        ["collection-oldest", 1000],
        ["collection-next", 500],
      ],
    );
    assert.equal(collections[0].status, "remitted");
    assert.equal(collections[1].remittedAmountPaise, 500);
    assert.equal(collections[1].status, "collected");
  } finally {
    restore();
  }
};

const testCollectionRetryAndDeliveryGuard = async () => {
  const collection = {
    _id: "collected-cash",
    riderId: "rider-cod-test",
    status: "collected",
  };
  replace(RiderCashCollection, "findOne", async () => collection);
  try {
    const alreadyPaidOrder = {
      _id: "cod-order",
      rider: "rider-cod-test",
      status: "delivered",
      otpVerified: true,
      payment: { method: "cash", status: "paid" },
    };
    assert.equal(
      await markCashCollectedForOrder(alreadyPaidOrder, "rider-cod-test"),
      collection,
    );
    await assert.rejects(
      markCashCollectedForOrder(
        { ...alreadyPaidOrder, otpVerified: false },
        "rider-cod-test",
      ),
      /OTP-verified delivery/,
    );
  } finally {
    restore();
  }
};

const testDepositSubmissionIsIdempotent = async () => {
  let existingRemittance = null;
  let pendingPaise = 0;
  const riderId = "rider-cod-test";
  replace(mongoose, "startSession", async () => withTransactionMock());
  replace(RiderCashRemittance, "findOne", () => ({
    session: async () => existingRemittance,
  }));
  replace(RiderCashRemittance, "create", async ([data]) => {
    existingRemittance = { ...data, _id: "deposit-1" };
    return [existingRemittance];
  });
  replace(Rider, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter._id), riderId);
    assert.ok(filter.cashOutstandingPaise);
    assert.equal(typeof filter.$expr, "object");
    assert.equal(filter.$expr.$gte[1], update.$inc.cashRemittancePendingPaise);
    if (pendingPaise + update.$inc.cashRemittancePendingPaise > 1500) return null;
    pendingPaise += update.$inc.cashRemittancePendingPaise;
    return { _id: riderId };
  });

  try {
    const request = {
      riderId,
      amountPaise: 1000,
      reference: "cash-counter-1",
      notes: "",
      idempotencyKey: "rider-deposit-1",
    };
    const first = await submitRiderCashDeposit(request);
    const retry = await submitRiderCashDeposit(request);
    assert.equal(first.alreadySubmitted, false);
    assert.equal(retry.alreadySubmitted, true);
    assert.equal(retry.remittance._id, first.remittance._id);
    assert.equal(pendingPaise, 1000);
    await assert.rejects(
      submitRiderCashDeposit({ ...request, amountPaise: 1200 }),
      /reused with different details/,
    );
    assert.equal(pendingPaise, 1000);
  } finally {
    restore();
  }
};

const testOnlineSettlementOrderIsIdempotent = async () => {
  let remittance = null;
  let pendingPaise = 0;
  let orderCreateCalls = 0;
  const riderId = "rider-cod-test";
  replace(mongoose, "startSession", async () => withTransactionMock());
  replace(RiderCashRemittance, "findOne", () => ({
    session: async () => remittance,
  }));
  replace(RiderCashRemittance, "create", async ([data]) => {
    remittance = { ...data, _id: "online-remittance-1" };
    return [remittance];
  });
  replace(Rider, "findOneAndUpdate", async (_filter, update) => {
    pendingPaise += update.$inc.cashRemittancePendingPaise;
    return { _id: riderId };
  });
  replace(RiderCashRemittance, "updateOne", async (_filter, update) => {
    Object.assign(remittance, update.$set);
    return { modifiedCount: 1 };
  });
  const providerOrder = {
    id: "order_cod_1",
    amount: 1250,
    currency: "INR",
  };
  const provider = {
    orders: {
      create: async (payload) => {
        orderCreateCalls += 1;
        assert.equal(payload.amount, 1250);
        assert.equal(payload.currency, "INR");
        return providerOrder;
      },
      fetch: async (orderId) => {
        assert.equal(orderId, providerOrder.id);
        return providerOrder;
      },
    },
  };

  try {
    const request = {
      riderId,
      amountPaise: 1250,
      idempotencyKey: "rider-online-cod-1",
      provider,
    };
    const first = await createRiderCashSettlementOrder(request);
    const retry = await createRiderCashSettlementOrder(request);
    assert.equal(first.remittance.providerOrderId, providerOrder.id);
    assert.equal(retry.alreadySubmitted, true);
    assert.equal(retry.order.id, providerOrder.id);
    assert.equal(orderCreateCalls, 1);
    assert.equal(pendingPaise, 1250);
  } finally {
    restore();
  }
};

const testFailedPaymentAttemptKeepsSettlementRetryable = async () => {
  let updatePayload = null;
  replace(RiderCashRemittance, "updateOne", async (_filter, update) => {
    updatePayload = update.$set;
    return { modifiedCount: 1 };
  });
  try {
    const result = await failRiderCashSettlementFromProvider({
      order_id: "order_cod_retry",
      id: "payment_failed_attempt",
    });
    assert.equal(result, true);
    assert.match(updatePayload.failureReason, /Retry the settlement/);
    assert.equal(updatePayload.status, undefined);
    assert.equal(updatePayload.paymentStatus, undefined);
  } finally {
    restore();
  }
};

const testUnknownProviderOrderIsReconciledByReceipt = async () => {
  const remittance = {
    _id: "online-remittance-unknown",
    riderId: "rider-cod-test",
    amountPaise: 900,
    reference: "",
    notes: "",
    idempotencyKey: "rider-online-cod-unknown",
    settlementMethod: "razorpay",
    paymentStatus: "order_creation_unknown",
    status: "pending",
  };
  const providerOrder = {
    id: "order_cod_reconciled",
    receipt: "rider_cod_online-remittance-unknown",
    amount: 900,
    currency: "INR",
  };
  replace(mongoose, "startSession", async () => withTransactionMock());
  replace(RiderCashRemittance, "findOne", () => ({
    session: async () => remittance,
  }));
  replace(RiderCashRemittance, "updateOne", async (_filter, update) => {
    Object.assign(remittance, update.$set);
    return { modifiedCount: 1 };
  });
  const provider = {
    orders: {
      all: async ({ receipt }) => {
        assert.equal(receipt, providerOrder.receipt);
        return { items: [providerOrder] };
      },
      fetch: async (id) => {
        assert.equal(id, providerOrder.id);
        return providerOrder;
      },
      create: async () => {
        throw new Error("Reconciliation must not create another order");
      },
    },
  };

  try {
    const result = await createRiderCashSettlementOrder({
      riderId: remittance.riderId,
      amountPaise: remittance.amountPaise,
      idempotencyKey: remittance.idempotencyKey,
      provider,
    });
    assert.equal(result.remittance.providerOrderId, providerOrder.id);
    assert.equal(result.remittance.paymentStatus, "order_created");
    assert.equal(result.order.id, providerOrder.id);
  } finally {
    restore();
  }
};

const testCapturedOnlineSettlementPostsLedgerAndAllocatesCash = async () => {
  const riderId = "rider-cod-test";
  const remittance = {
    _id: "online-remittance-captured",
    riderId,
    amountPaise: 1200,
    settlementMethod: "razorpay",
    status: "pending",
    paymentStatus: "order_created",
    providerOrderId: "order_cod_captured",
    providerPaymentId: "",
    allocations: [],
    save: async () => {},
  };
  const collection = {
    _id: "cash-collection-captured",
    amountPaise: 1200,
    remittedAmountPaise: 0,
    status: "collected",
  };
  let ledgerEntry;
  replace(mongoose, "startSession", async () => withTransactionMock());
  replace(RiderCashRemittance, "findOne", async () => remittance);
  replace(RiderCashRemittance, "findOneAndUpdate", async (filter, update) => {
    assert.equal(filter.providerOrderId, "order_cod_captured");
    Object.assign(remittance, update.$set);
    return remittance;
  });
  replace(Rider, "updateOne", async () => ({ modifiedCount: 1 }));
  replace(RiderCashCollection, "find", () => ({
    sort: () => ({ session: async () => [collection] }),
  }));
  replace(RiderCashCollection, "updateOne", async (_filter, update) => {
    collection.remittedAmountPaise += update.$inc.remittedAmountPaise;
    if (update.$set) Object.assign(collection, update.$set);
    return { modifiedCount: 1 };
  });
  replace(VendorCodLedger, "updateOne", async () => ({ modifiedCount: 1 }));
  replace(FinancialLedgerEntry, "findOneAndUpdate", (filter, update) => {
    ledgerEntry = { ...update.$setOnInsert, vendorType: "vendor" };
    assert.ok(filter.idempotencyKey.startsWith("rider-cash-deposit:"));
    return {
      session() {
        return this;
      },
      lean: async () => ledgerEntry,
    };
  });
  const provider = {
    payments: {
      fetch: async (paymentId) => ({
        id: paymentId,
        order_id: "order_cod_captured",
        amount: 1200,
        currency: "INR",
        status: "captured",
      }),
    },
  };

  try {
    const result = await captureRiderCashSettlementFromProvider(
      { id: "payment_cod_captured", order_id: "order_cod_captured" },
      provider,
    );
    assert.equal(result, true);
    assert.equal(remittance.status, "confirmed");
    assert.equal(remittance.paymentStatus, "captured");
    assert.equal(remittance.providerPaymentId, "payment_cod_captured");
    assert.equal(collection.status, "remitted");
    assert.equal(collection.remittedAmountPaise, 1200);
    assert.equal(ledgerEntry.entryType, "rider_cash_deposit");
    assert.equal(ledgerEntry.amountPaise, 1200);
    assert.equal(ledgerEntry.providerReference, "payment_cod_captured");
  } finally {
    restore();
  }
};

await testConcurrentCodReservationsAllowOnlyOne();
await testPartialDepositAllocatesOldestCollectionsFirst();
await testCollectionRetryAndDeliveryGuard();
await testDepositSubmissionIsIdempotent();
await testOnlineSettlementOrderIsIdempotent();
await testFailedPaymentAttemptKeepsSettlementRetryable();
await testUnknownProviderOrderIsReconciledByReceipt();
await testCapturedOnlineSettlementPostsLedgerAndAllocatesCash();
console.log("Rider COD financial tests passed");
