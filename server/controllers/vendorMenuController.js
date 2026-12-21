import MenuItem from "../models/MenuItem.js";
import Category from "../models/VendorCategory.js";
import FoodCategory from "../models/FoodCategory.js";

// ─── Get menu items (public) ──────────────────────────────
export const getMenuItems = async (req, res) => {
  try {
    const { vendorId } = req.params;
    const {
      categoryId,
      limit = 50,
      page = 1,
      sort = "sortOrder",
      isAvailable,
    } = req.query;

    const filter = { vendorId };
    if (categoryId) filter.categoryId = categoryId;
    if (isAvailable !== undefined) filter.isAvailable = isAvailable === "true";

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const items = await MenuItem.find(filter)
      .sort(sort)
      .limit(parseInt(limit))
      .skip(skip)
      .populate("categoryId", "name description icon isActive")
      .populate("category", "name description icon isActive")
      .populate("foodCategory", "name icon image type status isActive");

    const total = await MenuItem.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: {
        items,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit)),
        },
      },
    });
  } catch (error) {
    console.error("Get menu items error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ─── Get a single menu item (public) ──────────────────────
export const getMenuItemById = async (req, res) => {
  try {
    const { itemId } = req.params;
    const item = await MenuItem.findById(itemId)
      .populate("categoryId", "name description")
      .populate("vendorId", "businessName profileImage");
    if (!item) {
      return res
        .status(404)
        .json({ success: false, message: "Item not found" });
    }
    res.status(200).json({ success: true, data: { item } });
  } catch (error) {
    console.error("Get item by ID error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ─── Add menu item (protected) ────────────────────────────
export const addMenuItem = async (req, res) => {
  try {
    // Authenticated vendor from middleware
    const vendorId = req.vendor._id;
    const {
      categoryId,
      name,
      description,
      price,
      isAvailable,
      preparationTime,
      sortOrder,
      foodCategory,
    } = req.body;

    // ─── Validation ──────────────────────────────────────
    if (!categoryId && !foodCategory) {
      return res
        .status(400)
        .json({ success: false, message: "Category ID is required" });
    }
    if (!name?.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Item name is required" });
    }
    if (!price || isNaN(price) || price < 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid price is required" });
    }
    const parsedPreparationTime =
      preparationTime === undefined || preparationTime === null || preparationTime === ""
        ? null
        : Number(preparationTime);
    if (
      parsedPreparationTime !== null &&
      (!Number.isInteger(parsedPreparationTime) ||
        parsedPreparationTime < 1 ||
        parsedPreparationTime > 1440)
    ) {
      return res.status(400).json({
        success: false,
        message: "Preparation time must be between 1 and 1440 minutes.",
      });
    }

    // ─── Verify category belongs to vendor (or auto-assign active global category) ─────
    let category = null;
    if (categoryId) {
      category = await Category.findOne({ _id: categoryId, vendorId });
      if (!category) {
        category = await Category.findOne({
          vendorId,
          $or: [
            { globalCategoryId: categoryId },
            { globalCategory: categoryId },
          ],
        });
      }
    }

    const targetGlobalId = foodCategory || categoryId;
    if (!category && targetGlobalId) {
      const globalCat = await FoodCategory.findOne({
        _id: targetGlobalId,
        $and: [
          { $or: [{ status: "Active" }, { isActive: true }] },
          { status: { $ne: "Inactive" } },
          { isActive: { $ne: false } },
        ],
      });
      if (globalCat) {
        category = await Category.findOne({
          vendorId,
          $or: [
            { globalCategoryId: globalCat._id },
            { globalCategory: globalCat._id },
          ],
        });
        if (!category) {
          category = new Category({
            vendorId,
            globalCategoryId: globalCat._id,
            globalCategory: globalCat._id,
            name: globalCat.name,
            description: globalCat.description || "",
            icon: globalCat.image || globalCat.icon || null,
            isActive: true,
            sortOrder: globalCat.displayOrder || 0,
          });
          await category.save();
        }
      }
    }

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found for this vendor",
      });
    }

    const resolvedGlobalCatId =
      category.globalCategoryId || category.globalCategory || foodCategory || null;

    // ─── Prepare item data ─────────────────────────────
    const itemData = {
      vendorId,
      categoryId: category._id,
      category: category._id,
      foodCategory: resolvedGlobalCatId,
      name: name.trim(),
      description: description?.trim() || "",
      price: parseFloat(price),
      isAvailable: isAvailable !== undefined ? isAvailable : true,
      preparationTime: parsedPreparationTime,
      sortOrder: sortOrder || 0,
      image: req.file ? `/uploads/vendors/menu/${req.file.filename}` : "",
    };

    const item = new MenuItem(itemData);
    await item.save();

    res.status(201).json({
      success: true,
      message: "Menu item added successfully",
      data: { item },
    });
  } catch (error) {
    console.error("Add menu item error:", error);
    // Handle duplicate key or other DB errors
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: "Item with this name already exists",
      });
    }
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ─── Update menu item (protected) ─────────────────────────
export const updateMenuItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    const vendorId = req.vendor._id;

    const item = await MenuItem.findOne({ _id: itemId, vendorId });
    if (!item) {
      return res
        .status(404)
        .json({ success: false, message: "Item not found" });
    }

    const updates = { ...req.body };
    if (updates.preparationTime !== undefined) {
      if (updates.preparationTime === "" || updates.preparationTime === null) {
        updates.preparationTime = null;
      } else {
        const preparationTime = Number(updates.preparationTime);
        if (
          !Number.isInteger(preparationTime) ||
          preparationTime < 1 ||
          preparationTime > 1440
        ) {
          return res.status(400).json({
            success: false,
            message: "Preparation time must be between 1 and 1440 minutes.",
          });
        }
        updates.preparationTime = preparationTime;
      }
    }
    if (req.file) {
      updates.image = `/uploads/vendors/menu/${req.file.filename}`;
    }
    // Remove fields that shouldn't be updated
    delete updates._id;
    delete updates.vendorId;

    if (updates.categoryId || updates.foodCategory) {
      const targetId = updates.categoryId;
      let category = null;
      if (targetId) {
        category = await Category.findOne({ _id: targetId, vendorId });
        if (!category) {
          category = await Category.findOne({
            vendorId,
            $or: [{ globalCategoryId: targetId }, { globalCategory: targetId }],
          });
        }
      }
      const targetGlobalId = updates.foodCategory || targetId;
      if (!category && targetGlobalId) {
        const globalCat = await FoodCategory.findOne({
          _id: targetGlobalId,
          $and: [
            { $or: [{ status: "Active" }, { isActive: true }] },
            { status: { $ne: "Inactive" } },
            { isActive: { $ne: false } },
          ],
        });
        if (globalCat) {
          category = await Category.findOne({
            vendorId,
            $or: [{ globalCategoryId: globalCat._id }, { globalCategory: globalCat._id }],
          });
          if (!category) {
            category = new Category({
              vendorId,
              globalCategoryId: globalCat._id,
              globalCategory: globalCat._id,
              name: globalCat.name,
              description: globalCat.description || "",
              icon: globalCat.image || globalCat.icon || null,
              isActive: true,
              sortOrder: globalCat.displayOrder || 0,
            });
            await category.save();
          }
        }
      }

      if (category) {
        updates.categoryId = category._id;
        updates.category = category._id;
        updates.foodCategory = category.globalCategoryId || category.globalCategory || updates.foodCategory;
      }
    }

    const updated = await MenuItem.findByIdAndUpdate(itemId, updates, {
      returnDocument: "after",
    });
    res.status(200).json({
      success: true,
      message: "Item updated successfully",
      data: { item: updated },
    });
  } catch (error) {
    console.error("Update menu item error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ─── Delete menu item (protected) ─────────────────────────
export const deleteMenuItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    const vendorId = req.vendor._id;

    const item = await MenuItem.findOne({ _id: itemId, vendorId });
    if (!item) {
      return res
        .status(404)
        .json({ success: false, message: "Item not found" });
    }

    await item.deleteOne();
    res.status(200).json({
      success: true,
      message: "Item deleted successfully",
    });
  } catch (error) {
    console.error("Delete menu item error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};
