import Order from "../models/order.js";
import Payment from "../models/payment.js";
import Refund from "../models/Refund.js";
import { toPaise, fromPaise } from "../utils/money.js";
import {
  createRefundRequest,
  processRefundRequest,
} from "./paymentService.js";

export const isAutomaticCancellationRefundEnabled = (order) => {
  const savedPolicy =
    order?.financialSnapshot?.cancellationRefundBeforeAcceptance;
  return typeof savedPolicy === "boolean" ? savedPolicy : true;
};

export const requestCancellationRefundForOrder = async (
  orderOrId,
  options = {},
) => {
  if (!isAutomaticCancellationRefundEnabled(orderOrId)) return null;
  return requestRefundForOrder(orderOrId, options);
};

export const requestRefundForOrder = async (
  orderOrId,
  { reason, initiatedBy = "system", amount } = {},
) => {
  const order =
    typeof orderOrId === "object" && orderOrId?._id
      ? orderOrId
      : await Order.findById(orderOrId);
  if (!order) throw new Error("Order not found");

  const payment = await Payment.findOne({
    $or: [
      { orderId: order._id },
      ...(order.parentOrderId ? [{ parentOrderId: order.parentOrderId }] : []),
    ],
    status: { $in: ["captured", "partially_refunded"] },
  }).sort({ createdAt: -1 });
  if (!payment) {
    if (
      order.payment?.method !== "cash" &&
      ["paid", "partially_refunded"].includes(order.payment?.status)
    ) {
      throw new Error("Captured order payment record is missing");
    }
    return null;
  }

  const idempotencyKey = `order-cancellation:${String(order._id)}`;
  let refund = await Refund.findOne({ idempotencyKey });
  if (!refund) {
    const completed = await Refund.aggregate([
      {
        $match: {
          paymentId: payment._id,
          orderId: order._id,
          status: "completed",
        },
      },
      { $group: { _id: null, amount: { $sum: "$amount" } } },
    ]);
    const refundablePaise =
      order.financialAllocation?.refundablePaise ??
      toPaise(Number(order.pricing?.grandTotal || 0));
    const refundedPaise = toPaise(Number(completed[0]?.amount || 0));
    const refundableAmount =
      amount ??
      fromPaise(Math.max(refundablePaise - refundedPaise, 0));
    if (refundableAmount <= 0) return null;

    try {
      refund = await createRefundRequest({
        orderId: order._id,
        paymentId: payment._id,
        amount: refundableAmount,
        reason: reason || "Order cancelled before vendor acceptance",
        initiatedBy,
        idempotencyKey,
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      refund = await Refund.findOne({ idempotencyKey });
      if (!refund) throw error;
    }
  }

  if (refund.status === "requested") {
    refund = await processRefundRequest({ refundId: refund._id });
  }
  return refund;
};
