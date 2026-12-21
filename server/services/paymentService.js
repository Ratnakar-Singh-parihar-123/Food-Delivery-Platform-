import Order from "../models/order.js";
import mongoose from "mongoose";
import ParentOrder from "../models/ParentOrder.js";
import Payment from "../models/payment.js";
import FinancialLedger from "../models/FinancialLedger.js";
import VendorSettlement from "../models/VendorSettlement.js";
import VendorCodLedger from "../models/VendorCodLedger.js";
import Vendor from "../models/vendor.js";
import Refund from "../models/Refund.js";
import Transaction from "../models/Transaction.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Razorpay from "razorpay";
import crypto from "crypto";
import { getIO } from "../socket/socket.js";
import {
  allocateProportionalPaise,
  calculateProportionalPaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";
import { appendFinancialLedgerEntries } from "./financialLedgerService.js";
import { confirmVendorTransferFromProvider } from "./vendorSettlementService.js";
import { getEffectiveSettlementPreference } from "./vendorOperationsService.js";

export { fromPaise, toPaise };
export { confirmVendorTransferFromProvider };

const getRazorpayClient = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("Razorpay credentials are not configured");
  }

  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

export const getRazorpayGatewayStatus = () => ({
  configured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
  webhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
});

export const createRazorpayOrder = async (orderId) => {
  const parentOrder = await ParentOrder.findById(orderId);
  const order = parentOrder ? null : await Order.findById(orderId);
  const checkout = parentOrder || order;
  if (!checkout) throw new Error("Order not found");

  const amountInPaise = toPaise(checkout?.pricing?.grandTotal ?? 0);

  if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
    throw new Error("Order total is invalid for Razorpay checkout");
  }
  if (checkout.payment?.method === "cash") {
    throw new Error("Cash orders cannot create a Razorpay payment order");
  }

  const razorpay = getRazorpayClient();
  const Model = parentOrder ? ParentOrder : Order;
  if (checkout.razorpayOrderId) {
    const existing = await razorpay.orders.fetch(checkout.razorpayOrderId);
    if (
      Number(existing.amount) !== amountInPaise ||
      existing.currency !== "INR"
    ) {
      throw new Error("Existing Razorpay order does not match the checkout total");
    }
    return existing;
  }
  if (checkout.payment?.status !== "pending") {
    throw new Error("Checkout is no longer awaiting payment");
  }
  const creationStartedAt = new Date();
  const lock = await Model.findOneAndUpdate(
    {
      _id: checkout._id,
      razorpayOrderId: { $in: ["", null] },
      paymentOrderCreationAt: null,
      "payment.status": "pending",
      status: { $nin: ["cancelled", "rejected", "delivered"] },
    },
    { $set: { paymentOrderCreationAt: creationStartedAt } },
    { returnDocument: "after" },
  );
  if (!lock) {
    const latest = await Model.findById(checkout._id);
    if (latest?.razorpayOrderId) {
      const existing = await razorpay.orders.fetch(latest.razorpayOrderId);
      if (
        Number(existing.amount) !== amountInPaise ||
        existing.currency !== "INR"
      ) {
        throw new Error("Existing Razorpay order does not match the checkout total");
      }
      return existing;
    }
    throw new Error(
      "Payment order creation is already in progress; do not retry until it is reconciled",
    );
  }

  const rzpOrder = await razorpay.orders.create({
    amount: amountInPaise,
    currency: "INR",
    receipt: `order_${orderId}`,
    notes: parentOrder
      ? {
          parentOrderId: String(parentOrder._id),
          customerId: String(parentOrder.customer),
          subOrderIds: parentOrder.subOrders.map(String).join(","),
        }
      : {
          orderId: String(order._id),
          customerId: String(order.customer),
          vendorId: String(order.vendor),
        },
  });

  const saved = await Model.updateOne(
    {
      _id: checkout._id,
      paymentOrderCreationAt: creationStartedAt,
      razorpayOrderId: { $in: ["", null] },
    },
    {
      $set: { razorpayOrderId: rzpOrder.id },
      $unset: { paymentOrderCreationAt: "" },
    },
  );
  if (saved.modifiedCount !== 1) {
    throw new Error(
      "Razorpay order was created but could not be linked to the checkout; reconcile before retrying",
    );
  }

  return rzpOrder;
};

export const verifyPaymentSignature = (
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
) => {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }

  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("hex");

  if (expectedSignature.length !== razorpaySignature.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(expectedSignature),
    Buffer.from(razorpaySignature),
  );
};

