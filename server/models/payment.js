// models/payment.js
import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    parentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParentOrder",
      default: null,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
    },
    razorpayOrderId: { type: String, required: true, index: true },
    razorpayPaymentId: { type: String },
    amount: { type: Number, required: true },
    amountPaise: { type: Number, min: 0 },
    vendorAllocations: [
      {
        subOrderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
        vendorId: { type: mongoose.Schema.Types.ObjectId },
        vendorType: { type: String, enum: ["vendor", "tiffinHouse"] },
        amountPaise: { type: Number, min: 0 },
        vendorPayablePaise: { type: Number, min: 0 },
        commissionPaise: { type: Number, min: 0 },
      },
    ],
    currency: { type: String, default: "INR" },
    paymentMethod: { type: String },
    status: {
      type: String,
      enum: [
        "created",
        "pending",
        "authorized",
        "processing",
        "captured",
        "failed",
        "refunded",
        "partially_refunded",
        "reversed",
      ],
      default: "created",
      index: true,
    },
    capturedAt: { type: Date },
    gatewayFeePaise: { type: Number, min: 0, default: null },
    gatewayTaxPaise: { type: Number, min: 0, default: null },
    failureReason: { type: String },
    refunds: [
      {
        razorpayRefundId: { type: String },
        amount: { type: Number },
        status: { type: String, enum: ["processing", "completed", "failed"] },
        processedAt: { type: Date },
      },
    ],
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Unique index on razorpayPaymentId (only when present)
paymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });

export default mongoose.model("Payment", paymentSchema);
