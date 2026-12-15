import express from "express";
import { protectAdmin, requireAdminPermission } from "../middleware/adminAuth.js";
import {
  getPublicPlatformConfiguration,
  getAdminPlatformConfiguration,
  updatePlatformConfiguration,
} from "../controllers/platformConfigurationController.js";

const router = express.Router();
router.get("/public", getPublicPlatformConfiguration);
router.use("/admin", protectAdmin);
router.get("/admin", requireAdminPermission("financial:read"), getAdminPlatformConfiguration);
router.put("/admin", requireAdminPermission("financial:write"), updatePlatformConfiguration);

export default router;
