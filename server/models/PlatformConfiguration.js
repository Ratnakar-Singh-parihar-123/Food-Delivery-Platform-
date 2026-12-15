import mongoose from "mongoose";

const channelSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    value: { type: String, trim: true, maxlength: 500, default: "" },
    description: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { _id: false },
);

const appDownloadSchema = new mongoose.Schema(
  {
    appId: { type: String, enum: ["customer", "vendor", "rider"], required: true },
    title: { type: String, trim: true, maxlength: 100, required: true },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    androidUrl: { type: String, trim: true, maxlength: 1000, default: "" },
    qrUrl: { type: String, trim: true, maxlength: 1000, default: "" },
    available: { type: Boolean, default: false },
  },
  { _id: false },
);

const platformConfigurationSchema = new mongoose.Schema(
  {
    key: { type: String, enum: ["operations"], required: true, unique: true },
    support: {
      phone: { type: channelSchema, default: () => ({}) },
      whatsapp: { type: channelSchema, default: () => ({}) },
      email: { type: channelSchema, default: () => ({}) },
      ticket: { type: channelSchema, default: () => ({}) },
      supportHours: { type: String, trim: true, maxlength: 300, default: "" },
      availableDays: { type: [{ type: String, trim: true, maxlength: 20 }], default: () => [] },
      instructions: { type: String, trim: true, maxlength: 2000, default: "" },
      conditions: { type: String, trim: true, maxlength: 2000, default: "" },
      emergency: { type: channelSchema, default: () => ({}) },
      updatedAt: { type: Date, default: null },
    },
    appDownloads: { type: [appDownloadSchema], default: () => [] },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.models.PlatformConfiguration ||
  mongoose.model("PlatformConfiguration", platformConfigurationSchema);
