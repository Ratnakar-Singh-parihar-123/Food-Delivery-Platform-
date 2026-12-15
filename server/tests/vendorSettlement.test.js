import assert from "node:assert/strict";
import FinancialLedger from "../models/FinancialLedger.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import Order from "../models/order.js";
import Payment from "../models/payment.js";
import Vendor from "../models/vendor.js";
import VendorSettlement from "../models/VendorSettlement.js";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import { assessRouteLinkedAccount } from "../services/razorpayRouteService.js";
import {
  confirmVendorTransferFromProvider,
  initiateVendorSettlement,
} from "../services/vendorSettlementService.js";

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

const makeAccount = (overrides = {}) => ({
  id: "acc_vendor123",
  type: "route",
  reference_id: "vendor123",
  created_at: Math.floor(Date.now() / 1000) - 48 * 60 * 60,
  product_config: {
    activation_status: "activated",
    active_configuration: {
      settlement_accounts: [
        { active: true, verification_status: "verified" },
      ],
    },
  },
  ...overrides,
});

const testAccountAssessment = () => {
  assert.equal(assessRouteLinkedAccount(makeAccount(), "vendor123").status, "verified");
  assert.equal(
    assessRouteLinkedAccount(makeAccount({ reference_id: "another-vendor" }), "vendor123")
      .status,
    "rejected",
  );
  assert.equal(
    assessRouteLinkedAccount(
      makeAccount({
        product_config: { activation_status: "under_review" },
      }),
      "vendor123",
    ).status,
    "pending",
  );
  assert.equal(
    assessRouteLinkedAccount(
      makeAccount({
        product_config: {
          activation_status: "activated",
          active_configuration: {
            settlement_accounts: [
              { active: true, verification_status: "pending" },
            ],
          },
        },
      }),
      "vendor123",
    ).status,
    "pending",
  );
};

const testUnverifiedVendorIsHeld = async () => {
  const settlement = {
    _id: "settlement123",
    vendorId: "vendor123",
    vendorType: "vendor",
    orderId: "order123",
    paymentId: "payment123",
    status: "eligible",
  };
  replace(VendorSettlement, "findById", async () => settlement);
  replace(VendorSettlement, "findOneAndUpdate", async (_filter, update) => {
    Object.assign(settlement, update.$set);
    return settlement;
  });
  replace(Order, "findById", () => ({
    select: async () => ({ status: "delivered" }),
  }));
  replace(Vendor, "findById", () => ({
    select: () => ({
      lean: async () => ({
        razorpayLinkedAccountId: "acc_vendor123",
        razorpayLinkedAccountVerified: false,
        razorpayRouteStatus: "pending",
        bankDetails: { isVerified: false },
      }),
    }),
  }));

  const result = await initiateVendorSettlement({
    settlementId: settlement._id,
    routeEnabled: true,
    provider: {},
  });
  assert.equal(result.initiated, false);
  assert.equal(result.settlement.status, "held");
  assert.equal(result.settlement.holdCode, "linked_account_unverified");
};

const testTransferLifecycleIsIdempotent = async () => {
  const settlement = {
    _id: "settlement456",
    orderId: "order456",
    paymentId: "payment456",
    vendorId: "vendor456",
    vendorType: "vendor",
    status: "processing",
    attempts: [
      {
        attemptId: "attempt456",
        transferId: "trf456",
        linkedAccountId: "acc_vendor456",
        amountPaise: 12500,
        reversedAmountPaise: 0,
        status: "processing",
      },
    ],
  };
  const entries = new Map();
  const summaryUpdates = [];
  replace(VendorSettlement, "findOne", async () => settlement);
  replace(VendorSettlement, "findById", async () => settlement);
  replace(VendorSettlement, "updateOne", async (_filter, update) => {
    for (const [key, value] of Object.entries(update.$set || {})) {
      if (key === "attempts.$.status") settlement.attempts[0].status = value;
      else if (key === "attempts.$.reversedAmountPaise") {
        settlement.attempts[0].reversedAmountPaise = value;
      } else if (key === "attempts.$[attempt].status") {
        settlement.attempts[0].status = value;
      } else if (key === "attempts.$[attempt].reversedAmountPaise") {
        settlement.attempts[0].reversedAmountPaise = value;
      } else {
        settlement[key] = value;
      }
    }
    return { modifiedCount: 1 };
  });
  replace(Payment, "findById", () => ({
    select: async () => ({ razorpayPaymentId: "pay456" }),
  }));
  replace(FinancialLedger, "updateOne", async (_filter, update) => {
    summaryUpdates.push(update.$set.settlementStatus);
    return { modifiedCount: 1 };
  });
  replace(FinancialLedgerEntry, "findOneAndUpdate", (filter, update) => ({
    lean: async () => {
      const key = filter.idempotencyKey;
      if (!entries.has(key)) entries.set(key, update.$setOnInsert);
      return entries.get(key);
    },
  }));

  const providerTransfer = {
    id: "trf456",
    status: "processed",
    amount: 12500,
    currency: "INR",
    source: "pay456",
    recipient: "acc_vendor456",
  };
  await assert.rejects(
    confirmVendorTransferFromProvider({
      ...providerTransfer,
      amount: 12501,
    }),
    /details do not match/,
  );
  await confirmVendorTransferFromProvider(providerTransfer);
  await confirmVendorTransferFromProvider(providerTransfer);
  assert.equal(settlement.status, "paid");
  assert.equal(entries.size, 1);
  assert.equal([...entries.values()][0].amountPaise, 12500);

  await confirmVendorTransferFromProvider({
    ...providerTransfer,
    status: "partially_reversed",
    amount_reversed: 4000,
  });
  const fullReversal = {
    ...providerTransfer,
    status: "reversed",
    amount_reversed: 12500,
  };
  await confirmVendorTransferFromProvider(fullReversal);
  await confirmVendorTransferFromProvider(fullReversal);
  assert.equal(settlement.status, "reversed");
  const reversals = [...entries.values()].filter(
    (entry) => entry.entryType === "vendor_settlement_reversal",
  );
  assert.deepEqual(
    reversals.map((entry) => entry.amountPaise).sort((a, b) => a - b),
    [4000, 8500],
  );
  assert.equal(summaryUpdates.at(-1), "reversed");

  settlement.status = "processing";
  settlement.attempts[0].status = "processing";
  settlement.attempts[0].reversedAmountPaise = 0;
  await confirmVendorTransferFromProvider({
    ...providerTransfer,
    status: "failed",
    failure_reason: "provider_failure",
  });
  assert.equal(settlement.status, "failed");
};

