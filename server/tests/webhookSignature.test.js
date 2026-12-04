import assert from "node:assert/strict";
import crypto from "node:crypto";
import { verifyWebhookSignature } from "../controllers/webhookController.js";

const secret = "webhook_test_secret";
const rawBody = Buffer.from('{"event":"payment.captured","payload":{}}');
const signature = crypto
  .createHmac("sha256", secret)
  .update(rawBody)
  .digest("hex");

assert.equal(verifyWebhookSignature(rawBody, signature, secret), true);
assert.equal(
  verifyWebhookSignature(Buffer.from(`${rawBody.toString()} `), signature, secret),
  false,
);
assert.equal(verifyWebhookSignature(rawBody, "invalid", secret), false);
assert.equal(verifyWebhookSignature(rawBody, signature, ""), false);

process.env.RAZORPAY_WEBHOOK_SECRET = secret;
const exactBody = '{"event":"unhandled.test"}  \n';
const exactSignature = crypto
  .createHmac("sha256", secret)
  .update(exactBody)
  .digest("hex");

// Test controller directly without requiring external TCP network binding
import RazorpayWebhookEvent from "../models/RazorpayWebhookEvent.js";
RazorpayWebhookEvent.create = async (doc) => doc;
RazorpayWebhookEvent.updateOne = async () => ({ modifiedCount: 1 });

const { handleRazorpayWebhook } = await import("../controllers/webhookController.js");
const mockReq = {
  headers: { "x-razorpay-signature": exactSignature },
  rawBody: Buffer.from(exactBody),
};
let recordedStatus = 200;
let recordedBody = null;
const mockRes = {
  status(code) {
    recordedStatus = code;
    return this;
  },
  json(body) {
    recordedBody = body;
    return this;
  },
};

await handleRazorpayWebhook(mockReq, mockRes);
assert.equal(recordedStatus, 200);
assert.equal(recordedBody?.success, true);

console.log("webhook signature verification ok");
