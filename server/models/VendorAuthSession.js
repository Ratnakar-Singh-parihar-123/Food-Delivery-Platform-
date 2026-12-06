import mongoose from "mongoose";

const vendorAuthSessionSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    jti: { type: String, required: true, unique: true },
    clientType: {
      type: String,
      enum: ["web", "mobile", "other"],
      default: "other",
    },
    userAgent: { type: String, default: "", maxlength: 300 },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

vendorAuthSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
vendorAuthSessionSchema.index({ vendorId: 1, revokedAt: 1, createdAt: -1 });

export default mongoose.models.VendorAuthSession ||
  mongoose.model("VendorAuthSession", vendorAuthSessionSchema);
