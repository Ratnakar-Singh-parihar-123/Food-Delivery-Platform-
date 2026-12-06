import express from "express";
import {
  addMenuItem,
  updateMenuItem,
  deleteMenuItem,
  getMenuItems,
  getMenuItemById,
} from "../controllers/vendorMenuController.js";

import {
  protectVendor,
  requireApprovedVendor,
} from "../middleware/vendorAuth.js";

import { uploadVendorMenu } from "../middleware/vendorUpload.js";
import {
  invalidateAfterSuccessfulResponse,
  invalidateVendorMenuCache,
} from "../services/redisCache.js";

const router = express.Router({ mergeParams: true });
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorMenuCache(req.vendor?._id || req.params.vendorId),
);

// ==============================
// Public Routes
// ==============================

// Get all menu items
router.get("/", getMenuItems);

// Get single menu item
router.get("/:itemId", getMenuItemById);

// ==============================
// Protected Routes
// ==============================

router.use(protectVendor);
router.use(requireApprovedVendor);

// Add menu item
router.post("/", uploadVendorMenu, invalidateVendorDataOnSuccess, addMenuItem);

// Update menu item
router.put(
  "/:itemId",
  uploadVendorMenu,
  invalidateVendorDataOnSuccess,
  updateMenuItem,
);

// Delete menu item
router.delete("/:itemId", invalidateVendorDataOnSuccess, deleteMenuItem);

export default router;
