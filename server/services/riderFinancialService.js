import mongoose from "mongoose";
import FinancialLedger from "../models/FinancialLedger.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import RiderEarning from "../models/RiderEarning.js";
import RiderWalletTransaction from "../models/RiderWalletTransaction.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import VendorCodLedger from "../models/VendorCodLedger.js";
import { getFinancialSettingsAt, calculateRiderEarningPaise } from "./financialConfigurationService.js";
import { fromPaise, toPaise } from "../utils/money.js";
import { releaseSettlementForDeliveredOrder, createFinancialRecords } from "./paymentService.js";
import { getIO } from "../socket/socket.js";
import { appendFinancialLedgerEntries } from "./financialLedgerService.js";
import { ApiError } from "../utils/ApiError.js";
import {
  getRazorpayClient,
  isRazorpayConfigured,
} from "./razorpayClient.js";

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

export const calculateCodDiscrepancyPaise = ({
  submittedAmountPaise,
  physicallyReceivedPaise,
}) => {
  if (
    !Number.isSafeInteger(submittedAmountPaise) ||
    submittedAmountPaise <= 0 ||
    !Number.isSafeInteger(physicallyReceivedPaise) ||
    physicallyReceivedPaise <= 0
  ) {
    throw new ApiError(
      400,
      "Submitted and physically received COD amounts must be positive integers",
    );
  }
  const discrepancyPaise = Math.abs(
    physicallyReceivedPaise - submittedAmountPaise,
  );
  return {
    reconciledAmountPaise: Math.min(
      submittedAmountPaise,
      physicallyReceivedPaise,
    ),
    discrepancyPaise,
    discrepancyType:
      physicallyReceivedPaise < submittedAmountPaise
        ? "short"
        : physicallyReceivedPaise > submittedAmountPaise
          ? "excess"
          : "none",
  };
};

