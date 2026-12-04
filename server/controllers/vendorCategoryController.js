// controllers/vendorCategoryController.js
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import FoodCategory from "../models/FoodCategory.js";
import Category from "../models/VendorCategory.js";
import MenuItem from "../models/MenuItem.js";

/**
 * GET /vendor/global-categories
 * Returns active Global Categories that can be assigned to the vendor store
 */
export const getVendorAvailableGlobalCategories = asyncHandler(
  async (req, res) => {
    const vendorId = req.vendor?._id || req.vendor?.id;
    const { search = "", type = "" } = req.query;

    const query = {
      $and: [
        {
          $or: [
            { status: "Active" },
            { isActive: true },
          ],
        },
        { status: { $ne: "Inactive" } },
        { isActive: { $ne: false } },
      ],
    };

    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$and.push({
        $or: [
          { name: { $regex: escaped, $options: "i" } },
          { description: { $regex: escaped, $options: "i" } },
        ],
      });
    }

    if (type && type !== "all") {
      query.$and.push({ type });
    }

    const globalCategories = await FoodCategory.find(query)
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    // Check which ones are already assigned to this vendor
    const assignedCategories = await Category.find({ vendorId }).lean();

    const assignedMap = new Map();
    assignedCategories.forEach((cat) => {
      const key = (cat.globalCategoryId || cat.globalCategory)?.toString();
      if (key) {
        assignedMap.set(key, cat);
      }
    });

    const result = globalCategories.map((gc) => {
      const assigned = assignedMap.get(gc._id.toString());
      return {
        ...gc,
        isAssigned: Boolean(assigned),
        vendorCategoryId: assigned?._id || null,
        vendorCategoryActive: assigned?.isActive ?? null,
      };
    });

    res.json({
      success: true,
      data: result,
      categories: result,
      total: result.length,
    });
  },
);

/**
 * GET /vendor/my-categories
 * Returns all categories assigned to this vendor's store
 */
export const getVendorMyCategories = asyncHandler(async (req, res) => {
  const vendorId = req.vendor?._id || req.vendor?.id;
  const { search = "" } = req.query;

  const categories = await Category.find({ vendorId })
    .populate("globalCategoryId")
    .populate("globalCategory")
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  // Aggregate menu item count per category for this vendor
  const categoryIds = categories.map((c) => c._id);
  const itemCounts = categoryIds.length
    ? await MenuItem.aggregate([
        { $match: { vendorId: req.vendor._id, categoryId: { $in: categoryIds } } },
        { $group: { _id: "$categoryId", count: { $sum: 1 } } },
      ])
    : [];

  const countMap = new Map(
    itemCounts.map((ic) => [ic._id.toString(), ic.count]),
  );

  let result = categories.map((cat) => {
    const globalCat = cat.globalCategoryId || cat.globalCategory;
    const isAdminInactive =
      globalCat?.status === "Inactive" || globalCat?.isActive === false;

    return {
      ...cat,
      globalCategory: globalCat || null,
      globalCategoryId: globalCat?._id || cat.globalCategoryId || null,
      name: cat.name || globalCat?.name || "Unnamed Category",
      image: globalCat?.image || cat.icon || "",
      type: globalCat?.type || "Food",
      itemCount: countMap.get(cat._id.toString()) || 0,
      isAdminInactive,
    };
  });

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    result = result.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q),
    );
  }

  res.json({
    success: true,
    data: { categories: result },
    categories: result,
    total: result.length,
  });
});

/**
 * POST /vendor/my-categories
 * Assigns one or more active Global Categories to this vendor's store
 */
