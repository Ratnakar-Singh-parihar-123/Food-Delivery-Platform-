import express from "express";
import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";
import {
  getPaymentOverview,
  getVendorSettlements,
  processVendorSettlement,
  getRiderEarnings,
  getRiderPayouts,
  approveRiderPayout,
  processRiderPayout,
  getRiderCashRemittances,
  confirmRiderCashRemittance,
  rejectRiderCashRemittance,
  getRefunds,
  approveRefund,
  rejectRefund,
  getReconciliation,
  getPaymentAnalytics,
} from "../controllers/adminPaymentController.js";
import {
  approveEventSettlement,
  cancelEventSettlement,
  getAdminEventSettlements,
  processEventSettlement,
} from "../controllers/eventSettlementController.js";

const router = express.Router();
router.use(protectAdmin, requireAdminPermission("payments:read"));

router.get("/overview", getPaymentOverview);
router.get("/event-settlements", getAdminEventSettlements);
router.post(
  "/event-settlements/:settlementId/approve",
  requireAdminPermission("payments:manage"),
  approveEventSettlement,
);
router.post(
  "/event-settlements/:settlementId/process",
  requireAdminPermission("payments:manage"),
  processEventSettlement,
);
router.post(
  "/event-settlements/:settlementId/cancel",
  requireAdminPermission("payments:manage"),
  cancelEventSettlement,
);
router.get("/vendor-settlements", getVendorSettlements);
router.post(
  "/vendor-settlements/:settlementId/process",
  requireAdminPermission("payments:manage"),
  processVendorSettlement,
);
router.get("/rider-earnings", getRiderEarnings);
router.get("/rider-payouts", getRiderPayouts);
router.post(
  "/rider-payouts/:payoutId/approve",
  requireAdminPermission("payments:manage"),
  approveRiderPayout,
);
router.get("/rider-cash-remittances", getRiderCashRemittances);
router.post(
  "/rider-cash-remittances/:remittanceId/confirm",
  requireAdminPermission("payments:manage"),
  confirmRiderCashRemittance,
);
router.post(
  "/rider-cash-remittances/:remittanceId/reject",
  requireAdminPermission("payments:manage"),
  rejectRiderCashRemittance,
);
router.post(
  "/rider-payouts/:payoutId/process",
  requireAdminPermission("payments:manage"),
  processRiderPayout,
);
router.get("/refunds", getRefunds);
router.post(
  "/refunds/:refundId/approve",
  requireAdminPermission("payments:manage"),
  approveRefund,
);
router.post(
  "/refunds/:refundId/reject",
  requireAdminPermission("payments:manage"),
  rejectRefund,
);
router.get("/reconciliation", getReconciliation);
router.get("/analytics", getPaymentAnalytics);

export default router;
