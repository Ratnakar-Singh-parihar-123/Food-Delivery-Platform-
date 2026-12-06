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
import {
  invalidateAfterSuccessfulResponse,
  invalidateVendorMenuCache,
} from "../services/redisCache.js";

const router = express.Router();
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorMenuCache(req.vendor?._id || req.params.vendorId),
);

// Global categories
router.get(
  "/global-categories",
  protectVendor,
  getVendorAvailableGlobalCategories,
);

// Vendor's assigned categories
router.get("/my-categories", protectVendor, getVendorMyCategories);

router.post(
  "/my-categories",
  protectVendor,
  invalidateVendorDataOnSuccess,
  addVendorMyCategories,
);

router.put(
  "/my-categories/reorder",
  protectVendor,
  invalidateVendorDataOnSuccess,
  reorderVendorCategories,
);
router.patch(
  "/my-categories/reorder",
  protectVendor,
  invalidateVendorDataOnSuccess,
  reorderVendorCategories,
);

router.patch(
  "/my-categories/:id/status",
  protectVendor,
  invalidateVendorDataOnSuccess,
  patchVendorMyCategoryStatus,
);

router.delete(
  "/my-categories/:id",
  protectVendor,
  invalidateVendorDataOnSuccess,
  deleteVendorMyCategory,
);

export default router;
