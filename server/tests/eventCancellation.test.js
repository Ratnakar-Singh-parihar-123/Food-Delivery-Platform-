import assert from "node:assert/strict";
import mongoose from "mongoose";
import EventBooking from "../models/EventBooking.js";
import Refund from "../models/Refund.js";

const booking = new EventBooking({
  vendor: new mongoose.Types.ObjectId(),
  customer: new mongoose.Types.ObjectId(),
  eventType: "birthday_party",
  dateKey: "2027-01-01",
  startTime: "18:00",
  durationMinutes: 120,
  guestCount: 20,
  packageSnapshot: { name: "Birthday package" },
  payment: {
    status: "paid",
    amountPaise: 10000,
    razorpayPaymentId: "pay_event_test",
  },
});
await booking.validate();
assert.equal(booking.cancellation.refundStatus, "not_requested");

booking.status = "cancelled";
booking.cancellation.requestedBy = "customer";
booking.cancellation.reason = "Customer cancellation";
booking.cancellation.policyPercent = 50;
booking.cancellation.eligibleRefundPaise = 5000;
booking.cancellation.refundStatus = "pending";
await booking.validate();
assert.equal(booking.cancellation.eligibleRefundPaise, 5000);

const refund = new Refund({
  eventBookingId: booking._id,
  amount: 50,
  reason: "Event cancellation",
  idempotencyKey: `event-cancellation:${String(booking._id)}`,
  activePaymentKey: `event:${String(booking._id)}:refund`,
  status: "processing",
  initiatedBy: "admin",
});
await refund.validate();
assert.equal(refund.orderId, null);
assert.equal(refund.paymentId, null);

console.log("event cancellation and refund model checks passed");
