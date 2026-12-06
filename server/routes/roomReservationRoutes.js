import express from "express";
import {
  cancelCustomerRoomReservation,
  createRoomPaymentOrder,
  createRoomReservation,
  createVendorHotelRoom,
  getAdminRoomReservations,
  getCustomerRoomReservations,
  getPublicRoomAvailability,
  getVendorHotelRooms,
  getVendorRoomReservations,
  updateVendorHotelRoom,
  updateVendorRoomReservationStatus,
  verifyRoomPayment,
} from "../controllers/roomReservationController.js";
import { protectAdmin, requireAdminPermission } from "../middleware/adminAuth.js";
import { protectCustomer } from "../middleware/customerAuth.js";
import { protectVendor, requireApprovedVendor } from "../middleware/vendorAuth.js";
import { uploadVendorGallery } from "../middleware/vendorUpload.js";
import { getVendorRoomReservationSettlements } from "../controllers/roomReservationSettlementController.js";

const router = express.Router();

router.get("/vendors/:vendorId/availability", getPublicRoomAvailability);

router.post("/", protectCustomer, createRoomReservation);
router.get("/mine", protectCustomer, getCustomerRoomReservations);
router.patch("/:reservationId/cancel", protectCustomer, cancelCustomerRoomReservation);
router.post("/:reservationId/payment-order", protectCustomer, createRoomPaymentOrder);
router.post("/:reservationId/verify-payment", protectCustomer, verifyRoomPayment);

router.get("/vendor/rooms", protectVendor, requireApprovedVendor, getVendorHotelRooms);
router.post(
  "/vendor/rooms",
  protectVendor,
  requireApprovedVendor,
  uploadVendorGallery,
  createVendorHotelRoom,
);
router.patch(
  "/vendor/rooms/:roomId",
  protectVendor,
  requireApprovedVendor,
  uploadVendorGallery,
  updateVendorHotelRoom,
);
router.get(
  "/vendor/reservations",
  protectVendor,
  requireApprovedVendor,
  getVendorRoomReservations,
);
router.get(
  "/vendor/settlements",
  protectVendor,
  requireApprovedVendor,
  getVendorRoomReservationSettlements,
);
router.patch(
  "/vendor/reservations/:reservationId/status",
  protectVendor,
  requireApprovedVendor,
  updateVendorRoomReservationStatus,
);

router.get(
  "/admin",
  protectAdmin,
  requireAdminPermission("features:manage"),
  getAdminRoomReservations,
);

export default router;
