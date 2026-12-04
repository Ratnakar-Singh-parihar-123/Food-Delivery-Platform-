// models/VendorCategory.js
import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    // Reference to Admin Global Category
    globalCategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FoodCategory",
      index: true,
    },
    globalCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FoodCategory",
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    icon: {
      type: String,
      default: null,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

// Pre-save hook to ensure globalCategory and globalCategoryId remain identical
categorySchema.pre("save", function (next) {
  if (this.globalCategoryId && !this.globalCategory) {
    this.globalCategory = this.globalCategoryId;
  } else if (this.globalCategory && !this.globalCategoryId) {
    this.globalCategoryId = this.globalCategory;
  }
  next();
});

// Compound unique indexes: prevent adding the same global category to a store multiple times
categorySchema.index(
  { vendorId: 1, globalCategoryId: 1 },
  { unique: true, sparse: true },
);
categorySchema.index(
  { vendorId: 1, globalCategory: 1 },
  { unique: true, sparse: true },
);
categorySchema.index({ vendorId: 1, name: 1 });
categorySchema.index({ vendorId: 1, isActive: 1 });

const Category =
  mongoose.models.Category || mongoose.model("Category", categorySchema);

export default Category;
