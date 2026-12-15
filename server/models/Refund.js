import mongoose from "mongoose";

const refundSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    default: null,
    index: true,
  },
  parentOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ParentOrder",
    default: null,
    index: true,
  },
  paymentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Payment",
    default: null,
  },
  eventBookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "EventBooking",
    default: null,
    index: true,
  },

  amount: { type: Number, required: true },
  vendorDeductionPaise: { type: Number, min: 0, default: 0 },
  platformReversalPaise: { type: Number, min: 0, default: 0 },
  reason: { type: String, required: true },
  idempotencyKey: { type: String, unique: true, sparse: true, index: true },
  activePaymentKey: { type: String, unique: true, sparse: true, index: true },

  // Status: requested | processing | completed | failed
  status: {
    type: String,
    enum: ["requested", "processing", "completed", "failed"],
    default: "requested",
  },

  razorpayRefundId: { type: String },
  processedAt: { type: Date },
  failureReason: { type: String },

  // Who initiated (admin/customer)
  initiatedBy: { type: String, enum: ["customer", "admin", "system"] },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.model("Refund", refundSchema);