export const addVendorMyCategories = asyncHandler(async (req, res) => {
  const vendorId = req.vendor?._id || req.vendor?.id;
  const rawIds = req.body.globalCategoryIds || req.body.globalCategoryId;

  const ids = (Array.isArray(rawIds) ? rawIds : [rawIds]).filter(Boolean);

  if (ids.length === 0) {
    throw new ApiError(400, "Please select at least one global category to add");
  }

  // 1. Verify global categories exist and are ACTIVE
  const globalCats = await FoodCategory.find({
    _id: { $in: ids },
    $and: [
      {
        $or: [
          { status: "Active" },
          { isActive: true },
        ],
      },
      { status: { $ne: "Inactive" } },
      { isActive: { $ne: false } },
    ],
  });

  if (globalCats.length === 0) {
    throw new ApiError(
      400,
      "None of the selected categories are active or available for assignment",
    );
  }

  // 2. Check which categories are already added to this vendor store
  const existingAssigned = await Category.find({
    vendorId,
    $or: [
      { globalCategoryId: { $in: ids } },
      { globalCategory: { $in: ids } },
    ],
  });

  const existingGlobalIds = new Set(
    existingAssigned.map((c) =>
      (c.globalCategoryId || c.globalCategory)?.toString(),
    ),
  );

  const categoriesToAdd = globalCats.filter(
    (gc) => !existingGlobalIds.has(gc._id.toString()),
  );

  if (categoriesToAdd.length === 0) {
    throw new ApiError(
      409,
      "All selected categories have already been added to your store",
    );
  }

  // 3. Create VendorCategory records
  const newDocs = categoriesToAdd.map((gc) => ({
    vendorId,
    globalCategoryId: gc._id,
    globalCategory: gc._id,
    name: gc.name,
    description: gc.description || "",
    icon: gc.image || gc.icon || null,
    isActive: true,
    sortOrder: gc.displayOrder || 0,
  }));

  const createdCategories = await Category.insertMany(newDocs);

  res.status(201).json({
    success: true,
    data: createdCategories,
    message: `Successfully added ${createdCategories.length} category(s) to your store`,
  });
});

/**
 * PATCH /vendor/my-categories/:id/status
 * Toggles or updates store category status (Active / Inactive)
 */
export const patchVendorMyCategoryStatus = asyncHandler(async (req, res) => {
  const vendorId = req.vendor?._id || req.vendor?.id;
  const { id } = req.params;

  const category = await Category.findOne({ _id: id, vendorId });
  if (!category) {
    throw new ApiError(
      404,
      "Category not found or does not belong to your store",
    );
  }

  if (req.body.isActive !== undefined) {
    category.isActive =
      req.body.isActive === "true" || req.body.isActive === true;
  } else {
    category.isActive = !category.isActive;
  }

  await category.save();

  res.json({
    success: true,
    data: category,
    message: `Category "${category.name}" is now ${
      category.isActive ? "active" : "inactive"
    }`,
  });
});

/**
 * DELETE /vendor/my-categories/:id
 * Removes category from store if no dependent food items exist
 */
export const deleteVendorMyCategory = asyncHandler(async (req, res) => {
  const vendorId = req.vendor?._id || req.vendor?.id;
  const { id } = req.params;

  const category = await Category.findOne({ _id: id, vendorId });
  if (!category) {
    throw new ApiError(
      404,
      "Category not found or does not belong to your store",
    );
  }

  // Check dependent menu items
  const itemCount = await MenuItem.countDocuments({
    vendorId,
    categoryId: id,
  });

  if (itemCount > 0) {
    throw new ApiError(
      400,
      `Cannot remove "${category.name}": you have ${itemCount} food item(s) in this category. Please delete or reassign them first.`,
    );
  }

  await Category.findByIdAndDelete(id);

  res.json({
    success: true,
    message: `Category "${category.name}" removed from your store`,
  });
});

/**
 * PUT /vendor/my-categories/reorder
 * Reorder vendor store categories
 */
export const reorderVendorCategories = asyncHandler(async (req, res) => {
  const vendorId = req.vendor?._id || req.vendor?.id;
  const { categoryIds } = req.body;

  if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
    throw new ApiError(400, "categoryIds array is required for reordering");
  }

  const bulkOps = categoryIds.map((id, index) => ({
    updateOne: {
      filter: { _id: id, vendorId },
      update: { $set: { sortOrder: index } },
    },
  }));

  await Category.bulkWrite(bulkOps);

  res.json({
    success: true,
    message: "Store categories reordered successfully",
  });
});
