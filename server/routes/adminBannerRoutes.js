import express from "express";

import {
  createBanner,
  getAllBanners,
  getBannerById,
  updateBanner,
  toggleBannerStatus,
  deleteBanner,
} from "../controllers/bannerController.js";

import { protectAdmin } from "../middleware/adminAuth.js";

import {
  uploadBannerImage,
  validateBannerImage,
} from "../middleware/bannerUpload.js";

const router = express.Router();

router.use(protectAdmin);

router.get("/", getAllBanners);

router.post("/", uploadBannerImage, validateBannerImage, createBanner);

router.get("/:bannerId", getBannerById);

router.patch(
  "/:bannerId",
  uploadBannerImage,
  validateBannerImage,
  updateBanner,
);

router.patch("/:bannerId/toggle", toggleBannerStatus);

router.delete("/:bannerId", deleteBanner);

export default router;
