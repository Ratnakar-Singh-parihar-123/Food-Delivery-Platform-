import express from "express";

import {
  getVendorAvailableGlobalCategories,
  getVendorMyCategories,
  addVendorMyCategories,
  patchVendorMyCategoryStatus,
  deleteVendorMyCategory,
  reorderVendorCategories,
} from "../controllers/vendorCategoryController.js";

import {
  registerVendor,
  verifyVendorEmail,
  loginVendor,
  getVendorProfile,
  updateVendorProfile,
  updateVendorBusiness,
  updateVendorAddress,
  updateVendorTimings,
  updateVendorOnlineStatus,
  updateVendorProfileImage,
  updateVendorGallery,
  deleteVendorProfileImage,
  updateVendorBank,
  changeVendorPassword,
  forgotVendorPassword,
  verifyVendorResetOtp,
  resetVendorPassword,
  logoutVendor,
  resendVendorEmailOtp,
  reverseGeocodeVendor,
  getNearbyVendors,
  getVendorById,
  getGlobalCategories,
  getVendorCategories,
  addVendorCategory,
  updateVendorCategory,
  deleteVendorCategory,
  getVendorMenuItems,
  addVendorMenuItem,
  updateVendorMenuItem,
  deleteVendorMenuItem,
  getTopVendors,
} from "../controllers/vendorController.js";

import {
  addPopularFood,
  removePopularFood,
  getVendorPopularFoods,
} from "../controllers/popularFoodController.js";

import {
  protectVendor,
  requireApprovedVendor,
} from "../middleware/vendorAuth.js";
import {
  getMyRegistrationFeeStatus,
  createMyRegistrationFeeOrder,
  verifyMyRegistrationFeePayment,
} from "../controllers/registrationFeeController.js";
import { getVendorDashboard } from "../controllers/vendorDashboardController.js";
import {
  getVendorOrders,
  getVendorLiveOrders,
  getVendorOrderById,
  acceptVendorOrder,
  rejectVendorOrder,
  updateVendorOrderStatus,
} from "../controllers/vendorOrderController.js";
import { getVendorCustomers } from "../controllers/vendorCustomerController.js";
import {
  CACHE_TTL_SECONDS,
  cacheResponse,
  invalidateAfterSuccessfulResponse,
  invalidateVendorMenuCache,
  invalidateVendorPublicCache,
  invalidateServiceabilityCache,
  normalizeLocationCacheQuery,
} from "../services/redisCache.js";
import {
  uploadVendorProfile,
  uploadVendorGallery,
  uploadVendorRegistration,
  uploadVendorMenu,
  uploadVendorCategoryIcon,
} from "../middleware/vendorUpload.js";

const router = express.Router();
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorPublicCache(req.vendor?._id || req.params.vendorId),
);
const invalidateVendorMenuOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorMenuCache(req.vendor?._id || req.params.vendorId),
);
const invalidateDiscoveryOnSuccess = invalidateAfterSuccessfulResponse(() =>
  invalidateServiceabilityCache(),
);

/* =====================================================
   🟢 PUBLIC ROUTES (no authentication)
===================================================== */

// ─── Registration & Auth ────────────────────────────────────
router.post("/register", uploadVendorRegistration, registerVendor);
router.post("/verify/email", verifyVendorEmail);
router.post("/resend/otp", resendVendorEmailOtp);
router.post("/login", loginVendor);
router.post("/forgot/password", forgotVendorPassword);
router.post("/verify/reset-otp", verifyVendorResetOtp);
router.patch("/reset/password", resetVendorPassword);

// ─── Global categories (for dropdown) ──────────────────────
router.get(
  "/global/categories",
  cacheResponse({
    namespace: "vendor-global-categories",
    ttlSeconds: CACHE_TTL_SECONDS.vendorGlobalCategories,
  }),
  getGlobalCategories,
);
router.get(
  "/global-categories",
  protectVendor,
  getVendorAvailableGlobalCategories,
);

// ─── Store categories ("My Categories") ────────────────────
router.get("/my-categories", protectVendor, getVendorMyCategories);
router.post(
  "/my-categories",
  protectVendor,
  invalidateVendorMenuOnSuccess,
  addVendorMyCategories,
);
router.put(
  "/my-categories/reorder",
  protectVendor,
  invalidateVendorMenuOnSuccess,
  reorderVendorCategories,
);
router.patch(
  "/my-categories/reorder",
  protectVendor,
  invalidateVendorMenuOnSuccess,
  reorderVendorCategories,
);
router.patch(
  "/my-categories/:id/status",
  protectVendor,
  invalidateVendorMenuOnSuccess,
  patchVendorMyCategoryStatus,
);
router.delete(
  "/my-categories/:id",
  protectVendor,
  invalidateVendorMenuOnSuccess,
  deleteVendorMyCategory,
);

// ─── Nearby vendors ────────────────────────────────────────
router.get(
  "/nearby",
  cacheResponse({
    namespace: "nearby-vendors",
    scope: () => "serviceability-v2",
    ttlSeconds: CACHE_TTL_SECONDS.nearbyVendors,
    keyData: (req) => normalizeLocationCacheQuery(req.query),
  }),
  getNearbyVendors,
);
router.get(
  "/vendors/top",
  cacheResponse({
    namespace: "top-vendors",
    ttlSeconds: CACHE_TTL_SECONDS.topVendors,
  }),
  getTopVendors,
);

/* =====================================================
   🔒 PROTECTED ROUTES (authentication required)
   All these routes are defined BEFORE the wildcard routes
===================================================== */

