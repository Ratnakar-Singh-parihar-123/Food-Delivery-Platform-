import VendorCategory from "../models/VendorCategory.js";
import FoodCategory from "../models/FoodCategory.js";

export async function getMenuImportCategoryOptions(vendorId) {
  const [vendorCategories, globalCategories] = await Promise.all([
    VendorCategory.find({ vendorId, isActive: true })
      .select("name globalCategoryId globalCategory")
      .populate("globalCategoryId", "name")
      .populate("globalCategory", "name")
      .lean(),
    FoodCategory.find({
      $and: [
        { $or: [{ status: "Active" }, { isActive: true }] },
        { status: { $ne: "Inactive" } },
        { isActive: { $ne: false } },
      ],
    })
      .select("name")
      .lean(),
  ]);

  const vendorOptions = vendorCategories.map((category) => ({
    id: category._id,
    kind: "vendor",
    name: category.name,
    globalName:
      category.globalCategoryId?.name || category.globalCategory?.name || "",
  }));
  const globalOptions = globalCategories.map((category) => ({
    id: category._id,
    kind: "global",
    name: category.name,
    globalName: category.name,
  }));
  return [...vendorOptions, ...globalOptions];
}
