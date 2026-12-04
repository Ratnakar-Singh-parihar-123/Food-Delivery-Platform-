import express from "express";
import {
  cancelCustomerRestaurantBooking,
  createRestaurantBooking,
  getAdminRestaurantBookings,
  getCustomerRestaurantBookings,
  getPublicTableBookingOptions,
  getVendorTableBookingData,
  getVendorTableBookingSchedule,
  updateAdminTableBookingFeature,
  updateVendorRestaurantBookingStatus,
  updateVendorTableBookingSchedule,
} from "../controllers/restaurantBookingController.js";
import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";
import { protectCustomer } from "../middleware/customerAuth.js";
import {
  protectVendor,
  requireApprovedVendor,
} from "../middleware/vendorAuth.js";

const router = express.Router();

router.get("/vendors/:vendorId/options", getPublicTableBookingOptions);

router.post("/", protectCustomer, createRestaurantBooking);
router.get("/mine", protectCustomer, getCustomerRestaurantBookings);
router.patch("/:bookingId/cancel", protectCustomer, cancelCustomerRestaurantBooking);
router.get(
  "/vendor/schedule",
  protectVendor,
  requireApprovedVendor,
  getVendorTableBookingSchedule,
);
router.patch(
  "/vendor/schedule",
  protectVendor,
  requireApprovedVendor,
  updateVendorTableBookingSchedule,
);
router.get(
  "/vendor/bookings",
  protectVendor,
  requireApprovedVendor,
  getVendorTableBookingData,
);
router.patch(
  "/vendor/bookings/:bookingId/status",
  protectVendor,
  requireApprovedVendor,
  updateVendorRestaurantBookingStatus,
);

router.get(
  "/admin",
  protectAdmin,
  requireAdminPermission("features:manage"),
  getAdminRestaurantBookings,
);
router.patch(
  "/admin/vendors/:vendorId/feature",
  protectAdmin,
  requireAdminPermission("features:manage"),
  updateAdminTableBookingFeature,
);

export default router;
