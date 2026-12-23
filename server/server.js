import "./config/loadEnvironment.js";
import http from "http";
import mongoose from "mongoose";
import app, { corsOptions } from "./app.js";
import connectDB from "./config/db.js";
import { initializeSocket } from "./socket/socket.js";
import { processExpiredVendorOrders } from "./services/orderTimeoutService.js";
import { closeRedis, connectRedis } from "./services/redisCache.js";
import { logRoutingStartupDiagnostics } from "./services/deliveryRouteService.js";
import {
  createUploadStorage,
  getUploadStorageConfig,
} from "./services/uploadStorage.js";

logRoutingStartupDiagnostics();

/* =====================================================
   ENV VALIDATION
===================================================== */

const requiredEnv = [
  "MONGODB_URI",
  "JWT_ADMIN_SECRET",
  "JWT_VENDOR_SECRET",
  "JWT_CUSTOMER_SECRET",
  "JWT_RIDER_SECRET",
  "JWT_HOUSE_TIFFIN_SECRET",
];

const missing = requiredEnv.filter((key) => !process.env[key]);
if (missing.length) {
  console.error("❌ Missing environment variables:");
  missing.forEach((key) => console.error(`   - ${key}`));
  process.exit(1);
}

if (process.env.NODE_ENV === "production") {
  if (
    process.env.RIDER_DEV_OTP_FALLBACK_ENABLED === "true" ||
    process.env.SHOW_TEST_OTP === "true"
  ) {
    console.error(
      "Production OTP fallback is forbidden. Remove RIDER_DEV_OTP_FALLBACK_ENABLED and SHOW_TEST_OTP.",
    );
    process.exit(1);
  }
  try {
    getUploadStorageConfig();
  } catch (error) {
    console.error(`Production upload configuration is invalid: ${error.message}`);
    process.exit(1);
  }
  const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
  if (
    !Number.isInteger(trustedProxyHops) ||
    trustedProxyHops < 0
  ) {
    console.error("TRUST_PROXY_HOPS must be a non-negative integer.");
    process.exit(1);
  }
}

/* =====================================================
   SERVER SETUP
===================================================== */

const PORT = Number(process.env.PORT) || 9000;
const server = http.createServer(app);

// Initialize Socket.IO and attach to app
const io = initializeSocket(server, app, corsOptions);

/* =====================================================
   START SERVER
===================================================== */

const startServer = async () => {
  try {
    await createUploadStorage().initialize();
    await connectDB();
    console.log("✅ Database connected successfully");
    connectRedis();

    const orderTimeoutInterval = setInterval(() => {
      processExpiredVendorOrders().catch((error) => {
        console.error("Vendor acceptance timeout processing failed:", error);
      });
    }, 30_000);
    orderTimeoutInterval.unref();
    processExpiredVendorOrders().catch((error) => {
      console.error("Initial vendor acceptance timeout processing failed:", error);
    });

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`🌐 API: http://localhost:${PORT}/api/2026`);
      console.log(`⚡ Socket.IO ready`);
      console.log(`📦 Environment: ${process.env.NODE_ENV || "development"}`);
    });
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    process.exit(1);
  }
};

startServer();

/* =====================================================
   GRACEFUL SHUTDOWN
===================================================== */

const shutdown = (signal) => {
  console.log(`\n🛑 ${signal} received. Shutting down gracefully...`);

  server.close(async () => {
    console.log("✅ HTTP server closed.");
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close(false);
        console.log("✅ MongoDB connection closed.");
      }
    } catch (err) {
      console.error("Error closing MongoDB connection:", err);
    }
    await closeRedis();
    if (io) {
      io.close(() => {
        console.log("✅ Socket.IO server closed.");
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  });

  // Force exit after 10 seconds if graceful shutdown fails
  setTimeout(() => {
    console.error("❌ Graceful shutdown timed out. Forcing exit.");
    process.exit(1);
  }, 10000);
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

/* =====================================================
   UNHANDLED REJECTIONS / EXCEPTIONS
===================================================== */

process.on("unhandledRejection", (error) => {
  console.error("❌ Unhandled Rejection:", error);
  shutdown("unhandledRejection");
});

process.on("uncaughtException", (error) => {
  console.error("❌ Uncaught Exception:", error);
  shutdown("uncaughtException");
});
