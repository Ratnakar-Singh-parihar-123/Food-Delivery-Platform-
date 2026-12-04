import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import {
  createRazorpayOrder,
  verifyPaymentSignature,
  capturePayment,
  createRefundRequest as createRefundRecord,
} from "../services/paymentService.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import Payment from "../models/payment.js";
import Refund from "../models/Refund.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  allocateProportionalPaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";

export const createPaymentOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  const customerId = req.user?._id || req.user?.id;

  if (!orderId) {
    throw new ApiError(400, "Order ID is required");
  }

  const parentOrder = await ParentOrder.findOne({
    _id: orderId,
    customer: customerId,
  });
  const order = parentOrder
    ? null
    : await Order.findOne({ _id: orderId, customer: customerId });
  if (!parentOrder && !order) {
    throw new ApiError(404, "Order not found");
  }

  const rzpOrder = await createRazorpayOrder(orderId);
  res.status(200).json({
    success: true,
    data: {
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
    },
  });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
  const customerId = req.user?._id || req.user?.id;

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    throw new ApiError(400, "Payment verification payload is incomplete");
  }

  const isValid = verifyPaymentSignature(
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  );

  if (!isValid) {
    throw new ApiError(400, "Invalid payment signature");
  }

  const parentOrder = await ParentOrder.findOne({
    razorpayOrderId,
    customer: customerId,
  });
  const order = parentOrder
    ? null
    : await Order.findOne({ razorpayOrderId, customer: customerId });
  if (!parentOrder && !order) {
    throw new ApiError(404, "Order not found");
  }

  const payment = await capturePayment(razorpayPaymentId, razorpayOrderId);

  res.status(200).json({
    success: true,
    message: "Payment verified and captured",
    data: { payment },
  });
});

export const getPayment = asyncHandler(async (req, res) => {
  const { paymentId } = req.params;
  const customerId = req.user?._id || req.user?.id;

  const payment = await Payment.findOne({
    _id: paymentId,
    customerId,
  });

  if (!payment) {
    throw new ApiError(404, "Payment not found");
  }

  res.status(200).json({ success: true, data: { payment } });
});

export const createRefundRequest = asyncHandler(async (req, res) => {
  const { orderId, parentOrderId, subOrderId, amount, reason } = req.body;
  const customerId = req.user?._id || req.user?.id;

  const requestedParentId = parentOrderId || orderId;
  if (!requestedParentId) {
    throw new ApiError(400, "Order ID is required");
  }
  const parent = await ParentOrder.findOne({
    _id: requestedParentId,
    customer: customerId,
  });
  let targetOrders;
  if (parent) {
    const subOrders = await Order.find({
      _id: {
        $in: subOrderId ? [subOrderId] : parent.subOrders,
      },
      parentOrderId: parent._id,
    }).sort({ _id: 1 });
    if (!subOrders.length || (subOrderId && subOrders.length !== 1)) {
      throw new ApiError(404, "Vendor sub-order not found");
    }
    if (amount === undefined || amount === null) {
      targetOrders = subOrders.map((order) => ({
        order,
        amount: fromPaise(
          order.financialAllocation?.refundablePaise ??
            toPaise(order.pricing.grandTotal),
        ),
      }));
    } else {
      const requestedPaise = toPaise(Number(amount));
      const totalRefundablePaise = subOrders.reduce(
        (sum, order) =>
          sum +
          (order.financialAllocation?.refundablePaise ??
            toPaise(order.pricing.grandTotal)),
        0,
      );
      if (requestedPaise <= 0 || requestedPaise > totalRefundablePaise) {
        throw new ApiError(400, "Refund amount exceeds parent refundable balance");
      }
      const allocations = allocateProportionalPaise(
        requestedPaise,
        subOrders.map(
          (order) =>
            order.financialAllocation?.refundablePaise ??
            toPaise(order.pricing.grandTotal),
        ),
      );
      targetOrders = subOrders
        .map((order, index) => ({
          order,
          amount: fromPaise(allocations[index]),
        }))
        .filter((entry) => entry.amount > 0);
    }
  } else {
    const order = await Order.findOne({
      _id: requestedParentId,
      customer: customerId,
    });
    if (!order) {
      throw new ApiError(404, "Order not found or does not belong to this customer");
    }
    targetOrders = [{ order, amount }];
  }

  const payment = parent
    ? await Payment.findOne({ parentOrderId: parent._id }).sort({ createdAt: -1 })
    : await Payment.findOne({ orderId: targetOrders[0].order._id }).sort({ createdAt: -1 });
  if (!payment) {
    throw new ApiError(404, "Payment record not found for this order");
  }

  const idempotencyKey =
    req.get("Idempotency-Key") || req.body?.idempotencyKey || "";
  const refunds = [];
  for (const target of targetOrders) {
    refunds.push(
      await createRefundRecord({
        orderId: target.order._id,
        paymentId: payment._id,
        amount: target.amount,
        reason,
        initiatedBy: "customer",
        idempotencyKey: idempotencyKey
          ? `${idempotencyKey}:${String(target.order._id)}`
          : undefined,
      }),
    );
  }
  const order = targetOrders[0].order;

  await createAuditLog({
    actor: {
      id: customerId,
      type: "customer",
      name: req.user?.firstName || "Customer",
      email: req.user?.email || "",
    },
    action: "refund",
    module: "refund",
    target: {
      id: parent?._id || order._id,
      type: parent ? "parent_order" : "order",
      name: parent?.orderNumber || order.orderNumber || requestedParentId,
    },
    description: `Refund requested for ${refunds.length} vendor sub-order(s)`,
    req,
  });

  res.status(202).json({
    success: true,
    message: "Refund request submitted and waiting for admin review",
    data: { refund: refunds.length === 1 ? refunds[0] : null, refunds },
  });
});

export const getCustomerRefunds = asyncHandler(async (req, res) => {
  const customerId = req.user?._id || req.user?.id;
  const payments = await Payment.find({ customerId }).select("_id");
  const paymentIds = payments.map((payment) => payment._id);

  const refunds = await Refund.find({ paymentId: { $in: paymentIds } })
    .populate("orderId", "orderNumber status")
    .populate("parentOrderId", "orderNumber status")
    .sort({ createdAt: -1 });

  res.status(200).json({ success: true, data: { refunds } });
});
