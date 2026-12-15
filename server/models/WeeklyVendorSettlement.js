import mongoose from "mongoose";

const orderBreakdownSchema = new mongoose.Schema(
  {
    settlementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorSettlement",
      required: true,
      immutable: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      immutable: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
      immutable: true,
    },
    grossAmountPaise: { type: Number, min: 0, required: true, immutable: true },
    commissionPaise: { type: Number, min: 0, required: true, immutable: true },
    refundAdjustmentPaise: { type: Number, min: 0, required: true, immutable: true },
    otherAdjustmentPaise: { type: Number, required: true, immutable: true },
    netPayablePaise: { type: Number, required: true, immutable: true },
  },
  { _id: false },
);

const payoutAttemptSchema = new mongoose.Schema(
  {
    attemptId: { type: String, required: true },
    idempotencyKey: { type: String, required: true },
    providerReference: { type: String, required: true },
    providerPayoutId: { type: String, default: "" },
    status: {
      type: String,
      enum: ["processing", "paid", "failed", "reversed"],
      default: "processing",
    },
    failureCode: { type: String, default: "" },
    failureReason: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { _id: false },
);

const weeklyVendorSettlementSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      immutable: true,
      index: true,
    },
    vendorType: {
      type: String,
      enum: ["vendor"],
      default: "vendor",
      immutable: true,
    },
    periodKey: { type: String, required: true, immutable: true },
    periodStart: { type: Date, required: true, immutable: true },
    periodEnd: { type: Date, required: true, immutable: true },
    orderBreakdown: {
      type: [orderBreakdownSchema],
      required: true,
      immutable: true,
    },
    grossAmountPaise: { type: Number, min: 0, required: true, immutable: true },
    commissionPaise: { type: Number, min: 0, required: true, immutable: true },
    refundAdjustmentPaise: { type: Number, min: 0, required: true, immutable: true },
    otherAdjustmentPaise: { type: Number, required: true, immutable: true },
    netPayablePaise: { type: Number, min: 0, required: true, immutable: true },
    status: {
      type: String,
      enum: ["eligible", "processing", "paid", "failed", "held", "reversed"],
      default: "eligible",
      index: true,
    },
    holdCode: { type: String, default: "" },
    providerPayoutId: { type: String, default: "" },
    providerReference: { type: String, default: "" },
    providerStatus: { type: String, default: "" },
    providerUtr: { type: String, default: "" },
    providerMode: { type: String, default: "" },
    bankAccountLast4: { type: String, default: "" },
    payoutAttempts: { type: [payoutAttemptSchema], default: () => [] },
    processedAt: { type: Date, default: null },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    failureReason: { type: String, default: "" },
  },
  { timestamps: true, versionKey: false },
);

weeklyVendorSettlementSchema.index(
  { vendorId: 1, periodKey: 1 },
  { unique: true },
);
weeklyVendorSettlementSchema.index(
  { providerPayoutId: 1 },
  { unique: true, partialFilterExpression: { providerPayoutId: { $type: "string", $gt: "" } } },
);
weeklyVendorSettlementSchema.index(
  { providerReference: 1 },
  { unique: true, partialFilterExpression: { providerReference: { $type: "string", $gt: "" } } },
);

export default mongoose.models.WeeklyVendorSettlement ||
  mongoose.model("WeeklyVendorSettlement", weeklyVendorSettlementSchema);
