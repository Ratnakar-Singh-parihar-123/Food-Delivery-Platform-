import mongoose from "mongoose";

const transferAttemptSchema = new mongoose.Schema(
  {
    attemptId: { type: mongoose.Schema.Types.ObjectId, required: true },
    idempotencyKey: { type: String, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    transferId: { type: String, default: "" },
    referenceId: { type: String, required: true },
    initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
    status: {
      type: String,
      enum: ["processing", "completed", "failed", "partially_reversed", "reversed"],
      default: "processing",
    },
    reversedAmountPaise: { type: Number, min: 0, default: 0 },
    failureReason: { type: String, default: "", maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
    initiatedAt: { type: Date, default: Date.now },
    processedAt: { type: Date, default: null },
  },
  { _id: false },
);

const roomReservationSettlementSchema = new mongoose.Schema(
  {
    roomReservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RoomReservation",
      required: true,
      unique: true,
    },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true, index: true },
    razorpayPaymentId: { type: String, required: true, unique: true },
    grossAmountPaise: { type: Number, required: true, min: 0 },
    commissionPaise: { type: Number, required: true, min: 0 },
    refundAmountPaise: { type: Number, min: 0, default: 0 },
    settledAmountPaise: { type: Number, min: 0, default: 0 },
    remainingSettlementPaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["pending", "approved", "processing", "completed", "failed", "reversed", "cancelled"],
      default: "pending",
      index: true,
    },
    attempts: { type: [transferAttemptSchema], default: () => [] },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    approvedAt: { type: Date, default: null },
    failureReason: { type: String, default: "", maxlength: 500 },
    failedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

roomReservationSettlementSchema.index({ vendorId: 1, status: 1, createdAt: -1 });
roomReservationSettlementSchema.index({ "attempts.transferId": 1 }, { sparse: true });
roomReservationSettlementSchema.index({ "attempts.referenceId": 1 }, { sparse: true });
roomReservationSettlementSchema.index({ "attempts.idempotencyKey": 1 }, { sparse: true });

export default mongoose.models.RoomReservationSettlement ||
  mongoose.model("RoomReservationSettlement", roomReservationSettlementSchema);
