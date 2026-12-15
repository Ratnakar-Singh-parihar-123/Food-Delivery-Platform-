import Notification from "../models/notification.js";
import Customer from "../models/customer.js";
import Order from "../models/order.js";
import firebaseAdmin from "../config/firebaseAdmin.js";
import { getIO } from "../socket/socket.js";

const getCustomerAudienceFilter = async (audience) => {
  const baseFilter = {
    isActive: true,
    isBlocked: { $ne: true },
    pushTokens: { $exists: true, $ne: [] },
  };

  if (audience.type === "all") return baseFilter;
  if (audience.type === "role") {
    return audience.roles?.includes("customer")
      ? baseFilter
      : { ...baseFilter, _id: { $in: [] } };
  }
  if (audience.type === "users") {
    return { ...baseFilter, _id: { $in: audience.userIds || [] } };
  }
  if (audience.type === "vendor_customers" && audience.vendorId) {
    const customerIds = await Order.distinct("customer", {
      vendor: audience.vendorId,
      status: "delivered",
    });
    return { ...baseFilter, _id: { $in: customerIds } };
  }
  return { ...baseFilter, _id: { $in: [] } };
};

const deliverCustomerPushNotification = async (notification) => {
  if (!firebaseAdmin.apps?.length) return;

  const audience = notification.audience || {};
  const filter = await getCustomerAudienceFilter(audience);
  const customers = await Customer.find(filter)
    .select("+pushTokens _id")
    .lean();
  const tokens = [...new Set(customers.flatMap((customer) => customer.pushTokens || []))];
  if (!tokens.length) return;

  const data = {
    notificationId: String(notification._id),
    type: String(notification.type || "general"),
    relatedEntityId: notification.relatedEntityId
      ? String(notification.relatedEntityId)
      : "",
    relatedEntityType: String(notification.relatedEntityType || ""),
  };
  const invalidTokens = [];
  for (let offset = 0; offset < tokens.length; offset += 500) {
    const batch = tokens.slice(offset, offset + 500);
    try {
      const result = await firebaseAdmin.messaging().sendEachForMulticast({
        tokens: batch,
        notification: {
          title: String(notification.title),
          body: String(notification.message),
        },
        data,
        android: { priority: "high" },
      });
      result.responses.forEach((response, index) => {
        const code = response.error?.code;
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          invalidTokens.push(batch[index]);
        } else if (!response.success) {
          console.warn("Customer push delivery failed:", code || "unknown");
        }
      });
    } catch (error) {
      console.warn("Customer push batch failed:", error.code || "unknown");
    }
  }
  if (invalidTokens.length) {
    await Customer.updateMany(
      { pushTokens: { $in: invalidTokens } },
      { $pull: { pushTokens: { $in: invalidTokens } } },
    );
  }
};

/* =====================================================
   FORMAT NOTIFICATION
===================================================== */

export const formatNotification = (notification) => ({
  id: notification._id,

  _id: notification._id,

  title: notification.title,

  message: notification.message,

  type: notification.type,

  priority: notification.priority,

  image: notification.image,

  offer: notification.offer,

  action: notification.action,

  sender: notification.sender,

  audience: notification.audience,

  relatedEntityId: notification.relatedEntityId,

  relatedEntityType: notification.relatedEntityType,

  createdAt: notification.createdAt,

  updatedAt: notification.updatedAt,

  expiresAt: notification.expiresAt,
});

/* =====================================================
   EMIT NOTIFICATION
===================================================== */

export const emitNotification = (notification) => {
  const io = getIO({ optional: true });
  if (!io) return;

  const payload = formatNotification(notification);

  const audience = notification.audience;

  if (!audience?.type) {
    return;
  }

  /* =====================================================
     ALL USERS
  ===================================================== */

  if (audience.type === "all") {
    io.emit("notification:new", payload);

    return;
  }

  /* =====================================================
     ROLE BASED
  ===================================================== */

  if (audience.type === "role") {
    const roles = Array.isArray(audience.roles) ? audience.roles : [];

    for (const role of roles) {
      io.to(`role:${role}`).emit("notification:new", payload);
    }

    return;
  }

  /* =====================================================
     SPECIFIC USERS
  ===================================================== */

  if (audience.type === "users") {
    const userIds = Array.isArray(audience.userIds) ? audience.userIds : [];

    for (const userId of userIds) {
      io.to(`user:${userId}`).emit("notification:new", payload);
    }

    return;
  }

  /* =====================================================
     VENDOR CUSTOMERS
  ===================================================== */

  if (audience.type === "vendor_customers" && audience.vendorId) {
    io.to(`vendor-customers:${audience.vendorId}`).emit(
      "notification:new",
      payload,
    );

    return;
  }
};

/* =====================================================
   CREATE + SEND
===================================================== */

export const createAndSendNotification = async (data) => {
  const notification = await Notification.create(data);

  emitNotification(notification);
  try {
    await deliverCustomerPushNotification(notification);
  } catch (error) {
    console.warn("Customer push delivery was unavailable:", error.code || "unknown");
  }

  return notification;
};

export const createAdminEventNotification = async ({
  dedupeKey,
  senderId,
  senderType,
  senderName = "",
  title,
  message,
  type,
  relatedEntityId,
  relatedEntityType,
}) => {
  const notificationData = {
    dedupeKey,
    sender: {
      id: senderId,
      type: senderType,
      name: senderName,
    },
    title,
    message,
    type,
    audience: {
      type: "role",
      roles: ["admin"],
    },
    relatedEntityId,
    relatedEntityType,
  };

  let result;
  try {
    result = await Notification.updateOne(
      { dedupeKey },
      { $setOnInsert: notificationData },
      { upsert: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const notification = await Notification.findOne({ dedupeKey });
  if (!notification) {
    throw new Error("Admin event notification could not be persisted");
  }
  if (result?.upsertedCount) emitNotification(notification);
  return notification;
};
