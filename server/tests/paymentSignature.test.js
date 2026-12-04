import assert from "node:assert/strict";
import "dotenv/config";
import crypto from "node:crypto";
import {
  verifyPaymentSignature,
  calculateSettlementBreakdown,
} from "../services/paymentService.js";

const orderId = "order_test_123";
const paymentId = "pay_test_456";
const secret = process.env.RAZORPAY_KEY_SECRET || "test_secret";
const signature = crypto
  .createHmac("sha256", secret)
  .update(`${orderId}|${paymentId}`)
  .digest("hex");

assert.equal(verifyPaymentSignature(orderId, paymentId, signature), true);
assert.equal(
  verifyPaymentSignature(orderId, paymentId, `${signature}abc`),
  false,
);

const partialRefund = calculateSettlementBreakdown({
  grossAmount: 1000,
  commissionAmount: 150,
  refundAmount: 300,
});
assert.equal(partialRefund.netPayable, 550);

const fullRefund = calculateSettlementBreakdown({
  grossAmount: 1000,
  commissionAmount: 150,
  refundAmount: 1000,
});
assert.equal(fullRefund.netPayable, 0);

console.log("payment signature verification ok");
console.log("settlement refund logic ok");
