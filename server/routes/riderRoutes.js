import express from "express";
import { protectUser, protectAdmin } from "../middleware/auth.js";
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
  requestWithdrawal,
} from "../controllers/riderController.js";
import {
  getRiderEarnings,
  createRiderCashSettlementPaymentOrder,
  submitRiderCashRemittance,
  verifyRiderCashSettlementPayment,
} from "../controllers/riderFinancialController.js";
import {
  getNearbyOrders as getRiderNearbyOrders,
  riderAcceptOrder,
  riderUpdateOrder,
  riderCompleteOrderWithOTP,
} from "../controllers/orderController.js";

const router = express.Router();

// ─── ADMIN ONLY (Specific route) ──────────────────────────
router.put("/admin/status", protectAdmin, adminUpdateRiderStatus);

// ─── PUBLIC ROUTES (No Token Required) ────────────────────
router.post("/send/otp", riderSendOtp);
router.post("/verify/otp", riderVerifyOtp);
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

router.put("/location", updateRiderLocation);
router.put("/online", toggleRiderOnline);

router.get("/orders", getRiderOrders);
router.get("/orderDetails/:orderId", getRiderOrder);
router.get("/orders/nearby", getRiderNearbyOrders);
router.get("/nearby/orders", getNearbyOrders);
router.post("/orders/accept", riderAcceptOrder);
router.post("/orders/reject", riderRejectOrder);
router.patch("/orders/:orderId/status", riderUpdateOrder);
router.post("/orders/complete", riderCompleteOrderWithOTP);

export default router;
