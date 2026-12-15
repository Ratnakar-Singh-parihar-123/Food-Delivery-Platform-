import assert from "node:assert/strict";
import crypto from "node:crypto";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import Payment from "../models/payment.js";
import RoomReservation from "../models/RoomReservation.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import RazorpayWebhookEvent from "../models/RazorpayWebhookEvent.js";
import VendorRegistrationPayment from "../models/VendorRegistrationPayment.js";
import { handleRazorpayWebhook } from "../controllers/webhookController.js";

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

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const run = async () => {
  const priorSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const secret = "local-webhook-test-secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = secret;
  const body = Buffer.from(
    JSON.stringify({
      event_id: "event_duplicate_001",
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: "pay_test_001",
            order_id: "order_test_001",
            error_reason: "payment_failed",
          },
        },
      },
    }),
  );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("hex");
  const req = {
    rawBody: body,
    headers: { "x-razorpay-signature": signature },
  };
  const eventRecord = { eventId: "event_duplicate_001", status: "processing" };
  let eventCreateCount = 0;
  let paymentUpdateCount = 0;
  replace(RazorpayWebhookEvent, "create", async () => {
    eventCreateCount += 1;
    if (eventCreateCount > 1) {
      const error = new Error("duplicate event");
      error.code = 11000;
      throw error;
    }
    return eventRecord;
  });
  replace(RazorpayWebhookEvent, "findOne", () => ({
    lean: async () => eventRecord,
  }));
  replace(RazorpayWebhookEvent, "updateOne", async (_filter, update) => {
    Object.assign(eventRecord, update.$set);
    return { modifiedCount: 1 };
  });
  replace(Payment, "findOneAndUpdate", async () => {
    paymentUpdateCount += 1;
    return null;
  });
  replace(RoomReservation, "findOneAndUpdate", async () => null);
  replace(RiderCashRemittance, "updateOne", async () => ({ modifiedCount: 0 }));
  replace(RiderCashRemittance, "findOne", () => ({
    lean: async () => null,
  }));
  replace(VendorRegistrationPayment, "updateOne", async () => ({
    modifiedCount: 0,
  }));
  replace(ParentOrder, "updateMany", async () => ({ modifiedCount: 1 }));
  replace(Order, "updateMany", async () => ({ modifiedCount: 1 }));

  try {
    const firstResponse = makeResponse();
    await handleRazorpayWebhook(req, firstResponse);
    assert.equal(firstResponse.statusCode, 200);
    assert.equal(eventRecord.status, "processed");
    assert.equal(paymentUpdateCount, 1);

    const duplicateResponse = makeResponse();
    await handleRazorpayWebhook(req, duplicateResponse);
    assert.equal(duplicateResponse.statusCode, 200);
    assert.equal(paymentUpdateCount, 1);
    assert.equal(eventCreateCount, 2);
    console.log("Webhook duplicate delivery idempotency checks passed");
  } finally {
    restore();
    if (priorSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = priorSecret;
  }
};

await run();