// ─── Auth ──────────────────────────────────────────────────
router.post("/logout", protectVendor, logoutVendor);

router.get(
  "/registration-fee/status",
  protectVendor,
  getMyRegistrationFeeStatus,
);
router.post(
  "/registration-fee/payment/order",
  protectVendor,
  createMyRegistrationFeeOrder,
);
router.post(
  "/registration-fee/payment/:paymentId/verify",
  protectVendor,
  verifyMyRegistrationFeePayment,
);

// ─── Profile (vendor's own) ──────────────────────────────
router.get("/profile", protectVendor, getVendorProfile);
router.patch("/profile", protectVendor, invalidateVendorDataOnSuccess, updateVendorProfile);
router.patch("/business", protectVendor, invalidateVendorDataOnSuccess, updateVendorBusiness);
router.patch("/address", protectVendor, invalidateVendorDataOnSuccess, updateVendorAddress);
router.patch("/timings", protectVendor, invalidateVendorDataOnSuccess, updateVendorTimings);
router.patch("/bank", protectVendor, updateVendorBank);
router.patch(
  "/profile/image",
  protectVendor,
  uploadVendorProfile,
  invalidateVendorDataOnSuccess,
  updateVendorProfileImage,
);
router.patch(
  "/profile/gallery",
  protectVendor,
  uploadVendorGallery,
  invalidateVendorDataOnSuccess,
  updateVendorGallery,
);
router.delete("/profile/image", protectVendor, invalidateVendorDataOnSuccess, deleteVendorProfileImage);
router.patch("/change/password", protectVendor, changeVendorPassword);

// ─── Popular foods ──────────────────────────────────────────
router.post("/popular/foods", protectVendor, addPopularFood);
router.delete(
  "/popular/foods/:popularFoodId",
  protectVendor,
  removePopularFood,
);
router.get("/popular/foods", protectVendor, getVendorPopularFoods);

// ─── Reverse geocode ──────────────────────────────────────
router.post("/reverse/geocode", protectVendor, reverseGeocodeVendor);

// ─── Online status (requires approval) ────────────────────
router.patch(
  "/online/status",
  protectVendor,
  requireApprovedVendor,
  invalidateDiscoveryOnSuccess,
  updateVendorOnlineStatus,
);

// ─── Dashboard & Orders (require approval) ──────────────
router.get(
  "/dashboard",
  protectVendor,
  requireApprovedVendor,
  getVendorDashboard,
);
router.get("/orders", protectVendor, requireApprovedVendor, getVendorOrders);
router.get(
  "/orders/live",
  protectVendor,
  requireApprovedVendor,
  getVendorLiveOrders,
);
router.get(
  "/orders/:orderId",
  protectVendor,
  requireApprovedVendor,
  getVendorOrderById,
);
router.patch(
  "/orders/:orderId/accept",
  protectVendor,
  requireApprovedVendor,
  acceptVendorOrder,
);
router.patch(
  "/orders/:orderId/reject",
  protectVendor,
  requireApprovedVendor,
  rejectVendorOrder,
);
router.patch(
  "/orders/:orderId/status",
  protectVendor,
  requireApprovedVendor,
  updateVendorOrderStatus,
);

// ─── Customers ──────────────────────────────────────────────
router.get(
  "/customers",
  protectVendor,
  requireApprovedVendor,
  getVendorCustomers,
);

/* =====================================================
   CATEGORY & MENU (protected, vendor-specific)
   These are for the vendor's own management
===================================================== */

// ─── Vendor categories ──────────────────────────────────
router.get("/:vendorId/categories", protectVendor, getVendorCategories);
router.post(
  "/:vendorId/categories",
  protectVendor,
  uploadVendorCategoryIcon,
  invalidateVendorMenuOnSuccess,
  addVendorCategory,
);
router.put(
  "/:vendorId/categories/:categoryId",
  protectVendor,
  uploadVendorCategoryIcon,
  invalidateVendorMenuOnSuccess,
  updateVendorCategory,
);
router.delete(
  "/:vendorId/categories/:categoryId",
  protectVendor,
  invalidateVendorMenuOnSuccess,
  deleteVendorCategory,
);

// ─── Menu items ──────────────────────────────────────────
router.post(
  "/:vendorId/menu/items",
  protectVendor,
  uploadVendorMenu,
  invalidateVendorMenuOnSuccess,
  addVendorMenuItem,
);
router.put(
  "/:vendorId/menu/items/:itemId",
  protectVendor,
  uploadVendorMenu,
  invalidateVendorMenuOnSuccess,
  updateVendorMenuItem,
);
router.delete(
  "/:vendorId/menu/items/:itemId",
  protectVendor,
  invalidateVendorMenuOnSuccess,
  deleteVendorMenuItem,
);
// Legacy
router.put(
  "/:vendorId/items/:itemId",
  protectVendor,
  uploadVendorMenu,
  invalidateVendorMenuOnSuccess,
  updateVendorMenuItem,
);

/* =====================================================
   🟢 PUBLIC WILDCARD ROUTES (MUST BE LAST)
   These are for public viewing of vendor profiles & menus
===================================================== */
router.get(
  "/:vendorId/menu/items",
  cacheResponse({
    namespace: "vendor-menu",
    scope: (req) => String(req.params.vendorId),
    ttlSeconds: CACHE_TTL_SECONDS.vendorMenu,
  }),
  getVendorMenuItems,
);
router.get("/:vendorId", getVendorById);

export default router;
