import express from "express";
import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";
import {
  getRegistrationFeeConfiguration,
  getVendorRegistrationFeePayments,
  getVendorRegistrationFeeStatus,
  setVendorRegistrationFeeExemption,
  updateRegistrationFeeConfiguration,
} from "../controllers/registrationFeeController.js";

const router = express.Router();
router.use(protectAdmin);

router.get(
  "/configuration",
  requireAdminPermission("financial:read"),
  getRegistrationFeeConfiguration,
);
router.put(
  "/configuration",
  requireAdminPermission("financial:write"),
  updateRegistrationFeeConfiguration,
);
router.get(
  "/payments",
  requireAdminPermission("payments:read"),
  getVendorRegistrationFeePayments,
);
router.get(
  "/vendors/:vendorId/status",
  requireAdminPermission("financial:read"),
  getVendorRegistrationFeeStatus,
);
router.patch(
  "/vendors/:vendorId/exemption",
  requireAdminPermission("financial:write"),
  setVendorRegistrationFeeExemption,
);
router.get(
  "/vendors/:vendorId/payments",
  requireAdminPermission("payments:read"),
  getVendorRegistrationFeePayments,
);

export default router;
