import mongoose from "mongoose";

const vendorRegistrationFeeExemptionSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      unique: true,
    },
    exempt: { type: Boolean, required: true, default: true },
    reason: { type: String, trim: true, maxlength: 500, required: true },
    effectiveAt: { type: Date, required: true, default: Date.now },
    grantedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.models.VendorRegistrationFeeExemption ||
  mongoose.model(
    "VendorRegistrationFeeExemption",
    vendorRegistrationFeeExemptionSchema,
  );
