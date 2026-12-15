import mongoose from "mongoose";

const financialLedgerSchema = new mongoose.Schema({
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
  vendorType: {
    type: String,
    enum: ["vendor", "tiffinHouse"],
    default: "vendor",
  },
  paymentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Payment",
    required: true,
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
  riderId: { type: mongoose.Schema.Types.ObjectId, ref: "Rider" }, // optional if no rider

  // Breakdowns
  customerPaid: { type: Number, required: true },
  grossAmount: { type: Number, default: 0 },
  vendorAmount: { type: Number, required: true },
  commissionAmount: { type: Number, default: 0 },
  commissionType: {
    type: String,
    enum: ["percentage", "fixed"],
    default: "percentage",
  },
  commissionRateBps: { type: Number, min: 0, max: 10000, default: 0 },
  commissionFixedAmount: { type: Number, min: 0, default: 0 },
  platformFeeAmount: { type: Number, min: 0, default: 0 },
  taxAmount: { type: Number, min: 0, default: 0 },
  additionalCharges: { type: Number, min: 0, default: 0 },
  platformCommission: { type: Number, required: true },
  riderEarning: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  refund: { type: Number, default: 0 },
  adjustment: { type: Number, default: 0 },
  paymentStatus: {
    type: String,
    enum: ["pending", "paid", "partially_refunded", "refunded", "failed"],
    default: "paid",
  },
  refundStatus: {
    type: String,
    enum: ["none", "pending", "partially_refunded", "refunded"],
    default: "none",
  },
  settlementStatus: {
    type: String,
    enum: [
      "pending",
      "eligible",
      "batched",
      "processing",
      "paid",
      "failed",
      "held",
      "reversed",
      "partially_reversed",
    ],
    default: "pending",
  },
  financialSnapshot: { type: mongoose.Schema.Types.Mixed, immutable: true },

  // Status: 'active' | 'refunded' | 'adjusted'
  status: {
    type: String,
    enum: ["active", "refunded", "adjusted"],
    default: "active",
  },

  // Reference to refund if any
  refundId: { type: mongoose.Schema.Types.ObjectId, ref: "Refund" },
  refundIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Refund" }],

  // Timestamps
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Unique index to prevent duplicate ledger entries per order
financialLedgerSchema.index({ orderId: 1, paymentId: 1 }, { unique: true });

export default mongoose.model("FinancialLedger", financialLedgerSchema);
