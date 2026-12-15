import express from "express";
import { protectVendor, requireApprovedVendor } from "../middleware/vendorAuth.js";
import { getVendorCodLedger } from "../controllers/vendorCodController.js";

const router = express.Router();
router.use(protectVendor, requireApprovedVendor);
router.get("/", getVendorCodLedger);

export default router;