const testPaymentBoundTransfer = async () => {
  const settlement = {
    _id: "settlement789",
    orderId: "order789",
    paymentId: "payment789",
    vendorId: "vendor789",
    vendorType: "vendor",
    status: "eligible",
    netPayablePaise: 14800,
    attempts: [],
    save: async () => {},
  };
  const payment = {
    _id: "payment789",
    razorpayPaymentId: "pay789",
    status: "captured",
    currency: "INR",
    amountPaise: 15000,
    gatewayFeePaise: 200,
    gatewayTaxPaise: 30,
    vendorAllocations: [
      {
        subOrderId: "order789",
        vendorId: "vendor789",
        vendorType: "vendor",
        amountPaise: 15000,
        vendorPayablePaise: 14800,
      },
    ],
  };
  const vendor = {
    razorpayLinkedAccountId: "acc_vendor789",
    razorpayLinkedAccountVerified: true,
    razorpayRouteStatus: "verified",
    razorpayRouteCreatedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
    bankDetails: { isVerified: true },
  };
  let paymentFetchCount = 0;
  let transferCalls = 0;
  const provider = {
    accounts: { fetch: async () => makeAccount({ reference_id: "vendor789" }) },
    payments: {
      transfer: async (paymentId, request) => {
        transferCalls += 1;
        assert.equal(paymentId, "pay789");
        assert.equal(request.transfers[0].account, "acc_vendor789");
        assert.equal(request.transfers[0].amount, 14800);
        return {
          items: [
            {
              id: "trf789",
              status: "processed",
              amount: 14800,
              currency: "INR",
              source: "pay789",
              recipient: "acc_vendor789",
              notes: request.transfers[0].notes,
            },
          ],
        };
      },
    },
  };
  const entries = new Map();
  replace(VendorSettlement, "findById", async () => settlement);
  replace(VendorSettlement, "findOne", async () => settlement);
  replace(VendorSettlement, "findOneAndUpdate", async (_filter, update) => {
    Object.assign(settlement, update.$set);
    return settlement;
  });
  replace(VendorSettlement, "find", () => ({
    select: () => ({ lean: async () => [] }),
  }));
  replace(VendorSettlement, "updateOne", async (_filter, update) => {
    for (const [key, value] of Object.entries(update.$set || {})) {
      if (key === "attempts.$.transferId") settlement.attempts[0].transferId = value;
      else if (key === "attempts.$.status") settlement.attempts[0].status = value;
      else if (key === "attempts.$.processedAt") settlement.attempts[0].processedAt = value;
      else if (key.startsWith("attempts.$.")) continue;
      else settlement[key] = value;
    }
    return { modifiedCount: 1 };
  });
  replace(Order, "findById", () => ({
    select: async () => ({ status: "delivered" }),
  }));
  replace(Vendor, "findById", () => ({
    select: () => ({ lean: async () => vendor }),
  }));
  replace(Payment, "findById", () => {
    paymentFetchCount += 1;
    return paymentFetchCount === 1
      ? Promise.resolve(payment)
      : { select: async () => payment };
  });
  replace(FinancialLedger, "updateOne", async () => ({ modifiedCount: 1 }));
  replace(FinancialLedgerEntry, "findOneAndUpdate", (filter, update) => ({
    lean: async () => {
      const key = filter.idempotencyKey;
      if (!entries.has(key)) entries.set(key, update.$setOnInsert);
      return entries.get(key);
    },
  }));

  const result = await initiateVendorSettlement({
    settlementId: settlement._id,
    routeEnabled: true,
    provider,
  });
  assert.equal(transferCalls, 1);
  assert.equal(result.initiated, true);
  assert.equal(result.settlement.status, "paid");
  assert.equal(result.transfer.id, "trf789");
  assert.equal(entries.size, 1);
};

try {
  replace(FinancialConfiguration, "findOne", () => ({
    sort: () => ({
      lean: async () => null,
    }),
  }));
  testAccountAssessment();
  await testUnverifiedVendorIsHeld();
  await testTransferLifecycleIsIdempotent();
  await testPaymentBoundTransfer();
  console.log("Vendor settlement tests passed");
} finally {
  restore();
}
