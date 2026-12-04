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
    reference: { type: String, trim: true, maxlength: 120, default: "" },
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

export default mongoose.models.RiderCashRemittance ||
  mongoose.model("RiderCashRemittance", riderCashRemittanceSchema);
