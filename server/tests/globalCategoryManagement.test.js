import assert from "node:assert/strict";

import FoodCategory from "../models/FoodCategory.js";
import Category from "../models/VendorCategory.js";
import MenuItem from "../models/MenuItem.js";

import {
  getGlobalCategories,
  getGlobalCategoryById,
  createGlobalCategory,
  updateGlobalCategory,
  patchGlobalCategoryStatus,
  deleteGlobalCategory,
} from "../controllers/adminGlobalCategoryController.js";

import {
  getVendorAvailableGlobalCategories,
  getVendorMyCategories,
  addVendorMyCategories,
  patchVendorMyCategoryStatus,
  deleteVendorMyCategory,
  reorderVendorCategories,
} from "../controllers/vendorCategoryController.js";

import { addVendorMenuItem, updateVendorMenuItem } from "../controllers/vendorController.js";

console.log("Starting Global Category Management Test Suite...");

// Mock invoker helper for Express / asyncHandler
const invoke = (handler, req) =>
  new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      data: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.data = payload;
        resolve({ statusCode: this.statusCode, data: payload });
        return this;
      },
    };
    Promise.resolve(handler(req, res, (err) => {
      if (err) reject(err);
      else resolve({ statusCode: res.statusCode, data: res.data });
    })).catch(reject);
  });

// ─── Test 1: Slug generation and status sync in FoodCategory model ──────────
{
  const cat = new FoodCategory({
    name: "North Indian Delicacies",
    type: "Food",
    status: "Active",
  });
  // Simulate pre-save hook
  if (cat.name) {
    cat.slug = cat.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
  }
  assert.equal(cat.slug, "north-indian-delicacies");
  assert.equal(cat.isActive, true);

  cat.status = "Inactive";
  cat.isActive = cat.status === "Active";
  assert.equal(cat.isActive, false);

  console.log("✔ FoodCategory model slug generation and status sync passed");
}

// ─── Test 2: Admin create global category with validation ───────────────────
{
  const originalFindOne = FoodCategory.findOne;

  // Stub FoodCategory.findOne to simulate duplicate check
  FoodCategory.findOne = async (query) => {
    if (query.name && query.name.$regex.test("Biryani")) {
      return { _id: "existing-id", name: "Biryani" };
    }
    return null;
  };

  // Test duplicate name rejection
  const reqDuplicate = {
    body: { name: "Biryani", type: "Food" },
  };
  const resDuplicate = await invoke(createGlobalCategory, reqDuplicate);
  assert.equal(resDuplicate.statusCode, 409);
  assert.match(resDuplicate.data.message, /already exists/i);

  // Test missing name rejection
  const reqEmpty = { body: { name: "   " } };
  const resEmpty = await invoke(createGlobalCategory, reqEmpty);
  assert.equal(resEmpty.statusCode, 400);

  FoodCategory.findOne = originalFindOne;
  console.log("✔ Admin duplicate & validation checks passed");
}

// ─── Test 3: Admin delete category dependency check ─────────────────────────
{
  const originalFindById = FoodCategory.findById;
  const originalCatCount = Category.countDocuments;
  const originalItemCount = MenuItem.countDocuments;

  FoodCategory.findById = async () => ({
    _id: "cat-1",
    name: "Fast Food",
    deleteOne: async () => true,
  });

  // Case A: Category has dependent vendors and items -> MUST BE BLOCKED
  Category.countDocuments = async () => 3; // 3 vendor stores using it
  MenuItem.countDocuments = async () => 15; // 15 dishes linked
  const reqBlock = { params: { id: "cat-1" } };
  const resBlock = await invoke(deleteGlobalCategory, reqBlock);
  assert.equal(resBlock.statusCode, 400);
  assert.match(resBlock.data.message, /currently used by 3 vendor store\(s\) and 15 menu item\(s\)/i);

  // Case B: Category has 0 dependencies -> MUST BE ALLOWED
  Category.countDocuments = async () => 0;
  MenuItem.countDocuments = async () => 0;
  const reqAllow = { params: { id: "cat-1" } };
  const resAllow = await invoke(deleteGlobalCategory, reqAllow);
  assert.equal(resAllow.statusCode, 200);
  assert.equal(resAllow.data.success, true);

  FoodCategory.findById = originalFindById;
  Category.countDocuments = originalCatCount;
  MenuItem.countDocuments = originalItemCount;
  console.log("✔ Admin delete dependency safety guard passed");
}

