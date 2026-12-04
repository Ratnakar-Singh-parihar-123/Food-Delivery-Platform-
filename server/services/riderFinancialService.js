import FinancialLedger from "../models/FinancialLedger.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import RiderEarning from "../models/RiderEarning.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import { getFinancialSettingsAt, calculateRiderEarningPaise } from "./financialConfigurationService.js";
import { fromPaise, toPaise } from "../utils/money.js";
import { releaseSettlementForDeliveredOrder, createFinancialRecords } from "./paymentService.js";
import { getIO } from "../socket/socket.js";

export const reserveCashForOrder = async (order, riderId) => {
  if (order.payment?.method !== "cash") return null;
  const amountPaise = toPaise(Number(order.pricing?.grandTotal || 0));
  const { settings } = await getFinancialSettingsAt();
  const cashLimitPaise = settings.riderCashLimitPaise;
  if (amountPaise <= 0 || amountPaise > cashLimitPaise) {
    throw new Error("Order exceeds the configured rider cash collection limit");
  }

  const existing = await RiderCashCollection.findOne({ orderId: order._id });
  if (existing) {
    throw new Error("Cash collection is already reserved for this order");
  }

  const rider = await Rider.findOneAndUpdate(
    {
      _id: riderId,
      $or: [
        { cashOutstandingPaise: { $lte: cashLimitPaise - amountPaise } },
        { cashOutstandingPaise: { $exists: false } },
      ],
    },
    { $inc: { cashOutstandingPaise: amountPaise } },
    { new: true },
  );
  if (!rider) {
    throw new Error("Rider cash outstanding limit would be exceeded");
  }

  try {
    return await RiderCashCollection.create({
      orderId: order._id,
      riderId,
      amountPaise,
      status: "reserved",
    });
  } catch (error) {
    await Rider.updateOne(
      { _id: riderId, cashOutstandingPaise: { $gte: amountPaise } },
      { $inc: { cashOutstandingPaise: -amountPaise } },
    );
    if (error?.code === 11000) {
      throw new Error("Cash collection is already reserved for this order");
    }
    throw error;
  }
};

export const releaseReservedCashForOrder = async (orderId, riderId) => {
  const reservation = await RiderCashCollection.findOneAndUpdate(
    { orderId, riderId, status: "reserved" },
    { $set: { status: "processing" } },
    { new: true },
  );
  if (!reservation) return false;
  const update = await Rider.updateOne(
    { _id: riderId, cashOutstandingPaise: { $gte: reservation.amountPaise } },
    { $inc: { cashOutstandingPaise: -reservation.amountPaise } },
  );
  if (update.modifiedCount !== 1) {
    await RiderCashCollection.updateOne(
      { _id: reservation._id, status: "processing" },
      { $set: { status: "reserved" } },
    );
    throw new Error("Could not reconcile rider cash reservation balance");
  }
  await RiderCashCollection.updateOne(
    { _id: reservation._id, status: "processing" },
    { $set: { status: "released" } },
  );
  return true;
};

