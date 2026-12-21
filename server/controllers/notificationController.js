import Notification from "../models/notification.js";

import NotificationRead from "../models/notificationRead.js";

import Order from "../models/order.js";
import Customer from "../models/customer.js";

import asyncHandler from "../utils/asyncHandler.js";

import { ApiError } from "../utils/ApiError.js";

const validatePushToken = (value) => {
  if (
    typeof value !== "string" ||
    value.length < 20 ||
    value.length > 4096 ||
    value.trim() !== value ||
    /[\s\u0000-\u001f\u007f]/.test(value)
  ) {
    throw new ApiError(400, "A valid push token is required");
  }
  return value;
};

export const registerCustomerPushToken = asyncHandler(async (req, res) => {
  const token = validatePushToken(req.body?.token);
  const customerId = req.customer?._id;
  if (!customerId) throw new ApiError(401, "Customer authentication required");

  await Customer.updateOne(
    { _id: customerId, isActive: true, isBlocked: { $ne: true } },
    { $addToSet: { pushTokens: token } },
  );
  res.status(200).json({ success: true, message: "Push token registered" });
});

export const removeCustomerPushToken = asyncHandler(async (req, res) => {
  const token = validatePushToken(req.body?.token);
  const customerId = req.customer?._id;
  if (!customerId) throw new ApiError(401, "Customer authentication required");

  await Customer.updateOne(
    { _id: customerId },
    { $pull: { pushTokens: token } },
  );
  res.status(200).json({ success: true, message: "Push token removed" });
});

/* =====================================================
   GET MY NOTIFICATIONS
===================================================== */

export const getMyNotifications = asyncHandler(async (req, res) => {
  /*
        Your generic auth middleware
        should populate:

        req.user.id
        req.user.type

        customer / rider / vendor
      */

  const { id: userId, type: userType } = req.user;

  const conditions = [
    {
      "audience.type": "all",
    },

    {
      "audience.type": "role",

      "audience.roles": userType,
    },

    {
      "audience.type": "users",

      "audience.userIds": userId,
    },
  ];

  /* Vendor promotions */

  if (userType === "customer") {
    const vendorIds = await Order.distinct("vendor", {
      customer: userId,

      status: "delivered",
    });

    if (vendorIds.length) {
      conditions.push({
        "audience.type": "vendor_customers",

        "audience.vendorId": {
          $in: vendorIds,
        },
      });
    }
  }

  const now = new Date();
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(Number.parseInt(req.query.limit, 10) || 20, 1),
    100,
  );
  const notificationFilter = {
    isActive: true,

    $and: [
      {
        $or: conditions,
      },

      {
        $or: [
          {
            expiresAt: null,
          },

          {
            expiresAt: {
              $gt: now,
            },
          },
        ],
      },
    ],
  };
  const [notifications, total] = await Promise.all([
    Notification.find(notificationFilter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Notification.countDocuments(notificationFilter),
  ]);

  const ids = notifications.map((item) => item._id);

  const reads = await NotificationRead.find({
    userId,

    userType,

    notification: {
      $in: ids,
    },
  }).select("notification");

  const readSet = new Set(reads.map((item) => item.notification.toString()));

  const result = notifications.map((notification) => ({
    ...notification,

    isRead: readSet.has(notification._id.toString()),
  }));

  res.status(200).json({
    success: true,

    data: {
      notifications: result,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

/* =====================================================
   MARK READ
===================================================== */

export const markNotificationRead = asyncHandler(async (req, res) => {
  const { notificationId } = req.params;

  const notification = await Notification.findById(notificationId);

  if (!notification) {
    throw new ApiError(404, "Notification not found");
  }

  await NotificationRead.findOneAndUpdate(
    {
      notification: notificationId,

      userId: req.user.id,

      userType: req.user.type,
    },

    {
      $setOnInsert: {
        readAt: new Date(),
      },
    },

    {
      upsert: true,
      returnDocument: "after",
    },
  );

  res.status(200).json({
    success: true,

    message: "Notification marked as read",
  });
});

/* =====================================================
   MARK ALL READ
===================================================== */

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  /*
        Simplest implementation:
        frontend current IDs send kare.
      */

  const { notificationIds } = req.body;

  if (!Array.isArray(notificationIds)) {
    throw new ApiError(400, "notificationIds must be an array");
  }

  const operations = notificationIds.map((notification) => ({
    updateOne: {
      filter: {
        notification,

        userId: req.user.id,

        userType: req.user.type,
      },

      update: {
        $setOnInsert: {
          readAt: new Date(),
        },
      },

      upsert: true,
    },
  }));

  if (operations.length) {
    await NotificationRead.bulkWrite(operations);
  }

  res.status(200).json({
    success: true,

    message: "Notifications marked as read",
  });
});
