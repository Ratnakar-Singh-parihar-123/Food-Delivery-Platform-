import express from "express";
import { protectAdmin, requireAdminPermission } from "../middleware/adminAuth.js";
import {
  getAdminVendorServiceAreaRequests,
  reviewVendorServiceAreaRequest,
} from "../controllers/adminServiceAreaRequestController.js";
import {
  invalidateAfterSuccessfulResponse,
  invalidateServiceabilityCache,
} from "../services/redisCache.js";

const router = express.Router();
const invalidateServiceabilityOnSuccess = invalidateAfterSuccessfulResponse(
  () => invalidateServiceabilityCache(),
);
router.use(protectAdmin);
router.get(
  "/",
  requireAdminPermission("financial:read"),
  getAdminVendorServiceAreaRequests,
);
router.patch(
  "/:requestId/review",
  requireAdminPermission("financial:write"),
  invalidateServiceabilityOnSuccess,
  reviewVendorServiceAreaRequest,
);

export default router;
