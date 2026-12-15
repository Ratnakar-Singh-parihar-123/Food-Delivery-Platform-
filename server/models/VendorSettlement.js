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
  settlementFrequency: {
    type: String,
    enum: ["per_order", "weekly"],
    default: "per_order",
    immutable: true,
    index: true,
  },
  preferenceEffectiveAt: { type: Date, default: null, immutable: true },
  eligibleAt: { type: Date, default: null, index: true },
  weeklySettlementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "WeeklyVendorSettlement",
    default: null,
    index: true,
  },

  grossAmount: { type: Number, required: true }, // vendor item subtotal before commission
  grossAmountPaise: { type: Number, min: 0, default: null },
  commission: { type: Number, required: true },
  commissionPaise: { type: Number, min: 0, default: null },
  commissionType: {
    type: String,
    enum: ["percentage", "fixed"],
    default: "percentage",
  },
  commissionRateBps: { type: Number, min: 0, max: 10000, default: 0 },
  commissionFixedAmount: { type: Number, min: 0, default: 0 },
  taxAmount: { type: Number, min: 0, default: 0 },
  taxPaise: { type: Number, min: 0, default: null },
  additionalCharges: { type: Number, min: 0, default: 0 },
  gatewayFeePaise: { type: Number, min: 0, default: null },
  gatewayTaxPaise: { type: Number, min: 0, default: null },
  financialSnapshot: { type: mongoose.Schema.Types.Mixed, immutable: true },
  refundAmount: { type: Number, default: 0 },
  refundAmountPaise: { type: Number, min: 0, default: 0 },
  vendorRefundAmount: { type: Number, default: 0 },
  vendorRefundAmountPaise: { type: Number, min: 0, default: 0 },
  refundIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Refund" }],
  netPayable: { type: Number, required: true }, // vendor subtotal - commission - vendor refund share
  basePayablePaise: { type: Number, min: 0, default: null },
  netPayablePaise: { type: Number, min: 0, default: null },
  adjustmentPaise: { type: Number, default: 0 },

  // Status: pending | eligible | processing | paid | failed | held | reversed
  status: {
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

  // Razorpay transfer details (if using Route)
  transferId: { type: String },
  holdCode: { type: String, default: "" },
  attemptCount: { type: Number, min: 0, default: 0 },
  attempts: {
    type: [
      new mongoose.Schema(
        {
          attemptId: { type: String, required: true },
          transferId: { type: String, default: "" },
          linkedAccountId: { type: String, default: "" },
          amountPaise: { type: Number, min: 0, required: true },
          routeFeePaise: { type: Number, min: 0, default: null },
          routeTaxPaise: { type: Number, min: 0, default: null },
          status: {
            type: String,
            enum: ["processing", "paid", "failed", "reversed"],
            default: "processing",
          },
          failureReason: { type: String, default: "" },
          createdAt: { type: Date, default: Date.now },
          processedAt: { type: Date, default: null },
          reversedAmountPaise: { type: Number, min: 0, default: 0 },
        },
        { _id: false },
      ),
    ],
    default: () => [],
  },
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