export const capturePayment = async (razorpayPaymentId, razorpayOrderId) => {
  const razorpay = getRazorpayClient();
  const existingPayment = await Payment.findOne({ razorpayPaymentId });
  if (
    existingPayment &&
    existingPayment.razorpayOrderId !== razorpayOrderId
  ) {
    throw new Error("Payment ID is already associated with another order");
  }

  const paymentData = await razorpay.payments.fetch(razorpayPaymentId);
  if (paymentData.status !== "captured") {
    throw new Error("Payment is not captured yet");
  }
  const parentOrder = await ParentOrder.findOne({ razorpayOrderId });
  const legacyOrder = parentOrder
    ? null
    : await Order.findOne({ razorpayOrderId });
  const order = parentOrder
    ? await Order.findOne({ _id: { $in: parentOrder.subOrders } }).sort({ _id: 1 })
    : legacyOrder;
  if (!order) throw new Error("Order not found for Razorpay payment");

  const paymentAmountPaise = Number(paymentData.amount || 0);
  const gatewayFeePaise =
    Number.isSafeInteger(paymentData.fee) && paymentData.fee >= 0
      ? paymentData.fee
      : null;
  const gatewayTaxPaise =
    Number.isSafeInteger(paymentData.tax) && paymentData.tax >= 0
      ? paymentData.tax
      : null;
  const expectedAmountPaise = toPaise(
    (parentOrder || legacyOrder).pricing.grandTotal,
  );
  if (
    !Number.isSafeInteger(paymentAmountPaise) ||
    paymentAmountPaise !== expectedAmountPaise ||
    (paymentData.currency && paymentData.currency !== "INR")
  ) {
    throw new Error("Captured provider amount does not match the order total");
  }

  const subOrders = parentOrder
    ? await Order.find({ _id: { $in: parentOrder.subOrders } })
    : [legacyOrder];
  if (!subOrders.length) throw new Error("Parent order has no vendor sub-orders");
  const vendorAllocations = subOrders.map((subOrder) => ({
    subOrderId: subOrder._id,
    vendorId: subOrder.vendor,
    vendorType: subOrder.vendorType || "vendor",
    amountPaise: toPaise(subOrder.pricing.grandTotal),
    vendorPayablePaise:
      subOrder.financialAllocation?.vendorPayablePaise ??
      subOrder.financialSnapshot?.vendorPayablePaise ??
      toPaise(subOrder.commission?.vendorEarning || 0),
    commissionPaise:
      subOrder.financialAllocation?.commissionPaise ??
      subOrder.financialSnapshot?.commissionPaise ??
      toPaise(subOrder.commission?.amount || 0),
  }));
  let newPayment = existingPayment;
  if (!newPayment) {
    try {
      newPayment = await Payment.create({
      orderId: order._id,
      parentOrderId: parentOrder?._id || null,
      customerId: order.customer,
      vendorId: order.vendor,
      vendorAllocations,
      razorpayOrderId,
      razorpayPaymentId,
      amount: fromPaise(paymentAmountPaise),
      amountPaise: paymentAmountPaise,
      currency: paymentData.currency || "INR",
      paymentMethod: paymentData.method || "card",
      status: "captured",
      capturedAt: new Date(),
      gatewayFeePaise,
      gatewayTaxPaise,
      });
    } catch (error) {
      if (error?.code === 11000) {
        newPayment = await Payment.findOne({ razorpayPaymentId });
        if (!newPayment) throw error;
      } else {
        throw error;
      }
    }
  }

  const feeUpdates = {};
  if (newPayment.gatewayFeePaise == null && gatewayFeePaise !== null) {
    feeUpdates.gatewayFeePaise = gatewayFeePaise;
  }
  if (newPayment.gatewayTaxPaise == null && gatewayTaxPaise !== null) {
    feeUpdates.gatewayTaxPaise = gatewayTaxPaise;
  }
  if (Object.keys(feeUpdates).length) {
    await Payment.updateOne({ _id: newPayment._id }, { $set: feeUpdates });
    newPayment = await Payment.findById(newPayment._id);
  }

  const paidAt = new Date();
  const orderPaymentStatus =
    newPayment.status === "refunded"
      ? "refunded"
      : newPayment.status === "partially_refunded"
        ? "partially_refunded"
        : "paid";
  await Order.updateMany(
    { _id: { $in: subOrders.map((subOrder) => subOrder._id) } },
    {
      $set: {
        "payment.method": paymentData.method || "card",
        "payment.status": orderPaymentStatus,
        "payment.transactionId": razorpayPaymentId,
        "payment.paymentGateway": "razorpay",
        "payment.paidAt": paidAt,
        razorpayPaymentId,
      },
    },
  );
  if (parentOrder) {
    parentOrder.payment = {
      ...parentOrder.payment.toObject(),
      method: paymentData.method || parentOrder.payment.method || "card",
      status: orderPaymentStatus,
      transactionId: razorpayPaymentId,
      paymentGateway: "razorpay",
      paidAt,
    };
    parentOrder.razorpayPaymentId = razorpayPaymentId;
    await parentOrder.save();
  }

  for (const subOrder of subOrders) {
    await createFinancialRecords(subOrder, newPayment, parentOrder?._id || null);
    if (["cancelled", "rejected"].includes(subOrder.status)) {
      const idempotencyKey = `order-cancellation:${String(subOrder._id)}`;
      let refund = await Refund.findOne({ idempotencyKey });
      if (!refund) {
        refund = await createRefundRequest({
          orderId: subOrder._id,
          paymentId: newPayment._id,
          amount: fromPaise(
            subOrder.financialAllocation?.refundablePaise ??
              toPaise(subOrder.pricing.grandTotal),
          ),
          reason: subOrder.cancellation?.reason || "Order was cancelled",
          initiatedBy: "system",
          idempotencyKey,
        });
      }
      if (refund.status === "requested") {
        await processRefundRequest({ refundId: refund._id });
      }
    }
  }

  const io = getIO({ optional: true });
  if (io) {
    const parentId = parentOrder ? parentOrder._id : order._id;
    io.to(`customer:${order.customer}`).emit("order:updated", {
      orderId: parentId,
      order: parentOrder || order,
      subOrders,
      paymentStatus: orderPaymentStatus,
    });
    for (const subOrder of subOrders) {
      io.to(`vendor:${subOrder.vendor}`).emit("order:payment_updated", {
        orderId: subOrder._id,
        paymentStatus: orderPaymentStatus,
      });
    }
    io.to("role:admin").emit("order:updated", {
      orderId: parentId,
      paymentStatus: orderPaymentStatus,
    });
  }

  return newPayment;
};

