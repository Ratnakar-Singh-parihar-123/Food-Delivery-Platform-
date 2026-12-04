import mongoose from "mongoose";

const transferAttemptSchema = new mongoose.Schema(
  {
    attemptId: { type: mongoose.Schema.Types.ObjectId, required: true },
    idempotencyKey: { type: String, required: true, maxlength: 100 },
    amountPaise: { type: Number, min: 1, required: true },
    referenceId: { type: String, required: true },
    transferId: { type: String, default: "" },
    status: {
      type: String,
      enum: ["processing", "completed", "failed"],
      default: "processing",
    },
    initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
    initiatedAt: { type: Date, required: true },
    processedAt: { type: Date, default: null },
    failureReason: { type: String, default: "" },
  },
  { _id: false },
);

const eventSettlementSchema = new mongoose.Schema(
  {
    eventBookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventBooking",
      required: true,
    },
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    razorpayPaymentId: { type: String, required: true },
    grossAmountPaise: { type: Number, min: 0, required: true },
    commissionType: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true,
    },
    commissionRateBps: { type: Number, min: 0, max: 10000, default: 0 },
    commissionFixedPaise: { type: Number, min: 0, default: 0 },
    commissionPaise: { type: Number, min: 0, required: true },
    taxPaise: { type: Number, min: 0, default: 0 },
    additionalChargesPaise: { type: Number, min: 0, default: 0 },
    vendorPayablePaise: { type: Number, min: 0, required: true },
    refundAmountPaise: { type: Number, min: 0, default: 0 },
    vendorRefundAmountPaise: { type: Number, min: 0, default: 0 },
    settledAmountPaise: { type: Number, min: 0, default: 0 },
    remainingSettlementPaise: { type: Number, min: 0, required: true },
    financialSnapshot: { type: mongoose.Schema.Types.Mixed, immutable: true },
    status: {
      type: String,
      enum: [
        "pending",
        "approved",
        "processing",
        "completed",
        "failed",
        "cancelled",
      ],
      default: "pending",
      index: true,
    },
    attempts: { type: [transferAttemptSchema], default: () => [] },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    approvedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    cancelledAt: { type: Date, default: null },
    failureReason: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, versionKey: false },
);

eventSettlementSchema.index({ eventBookingId: 1 }, { unique: true });
eventSettlementSchema.index({ razorpayPaymentId: 1 }, { unique: true });
eventSettlementSchema.index({ vendorId: 1, createdAt: -1 });
eventSettlementSchema.index({ status: 1, createdAt: -1 });
eventSettlementSchema.index(
  { "attempts.idempotencyKey": 1 },
  { unique: true, sparse: true },
);

export default mongoose.model("EventSettlement", eventSettlementSchema);
