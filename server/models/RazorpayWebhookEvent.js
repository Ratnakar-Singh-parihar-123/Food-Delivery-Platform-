import mongoose from "mongoose";

const webhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    event: { type: String, required: true },
    status: {
      type: String,
      enum: ["processing", "processed", "failed"],
      default: "processing",
    },
    failureReason: { type: String, default: "" },
    attempts: { type: Number, min: 0, default: 1 },
    leaseExpiresAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.models.RazorpayWebhookEvent ||
  mongoose.model("RazorpayWebhookEvent", webhookEventSchema);
