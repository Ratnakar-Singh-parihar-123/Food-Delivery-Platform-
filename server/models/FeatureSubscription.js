import mongoose from "mongoose";

const featureSubscriptionSchema = new mongoose.Schema(
  {
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    featureKey: {
      type: String,
      enum: ["table_booking", "event_booking"],
      required: true,
      index: true,
    },
    planType: {
      type: String,
      enum: ["one_time", "monthly", "quarterly", "yearly", "custom"],
      required: true,
    },
    amountPaise: { type: Number, min: 0, required: true },
    validityDays: { type: Number, min: 1, max: 3650, required: true },
    activationMode: {
      type: String,
      enum: ["manual", "payment"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending_payment", "active", "expired", "failed"],
      required: true,
      index: true,
    },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    payment: {
      status: {
        type: String,
        enum: ["not_required", "pending", "order_created", "paid", "failed"],
        required: true,
      },
      currency: { type: String, enum: ["INR"], default: "INR" },
      razorpayOrderId: { type: String, default: "" },
      razorpayPaymentId: { type: String, default: "" },
      signatureVerified: { type: Boolean, default: false },
      paidAt: { type: Date, default: null },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
    renewedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FeatureSubscription",
      default: null,
    },
  },
  { timestamps: true, versionKey: false },
);

featureSubscriptionSchema.index({ vendor: 1, featureKey: 1, createdAt: -1 });
featureSubscriptionSchema.index(
  { "payment.razorpayOrderId": 1 },
  { unique: true, sparse: true },
);

export default mongoose.models.FeatureSubscription ||
  mongoose.model("FeatureSubscription", featureSubscriptionSchema);
