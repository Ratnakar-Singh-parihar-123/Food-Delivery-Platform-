import mongoose from "mongoose";

const riderEarningSchema = new mongoose.Schema({
  riderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Rider",
    required: true,
    index: true,
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    default: null,
    index: true,
  },
  amount: { type: Number, required: true },
  amountPaise: { type: Number, required: true, default: 0 },
  paymentMethod: {
    type: String,
    enum: ["online", "cash", ""],
    default: "",
  },
  ratesSnapshot: {
    basePaise: { type: Number, min: 0, default: 0 },
    perKmPaise: { type: Number, min: 0, default: 0 },
    minimumPaise: { type: Number, min: 0, default: 0 },
    incentivePaise: { type: Number, min: 0, default: 0 },
    distanceMilliKm: { type: Number, min: 0, default: 0 },
    distanceDefinition: { type: String, default: "vendor_to_customer" },
  },

  // Status: pending | eligible | paid | reversed
  status: {
    type: String,
    enum: ["pending", "eligible", "paid", "reversed"],
    default: "pending",
    index: true,
  },

  earningType: {
    type: String,
    enum: ["delivery", "bonus", "incentive", "penalty", "adjustment"],
    default: "delivery",
    index: true,
  },
  referenceId: { type: String, trim: true, default: "" },
  description: { type: String, trim: true, maxlength: 300, default: "" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
  earnedAt: { type: Date, default: Date.now, index: true },

  // If paid via weekly payout
  payoutId: { type: mongoose.Schema.Types.ObjectId, ref: "RiderPayout", default: null },

  // For reversal/cancellation
  reversalReason: { type: String },
  reversedAt: { type: Date },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Unique per delivery order to avoid duplication while allowing standalone bonuses/incentives/penalties.
riderEarningSchema.index(
  { orderId: 1, riderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      earningType: "delivery",
      orderId: { $type: "objectId" },
    },
  },
);
riderEarningSchema.index({ riderId: 1, earnedAt: -1 });
riderEarningSchema.index({ riderId: 1, status: 1, payoutId: 1 });

export default mongoose.models.RiderEarning ||
  mongoose.model("RiderEarning", riderEarningSchema);