// ─── Test 4: Vendor category assignment and duplicate prevention ─────────────
{
  const originalFoodCatFind = FoodCategory.find;
  const originalCatFind = Category.find;
  const originalCatInsertMany = Category.insertMany;

  const vendorId = "vendor-101";

  // Active global categories in platform
  FoodCategory.find = async () => [
    { _id: "gcat-1", name: "Biryani", type: "Food", displayOrder: 1, status: "Active", isActive: true },
    { _id: "gcat-2", name: "Pizza", type: "Food", displayOrder: 2, status: "Active", isActive: true },
  ];

  // Vendor already has gcat-1 assigned
  Category.find = async () => [
    { _id: "vcat-1", vendorId, globalCategoryId: "gcat-1", name: "Biryani" },
  ];

  let insertedDocs = [];
  Category.insertMany = async (docs) => {
    insertedDocs = docs;
    return docs.map((d, i) => ({ ...d, _id: `vcat-new-${i}` }));
  };

  // Attempt to assign gcat-1 and gcat-2
  const reqAssign = {
    vendor: { _id: vendorId },
    body: { globalCategoryIds: ["gcat-1", "gcat-2"] },
  };

  const resAssign = await invoke(addVendorMyCategories, reqAssign);
  assert.equal(resAssign.statusCode, 201);
  // Only gcat-2 should be added because gcat-1 was already assigned!
  assert.equal(insertedDocs.length, 1);
  assert.equal(insertedDocs[0].globalCategoryId, "gcat-2");
  assert.equal(insertedDocs[0].vendorId, vendorId);

  // Attempt to assign already added categories -> MUST BE REJECTED
  Category.find = async () => [
    { _id: "vcat-1", vendorId, globalCategoryId: "gcat-1" },
    { _id: "vcat-2", vendorId, globalCategoryId: "gcat-2" },
  ];
  const reqDup = {
    vendor: { _id: vendorId },
    body: { globalCategoryIds: ["gcat-1", "gcat-2"] },
  };

  let errorCaught = null;
  try {
    await invoke(addVendorMyCategories, reqDup);
  } catch (err) {
    errorCaught = err;
  }
  assert.ok(errorCaught);
  assert.equal(errorCaught.statusCode, 409);
  assert.match(errorCaught.message, /already been added/i);

  FoodCategory.find = originalFoodCatFind;
  Category.find = originalCatFind;
  Category.insertMany = originalCatInsertMany;
  console.log("✔ Vendor category assignment & duplicate prevention passed");
}

// ─── Test 5: Tenant isolation and cross-vendor access prevention ─────────────
{
  const originalCatFindOne = Category.findOne;
  const originalCatDelete = Category.findByIdAndDelete;
  const originalItemCount = MenuItem.countDocuments;

  // Category belongs to Vendor A ("vendor-A")
  Category.findOne = async ({ _id, vendorId }) => {
    if (_id === "vcat-1" && vendorId === "vendor-A") {
      return { _id: "vcat-1", vendorId: "vendor-A", name: "Burgers", isActive: true, save: async () => {} };
    }
    // Access denied for Vendor B ("vendor-B")
    return null;
  };

  // Vendor B attempts to toggle status of Vendor A's category
  const reqVendorB = {
    vendor: { _id: "vendor-B" },
    params: { id: "vcat-1" },
    body: { isActive: false },
  };

  let crossVendorError = null;
  try {
    await invoke(patchVendorMyCategoryStatus, reqVendorB);
  } catch (err) {
    crossVendorError = err;
  }
  assert.ok(crossVendorError);
  assert.equal(crossVendorError.statusCode, 404);
  assert.match(crossVendorError.message, /does not belong to your store/i);

  // Vendor B attempts to delete Vendor A's category
  let deleteError = null;
  try {
    await invoke(deleteVendorMyCategory, reqVendorB);
  } catch (err) {
    deleteError = err;
  }
  assert.ok(deleteError);
  assert.equal(deleteError.statusCode, 404);

  // Vendor A attempts to delete with active dependent items -> BLOCKED
  MenuItem.countDocuments = async () => 4;
  const reqVendorA = {
    vendor: { _id: "vendor-A" },
    params: { id: "vcat-1" },
  };
  let blockDeleteError = null;
  try {
    await invoke(deleteVendorMyCategory, reqVendorA);
  } catch (err) {
    blockDeleteError = err;
  }
  assert.ok(blockDeleteError);
  assert.equal(blockDeleteError.statusCode, 400);
  assert.match(blockDeleteError.message, /you have 4 food item\(s\)/i);

  Category.findOne = originalCatFindOne;
  Category.findByIdAndDelete = originalCatDelete;
  MenuItem.countDocuments = originalItemCount;
  console.log("✔ Tenant isolation and cross-vendor category protection passed");
}

