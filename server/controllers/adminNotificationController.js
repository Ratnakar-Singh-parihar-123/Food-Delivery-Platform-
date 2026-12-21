// import Notification from "../models/notificationRead.js";
import Notification from "../models/notification.js";
import NotificationRead from "../models/notificationRead.js";
import TiffinHouse from "../models/TiffinHouse.js";
import asyncHandler from "../utils/asyncHandler.js";

import { ApiError } from "../utils/ApiError.js";

import { createAndSendNotification } from "../services/notificationService.js";
import { getIO } from "../socket/socket.js";

const adminInboxFilter = (adminId) => ({
  isActive: true,
  $and: [
    {
      $or: [
        { "audience.type": "role", "audience.roles": "admin" },
        { "audience.type": "users", "audience.userIds": adminId },
      ],
    },
    {
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    },
  ],
});

export const getAdminInbox = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const filter = adminInboxFilter(req.admin._id);
  const [notifications, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
  ]);
  const reads = await NotificationRead.find({
    userId: req.admin._id,
    userType: "admin",
    notification: { $in: notifications.map(({ _id }) => _id) },
  })
    .select("notification")
    .lean();
  const readIds = new Set(reads.map(({ notification }) => String(notification)));

  res.status(200).json({
    success: true,
    data: {
      notifications: notifications.map((notification) => ({
        ...notification,
        isRead: readIds.has(String(notification._id)),
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getAdminUnreadCounts = asyncHandler(async (req, res) => {
  const filter = adminInboxFilter(req.admin._id);
  const [unreadByType, pendingTiffinHouses] = await Promise.all([
    Notification.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: NotificationRead.collection.name,
          let: { notificationId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$notification", "$$notificationId"] },
                    { $eq: ["$userId", req.admin._id] },
                    { $eq: ["$userType", "admin"] },
                  ],
                },
              },
            },
            { $limit: 1 },
          ],
          as: "adminReads",
        },
      },
      { $match: { "adminReads.0": { $exists: false } } },
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]),
    TiffinHouse.countDocuments({
      $or: [
        { approvalStatus: "pending" },
        { approvalStatus: { $exists: false } },
      ],
    }),
  ]);
  const unreadOrderCount =
    unreadByType.find(({ _id }) => _id === "order")?.count || 0;
  const unreadNotificationCount = unreadByType.reduce(
    (total, { count }) => total + count,
    0,
  );

  res.status(200).json({
    success: true,
    data: {
      newOrdersCount: unreadOrderCount,
      pendingTiffinHouseCount: pendingTiffinHouses,
      unreadNotificationCount,
    },
  });
});

export const markAdminNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOne({
    _id: req.params.notificationId,
    ...adminInboxFilter(req.admin._id),
  }).select("_id");
  if (!notification) throw new ApiError(404, "Admin notification not found");

  await NotificationRead.findOneAndUpdate(
    {
      notification: notification._id,
      userId: req.admin._id,
      userType: "admin",
    },
    { $setOnInsert: { readAt: new Date() } },
    { upsert: true, returnDocument: "after" },
  );
  getIO({ optional: true })
    ?.to(`user:${req.admin._id}`)
    .emit("notification:read", { notificationId: notification._id });
  res.status(200).json({ success: true, message: "Notification marked as read" });
});

export const markAllAdminNotificationsRead = asyncHandler(async (req, res) => {
  const type = req.query.type;
  const allowedTypes = [
    "general",
    "promotion",
    "offer",
    "order",
    "payment",
    "vendor",
    "rider",
    "system",
    "warning",
  ];
  if (type && !allowedTypes.includes(type)) {
    throw new ApiError(400, "Invalid notification type");
  }
  const filter = adminInboxFilter(req.admin._id);
  if (type) filter.type = type;
  const notifications = await Notification.find(filter)
    .select("_id")
    .lean();
  if (notifications.length) {
    await NotificationRead.bulkWrite(
      notifications.map(({ _id }) => ({
        updateOne: {
          filter: {
            notification: _id,
            userId: req.admin._id,
            userType: "admin",
          },
          update: { $setOnInsert: { readAt: new Date() } },
          upsert: true,
        },
      })),
    );
  }
  getIO({ optional: true })
    ?.to(`user:${req.admin._id}`)
    .emit("notification:read-all");
  res.status(200).json({ success: true, message: "Notifications marked as read" });
});

/* =====================================================
   CREATE ADMIN NOTIFICATION
===================================================== */

