import mongoose from "mongoose";

export const RECEIVING_ACCOUNT_PURPOSES = [
  "vendor_settlements",
  "rider_cod",
  "subscriptions",
  "customer_orders",
];

const platformReceivingAccountSchema = new mongoose.Schema(
  {
    accountHolderName: { type: String, trim: true, required: true, maxlength: 120 },
    bankName: { type: String, trim: true, required: true, maxlength: 120 },
    accountNumberEncrypted: { type: String, required: true, select: false },
    accountNumberLast4: { type: String, required: true, select: false },
    ifscCode: {
      type: String,
      trim: true,
      uppercase: true,
      required: true,
      match: /^[A-Z]{4}0[A-Z0-9]{6}$/,
    },
    branch: { type: String, trim: true, default: "", maxlength: 120 },
    accountType: {
      type: String,
      enum: ["savings", "current"],
      required: true,
    },
    purposes: {
      type: [{ type: String, enum: RECEIVING_ACCOUNT_PURPOSES }],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: "At least one receiving purpose is required",
      },
    },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      index: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
  },
  { timestamps: true, versionKey: false },
);

platformReceivingAccountSchema.index({ purposes: 1, status: 1 });

export default mongoose.models.PlatformReceivingAccount ||
  mongoose.model("PlatformReceivingAccount", platformReceivingAccountSchema);
