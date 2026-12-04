import assert from "node:assert/strict";
import FeatureSubscription from "../models/FeatureSubscription.js";
import { getFeatureSubscriptionStatus } from "../controllers/featureSubscriptionController.js";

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

console.log("feature subscription schema and validity state checks ok");
