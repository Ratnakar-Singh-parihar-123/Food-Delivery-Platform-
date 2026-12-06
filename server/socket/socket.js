import { Server } from "socket.io";
import mongoose from "mongoose";
import { socketAuth } from "./socketAuth.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import Rider from "../models/rider.js";
import { isOrderRoomAuthorized } from "../utils/orderRoomAuthorization.js";

let io;

export const initializeSocket = (httpServer, app, corsOptions) => {
  io = new Server(httpServer, {
    cors: corsOptions,
    transports: ["websocket", "polling"],
  });

  io.use(socketAuth);

  io.on("connection", async (socket) => {
    if (!socket.userId || !socket.userType) {
      socket.disconnect(true);
      return;
    }

    console.log(`🔌 Socket Connected -> ${socket.userType}: ${socket.userId}`);

    socket.join(`user:${socket.userId}`);
    socket.join(`role:${socket.userType}`);

    if (socket.userType === "vendor" || socket.userType === "houseTiffin") {
      socket.join(`vendor:${socket.userId}`);
    }

    if (socket.userType === "customer") {
      socket.join(`customer:${socket.userId}`);
      try {
        const vendorIds = await Order.distinct("vendor", {
          customer: socket.userId,
          status: "delivered",
        });

        vendorIds.forEach((vendorId) => {
          socket.join(`vendor-customers:${vendorId}`);
        });
      } catch (err) {
        console.error("Vendor room join error:", err.message);
      }
    }

    if (socket.userType === "rider") {
      socket.join(`rider:${socket.userId}`);

      try {
        const rider = await Rider.findById(socket.userId);
        if (rider?.currentLocation?.coordinates) {
          socket.join(`rider-location:${socket.userId}`);
        }
      } catch (err) {
        console.error("Rider room join error:", err.message);
      }
    }

    socket.on("join-order", async (orderId) => {
      if (typeof orderId !== "string" || !mongoose.isValidObjectId(orderId)) {
        return;
      }

      try {
        const order = await Order.findById(orderId)
          .select("customer vendor rider")
          .lean();
        const parentOrder = order
          ? null
          : await ParentOrder.findById(orderId).select("customer").lean();
        const authorized = isOrderRoomAuthorized({
          userType: socket.userType,
          userId: socket.userId,
          order,
          parentOrder,
        });

        if (!authorized) {
          socket.emit("order:access-denied", { orderId });
          return;
        }
        if (!socket.connected) return;

        socket.join(`order:${orderId}`);
        console.log(`${socket.userType} joined order:${orderId}`);
      } catch (error) {
        console.error("Order room authorization failed:", error.message);
        socket.emit("order:access-denied", { orderId });
      }
    });

    socket.on("leave-order", (orderId) => {
      if (!orderId) return;

      socket.leave(`order:${orderId}`);
    });

    socket.on("disconnect", (reason) => {
      console.log(`${socket.userType} disconnected: ${reason}`);
    });
  });

  app.set("io", io);

  return io;
};

export const getIO = ({ optional = false } = {}) => {
  if (!io && optional) return null;
  if (!io) throw new Error("Socket not initialized");
  return io;
};
