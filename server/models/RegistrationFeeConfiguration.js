import mongoose from "mongoose";

const registrationFeeConfigurationSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, required: true, default: false },
    amountPaise: { type: Number, min: 0, required: true, default: 0 },
    qrImageUrl: { type: String, trim: true, maxlength: 500, default: "" },
    upiId: { type: String, trim: true, maxlength: 120, default: "" },
    supportedPaymentMethods: {
      type: [
        {
          type: String,
          enum: ["razorpay", "upi"],
        },
      ],
      default: () => ["razorpay"],
    },
    effectiveAt: { type: Date, required: true, default: Date.now, index: true },
    reason: { type: String, trim: true, maxlength: 500, required: true },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
  },
  { timestamps: true, versionKey: false },
);

registrationFeeConfigurationSchema.index({ effectiveAt: -1, createdAt: -1 });

export default mongoose.models.RegistrationFeeConfiguration ||
  mongoose.model(
    "RegistrationFeeConfiguration",
    registrationFeeConfigurationSchema,
  );
