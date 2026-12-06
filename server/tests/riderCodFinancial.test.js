import assert from "node:assert/strict";
import mongoose from "mongoose";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import {
  allocateDepositToCollections,
  markCashCollectedForOrder,
  reserveCashForOrder,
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
    const hasOutstandingGate = filter.$and.some(
      (condition) =>
        condition.$or?.some((clause) => clause.cashOutstandingPaise !== undefined),
    );
    assert.equal(hasOutstandingGate, true);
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

await testConcurrentCodReservationsAllowOnlyOne();
await testPartialDepositAllocatesOldestCollectionsFirst();
await testCollectionRetryAndDeliveryGuard();
await testDepositSubmissionIsIdempotent();
console.log("Rider COD financial tests passed");
