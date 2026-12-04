// models/FoodCategory.js (Global Category)
import mongoose from "mongoose";

const foodCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
      unique: true,
    },
    slug: {
      type: String,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    icon: {
      type: String, // emoji or fallback icon
      default: "🍽️",
    },
    image: {
      type: String, // banner or thumbnail URL
      default: "",
    },
    type: {
      type: String,
      enum: ["Food", "Beverage", "Dessert", "Other"],
      default: "Food",
      index: true,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

// Pre-save hook: generate slug and keep status / isActive in sync

foodCategorySchema.pre("save", function () {
  // Generate slug
  if (this.name && (this.isModified("name") || !this.slug)) {
    this.slug = this.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
  }

  // Keep status and isActive synchronized
  if (this.isModified("status")) {
    this.isActive = this.status === "Active";
  } else if (this.isModified("isActive")) {
    this.status = this.isActive ? "Active" : "Inactive";
  }
});

const FoodCategory =
  mongoose.models.FoodCategory ||
  mongoose.model("FoodCategory", foodCategorySchema);

export default FoodCategory;
