import crypto from "crypto";
import {
  capturePayment,
  confirmRefundFromProvider,
  confirmVendorTransferFromProvider,
  failRefundFromProvider,
} from "../services/paymentService.js";
import Payment from "../models/payment.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import RazorpayWebhookEvent from "../models/RazorpayWebhookEvent.js";
import { confirmEventTransferFromProvider } from "../services/eventSettlementService.js";

export const verifyWebhookSignature = (rawBody, signature, secret) => {
  if (!Buffer.isBuffer(rawBody) || !signature || !secret) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest();

  let receivedSignature;
  try {
    receivedSignature = Buffer.from(signature, "hex");
  } catch {
    return false;
  }

  return (
    expectedSignature.length === receivedSignature.length &&
    crypto.timingSafeEqual(expectedSignature, receivedSignature)
  );
};

export const handleRazorpayWebhook = async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const signature = req.headers["x-razorpay-signature"];

  if (!secret || !signature) {
    return res.status(400).json({ success: false, message: "Webhook config missing" });
  }

  const rawBody = req.rawBody || (Buffer.isBuffer(req.body) ? req.body : null);
  if (!rawBody) {
    return res.status(400).json({ success: false, message: "Raw webhook body unavailable" });
  }

  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return res.status(400).json({ success: false, message: "Invalid signature" });
  }

  let eventPayload;
  try {
    eventPayload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return res.status(400).json({ success: false, message: "Invalid payload" });
  }

  const { event, payload } = eventPayload;
  let eventId = null;

  try {
    eventId =
      eventPayload.event_id ||
      crypto
        .createHash("sha256")
        .update(rawBody)
        .digest("hex");

    let eventRecord;
    try {
      eventRecord = await RazorpayWebhookEvent.create({
        eventId,
        event: event || "unknown",
      });
    } catch (error) {
      if (error?.code === 11000) {
        const existing = await RazorpayWebhookEvent.findOne({ eventId }).lean();
        if (existing?.status === "processed") {
          return res.status(200).json({ success: true });
        }
        if (existing?.status === "processing") {
          return res.status(200).json({
            success: true,
            message: "Webhook event is already being processed",
          });
        }
      } else {
        throw error;
      }
    }

    if (event === "payment.captured") {
      const paymentEntity = payload?.payment?.entity;
      if (!paymentEntity) {
        return res.status(400).json({ success: false, message: "Missing payment entity" });
      }
      await capturePayment(paymentEntity.id, paymentEntity.order_id);
    } else if (event === "payment.failed") {
      const paymentEntity = payload?.payment?.entity;
      const failureReason =
        paymentEntity?.error_description ||
        paymentEntity?.error_reason ||
        "Payment failed";
      if (paymentEntity?.id) {
        await Payment.findOneAndUpdate(
          { razorpayPaymentId: paymentEntity.id },
          { status: "failed", failureReason },
          { new: true },
        );
      }
      if (paymentEntity?.order_id) {
        await ParentOrder.updateMany(
          { razorpayOrderId: paymentEntity.order_id },
          {
            $set: {
              "payment.status": "failed",
              razorpayPaymentId: paymentEntity.id || "",
            },
          },
        );
        await Order.updateMany(
          { razorpayOrderId: paymentEntity.order_id },
          {
            $set: {
              "payment.status": "failed",
              "payment.paymentGateway": "razorpay",
              "payment.transactionId": paymentEntity.id || "",
              razorpayPaymentId: paymentEntity.id || "",
            },
          },
        );
      }
    } else if (event === "refund.processed") {
      const refundEntity = payload?.refund?.entity;
      const refund = await confirmRefundFromProvider(refundEntity);
      if (!refund) {
        throw new Error("Refund record not found for provider confirmation");
      }
    } else if (event === "refund.failed") {
      const refundEntity = payload?.refund?.entity;
      const refund = await failRefundFromProvider(refundEntity);
      if (!refund) {
        throw new Error("Refund record not found for provider failure event");
      }
    } else if (event === "transfer.processed" || event === "transfer.failed") {
      const transferEntity = payload?.transfer?.entity;
      const eventSettlement =
        await confirmEventTransferFromProvider(transferEntity);
      const settlement =
        eventSettlement ||
        (await confirmVendorTransferFromProvider(transferEntity));
      if (!settlement) {
        throw new Error("Settlement not found for provider transfer event");
      }
    }

    await RazorpayWebhookEvent.updateOne(
      { eventId, status: "processing" },
      { $set: { status: "processed", failureReason: "" } },
    );
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Webhook error:", error);
    if (typeof eventId === "string" && eventId) {
      await RazorpayWebhookEvent.updateOne(
        { eventId, status: "processing" },
        {
          $set: {
            status: "failed",
            failureReason: "Webhook processing failed",
          },
        },
      );
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};
