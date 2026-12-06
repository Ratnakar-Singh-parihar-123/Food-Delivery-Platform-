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
import { uploadVendorMenu } from "../middleware/vendorUpload.js"; // ✅ fixed
import {
  invalidateAfterSuccessfulResponse,
  invalidateVendorMenuCache,
} from "../services/redisCache.js";

const router = express.Router({ mergeParams: true });
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorMenuCache(req.vendor?._id),
);

// ─── Public routes ──────────────────────────────────────────
router.get("/", getMenuItems);
router.get("/:itemId", getMenuItemById);

// ─── Protected routes ──────────────────────────────────────
router.use(protectVendor);
router.use(requireApprovedVendor);

// Add item (image upload handled by multer)
router.post("/", uploadVendorMenu, invalidateVendorDataOnSuccess, addMenuItem);

// Update item
router.put(
  "/:itemId",
  uploadVendorMenu,
  invalidateVendorDataOnSuccess,
  updateMenuItem,
);

// Delete item
router.delete("/:itemId", invalidateVendorDataOnSuccess, deleteMenuItem);

export default router;
