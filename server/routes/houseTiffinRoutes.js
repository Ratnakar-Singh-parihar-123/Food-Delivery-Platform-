// routes/houseTiffinRoutes.js

import express from "express";
import * as houseTiffinController from "../controllers/houseTiffinController.js";
import { protect } from "../middleware/auth.js"; // your authentication middleware
import { upload } from "../middleware/upload.js"; // multer config for single image

const router = express.Router();
export const requireTiffinHouse = (req, res, next) => {
  if (req.userType !== "houseTiffin") {
    return res.status(403).json({
      success: false,
      message: "Tiffin House account required",
    });
  }
  return next();
};
export const requireApprovedTiffinHouse = (req, res, next) => {
  if (req.user?.approvalStatus !== "approved") {
    return res.status(403).json({
      success: false,
      message: "Tiffin House approval is required",
      data: {
        approvalStatus: req.user?.approvalStatus || "pending",
      },
    });
  }
  return next();
};

// ─── PUBLIC ──────────────────────────────────────────────────
router.get("/nearby", houseTiffinController.getNearbyTiffinHouses);
router.get("/public/:id", houseTiffinController.getPublicTiffinHouseById);
// ─── AUTH (no authentication required) ──────────────────────
router.post("/send-otp", houseTiffinController.sendOtp);
router.post("/verify-otp", houseTiffinController.verifyOtp);
router.post("/resend-otp", houseTiffinController.resendOtp);
router.use(protect, requireTiffinHouse);
router.post("/logout", houseTiffinController.logout);

// ─── PROFILE ──────────────────────────────────────────────────
router.post("/profile", houseTiffinController.createProfile);
router.get("/profile", houseTiffinController.getProfile);
router.put("/profile", houseTiffinController.updateProfile);
router.post(
  "/profile/image",
  upload.single("profileImage"),
  houseTiffinController.uploadProfileImage,
);
router.delete(
  "/profile/image",
  houseTiffinController.deleteProfileImage,
);

// ─── LOCATION & ADDRESS ──────────────────────────────────────
router.put("/location", houseTiffinController.updateLocation);
router.get("/location", houseTiffinController.getLocation);
router.put("/address", houseTiffinController.updateAddress);
router.get("/address", houseTiffinController.getAddress);

// Pending applicants may submit onboarding details and KYC, but not operate.
router.post("/kyc", houseTiffinController.uploadKyc);
router.get("/kyc", houseTiffinController.getKycStatus);
router.put("/kyc", houseTiffinController.updateKyc);

router.use(requireApprovedTiffinHouse);

// ─── KITCHEN ──────────────────────────────────────────────────
router.post("/kitchen", houseTiffinController.createKitchen);
router.put("/kitchen", houseTiffinController.updateKitchen);
router.get("/kitchen", houseTiffinController.getKitchen);

// ─── TIFFIN (MENU) ──────────────────────────────────────────
router.post("/tiffins", houseTiffinController.createTiffin);
router.get("/tiffins", houseTiffinController.getMyTiffins);
router.get("/tiffins/:id", houseTiffinController.getTiffinById);
router.put("/tiffins/:id", houseTiffinController.updateTiffin);
router.delete("/tiffins/:id", houseTiffinController.deleteTiffin);
router.patch(
  "/tiffins/:id/toggle",
  houseTiffinController.toggleTiffinAvailability,
);

// ─── DAILY MENU ──────────────────────────────────────────────
router.post("/daily-menu", houseTiffinController.setDailyMenu);
router.get("/daily-menu", houseTiffinController.getDailyMenu);

// ─── MEAL TIMINGS & WEEKLY AVAILABILITY ────────────────────
router.put("/meal-timings", houseTiffinController.updateMealTimings);
router.put(
  "/weekly-availability",
  houseTiffinController.updateWeeklyAvailability,
);

// ─── BANK DETAILS ────────────────────────────────────────────
router.post("/bank-details", houseTiffinController.addBankDetails);
router.put("/bank-details", houseTiffinController.updateBankDetails);
router.get("/bank-details", houseTiffinController.getBankDetails);

// ─── ONLINE STATUS ──────────────────────────────────────────
router.patch(
  "/online-status",
  houseTiffinController.updateOnlineStatus,
);
router.get("/online-status", houseTiffinController.getOnlineStatus);

// ─── ORDERS ──────────────────────────────────────────────────
router.get("/orders/new", houseTiffinController.getNewOrders);
router.get("/orders", houseTiffinController.getMyOrders);
router.get("/orders/:id", houseTiffinController.getOrderById);
router.patch("/orders/:id/accept", houseTiffinController.acceptOrder);
router.patch("/orders/:id/reject", houseTiffinController.rejectOrder);
router.patch(
  "/orders/:id/status",
  houseTiffinController.updateOrderStatus,
);
router.patch("/orders/:id/cancel", houseTiffinController.cancelOrder);

// ─── SUBSCRIPTION PLANS ──────────────────────────────────────
router.post(
  "/subscription-plans",
  houseTiffinController.createSubscriptionPlan,
);
router.get(
  "/subscription-plans",
  houseTiffinController.getSubscriptionPlans,
);
router.put(
  "/subscription-plans/:id",
  houseTiffinController.updateSubscriptionPlan,
);
router.delete(
  "/subscription-plans/:id",
  houseTiffinController.deleteSubscriptionPlan,
);
router.patch(
  "/subscription/pause",
  houseTiffinController.pauseSubscription,
);
router.patch(
  "/subscription/resume",
  houseTiffinController.resumeSubscription,
);
router.patch(
  "/subscription/cancel",
  houseTiffinController.cancelSubscription,
);

// ─── EARNINGS & TRANSACTIONS ────────────────────────────────
router.get("/earnings/today", houseTiffinController.getTodayEarnings);
router.get(
  "/earnings/weekly",
  houseTiffinController.getWeeklyEarnings,
);
router.get(
  "/earnings/monthly",
  houseTiffinController.getMonthlyEarnings,
);
router.get("/earnings/total", houseTiffinController.getTotalEarnings);
router.get("/transactions", houseTiffinController.getTransactions);
router.get("/settlements", houseTiffinController.getSettlements);

// ─── PAYOUTS ──────────────────────────────────────────────────
router.get("/payouts", houseTiffinController.getPayoutHistory);
router.get("/payouts/pending", houseTiffinController.getPendingPayout);
router.post("/payouts", houseTiffinController.requestPayout);

// ─── REVIEWS & RATINGS ──────────────────────────────────────
router.get("/reviews", houseTiffinController.getMyReviews);
router.get("/rating", houseTiffinController.getMyRating);

// ─── NOTIFICATIONS ──────────────────────────────────────────
router.get("/notifications", houseTiffinController.getNotifications);
router.patch(
  "/notifications/:id/read",
  houseTiffinController.markNotificationRead,
);
router.patch(
  "/notifications/read-all",
  houseTiffinController.markAllNotificationsRead,
);

// ─── DASHBOARD ──────────────────────────────────────────────
router.get("/dashboard", houseTiffinController.getDashboard);

export default router;
