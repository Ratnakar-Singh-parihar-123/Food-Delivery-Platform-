import mongoose from "mongoose";

const riderCashRemittanceSchema = new mongoose.Schema(
  {
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rider",
      required: true,
      index: true,
    },
    amountPaise: { type: Number, min: 1, required: true },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 128,
      immutable: true,
    },
    reference: { type: String, trim: true, maxlength: 120, default: "" },
    notes: { type: String, trim: true, maxlength: 300, default: "" },
    allocations: [
      {
        collectionId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "RiderCashCollection",
          required: true,
        },
        amountPaise: { type: Number, min: 1, required: true },
      },
    ],
    status: {
      type: String,
      enum: ["pending", "processing", "confirmed", "rejected"],
      default: "pending",
      index: true,
    },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
    processedAt: { type: Date },
    failureReason: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

riderCashRemittanceSchema.index(
  { riderId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);

export default mongoose.models.RiderCashRemittance ||
  mongoose.model("RiderCashRemittance", riderCashRemittanceSchema);
