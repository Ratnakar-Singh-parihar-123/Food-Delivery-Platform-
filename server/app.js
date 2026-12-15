import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";

// ─── Routes ──────────────────────────────────────────────

import adminRoutes from "./routes/adminRoutes.js";
import adminNotificationRoutes from "./routes/adminNotificationRoutes.js";

import vendorNotificationRoutes from "./routes/vendorNotificationRoutes.js";
import vendorCategoryRoutes from "./routes/vendorCategoryRoutes.js";
import vendorRoutes from "./routes/vendorRoutes.js";
import vendorPanelRoutes from "./routes/vendorPanelRoutes.js";
import vendorMenuRoutes from "./routes/vendorMenuRoutes.js";
import vendorTiffinRoutes from "./routes/vendorTiffinRoutes.js";
import vendorBakeryRoutes from "./routes/vendorBakeryRoutes.js";
import vendorLocationRoutes from "./routes/vendorLocationRoutes.js";

import notificationRoutes from "./routes/notificationRoutes.js";

import customerRoutes from "./routes/customerRoutes.js";
import adminCustomerRoutes from "./routes/adminCustomerRoutes.js";

import { iconRoutes } from "./routes/iconRoutes.js";

import paymentRoutes from "./routes/paymentRoutes.js";
import adminPaymentRoutes from "./routes/adminPaymentRoutes.js";
import adminReceivingAccountRoutes from "./routes/adminReceivingAccountRoutes.js";
import adminFinancialConfigurationRoutes from "./routes/adminFinancialConfigurationRoutes.js";

import adminVendorRoutes from "./routes/adminVendorRoutes.js";
import adminBannerRoutes from "./routes/adminBannerRoutes.js";
import bannerRoutes from "./routes/bannerRoutes.js";

import adminCouponRoutes from "./routes/adminCouponRoutes.js";
import couponRoutes from "./routes/couponRoutes.js";

import auditLogRoutes from "./routes/auditLogRoutes.js";

import riderRoutes from "./routes/riderRoutes.js";
import adminRiderRoutes from "./routes/adminRiderRoutes.js";

import adminDashboardRoutes from "./routes/adminDashboardRoutes.js";
import adminAnalyticsRoutes from "./routes/adminAnalyticsRoutes.js";

import menuItemRoutes from "./routes/vendorMenuItemRoutes.js";

import orderRoutes from "./routes/orderRoutes.js";
import houseTiffinRoutes from "./routes/houseTiffinRoutes.js";
import restaurantBookingRoutes from "./routes/restaurantBookingRoutes.js";
import eventBookingRoutes from "./routes/eventBookingRoutes.js";
import roomReservationRoutes from "./routes/roomReservationRoutes.js";
import featureSubscriptionRoutes from "./routes/featureSubscriptionRoutes.js";
import adminRegistrationFeeRoutes from "./routes/adminRegistrationFeeRoutes.js";
import vendorServiceAreaRoutes from "./routes/vendorServiceAreaRoutes.js";
import adminServiceAreaRequestRoutes from "./routes/adminServiceAreaRequestRoutes.js";
import vendorCodRoutes from "./routes/vendorCodRoutes.js";
import platformConfigurationRoutes from "./routes/platformConfigurationRoutes.js";

// ─── Middleware ──────────────────────────────────────────

import {
  protectVendor,
  requireApprovedVendor,
} from "./middleware/vendorAuth.js";

import {
  getMenuItems,
  addMenuItem,
  updateMenuItem,
  deleteMenuItem,
} from "./controllers/vendorMenuController.js";

import { uploadVendorMenu } from "./middleware/upload.js";

import { notFound, errorHandler } from "./middleware/error.js";
import {
  CACHE_TTL_SECONDS,
  cacheResponse,
  invalidateAfterSuccessfulResponse,
  invalidateVendorMenuCache,
  getRedisCacheStatus,
} from "./services/redisCache.js";
import { uploadsDirectory } from "./utils/uploadPaths.js";

const app = express();
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorMenuCache(req.vendor?._id || req.params.vendorId),
);

/* =================================================
   SECURITY
================================================= */

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  }),
);

/* =================================================
   CORS
================================================= */

/* =================================================
   CORS CONFIGURATION
================================================= */

// const allowedOrigins = [
//   "http://localhost:5173",
//   "http://localhost:5174",
//   "https://myfoodmitra.vercel.app",
//   ...(process.env.CLIENT_URL || "")
//     .split(",")
//     .map((origin) => origin.trim())
//     .filter(Boolean),
// ].filter(Boolean);

