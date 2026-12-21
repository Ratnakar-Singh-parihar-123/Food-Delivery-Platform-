import express from "express";
import rateLimit from "express-rate-limit";
import { protectAdmin } from "../middleware/adminAuth.js";
import { requireAdminPermission } from "../middleware/adminAuth.js";
import {
  getFinancialConfiguration,
  updateFinancialConfiguration,
} from "../controllers/adminFinancialConfigurationController.js";
import { diagnoseRouting } from "../controllers/adminRoutingDiagnosticController.js";

const router = express.Router();
const routingDiagnosticLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Routing diagnostics are temporarily rate limited.",
  },
});

router.use(protectAdmin);
router.get("/", requireAdminPermission("financial:read"), getFinancialConfiguration);
router.put("/", requireAdminPermission("financial:write"), updateFinancialConfiguration);
router.post(
  "/routing-diagnostic",
  requireAdminPermission("financial:read"),
  routingDiagnosticLimiter,
  diagnoseRouting,
);

export default router;
