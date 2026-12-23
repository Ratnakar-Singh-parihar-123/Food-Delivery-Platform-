import express from "express";
import rateLimit from "express-rate-limit";
import { protectUser, protectAdmin } from "../middleware/auth.js";
import { requireAdminPermission } from "../middleware/adminAuth.js";
import { upload } from "../middleware/upload.js";
import { ApiError } from "../utils/ApiError.js";
import {
  riderSendOtp,
  riderVerifyOtp,
  riderCompleteProfile,
  riderUploadDocument,
  riderSubmitDocuments,
  adminUpdateRiderStatus,
  riderRegister,
  riderLogin,
  getRiderProfile,
  updateRiderLocation,
  toggleRiderOnline,
  getRiderOrders,
  getNearbyOrders,
  getRiderDocuments,
  getRiderOrder,
  updateRiderProfile,
  changeRiderPassword,
  getBankDetails,
  addBankDetails,
  riderRejectOrder,
  riderCancelOrder,
  requestWithdrawal,
  registerRiderPushToken,
  removeRiderPushToken,
  getRiderDocumentFile,
} from "../controllers/riderController.js";
import {
  getRiderEarnings,
  getRiderWalletTransactions,
  getRiderPayoutHistory,
  createRiderCashSettlementPaymentOrder,
  submitRiderCashRemittance,
  verifyRiderCashSettlementPayment,
} from "../controllers/riderFinancialController.js";
import {
  getNearbyOrders as getRiderNearbyOrders,
  riderAcceptOrder,
  riderUpdateOrder,
  riderCompleteOrderWithOTP,
  resendDeliveryOtp,
  riderReportDeliveryFailure,
} from "../controllers/orderController.js";

const router = express.Router();
const riderOtpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many OTP requests from this network. Please try again later.",
  },
});
const riderOtpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many OTP verification attempts. Please try again later.",
  },
});

// ─── ADMIN ONLY (Specific route) ──────────────────────────
router.put(
  "/admin/status",
  protectAdmin,
  requireAdminPermission("riders:manage"),
  adminUpdateRiderStatus,
);

// ─── PUBLIC ROUTES (No Token Required) ────────────────────
router.post("/send/otp", riderOtpSendLimiter, riderSendOtp);
router.post("/verify/otp", riderOtpVerifyLimiter, riderVerifyOtp);
router.post("/register", riderRegister);
router.post("/login", riderLogin);

// ─── RIDER ROLE GUARD ─────────────────────────────────────
const requireRider = (req, res, next) => {
  if (req.userType !== "rider") {
    return next(new ApiError(403, "Rider access required"));
  }
  next();
};

// ─── RIDER PROTECTED ROUTES ───────────────────────────────
router.use(protectUser, requireRider);

router.get("/profile", getRiderProfile);
router.post("/profile/complete", riderCompleteProfile);
router.patch("/profile", updateRiderProfile);
router.patch("/change-password", changeRiderPassword);

router.get("/earnings", getRiderEarnings);
router.get("/wallet/transactions", getRiderWalletTransactions);
router.get("/payouts", getRiderPayoutHistory);
router.post("/fcm-token", registerRiderPushToken);
router.delete("/fcm-token", removeRiderPushToken);
router.post("/cash/remittances", submitRiderCashRemittance);
router.post(
  "/cash/settlements/payment-order",
  createRiderCashSettlementPaymentOrder,
);
router.post(
  "/cash/settlements/:remittanceId/verify",
  verifyRiderCashSettlementPayment,
);
router.post("/withdraw", requestWithdrawal);

router.get("/bank-details", getBankDetails);
router.post("/bank-details", addBankDetails);

router.post(
  "/documents/upload",
  upload.single("document"),
  riderUploadDocument,
);
router.post("/documents/submit", riderSubmitDocuments);
router.get("/documents", getRiderDocuments);
router.get("/documents/:documentId/file", getRiderDocumentFile);

router.put("/location", updateRiderLocation);
router.put("/online", toggleRiderOnline);

router.get("/orders", getRiderOrders);
router.get("/orderDetails/:orderId", getRiderOrder);
router.get("/orders/nearby", getRiderNearbyOrders);
router.get("/nearby/orders", getNearbyOrders);
router.post("/orders/accept", riderAcceptOrder);
router.post("/orders/reject", riderRejectOrder);
router.post("/orders/:orderId/cancel", riderCancelOrder);
router.patch("/orders/:orderId/status", riderUpdateOrder);
router.post("/orders/complete", riderCompleteOrderWithOTP);
router.post("/orders/:orderId/delivery-otp/resend", resendDeliveryOtp);
router.post("/orders/:orderId/delivery-failed", riderReportDeliveryFailure);

export default router;