export async function createFinancialRecords(order, payment, parentOrderId = null) {
  const customerPaid = Number(order?.pricing?.grandTotal ?? payment.amount ?? 0);
  const vendorDoc = await Vendor.findById(order.vendor).lean();
  const settlementPreference =
    await getEffectiveSettlementPreference(vendorDoc);
  const commissionPercent = Number(vendorDoc?.commissionPercentage ?? 15);

  const commissionAmount =
    order?.financialAllocation?.commissionPaise !== undefined
      ? fromPaise(order.financialAllocation.commissionPaise)
      : order?.financialSnapshot?.commissionPaise !== undefined
      ? fromPaise(order.financialSnapshot.commissionPaise)
      : Number(
          order?.commission?.amount ??
            ((customerPaid * commissionPercent) / 100).toFixed(2),
        );
  const vendorEarning =
    order?.financialAllocation?.vendorPayablePaise !== undefined
      ? fromPaise(order.financialAllocation.vendorPayablePaise)
      : order?.financialSnapshot?.vendorPayablePaise !== undefined
      ? fromPaise(order.financialSnapshot.vendorPayablePaise)
      : Number(
          order?.commission?.vendorEarning ??
            Math.max(customerPaid - commissionAmount, 0),
        );
  const platformFee =
    order?.financialSnapshot?.platformFeePaise !== undefined
      ? fromPaise(order.financialSnapshot.platformFeePaise)
      : Number(order?.pricing?.platformFee ?? 0);
  const riderEarning = 0;
  const platformShare = Number((commissionAmount + platformFee).toFixed(2));
  const financialSnapshot =
    order?.financialAllocation?.toObject?.() ||
    order?.financialAllocation ||
    order?.financialSnapshot?.toObject?.() ||
    order?.financialSnapshot ||
    {};
  const commissionType = financialSnapshot.commissionType || "percentage";
  const commissionRateBps = Number(financialSnapshot.commissionBps || 0);
  const commissionFixedPaise = Number(
    financialSnapshot.commissionFixedPaise || 0,
  );
  const commissionBasePaise = Number(
    financialSnapshot.commissionBasePaise ??
      financialSnapshot.itemTotalPaise ??
      toPaise(order?.pricing?.itemTotal ?? customerPaid),
  );
  const grossAmount = fromPaise(commissionBasePaise);
  const taxAmount = Number(order?.pricing?.tax ?? 0);
  const platformFeeAmount =
    financialSnapshot.platformFeePaise !== undefined
      ? fromPaise(financialSnapshot.platformFeePaise)
      : Number(order?.pricing?.platformFee ?? 0);
  const additionalCharges = Number(
    (
      Number(order?.pricing?.packagingCharge ?? 0) +
      Number(order?.pricing?.deliveryCharge ?? 0) +
      Number(order?.pricing?.platformFee ?? 0)
    ).toFixed(2),
  );
  const immutableSnapshot = {
    ...financialSnapshot,
    grossAmountPaise: toPaise(customerPaid),
    commissionBasePaise,
    commissionType,
    commissionBps: commissionRateBps,
    commissionFixedPaise,
    commissionPaise: toPaise(commissionAmount),
    taxPaise: toPaise(taxAmount),
    additionalChargesPaise: toPaise(additionalCharges),
    vendorPayablePaise: toPaise(vendorEarning),
    capturedAt: financialSnapshot.capturedAt || new Date(),
  };

  let ledger;
  try {
    ledger = await FinancialLedger.findOneAndUpdate(
      { orderId: order._id, paymentId: payment._id },
      {
        $setOnInsert: {
          orderId: order._id,
          parentOrderId,
          paymentId: payment._id,
          settlementFrequency: settlementPreference.frequency,
          preferenceEffectiveAt: settlementPreference.effectiveAt || new Date(),
          customerId: order.customer,
          vendorId: order.vendor,
          vendorType: order.vendorType || "vendor",
          riderId: order.rider || null,
          customerPaid,
          grossAmount,
          vendorAmount: vendorEarning,
          commissionAmount,
          commissionType,
          commissionRateBps,
          commissionFixedAmount: fromPaise(commissionFixedPaise),
          platformFeeAmount,
          taxAmount,
          additionalCharges,
          platformCommission: platformShare,
          riderEarning,
          discount: Number(order?.pricing?.discount ?? 0),
          refund: 0,
          adjustment: 0,
          paymentStatus: "paid",
          refundStatus: "none",
          settlementStatus:
            order.status === "delivered" ? "eligible" : "pending",
          financialSnapshot: immutableSnapshot,
          status: "active",
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
    ledger = await FinancialLedger.findOne({
      orderId: order._id,
      paymentId: payment._id,
    });
    if (!ledger) throw error;
  }

  const allocations = payment.vendorAllocations || [];
  const allocationIndex = allocations.findIndex(
    (allocation) => String(allocation.subOrderId) === String(order._id),
  );
  const paymentBases = allocations.map((allocation) =>
    Number(allocation.amountPaise || 0),
  );
  const allocationIndexForOrder =
    allocationIndex >= 0 ? allocationIndex : allocations.length === 1 ? 0 : -1;
  const allocateProviderAmount = (amountPaise) =>
    Number.isSafeInteger(amountPaise) &&
    allocationIndexForOrder >= 0 &&
    paymentBases.length > 0
      ? allocateProportionalPaise(amountPaise, paymentBases)[
          allocationIndexForOrder
        ]
      : null;
  const feeSharePaise = allocateProviderAmount(payment.gatewayFeePaise);
  const providerFeeTaxPaise = Number.isSafeInteger(payment.gatewayTaxPaise)
    ? payment.gatewayTaxPaise
    : 0;
  const feeExclusiveSharePaise = allocateProviderAmount(
    Math.max(payment.gatewayFeePaise - providerFeeTaxPaise, 0),
  );
  const feeTaxSharePaise = allocateProviderAmount(providerFeeTaxPaise);

  await VendorSettlement.findOneAndUpdate(
    { orderId: order._id },
    {
      $setOnInsert: {
        vendorId: order.vendor,
        orderId: order._id,
        vendorType: order.vendorType || "vendor",
        paymentId: payment._id,
        grossAmount:
          order?.financialAllocation?.itemTotalPaise !== undefined
            ? fromPaise(order.financialAllocation.itemTotalPaise)
            : order?.financialSnapshot?.commissionBasePaise !== undefined
            ? fromPaise(order.financialSnapshot.commissionBasePaise)
            : Number(order?.pricing?.itemTotal ?? customerPaid),
        commission: commissionAmount,
        commissionPaise: toPaise(commissionAmount),
        commissionType,
        commissionRateBps,
        commissionFixedAmount: fromPaise(commissionFixedPaise),
        grossAmountPaise: commissionBasePaise,
        taxAmount,
        taxPaise: toPaise(taxAmount),
        additionalCharges,
        financialSnapshot: immutableSnapshot,
        refundAmount: 0,
        netPayable: vendorEarning,
        basePayablePaise: toPaise(vendorEarning),
        netPayablePaise: toPaise(vendorEarning),
        gatewayFeePaise: feeSharePaise,
        gatewayTaxPaise: feeTaxSharePaise,
        processedAt: null,
        failureReason: null,
        status: !settlementPreference.effectiveModeEnabled
          ? "held"
          : order.status === "delivered"
            ? "eligible"
            : "pending",
        holdCode: settlementPreference.effectiveModeEnabled
          ? ""
          : "settlement_mode_disabled",
        eligibleAt:
          settlementPreference.effectiveModeEnabled && order.status === "delivered"
            ? new Date()
            : null,
      },
    },
    { upsert: true, returnDocument: "after" },
  );

  const entries = [
    {
      entryType: "customer_payment",
      direction: "credit",
      amountPaise:
        allocationIndexForOrder >= 0
          ? paymentBases[allocationIndexForOrder]
          : toPaise(customerPaid),
      description: "Customer payment captured by Razorpay",
    },
    {
      entryType: "item_subtotal",
      direction: "credit",
      amountPaise: commissionBasePaise,
      description: "Order item subtotal",
    },
    {
      entryType: "delivery_fee",
      direction: "credit",
      amountPaise: Number(
        order?.financialAllocation?.deliveryChargePaise ??
          toPaise(order?.pricing?.deliveryCharge ?? 0),
      ),
      description: "Order delivery fee",
    },
    {
      entryType: "tax",
      direction: "credit",
      amountPaise: toPaise(taxAmount),
      description: "Order tax",
    },
    {
      entryType: "discount",
      direction: "debit",
      amountPaise: Number(
        order?.financialAllocation?.discountPaise ??
          toPaise(order?.pricing?.discount ?? 0),
      ),
      description: "Order discount",
    },
    {
      entryType: "platform_fee",
      direction: "credit",
      amountPaise: toPaise(platformFeeAmount),
      description: "Platform fee",
    },
    {
      entryType: "platform_commission",
      direction: "credit",
      amountPaise: toPaise(commissionAmount),
      description: "Platform commission",
    },
    {
      entryType: "vendor_payable",
      direction: "credit",
      amountPaise: toPaise(vendorEarning),
      description: "Vendor payable before settlement",
    },
    ...(feeExclusiveSharePaise === null
      ? []
      : [
          {
            entryType: "gateway_fee",
            direction: "debit",
            amountPaise: feeExclusiveSharePaise,
            description: "Razorpay gateway fee absorbed by platform",
          },
        ]),
    ...(feeTaxSharePaise === null
      ? []
      : [
          {
            entryType: "gateway_fee_tax",
            direction: "debit",
            amountPaise: feeTaxSharePaise,
            description: "Tax on Razorpay gateway fee absorbed by platform",
          },
        ]),
  ].filter((entry) => entry.amountPaise > 0);
  await appendFinancialLedgerEntries(
    entries.map((entry) => ({
      ...entry,
      idempotencyKey: `payment:${payment._id}:order:${order._id}:${entry.entryType}`,
      orderId: order._id,
      parentOrderId,
      paymentId: payment._id,
      vendorId: order.vendor,
      vendorType: order.vendorType || "vendor",
    })),
  );

  return ledger;
}

export const releaseSettlementForDeliveredOrder = async (orderId) => {
  const order = await Order.findById(orderId).select("status");
  if (order?.status !== "delivered") return null;
  const settlement = await VendorSettlement.findOneAndUpdate(
    { orderId, status: "pending" },
    { $set: { status: "eligible", eligibleAt: new Date(), updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (settlement) {
    await FinancialLedger.updateOne(
      { orderId },
      { $set: { settlementStatus: "eligible", updatedAt: new Date() } },
    );
    if (mongoose.isValidObjectId(orderId)) {
      await VendorCodLedger.updateOne(
        { orderId },
        { $set: { settlementStatus: "pending" } },
      );
    }
  }
  return settlement;
};

export const calculateSettlementBreakdown = ({
  grossAmount = 0,
  commissionAmount = 0,
  refundAmount = 0,
  adjustmentAmount = 0,
  platformFee = 0,
} = {}) => {
  const gross = Number(grossAmount || 0);
  const commission = Number(commissionAmount || 0);
  const refund = Number(refundAmount || 0);
  const adjustment = Number(adjustmentAmount || 0);
  const fee = Number(platformFee || 0);
  const effectiveGross = Math.max(gross - refund, 0);
  const payable = Math.max(effectiveGross - commission - fee + adjustment, 0);

  return {
    grossAmount: gross,
    commissionAmount: commission,
    refundAmount: refund,
    platformFee: fee,
    adjustmentAmount: adjustment,
    netPayable: payable,
  };
};

export const applyRefundToSettlement = async ({
  orderId,
  refundId,
  refundAmount = 0,
  vendorDeductionAmount = 0,
}) => {
  if (!orderId || !refundId || Number(refundAmount || 0) <= 0) {
    return null;
  }

  const updatedAt = new Date();
  const refundAmountPaise = toPaise(refundAmount);
  const vendorDeductionPaise = toPaise(vendorDeductionAmount);
  return VendorSettlement.findOneAndUpdate(
    { orderId, refundIds: { $ne: refundId } },
    [
      {
        $set: {
          refundIds: {
            $setUnion: [{ $ifNull: ["$refundIds", []] }, [refundId]],
          },
          refundAmount: {
            $add: [{ $ifNull: ["$refundAmount", 0] }, Number(refundAmount)],
          },
          vendorRefundAmount: {
            $add: [
              { $ifNull: ["$vendorRefundAmount", 0] },
              Number(vendorDeductionAmount),
            ],
          },
          refundAmountPaise: {
            $add: [
              { $ifNull: ["$refundAmountPaise", 0] },
              refundAmountPaise,
            ],
          },
          vendorRefundAmountPaise: {
            $add: [
              { $ifNull: ["$vendorRefundAmountPaise", 0] },
              vendorDeductionPaise,
            ],
          },
        },
      },
      {
        $set: {
          netPayable: {
            $max: [
              {
                $subtract: [
                  {
                    $max: [
                      { $subtract: ["$grossAmount", "$commission"] },
                      0,
                    ],
                  },
                  "$vendorRefundAmount",
                ],
              },
              0,
            ],
          },
          basePayablePaise: {
            $ifNull: [
              "$basePayablePaise",
              {
                $max: [
                  {
                    $subtract: [
                      { $round: [{ $multiply: ["$grossAmount", 100] }, 0] },
                      { $round: [{ $multiply: ["$commission", 100] }, 0] },
                    ],
                  },
                  0,
                ],
              },
            ],
          },
          netPayablePaise: {
            $max: [
              {
                $subtract: [
                  {
                    $ifNull: [
                      "$basePayablePaise",
                      {
                        $max: [
                          {
                            $subtract: [
                              { $round: [{ $multiply: ["$grossAmount", 100] }, 0] },
                              { $round: [{ $multiply: ["$commission", 100] }, 0] },
                            ],
                          },
                          0,
                        ],
                      },
                    ],
                  },
                  { $ifNull: ["$vendorRefundAmountPaise", 0] },
                ],
              },
              0,
            ],
          },
        },
      },
      {
        $set: {
          status: {
            $cond: [
              {
                $in: [
                  "$status",
                  ["paid", "processing", "reversed", "partially_reversed"],
                ],
              },
              "$status",
              "held",
            ],
          },
          holdCode: {
            $cond: [
              { $in: ["$status", ["paid", "processing"]] },
              "refund_after_transfer",
              {
                $cond: [
                  { $in: ["$status", ["eligible", "pending"]] },
                  "refund_adjusted_before_transfer",
                  "$holdCode",
                ],
              },
            ],
          },
          failureReason: {
            $cond: [
              { $in: ["$status", ["paid", "processing"]] },
              "Refund affected a settlement with an in-flight or completed transfer; reconcile the vendor balance before any new transfer.",
              {
                $cond: [
                  { $in: ["$status", ["eligible", "pending"]] },
                  "Refund updated the payable; confirm the adjusted amount before transfer.",
                  "$failureReason",
                ],
              },
            ],
          },
          updatedAt,
        },
      },
    ],
    { returnDocument: "after" },
  );
};

export const ensureSettlementEntry = async ({ orderId, paymentId, vendorId, amount = 0, commissionAmount = 0, refundAmount = 0, adjustmentAmount = 0, platformFee = 0, status = "eligible" }) => {
  const settlement = await VendorSettlement.findOne({ orderId });
  if (settlement) {
    settlement.grossAmount = Number(amount || settlement.grossAmount || 0);
    settlement.commission = Number(commissionAmount || settlement.commission || 0);
    settlement.refundAmount = Number(refundAmount || settlement.refundAmount || 0);
    settlement.netPayable = Number(
      calculateSettlementBreakdown({
        grossAmount: settlement.grossAmount,
        commissionAmount: settlement.commission,
        refundAmount: settlement.refundAmount,
        adjustmentAmount,
        platformFee,
      }).netPayable,
    );
    settlement.status = status;
    settlement.updatedAt = new Date();
    await settlement.save();
    return settlement;
  }

  const created = await VendorSettlement.create({
    vendorId,
    orderId,
    paymentId,
    grossAmount: Number(amount || 0),
    commission: Number(commissionAmount || 0),
    refundAmount: Number(refundAmount || 0),
    netPayable: Number(
      calculateSettlementBreakdown({
        grossAmount: Number(amount || 0),
        commissionAmount: Number(commissionAmount || 0),
        refundAmount: Number(refundAmount || 0),
        adjustmentAmount,
        platformFee,
      }).netPayable,
    ),
    status,
  });
  if (mongoose.isValidObjectId(orderId)) {
    await VendorCodLedger.updateOne(
      { orderId },
      {
        $set: {
          settlementStatus:
            status === "eligible" ? "pending" : "not_settled",
          vendorPayablePaise:
            Number(created.netPayablePaise ?? created.netPayable * 100),
        },
      },
    );
  }

  return created;
};

export const createRefundRequest = async ({
  orderId,
  paymentId,
  amount,
  reason,
  initiatedBy = "customer",
  idempotencyKey,
}) => {
  if (!orderId || !paymentId) {
    throw new Error("Order ID and Payment ID are required");
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw new Error("Payment record not found");
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new Error("Order not found");
  }
  const paymentMatchesOrder =
    String(payment.orderId) === String(order._id) ||
    (order.parentOrderId &&
      String(payment.parentOrderId) === String(order.parentOrderId));
  if (!paymentMatchesOrder) {
    throw new Error("Payment does not belong to this order");
  }
  if (idempotencyKey) {
    const existing = await Refund.findOne({ idempotencyKey });
    if (existing) {
      if (
        String(existing.orderId) !== String(orderId) ||
        String(existing.paymentId) !== String(paymentId) ||
        (amount !== undefined &&
          amount !== null &&
          toPaise(Number(existing.amount)) !== toPaise(Number(amount)))
      ) {
        throw new Error("Refund idempotency key was already used for a different request");
      }
      return existing;
    }
  }
  if (!["captured", "partially_refunded"].includes(payment.status)) {
    throw new Error("Only captured payments can be refunded");
  }

  const refundBasisPaise =
    order.financialAllocation?.refundablePaise ??
    toPaise(Number(order.pricing?.grandTotal || payment.amount || 0));
  const refundTotals = await Refund.aggregate([
    {
      $match: {
        paymentId,
        orderId: order._id,
        status: { $in: ["completed", "requested", "processing"] },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: "$amount" },
        completed: {
          $sum: {
            $cond: [{ $eq: ["$status", "completed"] }, "$amount", 0],
          },
        },
      },
    },
  ]);
  const allocatedRefundsPaise = toPaise(Number(refundTotals[0]?.total || 0));
  const requestedRefundAmount =
    amount === undefined || amount === null
      ? fromPaise(Math.max(refundBasisPaise - allocatedRefundsPaise, 0))
      : Number(amount);
  if (!Number.isFinite(requestedRefundAmount) || requestedRefundAmount <= 0) {
    throw new Error("Refund amount must be greater than zero");
  }
  const refundAmountPaise = toPaise(requestedRefundAmount);
  const refundAmount = fromPaise(refundAmountPaise);
  if (refundAmountPaise + allocatedRefundsPaise > refundBasisPaise) {
    throw new Error("Refund exceeds the refundable amount for this vendor order");
  }

  const refundDoc = await Refund.findOne({
    orderId,
    paymentId,
    status: { $in: ["requested", "processing"] },
  });

  if (refundDoc) {
    throw new Error("A refund request is already in progress for this payment");
  }

  const priorImpact = await Refund.aggregate([
    { $match: { paymentId, orderId: order._id, status: "completed" } },
    {
      $group: {
        _id: null,
        vendorDeductionPaise: { $sum: "$vendorDeductionPaise" },
        platformReversalPaise: { $sum: "$platformReversalPaise" },
      },
    },
  ]);
  const orderVendorPayablePaise =
    order.financialAllocation?.vendorPayablePaise ??
    order?.financialSnapshot?.vendorPayablePaise ??
    toPaise(Number(order?.commission?.vendorEarning || 0));
  const orderPlatformSharePaise =
    order.financialAllocation?.commissionPaise !== undefined
      ? Number(order.financialAllocation.commissionPaise) +
        Number(order.financialAllocation.platformFeePaise || 0)
      : order?.financialSnapshot?.commissionPaise !== undefined
        ? Number(order.financialSnapshot.commissionPaise) +
          Number(order.financialSnapshot.platformFeePaise || 0)
      : toPaise(Number(order?.commission?.amount || 0) + Number(order?.pricing?.platformFee || 0));
  const priorVendorDeduction = Number(
    priorImpact[0]?.vendorDeductionPaise || 0,
  );
  const priorPlatformReversal = Number(
    priorImpact[0]?.platformReversalPaise || 0,
  );
  const completedRefundedPaise = toPaise(
    Number(refundTotals[0]?.completed || 0),
  );
  const isFinalRefund =
    refundAmountPaise + completedRefundedPaise >= refundBasisPaise;
  try {
    return await Refund.create({
      orderId,
      parentOrderId: order.parentOrderId || null,
      paymentId,
      amount: refundAmount,
      reason: reason || "Customer requested refund",
      status: "requested",
      initiatedBy,
      idempotencyKey,
      activePaymentKey: `${String(paymentId)}:${String(order._id)}`,
      vendorDeductionPaise: calculateProportionalPaise({
        refundPaise: refundAmountPaise,
        paymentPaise: refundBasisPaise,
        basePaise: orderVendorPayablePaise,
        priorPaise: priorVendorDeduction,
        isFinalRefund,
      }),
      platformReversalPaise: calculateProportionalPaise({
        refundPaise: refundAmountPaise,
        paymentPaise: refundBasisPaise,
        basePaise: orderPlatformSharePaise,
        priorPaise: priorPlatformReversal,
        isFinalRefund,
      }),
    });
  } catch (error) {
    if (error?.code === 11000) {
      if (idempotencyKey) {
        const duplicate = await Refund.findOne({ idempotencyKey });
        if (
          duplicate &&
          String(duplicate.orderId) === String(orderId) &&
          String(duplicate.paymentId) === String(paymentId) &&
          toPaise(duplicate.amount) === refundAmountPaise
        ) {
          return duplicate;
        }
        throw error;
      }
      throw new Error("A refund request is already in progress for this payment");
    }
    throw error;
  }
};

export const processRefundRequest = async ({ refundId, processedBy = null }) => {
  let refund = await Refund.findById(refundId);
  if (!refund) {
    throw new Error("Refund record not found");
  }

  if (["completed", "failed"].includes(refund.status)) {
    return refund;
  }

  if (refund.status === "processing") {
    return refund;
  }

  const payment = await Payment.findById(refund.paymentId);
  if (!payment) {
    throw new Error("Payment record not found for refund");
  }

  const gateway = getRazorpayGatewayStatus();
  if (!gateway.configured) {
    refund.failureReason =
      "Razorpay credentials are not configured; refund remains queued for provider processing";
    await refund.save();
    return refund;
  }

  refund = await Refund.findOneAndUpdate(
    { _id: refundId, status: "requested" },
    { $set: { status: "processing", failureReason: "" } },
    { returnDocument: "after" },
  );
  if (!refund) {
    return Refund.findById(refundId);
  }

  try {
    const razorpay = getRazorpayClient();
    const gatewayRefund = await razorpay.payments.refund(payment.razorpayPaymentId, {
      amount: toPaise(refund.amount),
    });

    refund.razorpayRefundId = gatewayRefund.id;
    refund.failureReason = "";
    await refund.save();

    if (processedBy) {
      payment.lastProcessedBy = processedBy;
      await payment.save();
    }

    if (gatewayRefund.status === "processed") {
      return confirmRefundFromProvider(gatewayRefund);
    }
    if (gatewayRefund.status === "failed") {
      return failRefundFromProvider(gatewayRefund);
    }

    return refund;
  } catch (error) {
    // The provider may have accepted the request even if the response was lost.
    // Keep it non-retryable until the provider webhook or reconciliation confirms its state.
    refund.status = "processing";
    refund.failureReason = error?.message || "Refund processing failed";
    await refund.save();
    return refund;
  }
};

export const confirmRefundFromProvider = async (providerRefund) => {
  if (!providerRefund?.id || providerRefund.status !== "processed") {
    return null;
  }

  const refund = await Refund.findOne({ razorpayRefundId: providerRefund.id });
  if (!refund) {
    return null;
  }

  if (refund.status !== "completed") {
    refund.status = "completed";
    refund.processedAt = new Date();
    refund.failureReason = "";
    refund.activePaymentKey = undefined;
    await refund.save();
  }

  const payment = await Payment.findById(refund.paymentId);
  if (payment) {
    await Payment.updateOne(
      {
        _id: payment._id,
        "refunds.razorpayRefundId": { $ne: providerRefund.id },
      },
      {
        $push: {
          refunds: {
            razorpayRefundId: providerRefund.id,
            amount: Number(refund.amount),
            status: "completed",
            processedAt: refund.processedAt,
          },
        },
      },
    );

    const refunded = await Refund.aggregate([
      { $match: { paymentId: payment._id, status: "completed" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);
    const orderRefunded = await Refund.aggregate([
      {
        $match: {
          paymentId: payment._id,
          orderId: refund.orderId,
          status: "completed",
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);
    const totalRefunded = Math.max(
      Number(refunded[0]?.total || 0),
      (payment.refunds || []).reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0,
      ),
    );
    const order = await Order.findById(refund.orderId);
    const orderRefundableAmount = order
      ? fromPaise(
          order.financialAllocation?.refundablePaise ??
            toPaise(order.pricing.grandTotal),
        )
      : Number(payment.amount || 0);
    const orderRefundedAmount = Number(orderRefunded[0]?.total || 0);
    const orderPaymentStatus =
      orderRefundedAmount >= orderRefundableAmount
        ? "refunded"
        : "partially_refunded";
    await Payment.updateOne(
      { _id: payment._id },
      {
        $set: {
          status:
            totalRefunded >= Number(payment.amount || 0)
              ? "refunded"
              : "partially_refunded",
        },
      },
    );
    if (order) {
      await Order.updateOne(
        { _id: order._id },
        { $set: { "payment.status": orderPaymentStatus } },
      );
    }
    if (payment.parentOrderId) {
      await ParentOrder.updateOne(
        { _id: payment.parentOrderId },
        {
          $set: {
            "payment.status":
              totalRefunded >= Number(payment.amount || 0)
                ? "refunded"
                : "partially_refunded",
          },
        },
      );
    }
  }

  const updatedPayment = await Payment.findById(refund.paymentId).select(
    "status",
  );
  await FinancialLedger.updateOne(
    {
      orderId: refund.orderId,
      paymentId: refund.paymentId,
      refundIds: { $ne: refund._id },
    },
    {
      $inc: {
        refund: Number(refund.amount),
        adjustment: Number(refund.amount),
        platformCommission: -fromPaise(refund.platformReversalPaise || 0),
      },
      $addToSet: { refundIds: refund._id },
      $set: {
        status: "adjusted",
        paymentStatus: updatedPayment?.status || "partially_refunded",
        refundStatus:
          updatedPayment?.status === "refunded"
            ? "refunded"
            : "partially_refunded",
        updatedAt: new Date(),
      },
    },
  );

  await applyRefundToSettlement({
    orderId: refund.orderId,
    refundId: refund._id,
    refundAmount: Number(refund.amount),
    vendorDeductionAmount: fromPaise(refund.vendorDeductionPaise || 0),
  });

  const refundedOrder = await Order.findById(refund.orderId).select(
    "vendor vendorType orderNumber",
  );
  const vendorDeductionPaise = Number(refund.vendorDeductionPaise || 0);
  const refundEntries = [
    {
      entryType: "refund",
      direction: "debit",
      amountPaise: toPaise(refund.amount),
      description: "Customer refund confirmed by Razorpay",
    },
    ...(vendorDeductionPaise > 0
      ? [
          {
            entryType: "vendor_refund_deduction",
            direction: "credit",
            amountPaise: vendorDeductionPaise,
            description: "Vendor payable reduced by refund",
          },
        ]
      : []),
    ...(Number(refund.platformReversalPaise || 0) > 0
      ? [
          {
            entryType: "platform_commission_reversal",
            direction: "debit",
            amountPaise: Number(refund.platformReversalPaise),
            description: "Platform commission reversed for refund",
          },
        ]
      : []),
  ];
  await appendFinancialLedgerEntries(
    refundEntries.map((entry) => ({
      ...entry,
      idempotencyKey: `refund:${refund._id}:${entry.entryType}`,
      orderId: refund.orderId,
      parentOrderId: refund.parentOrderId || null,
      paymentId: refund.paymentId,
      vendorId: refundedOrder?.vendor || null,
      vendorType: refundedOrder?.vendorType || "vendor",
      refundId: refund._id,
      providerReference: providerRefund.id,
    })),
  );
  if (
    refundedOrder?.vendorType === "tiffinHouse" &&
    vendorDeductionPaise > 0
  ) {
    const idempotencyKey = `tiffin-order-refund:${String(refund._id)}`;
    const deduction = fromPaise(vendorDeductionPaise);
    await Transaction.findOneAndUpdate(
      { idempotencyKey },
      {
        $setOnInsert: {
          idempotencyKey,
          tiffinHouse: refundedOrder.vendor,
          order: refundedOrder._id,
          amount: deduction,
          amountPaise: vendorDeductionPaise,
          type: "debit",
          description: `Refund deduction for order #${refundedOrder.orderNumber}`,
          status: "completed",
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
    const [earnings] = await Transaction.aggregate([
      {
        $match: {
          tiffinHouse: refundedOrder.vendor,
          status: "completed",
        },
      },
      {
        $group: {
          _id: null,
          credits: {
            $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] },
          },
          debits: {
            $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] },
          },
        },
      },
    ]);
    await TiffinHouse.updateOne(
      { _id: refundedOrder.vendor },
      {
        $set: {
          totalEarnings: Math.max(
            Number(earnings?.credits || 0) - Number(earnings?.debits || 0),
            0,
          ),
        },
      },
    );
  }

  return refund;
};

export const failRefundFromProvider = async (providerRefund) => {
  if (!providerRefund?.id) {
    return null;
  }

  return Refund.findOneAndUpdate(
    { razorpayRefundId: providerRefund.id, status: "processing" },
    {
      $set: {
        status: "failed",
        failureReason:
          providerRefund.error_description ||
          providerRefund.error_reason ||
          "Refund failed at the payment provider",
        processedAt: new Date(),
      },
      $unset: { activePaymentKey: "" },
    },
    { returnDocument: "after" },
  );
};
