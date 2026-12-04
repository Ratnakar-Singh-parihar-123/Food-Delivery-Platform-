// controllers/adminGlobalCategoryController.js
import fs from "fs";
import path from "path";
import FoodCategory from "../models/FoodCategory.js";
import Category from "../models/VendorCategory.js";
import MenuItem from "../models/MenuItem.js";

// Helper: Safely delete image file from disk
const deleteImageFile = (imagePath) => {
  if (!imagePath) return;
  try {
    const sanitized = imagePath.startsWith("/")
      ? imagePath.slice(1)
      : imagePath;
    const fullPath = path.join(process.cwd(), sanitized);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      console.log(`🗑️ Deleted category image: ${fullPath}`);
    }
  } catch (err) {
    console.error("Failed to delete category image:", err.message);
  }
};

/**
 * GET /admin/global-categories
 * Supports pagination, search, type filter, status filter, and usage metrics
 */
export const getGlobalCategories = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      type = "",
      status = "",
    } = req.query;

    const query = {};

    // Search by name or description
    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { description: { $regex: escaped, $options: "i" } },
      ];
    }

    // Filter by type
    if (type && type !== "all") {
      query.type = type;
    }

    // Filter by status
    if (status && status !== "all") {
      query.status = status;
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.max(parseInt(limit, 10) || 10, 1);
    const skip = (pageNum - 1) * limitNum;

    const total = await FoodCategory.countDocuments(query);
    const categories = await FoodCategory.find(query)
      .sort({ displayOrder: 1, name: 1 })
      .skip(skip)
      .limit(limitNum)
      .lean();

    // Enrich categories with vendorCount and itemCount
    const categoryIds = categories.map((c) => c._id);

    const [vendorUsage, itemUsage] = await Promise.all([
      categoryIds.length
        ? Category.aggregate([
            {
              $match: {
                $or: [
                  { globalCategoryId: { $in: categoryIds } },
                  { globalCategory: { $in: categoryIds } },
                ],
              },
            },
            {
              $group: {
                _id: { $ifNull: ["$globalCategoryId", "$globalCategory"] },
                count: { $sum: 1 },
              },
            },
          ])
        : [],
      categoryIds.length
        ? MenuItem.aggregate([
            { $match: { foodCategory: { $in: categoryIds } } },
            { $group: { _id: "$foodCategory", count: { $sum: 1 } } },
          ])
        : [],
    ]);

    const vendorCountMap = new Map(
      vendorUsage.map((v) => [v._id.toString(), v.count]),
    );
    const itemCountMap = new Map(
      itemUsage.map((i) => [i._id.toString(), i.count]),
    );

    const enriched = categories.map((cat) => ({
      ...cat,
      vendorCount: vendorCountMap.get(cat._id.toString()) || 0,
      itemCount: itemCountMap.get(cat._id.toString()) || 0,
    }));

    // Overall stats for summary KPI cards
    const [totalActive, totalInactive, totalItemsCount, totalVendorsUsing] =
      await Promise.all([
        FoodCategory.countDocuments({ status: "Active" }),
        FoodCategory.countDocuments({ status: "Inactive" }),
        MenuItem.countDocuments({ foodCategory: { $exists: true, $ne: null } }),
        Category.distinct("vendorId", {
          $or: [
            { globalCategoryId: { $exists: true, $ne: null } },
            { globalCategory: { $exists: true, $ne: null } },
          ],
        }),
      ]);

    res.json({
      success: true,
      data: enriched,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
      stats: {
        totalCategories: await FoodCategory.countDocuments(),
        activeCategories: totalActive,
        inactiveCategories: totalInactive,
        totalItemsAssigned: totalItemsCount,
        totalVendorsUsing: totalVendorsUsing.length,
      },
    });
  } catch (error) {
    console.error("❌ getGlobalCategories error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /admin/global-categories/:id
 */
export const getGlobalCategoryById = async (req, res) => {
  try {
    const { id } = req.params;
    const category = await FoodCategory.findById(id).lean();

    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    const [vendorCount, itemCount] = await Promise.all([
      Category.countDocuments({
        $or: [{ globalCategoryId: id }, { globalCategory: id }],
      }),
      MenuItem.countDocuments({ foodCategory: id }),
    ]);

    res.json({
      success: true,
      data: {
        ...category,
        vendorCount,
        itemCount,
      },
    });
  } catch (error) {
    console.error("❌ getGlobalCategoryById error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /admin/global-categories
 */
// export const createGlobalCategory = async (req, res) => {
//   try {
//     const {
//       name,
//       description = "",
//       type = "Food",
//       status = "Active",
//       displayOrder = 0,
//       icon = "🍽️",
//     } = req.body;

//     if (!name || !name.trim()) {
//       return res
//         .status(400)
//         .json({ success: false, message: "Category name is required" });
//     }

//     const trimmedName = name.trim();

//     // Check duplicate name (case-insensitive)
//     const existing = await FoodCategory.findOne({
//       name: { $regex: new RegExp(`^${trimmedName}$`, "i") },
//     });
//     if (existing) {
//       return res.status(409).json({
//         success: false,
//         message: `Category "${trimmedName}" already exists`,
//       });
//     }

//     const validTypes = ["Food", "Beverage", "Dessert", "Other"];
//     const categoryType = validTypes.includes(type) ? type : "Food";

//     const normalizedStatus =
//       status === "Inactive" || req.body.isActive === "false" || req.body.isActive === false
//         ? "Inactive"
//         : "Active";

//     const categoryData = {
//       name: trimmedName,
//       description: description.trim(),
//       type: categoryType,
//       status: normalizedStatus,
//       isActive: normalizedStatus === "Active",
//       displayOrder: Number(displayOrder) || 0,
//       icon: icon || "🍽️",
//       createdBy: req.admin?._id || req.user?._id || null,
//     };

//     if (req.file) {
//       categoryData.image = `/uploads/categories/${req.file.filename}`;
//     }

//     const category = new FoodCategory(categoryData);
//     await category.save();

//     res.status(201).json({
//       success: true,
//       data: category,
//       message: "Global category created successfully",
//     });
//   } catch (error) {
//     console.error("❌ createGlobalCategory error:", error);
//     res.status(500).json({ success: false, message: error.message });
//   }
// };

export const createGlobalCategory = async (req, res) => {
  try {
    const {
      name,
      description = "",
      type = "Food",
      status = "Active",
      displayOrder = 0,
      icon = "🍽️",
    } = req.body;

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required",
      });
    }

    const trimmedName = name.trim();

    const escapedName = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const existing = await FoodCategory.findOne({
      name: {
        $regex: new RegExp(`^${escapedName}$`, "i"),
      },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Category "${trimmedName}" already exists`,
      });
    }

    const validTypes = ["Food", "Beverage", "Dessert", "Other"];

    if (!validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category type",
      });
    }

    const normalizedStatus =
      status === "Inactive" ||
      req.body.isActive === "false" ||
      req.body.isActive === false
        ? "Inactive"
        : "Active";

    const categoryData = {
      name: trimmedName,
      description: typeof description === "string" ? description.trim() : "",
      type,
      status: normalizedStatus,
      isActive: normalizedStatus === "Active",
      displayOrder: Number(displayOrder) || 0,
      icon: icon || "🍽️",
    };

    if (req.file) {
      categoryData.image = `/uploads/categories/${req.file.filename}`;
    }

    // Set creator only if admin authentication provides it
    const adminId = req.admin?._id || req.user?._id;

    if (adminId) {
      categoryData.createdBy = adminId;
    }

    const category = await FoodCategory.create(categoryData);

    return res.status(201).json({
      success: true,
      data: category,
      message: "Global category created successfully",
    });
  } catch (error) {
    console.error("CREATE GLOBAL CATEGORY ERROR:", {
      name: error.name,
      message: error.message,
      errors: error.errors,
      code: error.code,
    });

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This category already exists",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create global category",
    });
  }
};

/**
 * PUT /admin/global-categories/:id
 */
export const updateGlobalCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, type, status, isActive, displayOrder, icon } =
      req.body;

    const category = await FoodCategory.findById(id);
    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    // Name uniqueness check if name is changed
    if (
      name &&
      name.trim() &&
      name.trim().toLowerCase() !== category.name.toLowerCase()
    ) {
      const existing = await FoodCategory.findOne({
        _id: { $ne: id },
        name: { $regex: new RegExp(`^${name.trim()}$`, "i") },
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Category "${name.trim()}" already exists`,
        });
      }
      category.name = name.trim();
    }

    if (description !== undefined) category.description = description.trim();

    if (type !== undefined) {
      const validTypes = ["Food", "Beverage", "Dessert", "Other"];
      if (validTypes.includes(type)) category.type = type;
    }

    if (displayOrder !== undefined) {
      category.displayOrder = Number(displayOrder) || 0;
    }

    if (icon !== undefined) category.icon = icon;

    // Handle status / isActive update
    if (status !== undefined) {
      category.status = status === "Inactive" ? "Inactive" : "Active";
      category.isActive = category.status === "Active";
    } else if (isActive !== undefined) {
      const boolActive = isActive === "true" || isActive === true;
      category.isActive = boolActive;
      category.status = boolActive ? "Active" : "Inactive";
    }

    // If new image uploaded, delete old image and assign new path
    if (req.file) {
      if (category.image) {
        deleteImageFile(category.image);
      }
      category.image = `/uploads/categories/${req.file.filename}`;
    }

    await category.save();

    res.json({
      success: true,
      data: category,
      message: "Global category updated successfully",
    });
  } catch (error) {
    console.error("❌ updateGlobalCategory error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PATCH /admin/global-categories/:id/status
 */
export const patchGlobalCategoryStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const category = await FoodCategory.findById(id);

    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    if (req.body.status !== undefined) {
      category.status = req.body.status === "Inactive" ? "Inactive" : "Active";
      category.isActive = category.status === "Active";
    } else if (req.body.isActive !== undefined) {
      const boolActive =
        req.body.isActive === "true" || req.body.isActive === true;
      category.isActive = boolActive;
      category.status = boolActive ? "Active" : "Inactive";
    } else {
      // Toggle
      category.isActive = !category.isActive;
      category.status = category.isActive ? "Active" : "Inactive";
    }

    await category.save();

    res.json({
      success: true,
      data: category,
      message: `Category status updated to ${category.status}`,
    });
  } catch (error) {
    console.error("❌ patchGlobalCategoryStatus error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /admin/global-categories/:id
 * Proper dependency checks: cannot delete if vendors or food items are using it!
 */
export const deleteGlobalCategory = async (req, res) => {
  try {
    const { id } = req.params;

    const category = await FoodCategory.findById(id);
    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    // Dependency check 1: Vendors using this category
    const vendorCount = await Category.countDocuments({
      $or: [{ globalCategoryId: id }, { globalCategory: id }],
    });

    // Dependency check 2: Menu items linked to this category
    const itemCount = await MenuItem.countDocuments({ foodCategory: id });

    if (vendorCount > 0 || itemCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete category: it is currently used by ${vendorCount} vendor store(s) and ${itemCount} menu item(s). Deactivate the category instead to prevent new assignments.`,
        dependencyDetails: { vendorCount, itemCount },
      });
    }

    // Delete image file if exists
    if (category.image) {
      deleteImageFile(category.image);
    }

    await category.deleteOne();

    res.json({
      success: true,
      message: "Global category deleted successfully",
    });
  } catch (error) {
    console.error("❌ deleteGlobalCategory error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};
