import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import Vendor from "../models/vendor.js";
import RegistrationFeeConfiguration from "../models/RegistrationFeeConfiguration.js";
import VendorRegistrationFeeExemption from "../models/VendorRegistrationFeeExemption.js";
import VendorRegistrationPayment from "../models/VendorRegistrationPayment.js";
import {
  getEffectiveRegistrationFeeConfiguration,
  getVendorRegistrationFeeStatus,
  createVendorRegistrationFeeOrder,
  captureRegistrationFeePaymentFromProvider,
  verifyVendorRegistrationFeePayment,
} from "../services/registrationFeeService.js";

const originalRazorpayKeyId = process.env.RAZORPAY_KEY_ID;
const originalRazorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;
delete process.env.RAZORPAY_KEY_ID;
delete process.env.RAZORPAY_KEY_SECRET;

const original = [];
const replace = (object, key, value) => {
  original.push([object, key, object[key]]);
  object[key] = value;
};
const restore = () => {
  for (const [object, key, value] of original.splice(0).reverse()) {
    object[key] = value;
  }
};

const vendor = new Vendor({
  ownerFirstName: "Fee",
  email: "fee@example.test",
  phone: "9876543210",
  password: "password123",
  businessName: "Fee Vendor",
  businessType: "restaurant",
  approvalStatus: "pending",
});
assert.equal(vendor.registrationFeeStatus, "not_required");
await vendor.validate();

const approved = {
  _id: "approved-vendor",
  approvalStatus: "approved",
  registrationFeeStatus: "not_required",
};
assert.deepEqual(
  await getVendorRegistrationFeeStatus(approved),
  {
    required: false,
    amountPaise: 0,
    status: "not_required",
    reason: "Approved vendors are not charged retroactively",
  },
);

replace(
  VendorRegistrationFeeExemption,
  "findOne",
  () => ({
    lean: async () => null,
  }),
);
replace(
  RegistrationFeeConfiguration,
  "findOne",
  () => ({
    sort: () => ({
      lean: async () => ({
        enabled: true,
        amountPaise: 29900,
        qrImageUrl: "/uploads/registration-fee.png",
        upiId: "foodmitra@bank",
        supportedPaymentMethods: ["razorpay", "upi"],
      }),
    }),
  }),
);

const pending = {
  _id: "pending-vendor",
  approvalStatus: "pending",
  registrationFeeStatus: "pending",
};
const pendingStatus = await getVendorRegistrationFeeStatus(pending);
assert.equal(pendingStatus.required, true);
assert.equal(pendingStatus.amountPaise, 29900);
assert.equal(pendingStatus.status, "pending");

replace(
  VendorRegistrationFeeExemption,
  "findOne",
  () => ({
    lean: async () => ({
      vendorId: "pending-vendor",
      exempt: true,
      reason: "Promotional free registration",
    }),
  }),
);
const exemptStatus = await getVendorRegistrationFeeStatus(pending);
assert.equal(exemptStatus.required, false);
assert.equal(exemptStatus.status, "exempt");

replace(
  VendorRegistrationFeeExemption,
  "findOne",
  () => ({
    lean: async () => null,
  }),
);

replace(Vendor, "findById", async () => pending);
await assert.rejects(
  createVendorRegistrationFeeOrder({
    vendorId: "pending-vendor",
    idempotencyKey: "fee-request-1",
    paymentMethod: "upi",
  }),
  /UPI payment verification is not supported/,
);
await assert.rejects(
  createVendorRegistrationFeeOrder({
    vendorId: "pending-vendor",
    idempotencyKey: "fee-request-2",
    paymentMethod: "razorpay",
  }),
  /No verified registration payment method/,
);

const model = new VendorRegistrationPayment({
  vendorId: new mongoose.Types.ObjectId(),
  amountPaise: 29900,
  paymentMethod: "razorpay",
  idempotencyKey: "fee-payment-1",
});
await model.validate();
assert.equal(model.status, "pending");
assert.equal(model.providerPaymentId, undefined);
assert.ok(VendorRegistrationPayment.schema.path("providerPaymentId"));
model.providerPaymentId = "pay_fee_schema_test";
await model.validate();
assert.equal(model.providerPaymentId, "pay_fee_schema_test");

let capturedPayment = null;
replace(VendorRegistrationPayment, "findOne", async () => capturedPayment);
replace(Vendor, "updateOne", async () => ({ modifiedCount: 1 }));

capturedPayment = {
  vendorId: "pending-vendor",
  amountPaise: 29900,
  status: "pending",
  providerPaymentId: "",
  providerOrderId: "order_fee_test",
  save: async () => {},
};
assert.equal(
  await captureRegistrationFeePaymentFromProvider({
    id: "pay_fee_test",
    order_id: "order_fee_test",
    amount: 29900,
    currency: "INR",
    status: "captured",
  }),
  true,
);
assert.equal(capturedPayment.status, "verified");
assert.equal(capturedPayment.providerPaymentId, "pay_fee_test");

const previousRazorpaySecret = process.env.RAZORPAY_KEY_SECRET;
process.env.RAZORPAY_KEY_SECRET = "registration-fee-test-secret";
const verifiedPayment = {
  _id: "fee-payment-record",
  vendorId: "pending-vendor",
  providerOrderId: "order_fee_test",
  providerPaymentId: "pay_fee_test",
  amountPaise: 29900,
  status: "verified",
};
replace(VendorRegistrationPayment, "findOne", async () => verifiedPayment);
const paymentSignature = paymentId =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`order_fee_test|${paymentId}`)
    .digest("hex");
assert.equal(
  await verifyVendorRegistrationFeePayment({
    vendorId: "pending-vendor",
    paymentId: "fee-payment-record",
    razorpayOrderId: "order_fee_test",
    razorpayPaymentId: "pay_fee_test",
    razorpaySignature: paymentSignature("pay_fee_test"),
  }),
  verifiedPayment,
);
await assert.rejects(
  verifyVendorRegistrationFeePayment({
    vendorId: "pending-vendor",
    paymentId: "fee-payment-record",
    razorpayOrderId: "order_fee_test",
    razorpayPaymentId: "pay_different",
    razorpaySignature: paymentSignature("pay_different"),
  }),
  /different Razorpay payment was already verified/,
);
if (previousRazorpaySecret === undefined) {
  delete process.env.RAZORPAY_KEY_SECRET;
} else {
  process.env.RAZORPAY_KEY_SECRET = previousRazorpaySecret;
}

replace(VendorRegistrationPayment, "findOne", async () => capturedPayment);
capturedPayment.status = "pending";
capturedPayment.providerPaymentId = "";
await assert.rejects(
  captureRegistrationFeePaymentFromProvider({
    id: "pay_fee_wrong",
    order_id: "order_fee_test",
    amount: 100,
    currency: "INR",
    status: "captured",
  }),
  /does not match/,
);

restore();
if (originalRazorpayKeyId === undefined) {
  delete process.env.RAZORPAY_KEY_ID;
} else {
  process.env.RAZORPAY_KEY_ID = originalRazorpayKeyId;
}
if (originalRazorpayKeySecret === undefined) {
  delete process.env.RAZORPAY_KEY_SECRET;
} else {
  process.env.RAZORPAY_KEY_SECRET = originalRazorpayKeySecret;
}
console.log("vendor registration fee configuration, exemption, and payment checks passed");
