import express from "express";

import {
  createRiderByAdmin,
  getAllRiders,
  getPendingRiders,
  getRiderById,
  approveRider,
  rejectRider,
  blockRider,
  unblockRider,
  updateRiderStatus,
  getRiderStats,
  verifyRiderDocument,
  rejectRiderDocument,
  getRiderDocumentFile,
} from "../controllers/adminRiderController.js";

import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";

import { uploadRiderRegistration } from "../middleware/riderUpload.js";

const router = express.Router();

router.use(protectAdmin);

router.get("/stats", requireAdminPermission("riders:read"), getRiderStats);

router.get("/pending", requireAdminPermission("riders:read"), getPendingRiders);

router.get("/", requireAdminPermission("riders:read"), getAllRiders);

router.post("/", requireAdminPermission("riders:manage"), uploadRiderRegistration, createRiderByAdmin);

router.get("/:riderId", requireAdminPermission("riders:read"), getRiderById);
router.get(
  "/:riderId/documents/:documentId/file",
  requireAdminPermission("riders:read"),
  getRiderDocumentFile,
);

router.patch("/:riderId/approve", requireAdminPermission("riders:manage"), approveRider);

router.patch("/:riderId/reject", requireAdminPermission("riders:manage"), rejectRider);

router.patch("/:riderId/block", requireAdminPermission("riders:manage"), blockRider);

router.patch("/:riderId/unblock", requireAdminPermission("riders:manage"), unblockRider);

router.patch("/:riderId/status", requireAdminPermission("riders:manage"), updateRiderStatus);

router.patch(
  "/:riderId/documents/:documentId/verify",
  requireAdminPermission("riders:manage"),
  verifyRiderDocument,
);
router.patch(
  "/:riderId/documents/:documentId/reject",
  requireAdminPermission("riders:manage"),
  rejectRiderDocument,
);

export default router;
