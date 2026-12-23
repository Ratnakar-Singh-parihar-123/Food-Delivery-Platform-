import mongoose from "mongoose";

const riderPayoutSchema = new mongoose.Schema({
  riderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Rider",
    required: true,
    index: true,
  },

  referenceId: { type: String, trim: true, default: "", index: true },

  // Period: weekly (Monday–Sunday)
  periodStart: { type: Date, required: true },
  periodEnd: { type: Date, required: true },

  grossEarnings: { type: Number, required: true }, // sum of eligible earnings
  adjustments: { type: Number, default: 0 }, // bonuses, penalties, refunds
  netPayable: { type: Number, required: true }, // gross + adjustments
  earningsCount: { type: Number, default: 0, min: 0 },

  // Status: pending | approved | processing | paid | failed | rejected | cancelled
  status: {
    type: String,
    enum: ["pending", "approved", "processing", "paid", "failed", "rejected", "cancelled"],
    default: "pending",
    index: true,
  },

  // Razorpay payout ID or bank transfer reference
  payoutId: { type: String, trim: true, default: "" },
  paymentReference: { type: String, trim: true, default: "" },
  notes: { type: String, trim: true, maxlength: 500, default: "" },
  processedAt: { type: Date, default: null },
  failureReason: { type: String, default: "" },
  rejectionReason: { type: String, default: "" },

  approvedAt: { type: Date, default: null },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
  rejectedAt: { type: Date, default: null },
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
  paidAt: { type: Date, default: null },
  paidBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },

  // Admin who processed
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

riderPayoutSchema.index(
  { riderId: 1, periodStart: 1, periodEnd: 1 },
  { unique: true },
);

export default mongoose.models.RiderPayout ||
  mongoose.model("RiderPayout", riderPayoutSchema);