export const createAdminNotification = asyncHandler(async (req, res) => {
  console.log("NOTIFICATION BODY:", req.body);

  const {
    title,
    message,
    type = "general",
    audience,
    userIds = [],
    priority = "normal",
    image = "",
    action = {},
    offer = {},
    expiresAt = null,
  } = req.body;

  /* ================================
       BASIC VALIDATION
    ================================ */

  if (!title || !String(title).trim()) {
    throw new ApiError(400, "Notification title is required");
  }

  if (!message || !String(message).trim()) {
    throw new ApiError(400, "Notification message is required");
  }

  /* ================================
       NOTIFICATION TYPE
    ================================ */

  const allowedTypes = [
    "general",
    "promotion",
    "offer",
    "order",
    "payment",
    "vendor",
    "rider",
    "system",
    "warning",
  ];

  if (!allowedTypes.includes(type)) {
    throw new ApiError(400, `Invalid notification type: ${type}`);
  }

  /* ================================
       PRIORITY
    ================================ */

  const allowedPriorities = ["low", "normal", "high", "urgent"];

  if (!allowedPriorities.includes(priority)) {
    throw new ApiError(400, `Invalid priority: ${priority}`);
  }

  /* ================================
       AUDIENCE
    ================================ */

  const allowedAudience = ["all", "customers", "riders", "vendors", "specific"];

  if (!allowedAudience.includes(audience)) {
    throw new ApiError(400, `Invalid notification audience: ${audience}`);
  }

  let notificationAudience;

  switch (audience) {
    case "all":
      notificationAudience = {
        type: "all",
        roles: [],
        userIds: [],
        vendorId: null,
      };
      break;

    case "customers":
      notificationAudience = {
        type: "role",
        roles: ["customer"],
        userIds: [],
        vendorId: null,
      };
      break;

    case "riders":
      notificationAudience = {
        type: "role",
        roles: ["rider"],
        userIds: [],
        vendorId: null,
      };
      break;

    case "vendors":
      notificationAudience = {
        type: "role",
        roles: ["vendor"],
        userIds: [],
        vendorId: null,
      };
      break;

    case "specific":
      if (!Array.isArray(userIds) || userIds.length === 0) {
        throw new ApiError(400, "Select at least one user");
      }

      notificationAudience = {
        type: "users",
        roles: [],
        userIds,
        vendorId: null,
      };
      break;

    default:
      throw new ApiError(400, "Invalid audience");
  }

  /* ================================
       OFFER
    ================================ */

  const allowedDiscountTypes = ["none", "percentage", "flat"];

  const discountType = offer?.discountType || "none";

  if (!allowedDiscountTypes.includes(discountType)) {
    throw new ApiError(400, "Invalid discount type");
  }

  const discountValue = Number(offer?.discountValue || 0);

  if (
    discountType === "percentage" &&
    (discountValue < 0 || discountValue > 100)
  ) {
    throw new ApiError(400, "Percentage discount must be between 0 and 100");
  }

  if (discountType === "flat" && discountValue < 0) {
    throw new ApiError(400, "Flat discount cannot be negative");
  }

  /* ================================
       ADMIN
    ================================ */

  if (!req.admin?._id) {
    throw new ApiError(401, "Admin authentication required");
  }

  const adminName =
    `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim() ||
    "Administrator";

  /* ================================
       CREATE + SOCKET SEND
    ================================ */

  const notification = await createAndSendNotification({
    sender: {
      id: req.admin._id,
      type: "admin",
      name: adminName,
    },

    title: String(title).trim(),

    message: String(message).trim(),

    type,

    priority,

    audience: notificationAudience,

    image: image || "",

    action: {
      label: action?.label?.trim?.() || "",

      url: action?.url?.trim?.() || "",
    },

    offer: {
      discountType,

      discountValue,

      couponCode: offer?.couponCode?.trim?.().toUpperCase() || "",
    },

    expiresAt: expiresAt || null,

    isActive: true,
  });

  return res.status(201).json({
    success: true,

    message: "Notification sent successfully",

    data: {
      notification,
    },
  });
});

/* =====================================================
   ADMIN HISTORY
===================================================== */

export const getAdminNotifications = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);

  const limit = Math.min(Number(req.query.limit) || 20, 100);

  const skip = (page - 1) * limit;

  const query = {
    "sender.type": "admin",
  };

  const [notifications, total] = await Promise.all([
    Notification.find(query)
      .sort({
        createdAt: -1,
      })
      .skip(skip)
      .limit(limit),

    Notification.countDocuments(query),
  ]);

  res.status(200).json({
    success: true,

    data: {
      notifications,

      pagination: {
        page,
        limit,
        total,

        pages: Math.ceil(total / limit),
      },
    },
  });
});
