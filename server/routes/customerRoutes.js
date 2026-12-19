import express from "express";
import rateLimit from "express-rate-limit";

import {
  registerCustomer,
  verifyCustomerEmailOtp,
  resendCustomerOtp,
  loginCustomer,
  logoutCustomer,
  getCustomerProfile,
  updateCustomerProfile,
  changeCustomerPassword,
  forgotCustomerPassword,
  verifyCustomerResetOtp,
  resetCustomerPassword,
  updateCustomerProfileImage,
  deleteCustomerProfileImage,
  skipCustomerProfile,
  phoneLogin,
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  getCategories,
  getFastDeliveryVendors,
  getVendorsWithFilters,
  getDishesByCategory,
} from "../controllers/customerController.js";
import {
  getExploreCategories,
  getExploreCategoryById,
} from "../controllers/exploreController.js";
import { search } from "../controllers/searchController.js";
import { getNearbyPopularFoods } from "../controllers/popularFoodController.js";

import { protectCustomer } from "../middleware/customerAuth.js";

import { uploadCustomerProfile } from "../middleware/customerUpload.js";
import {
  CACHE_TTL_SECONDS,
  cacheResponse,
} from "../services/redisCache.js";
import {
  getFavourites,
  addFavourite,
  removeFavourite,
} from "../controllers/favouriteController.js";
import {
  registerCustomerPushToken,
  removeCustomerPushToken,
} from "../controllers/notificationController.js";
import { queryFoodAssistant } from "../controllers/foodAssistantController.js";

const parsedFoodAssistantLimit = Number.parseInt(
  String(process.env.FOOD_ASSISTANT_RATE_LIMIT_MAX || "30"),
  10,
);
const foodAssistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit:
    Number.isFinite(parsedFoodAssistantLimit) && parsedFoodAssistantLimit > 0
      ? parsedFoodAssistantLimit
      : 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.customer?._id ? `customer:${req.customer._id}` : "customer:anonymous",
  message: {
    success: false,
    message: "Too many Food Guide requests. Please try again later.",
  },
});

const router = express.Router();

/* =====================================================
   PUBLIC
===================================================== */

router.post("/register", registerCustomer);
router.post("/phone/login", phoneLogin);

router.post("/verify-email", verifyCustomerEmailOtp);

router.post("/resend-otp", resendCustomerOtp);

router.post("/login", loginCustomer);

router.post("/forgot-password", forgotCustomerPassword);

router.post("/verify-reset-otp", verifyCustomerResetOtp);

router.patch("/reset/password", resetCustomerPassword);
router.get("/explore", getExploreCategories);
router.get("/explore/:id", getExploreCategoryById);
router.get(
  "/categories",
  cacheResponse({
    namespace: "customer-categories",
    ttlSeconds: CACHE_TTL_SECONDS.customerCategories,
  }),
  getCategories,
);
router.get(
  "/fast/delivery",
  cacheResponse({
    namespace: "fast-vendors",
    ttlSeconds: CACHE_TTL_SECONDS.fastVendors,
  }),
  getFastDeliveryVendors,
);
router.get(
  "/vendors",
  cacheResponse({
    namespace: "filtered-vendors",
    ttlSeconds: CACHE_TTL_SECONDS.filteredVendors,
  }),
  getVendorsWithFilters,
);
router.get(
  "/dishes",
  cacheResponse({
    namespace: "customer-dishes",
    ttlSeconds: CACHE_TTL_SECONDS.customerDishes,
  }),
  getDishesByCategory,
);
/* =====================================================
   PROTECTED
===================================================== */

router.use(protectCustomer);

router.post("/logout", logoutCustomer);
router.put("/push-token", registerCustomerPushToken);
router.delete("/push-token", removeCustomerPushToken);

router.get("/profile", getCustomerProfile);

router.patch("/profile", updateCustomerProfile);

router.patch("/change/password", changeCustomerPassword);
router.get("/search", search);

router.patch(
  "/profile/image",
  uploadCustomerProfile,
  updateCustomerProfileImage,
);
router.patch("/profile/skip", skipCustomerProfile);
router.delete("/profile/image", deleteCustomerProfileImage);
router.get("/favorites", getFavourites);
router.post("/favorites", addFavourite);
router.delete("/favorites/:itemId", removeFavourite);
router.get("/popular/foods/nearby", getNearbyPopularFoods);
router.post("/food-assistant", foodAssistantLimiter, queryFoodAssistant);

// ─── Address routes ──────────────────────────────────────
router.get("/addresses", getAddresses);
router.post("/addresses", addAddress);
router.patch("/addresses/:addressId", updateAddress);
router.delete("/addresses/:addressId", deleteAddress);
router.patch("/addresses/:addressId/default", setDefaultAddress);

export default router;
