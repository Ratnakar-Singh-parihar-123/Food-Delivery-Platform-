import mongoose from "mongoose";
import FinancialLedger from "../models/FinancialLedger.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import RiderEarning from "../models/RiderEarning.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import { getFinancialSettingsAt, calculateRiderEarningPaise } from "./financialConfigurationService.js";
import { fromPaise, toPaise } from "../utils/money.js";
import { releaseSettlementForDeliveredOrder, createFinancialRecords } from "./paymentService.js";
import { getIO } from "../socket/socket.js";
import { appendFinancialLedgerEntries } from "./financialLedgerService.js";
import { ApiError } from "../utils/ApiError.js";

const runInTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const isZeroOrMissing = (field) => ({
  $or: [{ [field]: 0 }, { [field]: { $exists: false } }],
});

export const reserveCashForOrder = async (order, riderId) => {
  if (order.payment?.method !== "cash") return null;
  if (order.payment?.status !== "pending") {
    throw new ApiError(409, "COD can only be reserved for an unpaid order");
  }
  const amountPaise = toPaise(Number(order.pricing?.grandTotal || 0));
  const { settings } = await getFinancialSettingsAt();
  const cashLimitPaise = settings.riderCashLimitPaise;
  if (amountPaise <= 0 || amountPaise > cashLimitPaise) {
    throw new ApiError(409, "Order exceeds the configured rider cash collection limit");
  }

  const existing = await RiderCashCollection.findOne({ orderId: order._id });
  if (existing) {
    if (
      String(existing.riderId) === String(riderId) &&
      existing.status === "reserved" &&
      existing.amountPaise === amountPaise
    ) {
      return existing;
    }
    throw new ApiError(409, "COD cash is already reserved for this order");
  }

  try {
    return await runInTransaction(async (session) => {
      const rider = await Rider.findOneAndUpdate(
        {
          _id: riderId,
          $and: [
            isZeroOrMissing("cashOutstandingPaise"),
            isZeroOrMissing("cashReservedPaise"),
            isZeroOrMissing("cashRemittancePendingPaise"),
          ],
        },
        { $inc: { cashReservedPaise: amountPaise } },
        { new: true, session },
      );
      if (!rider) {
        throw new ApiError(
          409,
          "Deposit outstanding COD cash and wait for admin verification before accepting another COD order.",
        );
      }

      const [reservation] = await RiderCashCollection.create(
        [
          {
            orderId: order._id,
            riderId,
            amountPaise,
            status: "reserved",
          },
        ],
        { session },
      );
      return reservation;
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await RiderCashCollection.findOne({ orderId: order._id });
      if (
        duplicate &&
        String(duplicate.riderId) === String(riderId) &&
        duplicate.status === "reserved"
      ) {
        return duplicate;
      }
      throw new ApiError(409, "COD cash is already reserved for this order");
    }
    throw error;
  }
};

export const releaseReservedCashForOrder = async (orderId, riderId) => {
  return runInTransaction(async (session) => {
    const reservation = await RiderCashCollection.findOneAndUpdate(
      { orderId, riderId, status: "reserved" },
      { $set: { status: "released" } },
      { new: true, session },
    );
    if (!reservation) return false;
    let update = await Rider.updateOne(
      { _id: riderId, cashReservedPaise: { $gte: reservation.amountPaise } },
      { $inc: { cashReservedPaise: -reservation.amountPaise } },
      { session },
    );
    if (update.modifiedCount !== 1) {
      update = await Rider.updateOne(
        {
          _id: riderId,
          cashOutstandingPaise: { $gte: reservation.amountPaise },
        },
        { $inc: { cashOutstandingPaise: -reservation.amountPaise } },
        { session },
      );
    }
    if (update.modifiedCount !== 1) {
      throw new ApiError(409, "Could not reconcile rider COD reservation");
    }
    return true;
  });
};

export const markCashCollectedForOrder = async (order, riderId) => {
  if (order.payment?.method !== "cash") return null;
  if (
    order.status !== "delivered" ||
    order.otpVerified !== true ||
    String(order.rider) !== String(riderId)
  ) {
    throw new ApiError(409, "COD can only be collected after OTP-verified delivery by the assigned rider");
  }
  let reservation = await RiderCashCollection.findOne({ orderId: order._id });
  if (["collected", "remitted"].includes(reservation?.status)) {
    return reservation;
  }
  if (order.payment.status !== "pending") {
    throw new ApiError(409, "COD order payment is not pending");
  }
  const amountPaise = toPaise(Number(order.pricing?.grandTotal || 0));
  if (!reservation) {
    reservation = await reserveCashForOrder(order, riderId);
  }
  if (
    String(reservation.riderId) !== String(riderId) ||
    reservation.status !== "reserved" ||
    reservation.amountPaise !== amountPaise
  ) {
    if (["collected", "remitted"].includes(reservation.status)) return reservation;
    throw new ApiError(409, "COD reservation does not match the delivered order");
  }

  const collection = await runInTransaction(async (session) => {
    const now = new Date();
    const collected = await RiderCashCollection.findOneAndUpdate(
      {
        _id: reservation._id,
        riderId,
        status: "reserved",
        amountPaise,
      },
      { $set: { status: "collected", collectedAt: now } },
      { new: true, session },
    );
    if (!collected) {
      const alreadyCollected = await RiderCashCollection.findOne({
        _id: reservation._id,
        riderId,
        status: { $in: ["collected", "remitted"] },
      }).session(session);
      if (alreadyCollected) return alreadyCollected;
      throw new ApiError(409, "COD collection could not be recorded");
    }

    let riderUpdate = await Rider.updateOne(
      { _id: riderId, cashReservedPaise: { $gte: amountPaise } },
      {
        $inc: {
          cashReservedPaise: -amountPaise,
          cashOutstandingPaise: amountPaise,
          cashCollectedPaise: amountPaise,
        },
      },
      { session },
    );
    if (riderUpdate.modifiedCount !== 1) {
      riderUpdate = await Rider.updateOne(
        {
          _id: riderId,
          cashOutstandingPaise: { $gte: amountPaise },
          $or: [
            { cashReservedPaise: 0 },
            { cashReservedPaise: { $exists: false } },
          ],
        },
        { $inc: { cashCollectedPaise: amountPaise } },
        { session },
      );
    }
    if (riderUpdate.modifiedCount !== 1) {
      throw new ApiError(409, "Rider COD reservation balance is inconsistent");
    }

    const paidAt = new Date();
    const orderUpdate = await Order.updateOne(
      {
        _id: order._id,
        rider: riderId,
        "payment.method": "cash",
        "payment.status": "pending",
        status: { $in: ["picked_up", "on_the_way", "delivered"] },
      },
      {
        $set: {
          status: "delivered",
          otpVerified: true,
          "timeline.deliveredAt": order.timeline?.deliveredAt || paidAt,
          deliveryOTP: null,
          deliveryOTPExpires: null,
          "payment.status": "paid",
          "payment.paidAt": paidAt,
          "payment.transactionId": `cash_${collected._id}`,
        },
      },
      { session },
    );
    if (orderUpdate.modifiedCount !== 1) {
      throw new ApiError(409, "COD order changed before collection could be recorded");
    }

    await appendFinancialLedgerEntries(
      [
        {
          idempotencyKey: `rider-cod-collection:${collected._id}`,
          entryType: "rider_cod_collection",
          direction: "debit",
          amountPaise,
          orderId: order._id,
          riderId,
          cashCollectionId: collected._id,
          providerReference: `cash_${collected._id}`,
          description: "COD collected by the assigned rider after verified delivery",
        },
      ],
      { session },
    );
    return collected;
  });
  const paidAt = collection.collectedAt || new Date();
  const transactionId = `cash_${collection._id}`;
  order.timeline ||= {};
  order.status = "delivered";
  order.otpVerified = true;
  order.timeline.deliveredAt = paidAt;
  order.deliveryOTP = null;
  order.deliveryOTPExpires = null;
  order.payment.status = "paid";
  order.payment.paidAt = paidAt;
  order.payment.transactionId = `cash_${collection._id}`;

  try {
    const financialOrder = order.toObject ? order.toObject() : order;
    await createFinancialRecords(
      financialOrder,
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

export const submitRiderCashDeposit = async ({
  riderId,
  amountPaise,
  reference = "",
  notes = "",
  idempotencyKey,
}) => {
  try {
    return await runInTransaction(async (session) => {
      const existing = await RiderCashRemittance.findOne({
        riderId,
        idempotencyKey,
      }).session(session);
      if (existing) {
        if (
          existing.amountPaise !== amountPaise ||
          existing.reference !== reference ||
          existing.notes !== notes
        ) {
          throw new ApiError(409, "Deposit idempotency key was reused with different details");
        }
        return { remittance: existing, alreadySubmitted: true };
      }

      const rider = await Rider.findOneAndUpdate(
        {
          _id: riderId,
          cashOutstandingPaise: { $gte: amountPaise },
          cashCollectedPaise: { $gte: amountPaise },
          $expr: {
            $gte: [
              {
                $subtract: [
                  { $ifNull: ["$cashCollectedPaise", 0] },
                  { $ifNull: ["$cashRemittancePendingPaise", 0] },
                ],
              },
              amountPaise,
            ],
          },
        },
        { $inc: { cashRemittancePendingPaise: amountPaise } },
        { new: true, session },
      );
      if (!rider) {
        throw new ApiError(
          409,
          "Deposit amount exceeds collected COD cash available for verification",
        );
      }

      const [remittance] = await RiderCashRemittance.create(
        [
          {
            riderId,
            amountPaise,
            reference,
            notes,
            idempotencyKey,
            status: "pending",
          },
        ],
        { session },
      );
      return { remittance, alreadySubmitted: false };
    });
  } catch (error) {
    if (error?.code === 11000) {
      const remittance = await RiderCashRemittance.findOne({
        riderId,
        idempotencyKey,
      });
      if (remittance) {
        if (
          remittance.amountPaise !== amountPaise ||
          remittance.reference !== reference ||
          remittance.notes !== notes
        ) {
          throw new ApiError(409, "Deposit idempotency key was reused with different details");
        }
        return { remittance, alreadySubmitted: true };
      }
    }
    throw error;
  }
};

export const allocateDepositToCollections = async ({
  riderId,
  amountPaise,
  session,
  remittedAt,
}) => {
  const collections = await RiderCashCollection.find({
    riderId,
    status: "collected",
  })
    .sort({ collectedAt: 1, _id: 1 })
    .session(session);
  let remainingPaise = amountPaise;
  const allocations = [];

  for (const collection of collections) {
    if (remainingPaise === 0) break;
    const balancePaise =
      collection.amountPaise - Number(collection.remittedAmountPaise || 0);
    if (balancePaise <= 0) continue;
    const allocationPaise = Math.min(balancePaise, remainingPaise);
    const fullyRemitted =
      Number(collection.remittedAmountPaise || 0) + allocationPaise >=
      collection.amountPaise;
    const update = await RiderCashCollection.updateOne(
      { _id: collection._id, riderId, status: "collected" },
      {
        $inc: { remittedAmountPaise: allocationPaise },
        ...(fullyRemitted
          ? { $set: { status: "remitted", remittedAt } }
          : {}),
      },
      { session },
    );
    if (update.modifiedCount !== 1) {
      throw new ApiError(409, "COD collection changed during deposit allocation");
    }
    allocations.push({
      collectionId: collection._id,
      amountPaise: allocationPaise,
    });
    remainingPaise -= allocationPaise;
  }

  if (remainingPaise !== 0) {
    throw new ApiError(
      409,
      "Collected COD order balances do not cover the deposit amount",
    );
  }
  return allocations;
};

export const approveRiderCashDeposit = async ({
  remittanceId,
  processedBy,
}) =>
  runInTransaction(async (session) => {
    const remittance = await RiderCashRemittance.findOneAndUpdate(
      { _id: remittanceId, status: "pending" },
      { $set: { status: "processing", processedBy } },
      { new: true, session },
    );
    if (!remittance) {
      throw new ApiError(409, "Deposit is missing or is no longer pending");
    }

    const amountPaise = remittance.amountPaise;
    const balanceUpdate = await Rider.updateOne(
      {
        _id: remittance.riderId,
        cashOutstandingPaise: { $gte: amountPaise },
        cashCollectedPaise: { $gte: amountPaise },
        cashRemittancePendingPaise: { $gte: amountPaise },
      },
      {
        $inc: {
          cashOutstandingPaise: -amountPaise,
          cashCollectedPaise: -amountPaise,
          cashRemittancePendingPaise: -amountPaise,
        },
      },
      { session },
    );
    if (balanceUpdate.modifiedCount !== 1) {
      throw new ApiError(409, "Rider cash balances do not cover this deposit");
    }

    const processedAt = new Date();
    const allocations = await allocateDepositToCollections({
      riderId: remittance.riderId,
      amountPaise,
      session,
      remittedAt: processedAt,
    });
    await appendFinancialLedgerEntries(
      [
        {
          idempotencyKey: `rider-cash-deposit:${remittance._id}`,
          entryType: "rider_cash_deposit",
          direction: "credit",
          amountPaise,
          riderId: remittance.riderId,
          cashRemittanceId: remittance._id,
          description: "Admin-verified rider COD cash deposit",
          metadata: { allocations },
        },
      ],
      { session },
    );

    remittance.status = "confirmed";
    remittance.processedBy = processedBy;
    remittance.processedAt = processedAt;
    remittance.allocations = allocations;
    await remittance.save({ session });
    return remittance;
  });

export const rejectRiderCashDeposit = async ({
  remittanceId,
  processedBy,
  reason,
}) =>
  runInTransaction(async (session) => {
    const remittance = await RiderCashRemittance.findOneAndUpdate(
      { _id: remittanceId, status: "pending" },
      {
        $set: {
          status: "rejected",
          processedBy,
          processedAt: new Date(),
          failureReason: reason,
        },
      },
      { new: true, session },
    );
    if (!remittance) {
      throw new ApiError(409, "Deposit is missing or is no longer pending");
    }
    const balanceUpdate = await Rider.updateOne(
      {
        _id: remittance.riderId,
        cashRemittancePendingPaise: { $gte: remittance.amountPaise },
      },
      { $inc: { cashRemittancePendingPaise: -remittance.amountPaise } },
      { session },
    );
    if (balanceUpdate.modifiedCount !== 1) {
      throw new ApiError(409, "Could not release pending rider deposit balance");
    }
    return remittance;
  });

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
    if (order.payment?.method === "cash" && order.otpVerified === true) {
      await markCashCollectedForOrder(order, order.rider);
    }
  }
  return orders.length;
};
