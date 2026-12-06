import assert from "node:assert/strict";

import Category from "../models/VendorCategory.js";
import MenuItem from "../models/MenuItem.js";
import Vendor from "../models/vendor.js";
import FoodCategory from "../models/FoodCategory.js";
import {
  addVendorMenuItem,
  getVendorById,
  getVendorMenuItems,
} from "../controllers/vendorController.js";

const originalVendorFindById = Vendor.findById;
const originalCategoryFind = Category.find;
const originalMenuAggregate = MenuItem.aggregate;
const originalMenuFind = MenuItem.find;
const originalMenuCount = MenuItem.countDocuments;

const invoke = (handler, params, query, body = {}) =>
  new Promise((resolve, reject) => {
    handler(
      { params, query, body },
      {
        status() {
          return this;
        },
        json: resolve,
      },
      reject,
    );
  });

try {
  Vendor.findById = () => ({
    select: async fields => {
      assert.match(fields, /-bankDetails/);
      return {
        _id: "vendor-1",
        toObject: () => {
          const vendor = { _id: "vendor-1", businessName: "Kitchen" };
          if (!fields.includes("-bankDetails")) {
            vendor.bankDetails = { bankName: "Private Bank" };
          }
          return vendor;
        },
      };
    },
  });
  Category.find = () => ({
    sort: async () => [
      {
        _id: "category-1",
        name: "Meals",
        toObject() {
          return { _id: this._id, name: this.name };
        },
      },
    ],
  });
  MenuItem.aggregate = async pipeline => {
    assert.deepEqual(pipeline[0].$match.categoryId.$in, ["category-1"]);
    return [{ _id: "category-1", count: 57 }];
  };
  MenuItem.find = () => {
    throw new Error("Summary request must not load menu item documents");
  };

  const summary = await invoke(
    getVendorById,
    { vendorId: "vendor-1" },
    { includeMenuItems: "false" },
  );
  assert.deepEqual(summary.data.vendor.categories, [
    { _id: "category-1", name: "Meals", items: [], itemCount: 57 },
  ]);
  assert.equal("bankDetails" in summary.data.vendor, false);
} finally {
  Vendor.findById = originalVendorFindById;
  Category.find = originalCategoryFind;
  MenuItem.aggregate = originalMenuAggregate;
  MenuItem.find = originalMenuFind;
}

let capturedFilter;
let capturedSkip;
let capturedLimit;
try {
  MenuItem.find = filter => {
    capturedFilter = filter;
    return {
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      skip(value) {
        capturedSkip = value;
        return this;
      },
      limit(value) {
        capturedLimit = value;
        return Promise.resolve([{ _id: "dish-1" }]);
      },
    };
  };
  MenuItem.countDocuments = async () => 101;

  const response = await invoke(
    getVendorMenuItems,
    { vendorId: "vendor-1" },
    {
      categoryId: "category-1",
      page: "3",
      limit: "500",
      search: "meal.*",
      isVeg: "true",
    },
  );
  assert.deepEqual(capturedFilter.categoryId, "category-1");
  assert.equal(capturedFilter.isVeg, true);
  assert.equal(
    capturedFilter.$and[0].$or[0].name.$regex,
    "meal\\.\\*",
  );
  assert.equal(capturedSkip, 100);
  assert.equal(capturedLimit, 50);
  assert.deepEqual(response.data.pagination, {
    page: 3,
    limit: 50,
    total: 101,
    pages: 3,
  });
  console.log("vendor menu summary and pagination checks ok");
} finally {
  MenuItem.find = originalMenuFind;
  MenuItem.countDocuments = originalMenuCount;
}

const originalCategoryFindOne = Category.findOne;
const originalFoodCategoryFindById = FoodCategory.findById;
const originalMenuItemSave = MenuItem.prototype.save;
const savedItems = [];
const vendorId = "507f1f77bcf86cd799439013";
const categoryId = "507f1f77bcf86cd799439011";
const globalCategoryId = "507f1f77bcf86cd799439012";

try {
  Category.findOne = async () => ({
    _id: categoryId,
    isActive: true,
    globalCategoryId,
    globalCategory: globalCategoryId,
    name: "Meals",
  });
  FoodCategory.findById = async id => {
    assert.equal(String(id), globalCategoryId);
    return { _id: globalCategoryId, status: "Active", isActive: true };
  };
  MenuItem.prototype.save = async function () {
    savedItems.push(this);
  };

  await invoke(
    addVendorMenuItem,
    { vendorId },
    {},
    {
      name: "Paneer Thali",
      price: "220",
      categoryId,
      isVeg: "true",
    },
  );
  await invoke(
    addVendorMenuItem,
    { vendorId },
    {},
    {
      name: "Unknown Dish",
      price: "180",
      categoryId,
    },
  );

  assert.equal(savedItems[0].isVeg, true);
  assert.equal(savedItems[1].isVeg, null);
  console.log("vendor menu dietary classification persistence checks ok");
} finally {
  Category.findOne = originalCategoryFindOne;
  FoodCategory.findById = originalFoodCategoryFindById;
  MenuItem.prototype.save = originalMenuItemSave;
}
