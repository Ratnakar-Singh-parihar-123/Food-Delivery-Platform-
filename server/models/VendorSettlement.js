import mongoose from "mongoose";

const vendorSettlementSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Vendor",
    required: true,
    index: true,
  },
  vendorType: {
    type: String,
    enum: ["vendor", "tiffinHouse"],
    default: "vendor",
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    required: true,
  },
  paymentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Payment",
    required: true,
  },

  grossAmount: { type: Number, required: true }, // vendor item subtotal before commission
  commission: { type: Number, required: true },
  commissionType: {
    type: String,
    enum: ["percentage", "fixed"],
    default: "percentage",
  },
  commissionRateBps: { type: Number, min: 0, max: 10000, default: 0 },
  commissionFixedAmount: { type: Number, min: 0, default: 0 },
  taxAmount: { type: Number, min: 0, default: 0 },
  additionalCharges: { type: Number, min: 0, default: 0 },
  financialSnapshot: { type: mongoose.Schema.Types.Mixed, immutable: true },
  refundAmount: { type: Number, default: 0 },
  vendorRefundAmount: { type: Number, default: 0 },
  refundIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Refund" }],
  netPayable: { type: Number, required: true }, // vendor subtotal - commission - vendor refund share

  // Status: pending | eligible | processing | paid | failed | held | reversed
  status: {
    type: String,
    enum: [
      "pending",
      "eligible",
      "processing",
      "paid",
      "failed",
      "held",
      "reversed",
    ],
    default: "pending",
  },

  // Razorpay transfer details (if using Route)
  transferId: { type: String },
  processedAt: { type: Date },
  failureReason: { type: String },

  // Who processed (admin)
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// To prevent duplicate settlement per order
vendorSettlementSchema.index({ orderId: 1 }, { unique: true });

export default mongoose.model("VendorSettlement", vendorSettlementSchema);