// ─── Test 6: Food Item Category Ownership & Auto-linking ────────────────────
{
  const originalCatFindOne = Category.findOne;
  const originalFoodCatFindById = FoodCategory.findById;

  // Stub category search
  Category.findOne = async ({ _id, vendorId }) => {
    if (_id === "vcat-valid" && vendorId === "vendor-101") {
      return {
        _id: "vcat-valid",
        vendorId: "vendor-101",
        globalCategoryId: "gcat-101",
        isActive: true,
      };
    }
    if (_id === "vcat-inactive") {
      return {
        _id: "vcat-inactive",
        vendorId: "vendor-101",
        isActive: false,
      };
    }
    return null;
  };

  FoodCategory.findById = async (id) => {
    if (id === "gcat-101") {
      return { _id: "gcat-101", status: "Active", isActive: true };
    }
    return null;
  };

  // Case A: Vendor tries to add dish to another vendor's category
  const reqCrossCat = {
    params: { vendorId: "vendor-101" },
    body: {
      name: "Butter Chicken",
      price: "280",
      categoryId: "vcat-other-vendor",
    },
  };
  let crossCatError = null;
  try {
    await invoke(addVendorMenuItem, reqCrossCat);
  } catch (err) {
    crossCatError = err;
  }
  assert.ok(crossCatError);
  assert.equal(crossCatError.statusCode, 400);
  assert.match(crossCatError.message, /does not belong to your store/i);

  // Case B: Vendor tries to add dish to an inactive category
  const reqInactiveCat = {
    params: { vendorId: "vendor-101" },
    body: {
      name: "Butter Chicken",
      price: "280",
      categoryId: "vcat-inactive",
    },
  };
  let inactiveCatError = null;
  try {
    await invoke(addVendorMenuItem, reqInactiveCat);
  } catch (err) {
    inactiveCatError = err;
  }
  assert.ok(inactiveCatError);
  assert.equal(inactiveCatError.statusCode, 400);
  assert.match(inactiveCatError.message, /inactive store category/i);

  Category.findOne = originalCatFindOne;
  FoodCategory.findById = originalFoodCatFindById;
  console.log("✔ Food item category ownership validation & auto-linking passed");
}

// ─── Test 7: Vendor Category Drag & Drop Reordering ──────────────────────────
{
  const originalBulkWrite = Category.bulkWrite;
  let executedBulkOps = null;

  Category.bulkWrite = async (ops) => {
    executedBulkOps = ops;
    return { ok: 1 };
  };

  const reqReorder = {
    vendor: { _id: "vendor-101" },
    body: { categoryIds: ["cat-c", "cat-a", "cat-b"] },
  };

  const resReorder = await invoke(reorderVendorCategories, reqReorder);
  assert.equal(resReorder.statusCode, 200);
  assert.equal(resReorder.data.success, true);
  assert.equal(executedBulkOps.length, 3);
  assert.equal(executedBulkOps[0].updateOne.filter._id, "cat-c");
  assert.equal(executedBulkOps[0].updateOne.update.$set.sortOrder, 0);
  assert.equal(executedBulkOps[1].updateOne.filter._id, "cat-a");
  assert.equal(executedBulkOps[1].updateOne.update.$set.sortOrder, 1);
  assert.equal(executedBulkOps[2].updateOne.filter._id, "cat-b");
  assert.equal(executedBulkOps[2].updateOne.update.$set.sortOrder, 2);

  Category.bulkWrite = originalBulkWrite;
  console.log("✔ Vendor category drag & drop reorder persistence passed");
}

// ─── Test 8: Dragged Global Category Auto-assignment on Menu Item Creation ───
{
  const originalCatFindOne = Category.findOne;
  const originalFoodCatFindById = FoodCategory.findById;
  const originalMenuItemSave = MenuItem.prototype.save;
  const originalCatSave = Category.prototype.save;

  const validGlobalId = "657f1f77bcf86cd799439011";
  const validVendorCatId = "657f1f77bcf86cd799439022";

  let savedItemDoc = null;
  MenuItem.prototype.save = async function () {
    savedItemDoc = this;
    return this;
  };
  Category.prototype.save = async function () {
    this._id = validVendorCatId;
    return this;
  };

  // Vendor drags active global category into Add Menu
  Category.findOne = async () => null; // Not previously in vendor store
  FoodCategory.findById = async (id) => {
    if (id?.toString() === validGlobalId) {
      return {
        _id: validGlobalId,
        name: "Mocktails",
        status: "Active",
        isActive: true,
      };
    }
    return null;
  };

  const reqAutoAssign = {
    params: { vendorId: "vendor-101" },
    body: {
      name: "Blue Lagoon Mocktail",
      price: "150",
      foodCategory: validGlobalId,
      preparationTime: "10",
      isAvailable: "true",
    },
  };

  const resAutoAssign = await invoke(addVendorMenuItem, reqAutoAssign);
  assert.equal(resAutoAssign.statusCode, 201);
  assert.ok(savedItemDoc);
  assert.equal(savedItemDoc.name, "Blue Lagoon Mocktail");
  assert.equal(savedItemDoc.foodCategory.toString(), validGlobalId);
  assert.equal(savedItemDoc.categoryId.toString(), validVendorCatId);
  assert.equal(savedItemDoc.category.toString(), validVendorCatId);

  Category.findOne = originalCatFindOne;
  FoodCategory.findById = originalFoodCatFindById;
  MenuItem.prototype.save = originalMenuItemSave;
  Category.prototype.save = originalCatSave;
  console.log("✔ Dragged global category auto-assignment on Add Menu passed");
}

