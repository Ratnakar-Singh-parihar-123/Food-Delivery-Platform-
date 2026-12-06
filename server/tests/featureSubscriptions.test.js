import assert from "node:assert/strict";
import mongoose from "mongoose";
import FeatureSubscription from "../models/FeatureSubscription.js";
import Vendor from "../models/vendor.js";
import {
  captureFeatureSubscriptionPaymentFromProvider,
  getFeatureSubscriptionStatus,
} from "../controllers/featureSubscriptionController.js";

const vendorId = "65d000000000000000000001";
const adminId = "65d000000000000000000002";
const now = new Date("2026-07-01T00:00:00.000Z");
const validSubscription = {
  vendor: vendorId,
  featureKey: "event_booking",
  planType: "quarterly",
  amountPaise: 125000,
  validityDays: 90,
  activationMode: "payment",
  status: "pending_payment",
  payment: { status: "pending" },
  createdBy: adminId,
};

const subscription = new FeatureSubscription(validSubscription);
await subscription.validate();
assert.equal(subscription.payment.currency, "INR");
assert.equal(subscription.payment.razorpayOrderId, "");

const invalidSubscription = new FeatureSubscription({
  ...validSubscription,
  featureKey: "food_order",
});
const validationError = await invalidSubscription.validate().catch(error => error);
assert.ok(validationError.errors.featureKey);

assert.equal(
  getFeatureSubscriptionStatus(
    {
      status: "active",
      startsAt: new Date("2026-07-02T00:00:00.000Z"),
      expiresAt: new Date("2026-10-01T00:00:00.000Z"),
    },
    now,
  ),
  "scheduled",
);
assert.equal(
  getFeatureSubscriptionStatus(
    {
      status: "active",
      startsAt: new Date("2026-06-01T00:00:00.000Z"),
      expiresAt: now,
    },
    now,
  ),
  "expired",
);

const paymentOrderIndex = FeatureSubscription.schema.indexes().find(
  ([fields, options]) =>
    fields["payment.razorpayOrderId"] === 1 &&
    options.unique &&
    options.sparse,
);
assert.ok(paymentOrderIndex, "feature subscription payment orders must be unique");

const originals = [];
const replace = (object, key, value) => {
  originals.push([object, key, object[key]]);
  object[key] = value;
};
const restore = () => {
  for (const [object, key, original] of originals.splice(0).reverse()) {
    object[key] = original;
  }
};

const paymentSubscription = {
  _id: "65d000000000000000000003",
  vendor: vendorId,
  featureKey: "table_booking",
  amountPaise: 125000,
  validityDays: 30,
  startsAt: null,
  status: "pending_payment",
  payment: {
    status: "order_created",
    razorpayOrderId: "order_feature_test",
    razorpayPaymentId: "",
  },
};
const featureVendor = {
  approvalStatus: "approved",
  isActive: true,
  isBlocked: false,
  businessType: "restaurant",
  tableBooking: { days: ["Monday"], slots: ["12:00"] },
  save: async () => {},
};
let orderUpdates = 0;
let paymentFetches = 0;

replace(FeatureSubscription, "findOne", async () => paymentSubscription);
replace(FeatureSubscription, "findOneAndUpdate", async (_filter, update) => {
  orderUpdates += 1;
  paymentSubscription.status = update.$set.status;
  Object.assign(paymentSubscription.payment, {
    status: update.$set["payment.status"],
    razorpayPaymentId: update.$set["payment.razorpayPaymentId"],
    signatureVerified: update.$set["payment.signatureVerified"],
    paidAt: update.$set["payment.paidAt"],
  });
  paymentSubscription.startsAt = update.$set.startsAt;
  paymentSubscription.expiresAt = update.$set.expiresAt;
  return paymentSubscription;
});
replace(Vendor, "findById", () => ({
  session: async () => featureVendor,
}));
replace(mongoose, "startSession", async () => ({
  withTransaction: callback => callback(),
  endSession: async () => {},
}));

try {
  const provider = {
    payments: {
      fetch: async paymentId => {
        paymentFetches += 1;
        return {
          id: paymentId,
          order_id: "order_feature_test",
          amount: 125000,
          currency: "INR",
          status: "captured",
        };
      },
    },
  };
  assert.equal(
    await captureFeatureSubscriptionPaymentFromProvider(
      { id: "pay_feature_test", order_id: "order_feature_test" },
      provider,
    ),
    true,
  );
  assert.equal(paymentSubscription.status, "active");
  assert.equal(paymentSubscription.payment.status, "paid");
  assert.equal(paymentSubscription.payment.razorpayPaymentId, "pay_feature_test");
  assert.equal(featureVendor.tableBooking.enabled, true);

  assert.equal(
    await captureFeatureSubscriptionPaymentFromProvider(
      { id: "pay_feature_test", order_id: "order_feature_test" },
      provider,
    ),
    true,
  );
  assert.equal(orderUpdates, 1, "duplicate captures must not reactivate payment");
  assert.equal(paymentFetches, 1, "already captured payments need no provider refetch");
} finally {
  restore();
}

console.log("feature subscription schema and validity state checks ok");