/* =================================================
   CORS CONFIGURATION
================================================= */

// Static trusted origins
// const defaultAllowedOrigins = [
//   "http://localhost:5173",
//   "http://localhost:5174",
//   "http://localhost:9000",
//   "http://127.0.0.1:9000",
//   "https://myfoodmitra.vercel.app",
// ];

/* =================================================
   CORS CONFIGURATION
================================================= */

// Static trusted origins
const defaultAllowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:9000",
  "http://127.0.0.1:9000",
  "https://myfoodmitra.vercel.app",
];

// Additional origins from .env
const envAllowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

// Merge allowed origins
const allowedOrigins = [
  ...new Set([...defaultAllowedOrigins, ...envAllowedOrigins]),
];

export const corsOptions = {
  origin: (origin, callback) => {
    // Allow native apps and server-to-server requests
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.replace(/\/$/, "");

    if (allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }

    console.error(`CORS blocked origin: ${origin}`);

    return callback(new Error(`CORS blocked origin: ${origin}`));
  },

  credentials: true,

  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "x-client-platform",
    "x-client-version",
  ],

  optionsSuccessStatus: 204,
};

// Register CORS only once
app.use(cors(corsOptions));

// Explicit preflight handling
app.options(/.*/, cors(corsOptions));

// export const corsOptions = {
//   origin: (origin, callback) => {
//     // Allow requests without an Origin header (e.g. server-to-server)
//     if (!origin || allowedOrigins.includes(origin)) {
//       return callback(null, true);
//     }

//     console.error(`❌ CORS blocked origin: ${origin}`);
//     return callback(new Error("Not allowed by CORS"));
//   },

//   credentials: true,

//   methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

//   allowedHeaders: ["Content-Type", "Authorization"],
// };

app.use(cors(corsOptions));

/* =================================================
   BODY PARSER
================================================= */

app.use(
  express.json({
    limit: "20kb",
    verify: (req, res, buffer) => {
      if (
        req.originalUrl.split("?")[0] === "/api/2026/payments/webhook/razorpay"
      ) {
        req.rawBody = Buffer.from(buffer);
      }
    },
  }),
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "20kb",
  }),
);

app.use(cookieParser());

/* =================================================
   LOGGING
================================================= */

if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

/* =================================================
   RATE LIMIT
================================================= */

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

app.use("/api", apiLimiter);

/* =================================================
   STATIC FILES
================================================= */

app.use("/uploads/vendors/documents", (req, res) => {
  res.sendStatus(404);
});
app.use("/uploads", express.static(uploadsDirectory));

/* =================================================
   HEALTH CHECK
================================================= */

app.get("/api/2026/health", (req, res) => {
  const redis = getRedisCacheStatus();
  const mongodbConnected = mongoose.connection.readyState === 1;
  const redisReady = !redis.enabled || redis.connected;
  res.status(200).json({
    success: true,
    message: "Food Delivery API is running",
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: mongodbConnected ? "connected" : "disconnected",
      redis: redis.enabled
        ? redisReady
          ? "connected"
          : "disconnected"
        : "disabled",
    },
  });
});

app.get("/api/2026/ready", (req, res) => {
  const redis = getRedisCacheStatus();
  const mongodbConnected = mongoose.connection.readyState === 1;
  const redisReady = !redis.enabled || redis.connected;
  if (!mongodbConnected || !redisReady) {
    return res.status(503).json({
      success: false,
      message: "Service is not ready",
      dependencies: {
        mongodb: mongodbConnected ? "connected" : "disconnected",
        redis: redis.enabled
          ? redisReady
            ? "connected"
            : "disconnected"
          : "disabled",
      },
    });
  }
  return res.status(200).json({
    success: true,
    message: "Service is ready",
  });
});

/* =================================================
   ROUTES
================================================= */

/* =================================================
   ADMIN
================================================= */

app.use("/api/2026/admin/notifications", adminNotificationRoutes);

app.use("/api/2026/admin/vendors", adminVendorRoutes);

app.use("/api/2026/admin/banners", adminBannerRoutes);

app.use("/api/2026/admin/coupons", adminCouponRoutes);

app.use("/api/2026/admin/audit/logs", auditLogRoutes);

app.use("/api/2026/admin/riders", adminRiderRoutes);

app.use("/api/2026/admin/customers", adminCustomerRoutes);

