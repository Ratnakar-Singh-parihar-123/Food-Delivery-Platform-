import express from "express";

import {
  getVendorAvailableGlobalCategories,
  getVendorMyCategories,
  addVendorMyCategories,
  patchVendorMyCategoryStatus,
  deleteVendorMyCategory,
  reorderVendorCategories,
} from "../controllers/vendorCategoryController.js";

import { protectVendor } from "../middleware/vendorAuth.js";

const router = express.Router();

// Global categories
router.get(
  "/global-categories",
  protectVendor,
  getVendorAvailableGlobalCategories,
);

// Vendor's assigned categories
router.get("/my-categories", protectVendor, getVendorMyCategories);

router.post("/my-categories", protectVendor, addVendorMyCategories);

router.put("/my-categories/reorder", protectVendor, reorderVendorCategories);
router.patch("/my-categories/reorder", protectVendor, reorderVendorCategories);

router.patch(
  "/my-categories/:id/status",
  protectVendor,
  patchVendorMyCategoryStatus,
);

router.delete("/my-categories/:id", protectVendor, deleteVendorMyCategory);

export default router;
