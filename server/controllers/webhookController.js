import crypto from "crypto";
import {
  capturePayment,
  confirmRefundFromProvider,
  failRefundFromProvider,
} from "../services/paymentService.js";
import { confirmVendorTransferFromProvider } from "../services/vendorSettlementService.js";
import Payment from "../models/payment.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import RazorpayWebhookEvent from "../models/RazorpayWebhookEvent.js";
import { confirmEventTransferFromProvider } from "../services/eventSettlementService.js";
import {
  captureFeatureSubscriptionPaymentFromProvider,
} from "./featureSubscriptionController.js";
import {
  captureRoomReservationPaymentFromProvider,
  failRoomReservationPaymentFromProvider,
  confirmRoomReservationRefundFromProvider,
  failRoomReservationRefundFromProvider,
} from "./roomReservationController.js";
import { confirmRoomReservationTransferFromProvider } from "../services/roomReservationSettlementService.js";
import {
  captureRiderCashSettlementFromProvider,
  failRiderCashSettlementFromProvider,
} from "../services/riderFinancialService.js";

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
  const leaseExpiresAt = new Date(Date.now() + 2 * 60 * 1000);

  try {
    eventId =
      eventPayload.event_id ||
      crypto
        .createHash("sha256")
        .update(rawBody)
        .digest("hex");

    try {
      await RazorpayWebhookEvent.create({
        eventId,
        event: event || "unknown",
        leaseExpiresAt,
      });
    } catch (error) {
      if (error?.code === 11000) {
        let existing = await RazorpayWebhookEvent.findOne({ eventId }).lean();
        if (existing?.status === "processed") {
          return res.status(200).json({ success: true });
        }
        if (
          existing?.status === "processing" &&
          existing.leaseExpiresAt &&
          existing.leaseExpiresAt > new Date()
        ) {
          return res.status(200).json({
            success: true,
            message: "Webhook event is already being processed",
          });
        }
        existing = await RazorpayWebhookEvent.findOneAndUpdate(
          {
            eventId,
            $or: [
              { status: "failed" },
              { status: "processing", leaseExpiresAt: { $lte: new Date() } },
              { status: "processing", leaseExpiresAt: null },
            ],
          },
          {
            $set: {
              event: event || "unknown",
              status: "processing",
              failureReason: "",
              leaseExpiresAt,
            },
            $inc: { attempts: 1 },
          },
          { new: true },
        );
        if (!existing) {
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
        throw new Error("Missing payment entity");
      }
      const featureSubscription =
        await captureFeatureSubscriptionPaymentFromProvider(paymentEntity);
      if (!featureSubscription) {
        const roomReservation =
          await captureRoomReservationPaymentFromProvider(paymentEntity);
        const riderCashSettlement = roomReservation
          ? true
          : await captureRiderCashSettlementFromProvider(paymentEntity);
        if (!roomReservation && !riderCashSettlement) {
          await capturePayment(paymentEntity.id, paymentEntity.order_id);
        }
      }
    } else if (event === "payment.failed") {
      const paymentEntity = payload?.payment?.entity;
      const failureReason =
        paymentEntity?.error_description ||
        paymentEntity?.error_reason ||
        "Payment failed";
      if (paymentEntity?.id) {
        await failRiderCashSettlementFromProvider(paymentEntity);
        await failRoomReservationPaymentFromProvider(paymentEntity);
        await Payment.findOneAndUpdate(
          {
            razorpayPaymentId: paymentEntity.id,
            status: { $in: ["created", "pending", "authorized", "processing"] },
          },
          { status: "failed", failureReason },
          { new: true },
        );
      }
      if (paymentEntity?.order_id) {
        await ParentOrder.updateMany(
          {
            razorpayOrderId: paymentEntity.order_id,
            "payment.status": { $in: ["pending", "created"] },
          },
          {
            $set: {
              "payment.status": "failed",
              razorpayPaymentId: paymentEntity.id || "",
            },
          },
        );
        await Order.updateMany(
          {
            razorpayOrderId: paymentEntity.order_id,
            "payment.status": { $in: ["pending", "created"] },
          },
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
      const refund =
        (await confirmRefundFromProvider(refundEntity)) ||
        (await confirmRoomReservationRefundFromProvider(refundEntity));
      if (!refund) {
        throw new Error("Refund record not found for provider confirmation");
      }
    } else if (event === "refund.failed") {
      const refundEntity = payload?.refund?.entity;
      const refund =
        (await failRefundFromProvider(refundEntity)) ||
        (await failRoomReservationRefundFromProvider(refundEntity));
      if (!refund) {
        throw new Error("Refund record not found for provider failure event");
      }
    } else if (
      [
        "transfer.processed",
        "transfer.failed",
        "transfer.reversed",
        "transfer.partially_reversed",
      ].includes(event)
    ) {
      const transferEntity = payload?.transfer?.entity;
      const roomSettlement =
        await confirmRoomReservationTransferFromProvider(transferEntity);
      const eventSettlement = roomSettlement
        ? null
        :
        await confirmEventTransferFromProvider(transferEntity);
      const settlement =
        roomSettlement ||
        eventSettlement ||
        (await confirmVendorTransferFromProvider(transferEntity));
      if (!settlement) {
        throw new Error("Settlement not found for provider transfer event");
      }
    }

    await RazorpayWebhookEvent.updateOne(
      { eventId, status: "processing" },
      {
        $set: {
          status: "processed",
          failureReason: "",
          leaseExpiresAt: null,
        },
      },
    );
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Webhook processing failed:", {
      eventId,
      event,
      errorName: error.name,
      errorCode: error.code,
      errorMessage: error.message,
    });
    if (typeof eventId === "string" && eventId) {
      await RazorpayWebhookEvent.updateOne(
        { eventId, status: "processing" },
        {
          $set: {
            status: "failed",
            failureReason: "Webhook processing failed",
            leaseExpiresAt: null,
          },
        },
      );
    }
    return res.status(500).json({
      success: false,
      message: "Webhook processing failed",
    });
  }
};