app.use("/api/2026/admin/dashboard", adminDashboardRoutes);

app.use("/api/2026/admin/analytics", adminAnalyticsRoutes);

app.use("/api/2026/admin/payments", adminPaymentRoutes);
app.use("/api/2026/admin/receiving-accounts", adminReceivingAccountRoutes);
app.use("/api/2026/admin/financial-config", adminFinancialConfigurationRoutes);
app.use("/api/2026/admin/registration-fees", adminRegistrationFeeRoutes);
app.use(
  "/api/2026/admin/service-area-requests",
  adminServiceAreaRequestRoutes,
);

/*
   Generic admin route LAST
   because adminRoutes may contain dynamic routes.
*/
app.use("/api/2026/admin", adminRoutes);

app.use("/api/2026/payments", paymentRoutes);

/* =================================================
   VENDOR
================================================= */

/*
   IMPORTANT:

   Specific vendor routes MUST come before:

   app.use("/api/2026/vendors", vendorRoutes);

   Otherwise vendorRoutes' /:vendorId
   can catch "notifications", "panel", etc.
*/

// Vendor categories (Global & My Categories)
app.use("/api/2026/vendors", vendorCategoryRoutes);
app.use("/api/2026/vendor", vendorCategoryRoutes);

// Vendor notifications
app.use("/api/2026/vendors/notifications", vendorNotificationRoutes);

// Vendor panel
app.use("/api/2026/vendors/panel", vendorPanelRoutes);

// Vendor menu
app.use("/api/2026/vendors/menu", vendorMenuRoutes);

// Vendor tiffin
app.use("/api/2026/vendors/tiffin", vendorTiffinRoutes);

// Vendor bakery
app.use("/api/2026/vendors/bakery", vendorBakeryRoutes);

// Vendor location
app.use("/api/2026/vendors/location", vendorLocationRoutes);
app.use(
  "/api/2026/vendors/service-areas",
  vendorServiceAreaRoutes,
);
app.use("/api/2026/vendors/cod", vendorCodRoutes);
app.use("/api/2026/platform", platformConfigurationRoutes);

/* =================================================
   VENDOR MENU & CATEGORY ROUTES
================================================= */

/*
   Public:
   Get all items for a vendor
*/

app.get(
  "/api/2026/vendors/:vendorId/items",
  cacheResponse({
    namespace: "vendor-menu",
    scope: (req) => String(req.params.vendorId),
    ttlSeconds: CACHE_TTL_SECONDS.vendorMenu,
  }),
  getMenuItems,
);

/*
   Protected:
   Category management
*/
app.use(
  "/api/2026/vendors/:vendorId/categories",
  protectVendor,
  requireApprovedVendor,
  vendorCategoryRoutes,
);

/*
   Protected:
   Nested item routes
*/

app.use(
  "/api/2026/vendors/:vendorId/categories/:categoryId/items",
  protectVendor,
  requireApprovedVendor,
  menuItemRoutes,
);

/*
   Protected:
   Direct POST for adding item
*/

app.post(
  "/api/2026/vendors/:vendorId/items",
  protectVendor,
  requireApprovedVendor,
  uploadVendorMenu,
  invalidateVendorDataOnSuccess,
  addMenuItem,
);

/* =================================================
   GENERIC VENDOR ROUTES
================================================= */

/*
   IMPORTANT:
   Keep vendorRoutes AFTER all specific vendor routes.
*/

app.use("/api/2026/vendors", vendorRoutes);

/* =================================================
   OTHER ROUTES
================================================= */

app.use("/api/2026/notifications", notificationRoutes);

app.use("/api/2026/customers", customerRoutes);

app.use("/api/2026/banners", bannerRoutes);

app.use("/api/2026/coupons", couponRoutes);

app.use("/api/2026/rider", riderRoutes);
app.use("/api/2026/riders", riderRoutes);

app.use("/api/2026/icons", iconRoutes);

app.use("/api/2026/orders", orderRoutes);
app.use("/api/2026/table-bookings", restaurantBookingRoutes);
app.use("/api/2026/event-bookings", eventBookingRoutes);
app.use("/api/2026/room-reservations", roomReservationRoutes);
app.use("/api/2026/feature-subscriptions", featureSubscriptionRoutes);

app.use("/api/2026/house/tiffin", houseTiffinRoutes);

/* =================================================
   404 & ERROR HANDLING
================================================= */

app.use(notFound);

app.use(errorHandler);

export default app;
