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
  toggleVendorTop, // ✅ new import
  verifyVendorBankDetails,
  getAllTiffinHouses,
  getTiffinHouseById,
  updateTiffinHouseStatus,
  updateTiffinHouseLocation,
  reverseGeocodeTiffinHouseLocation,
} from "../controllers/adminVendorController.js";

import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";

const router = express.Router();

router.use(protectAdmin);

router.get("/stats", getVendorStats);
router.get("/pending", getPendingVendors);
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

router.patch("/:vendorId/approve", approveVendor);
router.patch("/:vendorId/reject", rejectVendor);
router.patch("/:vendorId/block", blockVendor);
router.patch("/:vendorId/unblock", unblockVendor);
router.patch("/:vendorId/status", updateVendorStatus);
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
router.patch("/:vendorId/top", toggleVendorTop); // ✅ new route

export default router;