export const markCashCollectedForOrder = async (order, riderId) => {
  if (order.payment?.method !== "cash") return null;
  let existing = await RiderCashCollection.findOne({ orderId: order._id });
  if (existing?.status === "collected" || existing?.status === "remitted") {
    return existing;
  }
  if (existing && existing.status !== "reserved") {
    throw new Error("Cash reservation is not available for collection");
  }
  if (!existing) {
    existing = await reserveCashForOrder(order, riderId);
  }
  const collection = await RiderCashCollection.findOneAndUpdate(
    { _id: existing._id, riderId, status: "reserved" },
    { $set: { status: "collected", collectedAt: new Date() } },
    { new: true },
  );
  if (!collection) {
    const alreadyCollected = await RiderCashCollection.findOne({
      _id: existing._id,
      riderId,
      status: { $in: ["collected", "remitted"] },
    });
    if (alreadyCollected) return alreadyCollected;
    throw new Error("Cash collection could not be marked as collected");
  }
  const updatedRider = await Rider.updateOne(
    { _id: riderId },
    { $inc: { cashCollectedPaise: collection.amountPaise } },
  );
  if (updatedRider.modifiedCount !== 1) {
    throw new Error("Cash collection was recorded but rider balance could not be updated");
  }

  const paidAt = new Date();
  const transactionId = `cash_${collection._id}`;
  await Order.updateOne(
    { _id: order._id },
    {
      $set: {
        "payment.status": "paid",
        "payment.paidAt": paidAt,
        "payment.transactionId": transactionId,
      },
    },
  );

  try {
    await createFinancialRecords(
      order,
      { _id: collection._id, amount: fromPaise(collection.amountPaise) },
      order.parentOrderId || null,
    );
  } catch (err) {
    console.error("Failed to create financial records for COD order:", err);
  }

  if (order.parentOrderId) {
    const parent = await ParentOrder.findById(order.parentOrderId);
    if (parent) {
      const allSubOrders = await Order.find({ _id: { $in: parent.subOrders } });
      const allPaidOrClosed = allSubOrders.every(
        (so) =>
          String(so._id) === String(order._id) ||
          so.payment?.status === "paid" ||
          ["cancelled", "rejected"].includes(so.status),
      );
      if (allPaidOrClosed) {
        await ParentOrder.updateOne(
          { _id: parent._id },
          {
            $set: {
              "payment.status": "paid",
              "payment.paidAt": paidAt,
              "payment.transactionId": transactionId,
            },
          },
        );
      }
    }
  }

  const io = getIO({ optional: true });
  if (io) {
    io.to(`customer:${order.customer}`).emit("order:updated", {
      orderId: order.parentOrderId || order._id,
      paymentStatus: "paid",
    });
    io.to(`vendor:${order.vendor}`).emit("order:payment_updated", {
      orderId: order._id,
      paymentStatus: "paid",
    });
    io.to("role:admin").emit("order:updated", {
      orderId: order.parentOrderId || order._id,
      paymentStatus: "paid",
    });
  }

  return collection;
};

export const recordRiderDeliveryEarning = async (orderOrId) => {
  const order =
    typeof orderOrId === "object" && orderOrId?._id
      ? orderOrId
      : await Order.findById(orderOrId);
  if (!order) throw new Error("Order not found");
  if (order.status !== "delivered") return null;
  await releaseSettlementForDeliveredOrder(order._id);
  if (!order.rider) return null;

  const snapshot = order.financialSnapshot || {};
  const config =
    snapshot.riderBaseDeliveryPaise === undefined
      ? await getFinancialSettingsAt()
      : null;
  const rates = {
    basePaise:
      snapshot.riderBaseDeliveryPaise ??
      config?.settings.riderBaseDeliveryPaise ??
      0,
    perKmPaise:
      snapshot.riderPerKmPaise ?? config?.settings.riderPerKmPaise ?? 0,
    minimumPaise:
      snapshot.riderMinimumDeliveryPaise ??
      config?.settings.riderMinimumDeliveryPaise ??
      0,
    incentivePaise:
      snapshot.riderIncentivePerDeliveryPaise ??
      config?.settings.riderIncentivePerDeliveryPaise ??
      0,
    distanceMilliKm: snapshot.distanceMilliKm ?? 0,
  };
  const amountPaise = calculateRiderEarningPaise(rates);
  const earning = await RiderEarning.findOneAndUpdate(
    { orderId: order._id, riderId: order.rider },
    {
      $set: {
        amount: fromPaise(amountPaise),
        amountPaise,
        ratesSnapshot: rates,
        earnedAt: order.timeline?.deliveredAt || new Date(),
      },
      $setOnInsert: { earningType: "delivery", status: "eligible" },
    },
    { upsert: true, new: true, runValidators: true },
  );
  await FinancialLedger.updateOne(
    { orderId: order._id },
    {
      $set: {
        riderId: order.rider,
        riderEarning: fromPaise(amountPaise),
        updatedAt: new Date(),
      },
    },
  );
  return earning;
};

export const reconcileDeliveredRiderEarnings = async () => {
  const orders = await Order.find({
    status: "delivered",
    rider: { $ne: null },
  })
    .sort({ "timeline.deliveredAt": 1 })
    .limit(100);

  for (const order of orders) {
    await recordRiderDeliveryEarning(order);
    if (order.payment?.method === "cash") {
      await markCashCollectedForOrder(order, order.rider);
    }
  }
  return orders.length;
};
