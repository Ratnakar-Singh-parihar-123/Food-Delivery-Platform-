import express from "express";
import { protectVendor } from "../middleware/vendorAuth.js";
import {
  updateVendorAddress,
  reverseGeocodeVendor,
} from "../controllers/vendorLocationController.js"; // or vendorController if you put it there
import {
  invalidateAfterSuccessfulResponse,
  invalidateVendorPublicCache,
} from "../services/redisCache.js";

const router = express.Router();

router.use(protectVendor);
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorPublicCache(req.vendor?._id),
);

router.put("/address", invalidateVendorDataOnSuccess, updateVendorAddress);
router.post("/reverse/geocode", invalidateVendorDataOnSuccess, reverseGeocodeVendor);

export default router;
