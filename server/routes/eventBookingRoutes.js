import express from "express";
import {
  approveCustomerEventQuote,
  createCustomerEventBooking,
  createEventPaymentOrder,
  getAdminEventBookings,
  getCustomerEventBookings,
  getPublicEventBookingOptions,
  getVendorEventBookings,
  updateAdminEventBookingFeature,
  updateAdminEventBooking,
  updateVendorEventBooking,
  updateVendorEventBookingConfiguration,
  verifyEventPayment,
} from "../controllers/eventBookingController.js";
import { protectAdmin, requireAdminPermission } from "../middleware/adminAuth.js";
import { protectCustomer } from "../middleware/customerAuth.js";
import {
  protectVendor,
  requireApprovedVendor,
} from "../middleware/vendorAuth.js";
import {
  requestEventCancellation,
  processEventCancellationRefund,
  requestEventCancellationByVendor,
} from "../controllers/eventCancellationController.js";

const router = express.Router();

router.get("/vendors/:vendorId/options", getPublicEventBookingOptions);

router.post("/", protectCustomer, createCustomerEventBooking);
router.get("/mine", protectCustomer, getCustomerEventBookings);
router.patch(
  "/:bookingId/cancel",
  protectCustomer,
  requestEventCancellation,
);
router.patch(
  "/:bookingId/quote/approve",
  protectCustomer,
  approveCustomerEventQuote,
);
router.post(
  "/:bookingId/payment/order",
  protectCustomer,
  createEventPaymentOrder,
);
router.post(
  "/:bookingId/payment/verify",
  protectCustomer,
  verifyEventPayment,
);

router.get(
  "/vendor/config",
  protectVendor,
  requireApprovedVendor,
  (req, res, next) => {
    try {
      res.json({
        success: true,
        data: { eventBooking: req.vendor.eventBooking },
      });
    } catch (error) {
      next(error);
    }
  },
);
router.patch(
  "/vendor/config",
  protectVendor,
  requireApprovedVendor,
  updateVendorEventBookingConfiguration,
);
router.get(
  "/vendor/bookings",
  protectVendor,
  requireApprovedVendor,
  getVendorEventBookings,
);
router.patch(
  "/vendor/bookings/:bookingId",
  protectVendor,
  requireApprovedVendor,
  updateVendorEventBooking,
);
router.patch(
  "/vendor/bookings/:bookingId/cancel",
  protectVendor,
  requireApprovedVendor,
  requestEventCancellationByVendor,
);

router.get(
  "/admin",
  protectAdmin,
  requireAdminPermission("features:manage"),
  getAdminEventBookings,
);
router.patch(
  "/admin/:bookingId",
  protectAdmin,
  requireAdminPermission("features:manage"),
  updateAdminEventBooking,
);
router.patch(
  "/admin/vendors/:vendorId/feature",
  protectAdmin,
  requireAdminPermission("features:manage"),
  updateAdminEventBookingFeature,
);
router.post(
  "/admin/:bookingId/refund/process",
  protectAdmin,
  requireAdminPermission("payments:manage"),
  processEventCancellationRefund,
);

export default router;
