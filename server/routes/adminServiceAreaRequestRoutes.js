import express from "express";
import { protectAdmin, requireAdminPermission } from "../middleware/adminAuth.js";
import {
  getAdminVendorServiceAreaRequests,
  reviewVendorServiceAreaRequest,
} from "../controllers/adminServiceAreaRequestController.js";

const router = express.Router();
router.use(protectAdmin);
router.get(
  "/",
  requireAdminPermission("financial:read"),
  getAdminVendorServiceAreaRequests,
);
router.patch(
  "/:requestId/review",
  requireAdminPermission("financial:write"),
  reviewVendorServiceAreaRequest,
);

export default router;
