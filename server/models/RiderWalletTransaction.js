import mongoose from "mongoose";

const riderWalletTransactionSchema = new mongoose.Schema(
  {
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
    earningId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RiderEarning",
      default: null,
    },
    payoutId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RiderPayout",
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: [
        "delivery_earning",
        "bonus",
        "incentive",
        "penalty",
        "adjustment",
        "payout_reserve",
        "payout_paid",
        "payout_release",
        "cod_collected",
        "cod_remitted",
      ],
      required: true,
      index: true,
    },
    direction: {
      type: String,
      enum: ["credit", "debit"],
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      enum: ["online", "cash", "bank_transfer", "system", ""],
      default: "",
    },
    referenceId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true, versionKey: false },
);

riderWalletTransactionSchema.index({ riderId: 1, createdAt: -1 });
riderWalletTransactionSchema.index({ riderId: 1, type: 1, createdAt: -1 });

export default mongoose.models.RiderWalletTransaction ||
  mongoose.model("RiderWalletTransaction", riderWalletTransactionSchema);