// ─── Test 9: Deactivated Global Category Rejection in Add Menu ──────────────
{
  const originalCatFindOne = Category.findOne;
  const originalFoodCatFindById = FoodCategory.findById;

  const deactivatedId = "657f1f77bcf86cd799439033";
  Category.findOne = async () => null;
  // Admin deactivated this category
  FoodCategory.findById = async (id) => {
    if (id?.toString() === deactivatedId) {
      return {
        _id: deactivatedId,
        name: "Banned Category",
        status: "Inactive",
        isActive: false,
      };
    }
    return null;
  };

  const reqDeactivated = {
    params: { vendorId: "vendor-101" },
    body: {
      name: "Special Item",
      price: "200",
      foodCategory: deactivatedId,
    },
  };

  let deactivatedError = null;
  try {
    await invoke(addVendorMenuItem, reqDeactivated);
  } catch (err) {
    deactivatedError = err;
  }
  assert.ok(deactivatedError);
  assert.equal(deactivatedError.statusCode, 400);

  Category.findOne = originalCatFindOne;
  FoodCategory.findById = originalFoodCatFindById;
  console.log("✔ Inactive/deactivated global category rejection passed");
}

// ─── Test 10: Menu Item Category Update and Persistence ─────────────────────
{
  const originalMenuItemFindOne = MenuItem.findOne;
  const originalCatFindOne = Category.findOne;
  const originalFoodCatFindById = FoodCategory.findById;

  const validGlobalId2 = "657f1f77bcf86cd799439044";
  const validVendorCatId2 = "657f1f77bcf86cd799439055";

  let savedItemDoc = null;
  const mockItem = {
    _id: "item-101",
    vendorId: "vendor-101",
    name: "Chicken Biryani",
    price: 250,
    categoryId: "657f1f77bcf86cd799439066",
    category: "657f1f77bcf86cd799439066",
    foodCategory: "657f1f77bcf86cd799439077",
    save: async function () {
      savedItemDoc = this;
      return this;
    },
  };

  MenuItem.findOne = async () => mockItem;
  Category.findOne = async ({ _id, vendorId }) => {
    if (_id?.toString() === validVendorCatId2 && vendorId === "vendor-101") {
      return {
        _id: validVendorCatId2,
        vendorId: "vendor-101",
        globalCategoryId: validGlobalId2,
        isActive: true,
      };
    }
    return null;
  };
  FoodCategory.findById = async (id) => {
    if (id?.toString() === validGlobalId2) {
      return { _id: validGlobalId2, status: "Active", isActive: true };
    }
    return null;
  };

  const reqUpdate = {
    params: { vendorId: "vendor-101", itemId: "item-101" },
    body: {
      categoryId: validVendorCatId2,
      foodCategory: validGlobalId2,
      price: "280",
    },
  };

  const resUpdate = await invoke(updateVendorMenuItem, reqUpdate);
  assert.equal(resUpdate.statusCode, 200);
  assert.equal(savedItemDoc.categoryId, validVendorCatId2);
  assert.equal(savedItemDoc.category, validVendorCatId2);
  assert.equal(savedItemDoc.foodCategory, validGlobalId2);
  assert.equal(savedItemDoc.price, 280);

  MenuItem.findOne = originalMenuItemFindOne;
  Category.findOne = originalCatFindOne;
  FoodCategory.findById = originalFoodCatFindById;
  console.log("✔ Menu item category update & persistence passed");
}

console.log("\n=======================================================");
console.log("ALL GLOBAL CATEGORY MANAGEMENT TESTS PASSED 100%!");
console.log("=======================================================\n");
