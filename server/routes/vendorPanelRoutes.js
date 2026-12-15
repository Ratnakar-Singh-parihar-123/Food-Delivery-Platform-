import express from "express";
import rateLimit from "express-rate-limit";

import {
  protectVendor,
  requireApprovedVendor,
} from "../middleware/vendorAuth.js";

import { getVendorDashboard } from "../controllers/vendorDashboardController.js";

import {
  getVendorOrders,
  getVendorLiveOrders,
  getVendorOrderById,
  acceptVendorOrder,
  rejectVendorOrder,
  updateVendorOrderStatus,
} from "../controllers/vendorOrderController.js";

import { getVendorCustomers } from "../controllers/vendorCustomerController.js";
import { getVendorSettlementSummary } from "../controllers/adminPaymentController.js";
import {
  getVendorOperationsPreferences,
  updateVendorSettlementPreference,
} from "../controllers/vendorController.js";
import {
  createVendorSupportTicket,
  getVendorSupportTickets,
} from "../controllers/vendorSupportTicketController.js";
import { getVendorEventSettlements } from "../controllers/eventSettlementController.js";
import {
  registerVendorPushToken,
  revokeOtherVendorSessions,
  revokeAllVendorSessions,
} from "../controllers/vendorController.js";
import {
  bulkUpdateVendorMenuImportItems,
  commitVendorMenuImport,
  createVendorMenuImport,
  createManualVendorMenuImport,
  createVendorMenuImportCategory,
  deleteVendorMenuImportItem,
  getVendorMenuImport,
  getVendorMenuImportHistory,
  retryVendorMenuImport,
  updateVendorMenuImportItem,
  uploadVendorMenuImportItemImage,
} from "../controllers/vendorMenuImportController.js";
import { uploadVendorMenuImportDocuments } from "../middleware/menuImportUpload.js";
import { uploadVendorMenu } from "../middleware/vendorUpload.js";
import {
  invalidateAfterSuccessfulResponse,
  invalidateVendorMenuCache,
} from "../services/redisCache.js";

const router = express.Router();
const menuImportUploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many menu uploads. Try again later.",
  },
});

router.use(protectVendor, requireApprovedVendor);
const invalidateVendorDataOnSuccess = invalidateAfterSuccessfulResponse((req) =>
  invalidateVendorMenuCache(req.vendor?._id),
);

/* Dashboard */

router.get("/dashboard", getVendorDashboard);
router.get("/settlements", getVendorSettlementSummary);
router.get("/operations/preferences", getVendorOperationsPreferences);
router.patch("/operations/settlement-preference", updateVendorSettlementPreference);
router.get("/support/tickets", getVendorSupportTickets);
router.post("/support/tickets", createVendorSupportTicket);
router.get("/settlements/events", getVendorEventSettlements);
router.patch("/device-token", registerVendorPushToken);
router.post("/sessions/revoke-others", revokeOtherVendorSessions);
router.post("/sessions/revoke-all", revokeAllVendorSessions);

/* Smart menu import */

router.post(
  "/menu-imports",
  menuImportUploadRateLimit,
  uploadVendorMenuImportDocuments,
  createVendorMenuImport,
);
router.post("/menu-imports/manual", createManualVendorMenuImport);
router.post(
  "/menu-imports/categories",
  invalidateVendorDataOnSuccess,
  createVendorMenuImportCategory,
);
router.get("/menu-imports", getVendorMenuImportHistory);
router.get("/menu-imports/:importId", getVendorMenuImport);
router.patch(
  "/menu-imports/:importId/items/:itemId",
  updateVendorMenuImportItem,
);
router.put(
  "/menu-imports/:importId/items/:itemId/image",
  uploadVendorMenu,
  uploadVendorMenuImportItemImage,
);
router.patch("/menu-imports/:importId/items", bulkUpdateVendorMenuImportItems);
router.delete(
  "/menu-imports/:importId/items/:itemId",
  deleteVendorMenuImportItem,
);
router.post(
  "/menu-imports/:importId/commit",
  invalidateVendorDataOnSuccess,
  commitVendorMenuImport,
);
router.post("/menu-imports/:importId/retry", retryVendorMenuImport);

/* Orders */

router.get("/orders", getVendorOrders);

router.get("/orders/live", getVendorLiveOrders);

router.get("/orders/:orderId", getVendorOrderById);

router.patch("/orders/:orderId/accept", acceptVendorOrder);

router.patch("/orders/:orderId/reject", rejectVendorOrder);

router.patch("/orders/:orderId/status", updateVendorOrderStatus);

/* Customers */

router.get("/customers", getVendorCustomers);

export default router;