export const summarizeVendorCodEntries = (entries = []) =>
  entries.reduce((summary, entry) => {
    const vendorId = String(entry.vendorId || "unknown");
    const current = summary.get(vendorId) || {
      vendorId,
      collectedPaise: 0,
      remittedPaise: 0,
      adminReceivedPaise: 0,
      outstandingPaise: 0,
      shortPaise: 0,
      excessPaise: 0,
      vendorPayablePaise: 0,
      vendorSettledPaise: 0,
      orderCount: 0,
    };
    current.collectedPaise += Number(entry.collectedAmountPaise || 0);
    current.remittedPaise += Number(entry.remittedAmountPaise || 0);
    current.adminReceivedPaise += Number(
      entry.adminReceivedAmountPaise || 0,
    );
    current.outstandingPaise += Number(entry.outstandingAmountPaise || 0);
    current.shortPaise += Number(entry.shortAmountPaise || 0);
    current.excessPaise += Number(entry.excessAmountPaise || 0);
    current.vendorPayablePaise += Number(entry.vendorPayablePaise || 0);
    current.vendorSettledPaise += Number(
      entry.vendorSettledAmountPaise || 0,
    );
    current.orderCount += 1;
    summary.set(vendorId, current);
    return summary;
  }, new Map());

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
        { returnDocument: "after", session },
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
            vendorId: order.vendor?._id || order.vendor || null,
            vendorType: order.vendorType || "vendor",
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
      { returnDocument: "after", session },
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
      { returnDocument: "after", session },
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

    if (mongoose.isValidObjectId(collection._id)) await appendFinancialLedgerEntries(
      [
        {
          idempotencyKey: `rider-cod-collection:${collected._id}`,
          entryType: "rider_cod_collection",
          direction: "debit",
          amountPaise,
          orderId: order._id,
          riderId,
          vendorId: order.vendor?._id || order.vendor || null,
          vendorType: order.vendorType || "vendor",
          cashCollectionId: collected._id,
          providerReference: `cash_${collected._id}`,
          description: "COD collected by the assigned rider after verified delivery",
        },
      ],
      { session },
    );
    const vendorId = order.vendor?._id || order.vendor;
    if (vendorId) {
      const vendorPayablePaise =
        order.financialAllocation?.vendorPayablePaise ??
        order.financialSnapshot?.vendorPayablePaise ??
        toPaise(Number(order.commission?.vendorEarning || 0));
      await VendorCodLedger.updateOne(
        { orderId: order._id },
        {
          $setOnInsert: {
            orderId: order._id,
            vendorId,
            vendorType: order.vendorType || "vendor",
            riderId,
            collectedAmountPaise: amountPaise,
            outstandingAmountPaise: amountPaise,
            vendorPayablePaise: Number.isSafeInteger(vendorPayablePaise)
              ? vendorPayablePaise
              : 0,
            collectedAt: now,
            status: "collected",
          },
        },
        { upsert: true, session },
      );
      if (mongoose.isValidObjectId(collection._id)) await appendFinancialLedgerEntries(
        [
          {
            idempotencyKey: `vendor-cod-collection:${collected._id}`,
            entryType: "vendor_cod_collection",
            direction: "credit",
            amountPaise,
            orderId: order._id,
            vendorId,
            vendorType: order.vendorType || "vendor",
            riderId,
            cashCollectionId: collected._id,
            providerReference: `cash_${collected._id}`,
            description: "Vendor-attributed COD cash held by assigned rider",
          },
        ],
        { session },
      );
    }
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
  settlementMethod = "cash",
}) => {
  if (!["cash", "razorpay"].includes(settlementMethod)) {
    throw new ApiError(400, "Unsupported rider COD settlement method");
  }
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
          existing.notes !== notes ||
          (existing.settlementMethod || "cash") !== settlementMethod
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
        { returnDocument: "after", session },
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
            settlementMethod,
            paymentStatus:
              settlementMethod === "razorpay" ? "creating" : "not_required",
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
          remittance.notes !== notes ||
          (remittance.settlementMethod || "cash") !== settlementMethod
        ) {
          throw new ApiError(409, "Deposit idempotency key was reused with different details");
        }
        return { remittance, alreadySubmitted: true };
      }
    }
    throw error;
  }
};

