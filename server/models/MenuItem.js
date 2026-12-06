import mongoose from "mongoose";

const menuItemAddOnSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 60 },
    price: { type: Number, min: 0, required: true },
    required: { type: Boolean, default: false },
    maxQuantity: { type: Number, min: 1, max: 20, default: 1 },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: false },
);

const birthdayPackageSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    allowCustomMessage: { type: Boolean, default: false },
    maxCustomMessageLength: { type: Number, min: 1, max: 300, default: 120 },
  },
  { _id: false },
);

const menuItemSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    image: {
      type: String,
      default: "",
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isVeg: {
      type: Boolean,
      default: null,
    },
    variants: {
      type: [
        {
          name: { type: String, trim: true, maxlength: 60 },
          price: { type: Number, min: 0 },
        },
      ],
      default: () => [],
    },
    addOns: { type: [menuItemAddOnSchema], default: () => [] },
    birthdayPackage: {
      type: birthdayPackageSchema,
      default: () => ({ enabled: false }),
    },
    smartImportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorMenuImport",
      default: undefined,
    },
    smartImportItemId: {
      type: mongoose.Schema.Types.ObjectId,
      default: undefined,
    },
    preparationTime: {
      type: Number,
      default: 10, // minutes
      min: 1,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
    },
    foodCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FoodCategory",
      index: true,
    },
    isPopular: { type: Boolean, default: false },
    // Optional: customisations, add‑ons etc.
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

menuItemSchema.index({ vendorId: 1, categoryId: 1, sortOrder: 1 });
menuItemSchema.index(
  { vendorId: 1, smartImportId: 1, smartImportItemId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      smartImportId: { $type: "objectId" },
      smartImportItemId: { $type: "objectId" },
    },
  },
);

const MenuItem =
  mongoose.models.MenuItem || mongoose.model("MenuItem", menuItemSchema);
export default MenuItem;
