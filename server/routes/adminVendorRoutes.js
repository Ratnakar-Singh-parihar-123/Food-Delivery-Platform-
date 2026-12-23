import express from "express";

import {
  getAllVendors,
  getPendingVendors,
  getVendorById,
  approveVendor,
  rejectVendor,
  blockVendor,
  unblockVendor,
  updateVendorStatus,
  updateVendorCommission,
  updateVendorCommissionRules,
  updateTiffinHouseCommissionRule,
  getVendorGalleryReviews,
  moderateVendorGalleryImage,
  updateVendorLinkedAccount,
  getVendorLinkedAccount,
  getVendorStats,
  getVendorRegistrationDocument,
  getTiffinHouseKycDocument,
  toggleVendorTop, // ✅ new import
  verifyVendorBankDetails,
  getAllTiffinHouses,
  getTiffinHouseById,
  updateTiffinHouseStatus,
  updateTiffinHouseLocation,
  reverseGeocodeTiffinHouseLocation,
  getVendorOperationsControl,
  updateVendorOperationsControl,
} from "../controllers/adminVendorController.js";

import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";
import {
  invalidateAfterSuccessfulResponse,
  invalidateVendorPublicCache,
} from "../services/redisCache.js";

const router = express.Router();
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorPublicCache(req.params.vendorId),
);

router.use(protectAdmin);

router.get("/stats", getVendorStats);
router.get("/pending", getPendingVendors);
router.get(
  "/:vendorId/registration-documents/:field",
  requireAdminPermission("vendors:documents:read"),
  getVendorRegistrationDocument,
);
router.get(
  "/tiffin-houses/:tiffinHouseId/kyc-documents/:field",
  requireAdminPermission("vendors:documents:read"),
  getTiffinHouseKycDocument,
);
router.get(
  "/gallery/review",
  requireAdminPermission("gallery:moderate"),
  getVendorGalleryReviews,
);
router.patch(
  "/:vendorId/gallery/:imageId/moderation",
  requireAdminPermission("gallery:moderate"),
  moderateVendorGalleryImage,
);
router.get("/tiffin-houses", getAllTiffinHouses);
router.post(
  "/tiffin-houses/location/reverse-geocode",
  reverseGeocodeTiffinHouseLocation,
);
router.get("/tiffin-houses/:tiffinHouseId", getTiffinHouseById);
router.patch("/tiffin-houses/:tiffinHouseId/status", updateTiffinHouseStatus);
router.patch(
  "/tiffin-houses/:tiffinHouseId/location",
  updateTiffinHouseLocation,
);
router.patch(
  "/tiffin-houses/:tiffinHouseId/commission-rules",
  requireAdminPermission("financial:write"),
  updateTiffinHouseCommissionRule,
);
router.get(
  "/:vendorId/linked-account",
  requireAdminPermission("financial:read"),
  getVendorLinkedAccount,
);
router.get("/", getAllVendors);
router.get("/:vendorId", getVendorById);
router.get(
  "/:vendorId/operations",
  requireAdminPermission("financial:read"),
  getVendorOperationsControl,
);
router.patch(
  "/:vendorId/operations",
  requireAdminPermission("financial:write"),
  updateVendorOperationsControl,
);

router.patch("/:vendorId/approve", invalidateVendorDataOnSuccess, approveVendor);
router.patch("/:vendorId/reject", invalidateVendorDataOnSuccess, rejectVendor);
router.patch("/:vendorId/block", invalidateVendorDataOnSuccess, blockVendor);
router.patch("/:vendorId/unblock", invalidateVendorDataOnSuccess, unblockVendor);
router.patch("/:vendorId/status", invalidateVendorDataOnSuccess, updateVendorStatus);
router.patch(
  "/:vendorId/commission",
  requireAdminPermission("financial:write"),
  updateVendorCommission,
);
router.patch(
  "/:vendorId/commission-rules",
  requireAdminPermission("financial:write"),
  updateVendorCommissionRules,
);
router.patch(
  "/:vendorId/bank/verification",
  requireAdminPermission("financial:write"),
  verifyVendorBankDetails,
);
router.patch(
  "/:vendorId/linked-account",
  requireAdminPermission("financial:write"),
  updateVendorLinkedAccount,
);
router.patch("/:vendorId/top", invalidateVendorDataOnSuccess, toggleVendorTop); // ✅ new route

export default router;