export const createRiderCashSettlementOrder = async ({
  riderId,
  amountPaise,
  idempotencyKey,
  provider,
}) => {
  if (!provider && !isRazorpayConfigured()) {
    throw new ApiError(503, "Razorpay is not configured for COD settlement");
  }
  const razorpay = provider || getRazorpayClient();
  const { remittance, alreadySubmitted } = await submitRiderCashDeposit({
    riderId,
    amountPaise,
    idempotencyKey,
    settlementMethod: "razorpay",
  });

  if (
    alreadySubmitted &&
    !remittance.providerOrderId &&
    ["creating", "order_creation_unknown"].includes(remittance.paymentStatus)
  ) {
    const receipt = `rider_cod_${remittance._id}`;
    const providerOrders = await razorpay.orders.all({ receipt, count: 100 });
    const matchingOrders = (providerOrders?.items || []).filter(
      (item) => item.receipt === receipt,
    );
    if (matchingOrders.length !== 1) {
      throw new ApiError(
        409,
        matchingOrders.length > 1
          ? "Multiple Razorpay orders use this COD receipt. Contact support before retrying."
          : "COD payment order was not found at Razorpay. Contact support before retrying.",
      );
    }
    const [reconciledOrder] = matchingOrders;
    if (
      !reconciledOrder.id ||
      Number(reconciledOrder.amount) !== amountPaise ||
      reconciledOrder.currency !== "INR"
    ) {
      throw new ApiError(
        409,
        "Razorpay order does not match the COD settlement. Contact support.",
      );
    }
    const linked = await RiderCashRemittance.updateOne(
      {
        _id: remittance._id,
        status: "pending",
        paymentStatus: { $in: ["creating", "order_creation_unknown"] },
        providerOrderId: { $in: [null, ""] },
      },
      {
        $set: {
          providerOrderId: reconciledOrder.id,
          paymentStatus: "order_created",
        },
      },
    );
    if (linked.modifiedCount !== 1) {
      throw new ApiError(
        409,
        "Razorpay order was found but could not be linked; contact support.",
      );
    }
    remittance.providerOrderId = reconciledOrder.id;
    remittance.paymentStatus = "order_created";
  }

  if (remittance.providerOrderId) {
    const existing = await razorpay.orders.fetch(remittance.providerOrderId);
    if (
      existing.id !== remittance.providerOrderId ||
      Number(existing.amount) !== amountPaise ||
      existing.currency !== "INR"
    ) {
      throw new ApiError(
        409,
        "Existing Razorpay order does not match the COD settlement amount",
      );
    }
    return {
      remittance,
      order: existing,
      alreadySubmitted,
    };
  }

  if (remittance.paymentStatus !== "creating") {
    throw new ApiError(
      409,
      "COD payment order creation needs reconciliation before retrying",
    );
  }

  let order;
  try {
    order = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `rider_cod_${remittance._id}`,
      notes: {
        riderCashRemittanceId: String(remittance._id),
        riderId: String(riderId),
      },
    });
    if (
      !order?.id ||
      Number(order.amount) !== amountPaise ||
      order.currency !== "INR"
    ) {
      throw new Error("Razorpay returned an invalid COD settlement order");
    }
  } catch (error) {
    await RiderCashRemittance.updateOne(
      {
        _id: remittance._id,
        status: "pending",
        paymentStatus: "creating",
      },
      { $set: { paymentStatus: "order_creation_unknown" } },
    );
    console.error("Rider COD Razorpay order creation needs reconciliation:", {
      remittanceId: String(remittance._id),
      errorName: error?.name,
      errorCode: error?.code,
    });
    throw new ApiError(
      503,
      "Payment order status could not be confirmed. Contact support before retrying.",
    );
  }

  const linked = await RiderCashRemittance.updateOne(
    {
      _id: remittance._id,
      status: "pending",
      paymentStatus: "creating",
      providerOrderId: { $in: [null, ""] },
    },
    {
      $set: {
        providerOrderId: order.id,
        paymentStatus: "order_created",
      },
    },
  );
  if (linked.modifiedCount !== 1) {
    throw new ApiError(
      409,
      "Razorpay order was created but could not be linked; reconcile before retrying",
    );
  }
  remittance.providerOrderId = order.id;
  remittance.paymentStatus = "order_created";
  return { remittance, order, alreadySubmitted };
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
    await VendorCodLedger.updateOne(
      { orderId: collection.orderId },
      {
        $inc: {
          remittedAmountPaise: allocationPaise,
          adminReceivedAmountPaise: allocationPaise,
          outstandingAmountPaise: -allocationPaise,
        },
        $set: {
          lastRemittedAt: remittedAt,
          status:
            Number(collection.remittedAmountPaise || 0) + allocationPaise >=
            collection.amountPaise
              ? "admin_received"
              : "partially_remitted",
        },
      },
      { session },
    );
    if (mongoose.isValidObjectId(collection._id)) await appendFinancialLedgerEntries(
      [
        {
          idempotencyKey: `vendor-cod-admin-receipt:${collection._id}:${allocationPaise}`,
          entryType: "vendor_cod_admin_receipt",
          direction: "debit",
          amountPaise: allocationPaise,
          orderId: collection.orderId,
          vendorId: collection.vendorId || null,
          vendorType: collection.vendorType || "vendor",
          riderId,
          cashCollectionId: collection._id,
          description: "Vendor-attributed COD physically received by Admin",
        },
      ],
      { session },
    );
    allocations.push({
      collectionId: collection._id,
      amountPaise: allocationPaise,
      orderId: collection.orderId,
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

const completeRiderCashRemittance = async ({
  remittanceId,
  processedBy,
  settlementMethod,
  providerOrderId,
  providerPaymentId,
  physicallyReceivedPaise,
}) =>
  runInTransaction(async (session) => {
    const filter = {
      _id: remittanceId,
      status: "pending",
    };
    if (settlementMethod === "cash") {
      filter.$or = [
        { settlementMethod: "cash" },
        { settlementMethod: { $exists: false } },
      ];
    } else {
      filter.paymentStatus = "order_created";
      filter.settlementMethod = "razorpay";
      filter.providerOrderId = providerOrderId;
    }
    const remittance = await RiderCashRemittance.findOneAndUpdate(
      filter,
      {
        $set: {
          status: "processing",
          ...(settlementMethod === "razorpay" ? { failureReason: "" } : {}),
          ...(processedBy ? { processedBy } : {}),
          ...(settlementMethod === "razorpay"
            ? {
                paymentStatus: "captured",
                providerPaymentId,
              }
            : {}),
        },
      },
      { returnDocument: "after", session },
    );
    if (!remittance) {
      const current = await RiderCashRemittance.findById(remittanceId).session(
        session,
      );
      if (
        settlementMethod === "razorpay" &&
        current?.status === "confirmed" &&
        current.providerPaymentId === providerPaymentId &&
        current.providerOrderId === providerOrderId
      ) {
        return current;
      }
      throw new ApiError(409, "COD remittance is missing or is no longer pending");
    }

    const submittedAmountPaise = remittance.amountPaise;
    const receivedAmountPaise =
      physicallyReceivedPaise === undefined
        ? submittedAmountPaise
        : physicallyReceivedPaise;
    const {
      reconciledAmountPaise,
      discrepancyPaise,
      discrepancyType,
    } = calculateCodDiscrepancyPaise({
      submittedAmountPaise,
      physicallyReceivedPaise: receivedAmountPaise,
    });
    const balanceUpdate = await Rider.updateOne(
      {
        _id: remittance.riderId,
        cashOutstandingPaise: { $gte: reconciledAmountPaise },
        cashCollectedPaise: { $gte: reconciledAmountPaise },
        cashRemittancePendingPaise: { $gte: submittedAmountPaise },
      },
      {
        $inc: {
          cashOutstandingPaise: -reconciledAmountPaise,
          cashCollectedPaise: -reconciledAmountPaise,
          cashRemittancePendingPaise: -submittedAmountPaise,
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
      amountPaise: reconciledAmountPaise,
      session,
      remittedAt: processedAt,
    });
    if (allocations.length && discrepancyPaise > 0) {
      const [firstAllocation] = allocations;
      if (mongoose.isValidObjectId(firstAllocation.orderId)) {
        await VendorCodLedger.updateOne(
          { orderId: firstAllocation.orderId },
          {
            $inc:
              discrepancyType === "short"
                ? { shortAmountPaise: discrepancyPaise }
                : { excessAmountPaise: discrepancyPaise },
          },
          { session },
        );
      }
    }
    await appendFinancialLedgerEntries(
      [
        {
          idempotencyKey: `rider-cash-deposit:${remittance._id}`,
          entryType: "rider_cash_deposit",
          direction: "credit",
          amountPaise: reconciledAmountPaise,
          riderId: remittance.riderId,
          cashRemittanceId: remittance._id,
          providerReference: providerPaymentId || "",
          description:
            settlementMethod === "razorpay"
              ? "Provider-verified rider COD online settlement"
              : "Admin-verified rider COD cash deposit",
          metadata: {
            allocations,
            settlementMethod,
            submittedAmountPaise,
            physicallyReceivedPaise: receivedAmountPaise,
            discrepancyPaise,
            discrepancyType,
            ...(providerOrderId ? { providerOrderId } : {}),
          },
        },
      ],
      { session },
    );

    remittance.status = "confirmed";
    remittance.physicallyReceivedPaise = receivedAmountPaise;
    remittance.discrepancyPaise = discrepancyPaise;
    remittance.discrepancyType = discrepancyType;
    if (processedBy) remittance.processedBy = processedBy;
    remittance.processedAt = processedAt;
    remittance.allocations = allocations;
    await remittance.save({ session });
    return remittance;
  });

export const approveRiderCashDeposit = async ({
  remittanceId,
  processedBy,
  physicallyReceivedPaise,
}) =>
  completeRiderCashRemittance({
    remittanceId,
    processedBy,
    settlementMethod: "cash",
    physicallyReceivedPaise,
  });

export const captureRiderCashSettlementFromProvider = async (
  paymentEntity,
  provider,
) => {
  if (!paymentEntity?.order_id || !paymentEntity?.id) return false;
  const remittance = await RiderCashRemittance.findOne({
    providerOrderId: paymentEntity.order_id,
    settlementMethod: "razorpay",
  });
  if (!remittance) return false;
  if (
    remittance.status === "confirmed" &&
    remittance.providerPaymentId === paymentEntity.id
  ) {
    return true;
  }

  const payment = await (provider || getRazorpayClient()).payments.fetch(
    paymentEntity.id,
  );
  if (
    payment.status !== "captured" ||
    payment.order_id !== remittance.providerOrderId ||
    Number(payment.amount) !== remittance.amountPaise ||
    payment.currency !== "INR"
  ) {
    throw new ApiError(400, "Razorpay payment does not match the COD remittance");
  }
  await completeRiderCashRemittance({
    remittanceId: remittance._id,
    settlementMethod: "razorpay",
    providerOrderId: payment.order_id,
    providerPaymentId: payment.id,
  });
  return true;
};

export const failRiderCashSettlementFromProvider = async (paymentEntity) => {
  if (!paymentEntity?.order_id) return false;
  const updated = await RiderCashRemittance.updateOne(
    {
      providerOrderId: paymentEntity.order_id,
      settlementMethod: "razorpay",
      status: "pending",
      paymentStatus: "order_created",
    },
    {
      $set: {
        failureReason: "A payment attempt failed. Retry the settlement or contact support.",
      },
    },
  );
  if (updated.modifiedCount === 1) return true;
  const existing = await RiderCashRemittance.findOne({
    providerOrderId: paymentEntity.order_id,
    settlementMethod: "razorpay",
  }).lean();
  return Boolean(existing?.status === "confirmed");
};

export const rejectRiderCashDeposit = async ({
  remittanceId,
  processedBy,
  reason,
}) =>
  runInTransaction(async (session) => {
    const remittance = await RiderCashRemittance.findOneAndUpdate(
      {
        _id: remittanceId,
        status: "pending",
        $or: [
          { settlementMethod: "cash" },
          { settlementMethod: { $exists: false } },
        ],
      },
      {
        $set: {
          status: "rejected",
          processedBy,
          processedAt: new Date(),
          failureReason: reason,
        },
      },
      { returnDocument: "after", session },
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

export const recordRiderWalletTransaction = async ({
  riderId,
  orderId = null,
  earningId = null,
  payoutId = null,
  type,
  direction,
  amountPaise,
  paymentMethod = "",
  referenceId,
  idempotencyKey,
  description,
  createdBy = null,
  metadata = {},
}) => {
  const safePaise = Math.max(0, Math.round(Number(amountPaise || 0)));
  if (!safePaise) return null;
  try {
    return await RiderWalletTransaction.findOneAndUpdate(
      { idempotencyKey },
      {
        $setOnInsert: {
          riderId,
          orderId,
          earningId,
          payoutId,
          type,
          direction,
          amountPaise: safePaise,
          amount: fromPaise(safePaise),
          paymentMethod,
          referenceId,
          idempotencyKey,
          description,
          createdBy,
          metadata,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return RiderWalletTransaction.findOne({ idempotencyKey });
    }
    throw error;
  }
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

  // Never overwrite an earning that is already locked, paid, or reversed.
  const existing = await RiderEarning.findOne({
    orderId: order._id,
    riderId: order.rider,
    earningType: "delivery",
  });
  if (existing) {
    await recordRiderWalletTransaction({
      riderId: order.rider,
      orderId: order._id,
      earningId: existing._id,
      type: "delivery_earning",
      direction: "credit",
      amountPaise: existing.amountPaise || toPaise(existing.amount || 0),
      paymentMethod: order.payment?.method === "cash" ? "cash" : "online",
      referenceId: existing.referenceId || `EARN-${String(existing._id).slice(-8).toUpperCase()}`,
      idempotencyKey: `delivery_earning:${order._id}:${order.rider}`,
      description: `Delivery earning for order #${order.orderNumber || String(order._id).slice(-6)}`,
    });
    return existing;
  }

  const snapshot = order.financialSnapshot || {};
  const config =
    snapshot.riderBaseDeliveryPaise === undefined
      ? await getFinancialSettingsAt(order.createdAt || new Date())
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
    distanceMilliKm:
      snapshot.deliveryDistanceMeters ?? snapshot.distanceMilliKm ?? 0,
    distanceDefinition: "vendor_to_customer",
  };
  const amountPaise =
    Number.isSafeInteger(snapshot.riderDeliveryFeePaise) &&
    snapshot.riderDeliveryFeePaise >= 0
      ? snapshot.riderDeliveryFeePaise
      : calculateRiderEarningPaise(rates);
  const paymentMethod = order.payment?.method === "cash" ? "cash" : "online";
  const referenceId = `EARN-${order.orderNumber || String(order._id).slice(-8).toUpperCase()}`;

  let earning;
  try {
    earning = await RiderEarning.findOneAndUpdate(
      { orderId: order._id, riderId: order.rider, earningType: "delivery" },
      {
        $setOnInsert: {
          amount: fromPaise(amountPaise),
          amountPaise,
          paymentMethod,
          ratesSnapshot: rates,
          earningType: "delivery",
          status: "eligible",
          referenceId,
          description: `Delivery earning for order #${order.orderNumber || String(order._id).slice(-6)}`,
          earnedAt: order.timeline?.deliveredAt || new Date(),
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
    earning = await RiderEarning.findOne({
      orderId: order._id,
      riderId: order.rider,
      earningType: "delivery",
    });
  }

  if (earning) {
    await recordRiderWalletTransaction({
      riderId: order.rider,
      orderId: order._id,
      earningId: earning._id,
      type: "delivery_earning",
      direction: "credit",
      amountPaise: earning.amountPaise || amountPaise,
      paymentMethod,
      referenceId: earning.referenceId || referenceId,
      idempotencyKey: `delivery_earning:${order._id}:${order.rider}`,
      description: earning.description || `Delivery earning for order #${order.orderNumber || String(order._id).slice(-6)}`,
      metadata: { ratesSnapshot: rates },
    });
  }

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
  // Query delivered orders that do not yet have a RiderEarning entry.
  const missingOrders = await Order.aggregate([
    {
      $match: {
        status: "delivered",
        rider: { $ne: null },
      },
    },
    { $sort: { "timeline.deliveredAt": -1 } },
    { $limit: 200 },
    {
      $lookup: {
        from: "riderearnings",
        let: { orderId: "$_id", riderId: "$rider" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$orderId", "$$orderId"] },
                  { $eq: ["$riderId", "$$riderId"] },
                  { $eq: ["$earningType", "delivery"] },
                ],
              },
            },
          },
          { $limit: 1 },
        ],
        as: "existingEarning",
      },
    },
    { $match: { existingEarning: { $size: 0 } } },
    { $limit: 100 },
  ]);

  for (const order of missingOrders) {
    await recordRiderDeliveryEarning(order._id);
    if (order.payment?.method === "cash" && order.otpVerified === true) {
      await markCashCollectedForOrder(order._id, order.rider);
    }
  }
  return missingOrders.length;
};
