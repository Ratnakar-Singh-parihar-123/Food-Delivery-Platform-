import express from "express";

import {
  getGlobalCategories,
  getGlobalCategoryById,
  createGlobalCategory,
  updateGlobalCategory,
  patchGlobalCategoryStatus,
  deleteGlobalCategory,
} from "../controllers/adminGlobalCategoryController.js";

import {
  registerAdmin,
  loginAdmin,
  logoutAdmin,
  getAdminProfile,
  updateAdminProfile,
  updateAdminEmail,
  changeAdminPassword,
  forgotAdminPassword,
  resetAdminPassword,
  updateAdminProfileImage,
  deleteAdminProfileImage,
  getAllVendorsForAdmin,
  getAllMenuItemsForAdmin,
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  getRiderLocations,
  getRiderLocation,
  getVendorLocation,
  getOrderTracking,
  getVendorDetails,
  approveVendor,
  rejectVendor,
  blockVendor,
  getPendingVendors,
  unblockVendor,
} from "../controllers/adminController.js";

import {
  adminGetOrders,
  adminGetLiveOrders,
  getServiceAreas,
  getServiceAreaById,
  createServiceArea,
  updateServiceArea,
  deleteServiceArea,
  toggleServiceAreaStatus,
  checkServiceAreaCoverage,
  getOrderDetails,
  getRecentOrders,
  adminUpdateOrderStatus,
  adminAssignOrderRider,
  adminCancelOrder,
} from "../controllers/orderController.js";

import {
  createExploreCategory,
  updateExploreCategory,
  deleteExploreCategory,
  getExploreCategories,
  getExploreCategoryById,
  getSuggestions,
  adminGetExploreCategories,
} from "../controllers/exploreController.js";

import {
  adminGetPopularFoods,
  adminTogglePopularFood,
  adminDeletePopularFood,
} from "../controllers/popularFoodController.js";

import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";
import {
  getAdminTiffinFinancials,
  getAdminTiffinSubscriptionData,
} from "../controllers/adminTiffinFinancialController.js";
import {
  uploadAdminProfile,
  uploadCategoryImage,
} from "../middleware/upload.js";

const router = express.Router();

router.get("/locations", protectAdmin, getRiderLocations);
router.get("/:riderId/location", protectAdmin, getRiderLocation);
router.get("/vendors/:vendorId/location", protectAdmin, getVendorLocation);
router.get("/orders/:orderId/tracking", protectAdmin, getOrderTracking);
router.get("/vendors/pending", protectAdmin, getPendingVendors);
/* =================================================
   PUBLIC ROUTES (no authentication required)
================================================= */
router.post("/register", registerAdmin);
router.post("/login", loginAdmin);
router.post("/forgot/password", forgotAdminPassword);
router.patch("/reset/password/:token", resetAdminPassword);

/* =================================================
   PROTECTED ROUTES (all require admin login)
================================================= */
router.use(protectAdmin);

// ─── Auth ──────────────────────────────────────────
router.post("/logout", logoutAdmin);

// ─── Profile ───────────────────────────────────────
router.get("/profile", getAdminProfile);
router.patch("/profile", updateAdminProfile);
router.patch("/email", updateAdminEmail);
router.patch("/change/password", changeAdminPassword);
router.patch("/profile/image", uploadAdminProfile, updateAdminProfileImage);
router.delete("/profile/image", deleteAdminProfileImage);
router.get(
  "/tiffin/financials",
  requireAdminPermission("financial:read"),
  getAdminTiffinFinancials,
);
router.get("/tiffin/subscription-data", getAdminTiffinSubscriptionData);

// ─── Explore Categories ──────────────────────────
router.get("/explore", adminGetExploreCategories);
router.post("/explore", createExploreCategory);
router.put("/explore/:id", updateExploreCategory);
router.delete("/explore/:id", deleteExploreCategory);
router.get("/explore/suggestions", getSuggestions);

// ─── Vendors & Menu Items (for dropdowns) ────────
router.get("/vendors", getAllVendorsForAdmin);
router.get("/menu/items", getAllMenuItemsForAdmin);

// ─── Popular Foods ────────────────────────────────
router.get("/popular/foods", adminGetPopularFoods);
router.patch("/popular/foods/:popularFoodId/toggle", adminTogglePopularFood);
router.delete("/popular/foods/:popularFoodId", adminDeletePopularFood);

// ─── Service Areas ────────────────────────────────
router.get("/service/areas", getServiceAreas);
router.get("/service/areas/:areaId", getServiceAreaById);
router.post("/service/areas", createServiceArea);
router.put("/service/areas/:areaId", updateServiceArea);
router.delete("/service/areas/:areaId", deleteServiceArea);
router.patch("/service/areas/:areaId/toggle", toggleServiceAreaStatus);
router.get("/service/areas/check/coverage", checkServiceAreaCoverage);

// ─── Orders ────────────────────────────────────────
router.get("/orders", adminGetOrders);
router.get("/orders/live", adminGetLiveOrders);
router.get("/orders/recent", getRecentOrders);
router.get("/orders/:orderId", getOrderDetails);
router.put(
  "/orders/:orderId/status",
  requireAdminPermission("orders:manage"),
  adminUpdateOrderStatus,
);
router.put("/orders/:orderId/assign-rider", adminAssignOrderRider);
router.put(
  "/orders/:orderId/cancel",
  requireAdminPermission("orders:exception_cancel"),
  adminCancelOrder,
);

// ─── Global Categories (Admin REST API) ─────────────
router.get("/global-categories", getGlobalCategories);
router.post("/global-categories", uploadCategoryImage, createGlobalCategory);
router.get("/global-categories/:id", getGlobalCategoryById);
router.put("/global-categories/:id", uploadCategoryImage, updateGlobalCategory);
router.patch("/global-categories/:id/status", patchGlobalCategoryStatus);
router.delete("/global-categories/:id", deleteGlobalCategory);

// Backward-compatible Food Categories aliases
router.get("/food/categories", getGlobalCategories);
router.post("/food/categories", uploadCategoryImage, createGlobalCategory);
router.put("/food/categories/:id", uploadCategoryImage, updateGlobalCategory);
router.delete("/food/categories/:id", deleteGlobalCategory);
router.patch("/food/categories/:id/status", patchGlobalCategoryStatus);

// ─── Categories (Vendor‑specific – if needed) ────
router.get("/categories", getAllCategories);
router.post("/categories", createCategory);
router.put("/categories/:id", updateCategory);
router.delete("/categories/:id", deleteCategory);

// ─── Vendor / Tiffin House Management ──────────────
router.get("/vendors/:vendorId", getVendorDetails);
router.put("/vendors/:vendorId/approve", approveVendor);
router.put("/vendors/:vendorId/reject", rejectVendor);
router.put("/vendors/:vendorId/block", blockVendor);
router.put("/vendors/:vendorId/unblock", unblockVendor);

export default router;
