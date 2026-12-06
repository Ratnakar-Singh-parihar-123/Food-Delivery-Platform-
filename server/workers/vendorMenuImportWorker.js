import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import {
  cleanupExpiredVendorMenuImportSources,
  processNextVendorMenuImport,
} from "../services/vendorMenuImportProcessor.js";

const POLL_INTERVAL_MS = 3000;
let shuttingDown = false;

async function startWorker() {
  await connectDB();
  console.log("Vendor menu import worker connected to MongoDB.");
  let lastCleanup = 0;

  while (!shuttingDown) {
    const processed = await processNextVendorMenuImport();
    if (Date.now() - lastCleanup > 60 * 60 * 1000) {
      await cleanupExpiredVendorMenuImportSources().catch((error) => {
        console.error("Expired menu import cleanup failed:", {
          errorName: error.name,
          message: error.message,
        });
      });
      lastCleanup = Date.now();
    }
    if (!processed) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Vendor menu import worker received ${signal}.`);
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(false);
  }
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

startWorker().catch(async (error) => {
  console.error("Vendor menu import worker failed to start:", error);
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(false);
  }
  process.exit(1);
});
