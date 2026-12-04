import express from "express";

import {
  createAdminNotification,
  getAdminNotifications,
  getAdminInbox,
  getAdminUnreadCounts,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "../controllers/adminNotificationController.js";

import { protectAdmin } from "../middleware/adminAuth.js";

const router = express.Router();

router.use(protectAdmin);

router.get("/unread-count", getAdminUnreadCounts);
router.get("/inbox", getAdminInbox);
router.patch("/read-all", markAllAdminNotificationsRead);
router.patch("/:notificationId/read", markAdminNotificationRead);
router.post("/", createAdminNotification);

router.get("/", getAdminNotifications);

export default router;
