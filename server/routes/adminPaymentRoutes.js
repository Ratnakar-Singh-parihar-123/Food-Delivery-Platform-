import express from "express";
import {
  protectAdmin,
  requireAdminPermission,
} from "../middleware/adminAuth.js";
import {
  getPaymentOverview,
  getVendorSettlements,
  getWeeklyVendorSettlements,
  getVendorSettlementPreferences,
  updateAdminVendorSettlementPreference,
  generateWeeklyVendorSettlementBatches,
  processWeeklyVendorSettlement,
  reconcileWeeklyVendorSettlementStatus,
  downloadWeeklyVendorSettlementReport,
  processVendorSettlement,
  reconcileVendorSettlementStatus,
  getRiderEarnings,
  getRiderPayouts,
  approveRiderPayout,
  rejectRiderPayout,
  markRiderPayoutPaid,
  createAdminRiderAdjustment,
  getAdminRiderWallet,
  triggerWeeklyRiderPayoutGeneration,
  downloadRiderPayoutReport,
  processRiderPayout,
  getRiderCashRemittances,
  getRiderCashReport,
  confirmRiderCashRemittance,
  rejectRiderCashRemittance,
  getRefunds,
  approveRefund,
  rejectRefund,
  getReconciliation,
  getPaymentAnalytics,
} from "../controllers/adminPaymentController.js";
import { getRazorpayProviderStatus } from "../controllers/adminReceivingAccountController.js";
import {
  getFinanceDashboard,
  getFinanceLedger,
  getFinancePayments,
  getFinanceCommission,
  getFinanceReconciliation,
  getFinanceReport,
} from "../controllers/adminFinanceController.js";
import {
  approveEventSettlement,
  cancelEventSettlement,
  getAdminEventSettlements,
  processEventSettlement,
} from "../controllers/eventSettlementController.js";
import {
  getAdminRoomReservationSettlements,
  processRoomReservationSettlement,
} from "../controllers/roomReservationSettlementController.js";

const router = express.Router();
router.use(protectAdmin, requireAdminPermission("payments:read"));

router.get("/overview", getPaymentOverview);
router.get("/gateway/status", getRazorpayProviderStatus);
router.get("/finance/overview", getFinanceDashboard);
router.get("/finance/ledger", getFinanceLedger);
router.get("/finance/payments", getFinancePayments);
router.get("/finance/commission", getFinanceCommission);
router.get("/finance/reconciliation", getFinanceReconciliation);
router.get("/finance/reports", getFinanceReport);
router.get("/event-settlements", getAdminEventSettlements);
router.get("/room-reservation-settlements", getAdminRoomReservationSettlements);
router.post(
  "/room-reservation-settlements/:settlementId/process",
  requireAdminPermission("payments:manage"),
  processRoomReservationSettlement,
);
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
router.get("/weekly-vendor-settlements", getWeeklyVendorSettlements);
router.get("/vendor-settlement-preferences", getVendorSettlementPreferences);
router.patch(
  "/vendor-settlement-preferences/:vendorId",
  requireAdminPermission("payments:manage"),
  updateAdminVendorSettlementPreference,
);
router.post(
  "/weekly-vendor-settlements/generate",
  requireAdminPermission("payments:manage"),
  generateWeeklyVendorSettlementBatches,
);
router.get(
  "/weekly-vendor-settlements/:settlementId/report",
  downloadWeeklyVendorSettlementReport,
);
router.post(
  "/weekly-vendor-settlements/:settlementId/process",
  requireAdminPermission("payments:manage"),
  processWeeklyVendorSettlement,
);
router.post(
  "/weekly-vendor-settlements/:settlementId/reconcile",
  requireAdminPermission("payments:manage"),
  reconcileWeeklyVendorSettlementStatus,
);
router.post(
  "/vendor-settlements/:settlementId/process",
  requireAdminPermission("payments:manage"),
  processVendorSettlement,
);
router.post(
  "/vendor-settlements/:settlementId/reconcile",
  requireAdminPermission("payments:manage"),
  reconcileVendorSettlementStatus,
);
router.get("/rider-earnings", getRiderEarnings);
router.get("/rider-payouts", getRiderPayouts);
router.post(
  "/rider-payouts/generate",
  requireAdminPermission("payments:manage"),
  triggerWeeklyRiderPayoutGeneration,
);
router.get("/rider-payouts/:payoutId/report", downloadRiderPayoutReport);
router.post(
  "/rider-payouts/:payoutId/approve",
  requireAdminPermission("payments:manage"),
  approveRiderPayout,
);
router.post(
  "/rider-payouts/:payoutId/reject",
  requireAdminPermission("payments:manage"),
  rejectRiderPayout,
);
router.post(
  "/rider-payouts/:payoutId/mark-paid",
  requireAdminPermission("payments:manage"),
  markRiderPayoutPaid,
);
router.post(
  "/rider-adjustments",
  requireAdminPermission("payments:manage"),
  createAdminRiderAdjustment,
);
router.get("/rider-wallets/:riderId", getAdminRiderWallet);
router.get("/rider-cash-remittances", getRiderCashRemittances);
router.get("/rider-cod/report", getRiderCashReport);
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
