import mongoose from "mongoose";

const vendorRegistrationPaymentSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    amountPaise: { type: Number, min: 1, required: true },
    paymentMethod: {
      type: String,
      enum: ["razorpay", "upi"],
      default: "razorpay",
    },
    providerOrderId: { type: String, trim: true, default: "" },
    providerPaymentId: { type: String, trim: true, default: undefined },
    signatureVerified: { type: Boolean, default: false },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 128,
      required: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: ["pending", "verified", "failed", "refunded"],
      default: "pending",
      index: true,
    },
    verifiedAt: { type: Date, default: null },
    failureReason: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true, versionKey: false },
);

vendorRegistrationPaymentSchema.index(
  { vendorId: 1, idempotencyKey: 1 },
  { unique: true },
);
vendorRegistrationPaymentSchema.index(
  { providerPaymentId: 1 },
  { unique: true, sparse: true },
);

export default mongoose.models.VendorRegistrationPayment ||
  mongoose.model("VendorRegistrationPayment", vendorRegistrationPaymentSchema);
