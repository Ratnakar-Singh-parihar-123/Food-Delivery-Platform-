import mongoose from "mongoose";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import EventBooking from "../models/EventBooking.js";
import Refund from "../models/Refund.js";
import Vendor from "../models/vendor.js";
import { getRazorpayClient, isRazorpayConfigured } from "../services/razorpayClient.js";
import { createAuditLog } from "../services/auditLogService.js";

const parseEventDate = (booking) => {
  const date = new Date(`${booking.dateKey}T${booking.startTime}:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const calculateEligibleRefund = (booking, requestedBy) => {
  const policy =
    requestedBy === "vendor"
      ? booking.vendor?.eventBooking?.cancellationPolicy
      : booking.vendor?.eventBooking?.cancellationPolicy;
  const amountPaise = Number(booking.payment?.amountPaise || 0);
  if (
    booking.payment?.status !== "paid" ||
    !booking.payment?.razorpayPaymentId ||
    amountPaise <= 0
  ) {
    return { policyPercent: 0, eligibleRefundPaise: 0 };
  }
  if (requestedBy === "vendor" || requestedBy === "admin") {
    const percent = Number(
      policy?.vendorCancellationRefundPercent ??
        100,
    );
    return {
      policyPercent: percent,
      eligibleRefundPaise: Math.round((amountPaise * percent) / 100),
    };
  }
  const eventDate = parseEventDate(booking);
  const minimumNoticeHours = Number(
    policy?.minimumNoticeHours ?? 24,
  );
  if (!eventDate) return { policyPercent: 0, eligibleRefundPaise: 0 };
  const noticeHours =
    (eventDate.getTime() - Date.now()) / (60 * 60 * 1000);
  if (noticeHours < minimumNoticeHours) {
    return { policyPercent: 0, eligibleRefundPaise: 0 };
  }
  const percent = Number(policy?.customerRefundPercent ?? 100);
  return {
    policyPercent: percent,
    eligibleRefundPaise: Math.round((amountPaise * percent) / 100),
  };
};

const populateVendorPolicy = async (booking) =>
  booking.populate?.("vendor", "eventBooking");

export const requestEventCancellation = asyncHandler(async (req, res) => {
  const reason =
    typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason) throw new ApiError(400, "A cancellation reason is required");
  const booking = await EventBooking.findOne({
    _id: req.params.bookingId,
    customer: req.user.id,
  });
  if (!booking) throw new ApiError(404, "Event booking not found");
  if (["cancelled", "completed", "expired", "rejected"].includes(booking.status)) {
    throw new ApiError(409, "Event booking cannot be cancelled");
  }
  await populateVendorPolicy(booking);
  const refund = calculateEligibleRefund(booking, "customer");
  booking.status = "cancelled";
  booking.cancellation = {
    requestedBy: "customer",
    reason,
    policyPercent: refund.policyPercent,
    eligibleRefundPaise: refund.eligibleRefundPaise,
    refundStatus:
      refund.eligibleRefundPaise > 0 ? "pending" : "not_eligible",
    refundId: null,
    providerRefundId: "",
    requestedAt: new Date(),
    decidedAt: null,
    decisionNote: "",
  };
  await booking.save();
  await createAuditLog({
    actor: {
      id: req.user.id,
      type: "customer",
      name: booking.customerSnapshot?.name || "Customer",
      email: booking.customerSnapshot?.email || "",
    },
    action: "event_booking_cancelled",
    module: "event_booking",
    target: { id: booking._id, type: "event_booking", name: String(booking._id) },
    description: reason,
    req,
  });
  res.json({ success: true, data: { booking } });
});

export const requestEventCancellationByVendor = asyncHandler(
  async (req, res) => {
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!reason) throw new ApiError(400, "A cancellation reason is required");
    const booking = await EventBooking.findOne({
      _id: req.params.bookingId,
      vendor: req.vendor._id,
    });
    if (!booking) throw new ApiError(404, "Event booking not found");
    if (
      ["cancelled", "completed", "expired", "rejected"].includes(
        booking.status,
      )
    ) {
      throw new ApiError(409, "Event booking cannot be cancelled");
    }
    await populateVendorPolicy(booking);
    const refund = calculateEligibleRefund(booking, "vendor");
    booking.status = "cancelled";
    booking.cancellation = {
      requestedBy: "vendor",
      reason,
      policyPercent: refund.policyPercent,
      eligibleRefundPaise: refund.eligibleRefundPaise,
      refundStatus:
        refund.eligibleRefundPaise > 0 ? "pending" : "not_eligible",
      refundId: null,
      providerRefundId: "",
      requestedAt: new Date(),
      decidedAt: null,
      decisionNote: "",
    };
    await booking.save();
    await createAuditLog({
      actor: {
        id: req.vendor._id,
        type: "vendor",
        name: req.vendor.businessName,
        email: req.vendor.email,
      },
      action: "event_booking_cancelled_by_vendor",
      module: "event_booking",
      target: {
        id: booking._id,
        type: "event_booking",
        name: String(booking._id),
      },
      description: reason,
      req,
    });
    res.json({ success: true, data: { booking } });
  },
);

export const processEventCancellationRefund = asyncHandler(
  async (req, res) => {
    const booking = await EventBooking.findById(req.params.bookingId);
    if (!booking) throw new ApiError(404, "Event booking not found");
    await populateVendorPolicy(booking);
    if (
      booking.cancellation?.refundStatus === "completed" ||
      booking.cancellation?.refundId
    ) {
      return res.json({
        success: true,
        message: "Event cancellation refund was already created",
        data: { booking },
      });
    }
    const eligibleRefundPaise =
      Number(booking.cancellation?.eligibleRefundPaise || 0);
    if (eligibleRefundPaise <= 0) {
      booking.cancellation.refundStatus = "not_eligible";
      await booking.save();
      return res.json({
        success: true,
        data: { booking },
      });
    }
    if (
      booking.payment.status !== "paid" ||
      !booking.payment.razorpayPaymentId
    ) {
      throw new ApiError(409, "Event booking payment is not refundable");
    }
    if (!isRazorpayConfigured()) {
      throw new ApiError(503, "Razorpay is not configured for event refunds");
    }
    const idempotencyKey = `event-cancellation:${String(booking._id)}`;
    let refund = await Refund.findOne({ idempotencyKey });
    if (!refund) {
      try {
        refund = await Refund.create({
          eventBookingId: booking._id,
          amount: eligibleRefundPaise / 100,
          reason:
            booking.cancellation.reason ||
            "Event booking cancellation refund",
          idempotencyKey,
          activePaymentKey: `event:${String(booking._id)}:refund`,
          status: "processing",
          initiatedBy: "admin",
        });
      } catch (error) {
        if (error?.code === 11000) {
          refund = await Refund.findOne({ idempotencyKey });
        } else {
          throw error;
        }
      }
    }
    if (!refund) throw new ApiError(409, "Could not create event refund record");
    if (refund.status === "processing") {
      try {
        const gatewayRefund = await getRazorpayClient().payments.refund(
          booking.payment.razorpayPaymentId,
          {
            amount: eligibleRefundPaise,
            notes: { eventBookingId: String(booking._id) },
          },
        );
        refund.razorpayRefundId = gatewayRefund.id;
        refund.status =
          gatewayRefund.status === "processed" ? "completed" : "processing";
        refund.processedAt =
          gatewayRefund.status === "processed" ? new Date() : null;
        await refund.save();
        booking.cancellation.refundId = refund._id;
        booking.cancellation.providerRefundId = gatewayRefund.id;
        booking.cancellation.refundStatus =
          refund.status === "completed" ? "completed" : "processing";
        booking.financialSnapshot.refundAmountPaise = eligibleRefundPaise;
        booking.financialSnapshot.refundStatus =
          refund.status === "completed" ? "refunded" : "pending";
        await booking.save();
      } catch (error) {
        refund.status = "failed";
        refund.failureReason = error.message?.slice(0, 500) || "Gateway refund failed";
        await refund.save();
        booking.cancellation.refundStatus = "failed";
        await booking.save();
        throw new ApiError(502, "Event refund could not be processed");
      }
    }
    await createAuditLog({
      actor: {
        id: req.admin._id,
        type: "admin",
        name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
        email: req.admin.email,
      },
      action: "event_cancellation_refund_processed",
      module: "event_booking",
      target: { id: booking._id, type: "event_booking", name: String(booking._id) },
      description: `Event refund process used ${eligibleRefundPaise} paise`,
      req,
    });
    res.json({ success: true, data: { booking, refund } });
  },
);
