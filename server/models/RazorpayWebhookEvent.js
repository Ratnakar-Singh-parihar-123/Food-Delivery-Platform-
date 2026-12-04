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
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.models.RazorpayWebhookEvent ||
  mongoose.model("RazorpayWebhookEvent", webhookEventSchema);
