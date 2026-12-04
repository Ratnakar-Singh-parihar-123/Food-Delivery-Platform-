import express from "express";
import {
  createFeatureSubscription,
  createVendorFeaturePaymentOrder,
  getAdminFeatureSubscriptions,
  getVendorFeatureSubscriptions,
  verifyVendorFeaturePayment,
} from "../controllers/featureSubscriptionController.js";
import { protectAdmin, requireAdminPermission } from "../middleware/adminAuth.js";
import {
  protectVendor,
  requireApprovedVendor,
} from "../middleware/vendorAuth.js";

const router = express.Router();

router.get(
  "/admin",
  protectAdmin,
  requireAdminPermission("features:manage"),
  getAdminFeatureSubscriptions,
);
router.post(
  "/admin/vendors/:vendorId",
  protectAdmin,
  requireAdminPermission("features:manage"),
  createFeatureSubscription,
);

router.get(
  "/vendor",
  protectVendor,
  requireApprovedVendor,
  getVendorFeatureSubscriptions,
);
router.post(
  "/vendor/:subscriptionId/payment/order",
  protectVendor,
  requireApprovedVendor,
  createVendorFeaturePaymentOrder,
);
router.post(
  "/vendor/:subscriptionId/payment/verify",
  protectVendor,
  requireApprovedVendor,
  verifyVendorFeaturePayment,
);

export default router;
