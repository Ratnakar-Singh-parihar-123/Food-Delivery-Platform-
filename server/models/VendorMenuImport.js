import mongoose from "mongoose";

const menuImportVariantSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 60 },
    price: { type: Number, min: 0 },
  },
  { _id: false },
);

const menuImportItemSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 120 },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    price: { type: Number, min: 0, default: null },
    categoryText: { type: String, trim: true, default: "", maxlength: 80 },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    categoryKind: {
      type: String,
      enum: ["vendor", "global", null],
      default: null,
    },
    categoryConfidence: { type: Number, min: 0, max: 1, default: 0 },
    confidence: { type: Number, min: 0, max: 1, default: 0 },
    selected: { type: Boolean, default: false },
    reviewStatus: {
      type: String,
      enum: [
        "needs_review",
        "missing_price",
        "low_confidence",
        "possible_duplicate",
      ],
      default: "needs_review",
    },
    duplicateMenuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MenuItem",
      default: null,
    },
    duplicateInDocument: { type: Boolean, default: false },
    isVeg: { type: Boolean, default: null },
    variants: { type: [menuImportVariantSchema], default: () => [] },
    addOns: { type: [menuImportVariantSchema], default: () => [] },
    pageNumber: { type: Number, min: 1, default: null },
    documentIndex: { type: Number, min: 0, default: 0 },
    image: { type: String, trim: true, default: "" },
    preparationTime: { type: Number, min: 1, max: 1440, default: null },
    approved: { type: Boolean, default: false },
    imported: { type: Boolean, default: false },
    importedMenuItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MenuItem",
      default: null,
    },
    importError: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

const menuImportDocumentSchema = new mongoose.Schema(
  {
    originalName: { type: String, trim: true, required: true, maxlength: 180 },
    storagePath: { type: String, required: true, select: false },
    mimeType: {
      type: String,
      enum: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
      required: true,
    },
    size: { type: Number, min: 1, required: true },
    sha256: { type: String, required: true },
    pageCount: { type: Number, min: 0, default: 0 },
  },
  { _id: false },
);

const vendorMenuImportSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: ["documents", "manual"],
      default: "documents",
    },
    documentHash: { type: String, required: true },
    documents: { type: [menuImportDocumentSchema], required: true },
    items: { type: [menuImportItemSchema], default: () => [] },
    skippedCount: { type: Number, min: 0, default: 0 },
    skippedReasons: { type: [String], default: () => [] },
    status: {
      type: String,
      enum: [
        "queued",
        "processing",
        "importing",
        "review_ready",
        "partially_imported",
        "imported",
        "failed",
      ],
      default: "queued",
      index: true,
    },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    processingMessage: { type: String, trim: true, default: "" },
    errorMessage: { type: String, trim: true, default: "" },
    attempts: { type: Number, min: 0, default: 0 },
    workerId: { type: String, default: "" },
    leaseExpiresAt: { type: Date, default: null },
    processedAt: { type: Date, default: null },
    sourceExpiresAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

vendorMenuImportSchema.index(
  { vendorId: 1, documentHash: 1 },
  { unique: true },
);
vendorMenuImportSchema.index({ vendorId: 1, createdAt: -1 });
vendorMenuImportSchema.index({ status: 1, leaseExpiresAt: 1, createdAt: 1 });

const VendorMenuImport =
  mongoose.models.VendorMenuImport ||
  mongoose.model("VendorMenuImport", vendorMenuImportSchema);

export default VendorMenuImport;
