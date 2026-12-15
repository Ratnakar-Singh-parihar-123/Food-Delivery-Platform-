import mongoose from "mongoose";

const vendorServiceAreaRequestSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    name: { type: String, trim: true, required: true, maxlength: 120 },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    radiusMetres: { type: Number, min: 100, max: 50000, required: true },
    pinCodes: {
      type: [{ type: String, trim: true, match: /^\d{6}$/ }],
      default: () => [],
    },
    localities: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      default: () => [],
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: "" },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    reviewedAt: { type: Date, default: null },
    resubmittedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorServiceAreaRequest",
      default: null,
    },
  },
  { timestamps: true, versionKey: false },
);

vendorServiceAreaRequestSchema.index({ vendorId: 1, status: 1, createdAt: -1 });

export default mongoose.models.VendorServiceAreaRequest ||
  mongoose.model("VendorServiceAreaRequest", vendorServiceAreaRequestSchema);
