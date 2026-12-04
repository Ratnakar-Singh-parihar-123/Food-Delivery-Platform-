import express from "express";
import { protectAdmin } from "../middleware/adminAuth.js";
import { requireAdminPermission } from "../middleware/adminAuth.js";
import {
  getFinancialConfiguration,
  updateFinancialConfiguration,
} from "../controllers/adminFinancialConfigurationController.js";

const router = express.Router();

router.use(protectAdmin);
router.get("/", requireAdminPermission("financial:read"), getFinancialConfiguration);
router.put("/", requireAdminPermission("financial:write"), updateFinancialConfiguration);

export default router;
