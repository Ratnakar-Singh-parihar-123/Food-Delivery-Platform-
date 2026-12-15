import express from "express";
import { protectVendor, requireApprovedVendor } from "../middleware/vendorAuth.js";
import {
  getVendorServiceAreaRequests,
  submitVendorServiceAreaRequest,
  updateVendorServiceAreaRequest,
} from "../controllers/vendorServiceAreaController.js";

const router = express.Router();
router.use(protectVendor, requireApprovedVendor);
router.get("/", getVendorServiceAreaRequests);
router.post("/", submitVendorServiceAreaRequest);
router.patch("/:requestId", updateVendorServiceAreaRequest);

export default router;
