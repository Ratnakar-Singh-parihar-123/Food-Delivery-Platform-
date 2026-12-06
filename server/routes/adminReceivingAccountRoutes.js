import express from "express";
import { protectAdmin, requireAdminPermission } from "../middleware/adminAuth.js";
import {
  createReceivingAccount,
  getReceivingAccounts,
  setReceivingAccountPrimary,
  setReceivingAccountStatus,
  updateReceivingAccount,
} from "../controllers/adminReceivingAccountController.js";

const router = express.Router();

router.use(protectAdmin, requireAdminPermission("payments:read"));
router.get("/", getReceivingAccounts);
router.post("/", requireAdminPermission("payments:manage"), createReceivingAccount);
router.patch(
  "/:accountId",
  requireAdminPermission("payments:manage"),
  updateReceivingAccount,
);
router.post(
  "/:accountId/primary/:purpose",
  requireAdminPermission("payments:manage"),
  setReceivingAccountPrimary,
);
router.patch(
  "/:accountId/status",
  requireAdminPermission("payments:manage"),
  setReceivingAccountStatus,
);

export default router;
