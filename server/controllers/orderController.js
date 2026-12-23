import crypto from "crypto";
import mongoose from "mongoose";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import Vendor from "../models/vendor.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Notification from "../models/notification.js";
import Rider from "../models/rider.js";
import Delivery from "../models/Delivery.js";
import ServiceArea from "../models/serviceArea.js";
import MenuItem from "../models/MenuItem.js";
import { ApiError } from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  clearDevelopmentDeliveryOtp,
  storeDevelopmentDeliveryOtp,
} from "../utils/developmentOtp.js";
import {
  DELIVERY_OTP_MAX_ATTEMPTS,
  deliveryOtpMatches,
  isValidDeliveryOtp,
  issueCustomerDeliveryOtp,
} from "../services/deliveryOtpService.js";
import {
  calculateRiderEarningPaise,
  calculateOrderFinancialSnapshot,
  getFinancialSettingsAt,
} from "../services/financialConfigurationService.js";
import { calculateRoadRoute } from "../services/deliveryRouteService.js";
import { fromPaise, toPaise } from "../utils/money.js";
import { createAuditLog } from "../services/auditLogService.js";
import { mayCustomerCancelOrder } from "../services/orderLifecyclePolicy.js";
import {
  cancelUnacceptedParentOrder,
  cancelUnacceptedParentSubOrder,
  createMultiVendorParentOrder,
  quoteMultiVendorOrder,
  refreshParentOrderStatus,
  transitionParentedSubOrder,
  validateAndCalculateCoupon,
  addCouponUsage,
} from "../services/multiVendorOrderService.js";
import {
  markCashCollectedForOrder,
  recordRiderDeliveryEarning,
  releaseReservedCashForOrder,
  reserveCashForOrder,
} from "../services/riderFinancialService.js";
import {
  isAutomaticCancellationRefundEnabled,
  requestCancellationRefundForOrder,
  requestRefundForOrder,
} from "../services/orderFinancialService.js";
import { resolveMenuAddOnSnapshot } from "../services/menuAddOnService.js";
import { releaseSettlementForDeliveredOrder } from "../services/paymentService.js";
import { hydrateMissingOrderItemImages } from "../services/orderImageHydrationService.js";
import { buildRiderAssignmentPayload } from "../utils/riderAssignmentPayload.js";
import { createAdminEventNotification } from "../services/notificationService.js";
import {
  calculateDistance,
  findServiceAreaForLocation,
  findNearbyRiders,
  generateOrderNumber,
  isVendorServiceable,
  validateCoordinates,
} from "../utils/geoUtils.js";
import { getEffectiveCodStatus } from "../services/vendorOperationsService.js";

// ─── Helper: Emit order update via socket to all parties ──
// const emitOrderUpdate = (req, order) => {
//   const io = req.app?.get("io");
//   if (!io) return;

//   io.to(`order:${order._id.toString()}`).emit("order:updated", order);
//   io.to(`vendor:${order.vendor}`).emit("order:updated", order);
//   io.to(`customer:${order.customer}`).emit("order:updated", order);

//   if (order.rider) {
//     io.to(`rider:${order.rider}`).emit("order:updated", order);
//   }
// };
const emitOrderUpdate = (req, order) => {
  const io = req.app?.get("io");
  if (io) {
    io.to(`order:${order._id.toString()}`).emit("order:updated", order);
    io.to(`vendor:${order.vendor}`).emit("order:updated", order);
    io.to(`customer:${order.customer}`).emit("order:updated", order);
    if (order.rider) {
      io.to(`rider:${order.rider}`).emit("order:updated", order);
    }
  }
};

const emitRiderAssignment = (req, order, rider, reassigned = false) => {
  if (!rider || !order) return;
  const io = req.app?.get("io");
  if (!io) return;

  const payload = buildRiderAssignmentPayload({
    order,
    rider,
    reassigned,
  });
  if (!payload) return;

  io.to(`order:${order._id}`).emit("rider:assigned", payload);
  io.to(`customer:${order.customer}`).emit("rider:assigned", payload);
};

const autoAssignReadyOrder = async ({ order, rider, pickupLocation }) => {
  let reservation;
  try {
    reservation = await reserveCashForOrder(order, rider._id);
  } catch (error) {
    if (order.payment?.method === "cash" && error.statusCode === 409) {
      return null;
    }
    throw error;
  }

  const assignedOrder = order.parentOrderId
    ? await transitionParentedSubOrder({
        orderId: order._id,
        parentOrderId: order.parentOrderId,
        expectedStatus: "ready_for_pickup",
        status: "rider_assigned",
        update: {
          rider: rider._id,
          "timeline.riderAssignedAt": new Date(),
        },
      })
    : await Order.findOneAndUpdate(
        { _id: order._id, status: "ready_for_pickup", rider: null },
        {
          $set: {
            rider: rider._id,
            status: "rider_assigned",
            "timeline.riderAssignedAt": new Date(),
          },
        },
        { returnDocument: "after", runValidators: true },
      );
  if (!assignedOrder) {
    if (reservation) {
      await releaseReservedCashForOrder(order._id, rider._id);
    }
    return null;
  }

  await Delivery.create({
    orderId: assignedOrder._id,
    riderId: rider._id,
    vendorId: assignedOrder.vendor,
    customerId: assignedOrder.customer,
    pickupLocation,
    dropoffLocation: assignedOrder.deliveryAddress?.location || null,
    status: "assigned",
    estimatedDuration: 30,
    pickupCode: assignedOrder.pickupCode,
  });
  return assignedOrder;
};

const buildOrderFinancials = async ({
  vendor,
  itemTotalPaise,
  route,
  serviceArea,
}) => {
  const financialConfig = await getFinancialSettingsAt();

  try {
    const financials = calculateOrderFinancialSnapshot({
      financialConfig,
      vendor,
      itemTotalPaise,
      distanceMeters: route.distanceMeters,
      deliveryOriginCoordinates: route.origin.coordinates,
      deliveryDestinationCoordinates: route.destination.coordinates,
      deliveryRouteDurationSeconds: route.durationSeconds,
      deliveryRoutingProvider: route.provider,
      distanceCalculatedAt: route.calculatedAt,
      deliveryCoverage: serviceArea
        ? { name: serviceArea.name, radiusMeters: serviceArea.radius }
        : null,
      minimumOrderPaise: toPaise(Number(serviceArea?.minOrderAmount || 0)),
    });
    financials.snapshot.riderDeliveryFeePaise = calculateRiderEarningPaise({
      distanceMilliKm: financials.snapshot.deliveryDistanceMeters,
      basePaise: financials.snapshot.riderBaseDeliveryPaise,
      perKmPaise: financials.snapshot.riderPerKmPaise,
      minimumPaise: financials.snapshot.riderMinimumDeliveryPaise,
      incentivePaise: financials.snapshot.riderIncentivePerDeliveryPaise,
    });
    return { financialConfig, financials };
  } catch (error) {
    if (error.message.startsWith("Minimum order amount")) {
      throw new ApiError(400, error.message);
    }
    throw error;
  }
};

// ─── 0. QUOTE ORDER ────────────────────────────────────────
export const quoteOrder = asyncHandler(async (req, res) => {
  if (req.userType && req.userType !== "customer") {
    throw new ApiError(403, "Customer access required");
  }
  const requestId = crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader("X-Request-ID", requestId);
  const customerId = req.user?.id || req.user?._id;
  const quote = await quoteMultiVendorOrder({
    customerId,
    groups: req.body?.vendors,
    deliveryAddress: req.body?.deliveryAddress,
    couponCode: req.body?.couponCode,
    requestId,
  });

  res.status(200).json({
    success: true,
    message: "Order quote calculated successfully",
    data: quote,
  });
});

// ─── 1. PLACE ORDER ────────────────────────────────────────
export const placeOrder = asyncHandler(async (req, res) => {
  if (req.userType && req.userType !== "customer") {
    throw new ApiError(403, "Customer access required");
  }
  const requestId = req.requestId || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader("X-Request-ID", requestId);
  const customerId = req.user.id || req.user._id;
  if (Array.isArray(req.body?.vendors)) {
    const result = await createMultiVendorParentOrder({
      customerId,
      groups: req.body.vendors,
      deliveryAddress: req.body.deliveryAddress,
      paymentMethod: req.body.paymentMethod || "cash",
      customerNote: req.body.customerNote || "",
      couponCode: req.body.couponCode,
      idempotencyKey: req.get("Idempotency-Key") || req.body.idempotencyKey,
      expectedGrandTotalPaise: req.body.expectedGrandTotalPaise,
      requestId,
    });
    const io = req.app?.get("io");
    if (io && !result.reused) {
      io.to(`customer:${customerId}`).emit("order:updated", {
        order: result.parentOrder,
        subOrders: result.subOrders,
      });
    }
    if (!result.reused) {
      await createAdminEventNotification({
        dedupeKey: `customer-order:${result.parentOrder._id}`,
        senderId: customerId,
        senderType: "customer",
        title: `New customer order #${result.parentOrder.orderNumber}`,
        message: "A new customer order has been placed.",
        type: "order",
        relatedEntityId: result.parentOrder._id,
        relatedEntityType: "order",
      });
    }
    for (const subOrder of result.subOrders) {
      const dedupeKey = `${subOrder.vendorType || "vendor"}-new-order:${String(subOrder._id)}`;
      const notification = await Notification.findOneAndUpdate(
        { dedupeKey },
        {
          $setOnInsert: {
            dedupeKey,
            sender: { id: customerId, type: "customer", name: "" },
            title: `New order #${subOrder.orderNumber}`,
            message: "A new order is waiting for your response.",
            type: "order",
            audience: {
              type: "users",
              userIds: [subOrder.vendor],
            },
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      );
      if (io) {
        io.to(`user:${subOrder.vendor}`).emit("notification:new", notification);
        if (!result.reused) {
          io.to(`vendor:${subOrder.vendor}`).emit("order:new", subOrder);
        }
      }
    }
    return res.status(result.reused ? 200 : 201).json({
      success: true,
      message: result.reused
        ? "Existing checkout returned"
        : "Multi-vendor order placed successfully",
      data: { order: result.parentOrder, subOrders: result.subOrders },
    });
  }
  const {
    vendorId,
    items,
    deliveryAddress,
    paymentMethod,
    customerNote,
    couponCode,
    expectedGrandTotalPaise,
  } = req.body;

  const idempotencyKey =
    req.get("Idempotency-Key") || req.body.idempotencyKey;
  if (idempotencyKey) {
    if (
      typeof idempotencyKey !== "string" ||
      idempotencyKey.length < 8 ||
      idempotencyKey.length > 128
    ) {
      throw new ApiError(400, "idempotencyKey must be between 8 and 128 characters");
    }
    const priorOrder = await Order.findOne({
      customer: customerId,
      idempotencyKey,
    });
    if (priorOrder) {
      return res.status(200).json({
        success: true,
        message: "Existing checkout returned",
        data: { order: priorOrder },
      });
    }
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    throw new ApiError(400, "Order must include between 1 and 100 items");
  }

  // Validate vendor
  const vendor = await Vendor.findById(vendorId);
  if (
    !vendor ||
    !vendor.isActive ||
    vendor.isBlocked ||
    !vendor.isOnline ||
    !vendor.acceptingOrders ||
    vendor.availabilityRestriction?.restricted
  ) {
    throw new ApiError(400, "Vendor is not available");
  }
  if (["cash", "cod"].includes(String(paymentMethod || "").toLowerCase())) {
    const cod = await getEffectiveCodStatus(vendor);
    if (!cod.enabled) {
      throw new ApiError(400, "Cash on delivery is not available for this vendor");
    }
  }
  if (!vendor.address?.location?.coordinates) {
    throw new ApiError(400, "Vendor location not set");
  }

  // Validate delivery address
  if (!deliveryAddress.location?.coordinates) {
    throw new ApiError(400, "Delivery address location required");
  }

  const serviceability = await isVendorServiceable({
    vendorId: vendor._id,
    vendorLocation: vendor.address.location,
    deliveryLocation: deliveryAddress.location,
    pinCode: deliveryAddress.pincode || deliveryAddress.postalCode,
    locality: deliveryAddress.locality || deliveryAddress.landmark,
  });
  if (!serviceability.serviceable) {
    throw new ApiError(
      400,
      serviceability.reason || "Delivery address is outside this vendor's service area.",
    );
  }

  const route = await calculateRoadRoute({
    origin: vendor.address.location,
    destination: deliveryAddress.location,
    requestId,
  });

  // Validate items & calculate totals
  let itemTotalPaise = 0;
  const orderItems = [];
  for (const item of items) {
    const menuItem = await MenuItem.findById(item.productId);
    if (
      !menuItem ||
      !menuItem.isAvailable ||
      String(menuItem.vendorId) !== String(vendor._id)
    ) {
      throw new ApiError(
        400,
        `Item ${item.name || "unknown"} is not available`,
      );
    }
    const qty = item.quantity === undefined ? 1 : Number(item.quantity);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 100) {
      throw new ApiError(
        400,
        "Item quantities must be integers between 1 and 100",
      );
    }
    const unitPricePaise = toPaise(menuItem.price);
    const subtotalPaise = unitPricePaise * qty;
    if (!Number.isSafeInteger(subtotalPaise)) {
      throw new ApiError(400, "Order item amount exceeds safe paise precision");
    }
    const addonSnapshot = resolveMenuAddOnSnapshot({
      menuItem,
      selectedAddons: item.addons,
      itemQuantity: qty,
      customMessage: item.customMessage,
    });
    const lineTotalPaise = subtotalPaise + addonSnapshot.addonTotalPaise;
    if (!Number.isSafeInteger(lineTotalPaise)) {
      throw new ApiError(400, "Order item amount exceeds safe paise precision");
    }
    itemTotalPaise += lineTotalPaise;
    orderItems.push({
      product: menuItem._id,
      name: menuItem.name,
      image: menuItem.image || "",
      quantity: qty,
      unitPrice: fromPaise(unitPricePaise),
      totalPrice: fromPaise(lineTotalPaise),
      addonTotalPrice: fromPaise(addonSnapshot.addonTotalPaise),
      variant: item.variant || {},
      addons: addonSnapshot.addons,
      customMessage: addonSnapshot.customMessage,
    });
  }

  const { financialConfig, financials } = await buildOrderFinancials({
    vendor,
    itemTotalPaise,
    route,
    serviceArea: serviceability.serviceArea,
  });
  const couponData = await validateAndCalculateCoupon({
    couponCode,
    customerId,
    itemTotalPaise,
    vendors: [{ vendorId: vendor._id }],
  });
  const discountPaise = couponData?.discountPaise || 0;
  const grandTotalPaise =
    financials.grandTotalPaise - discountPaise;
  if (!Number.isSafeInteger(grandTotalPaise) || grandTotalPaise <= 0) {
    throw new ApiError(400, "Order total must be positive");
  }
  if (
    expectedGrandTotalPaise !== undefined &&
    (!Number.isSafeInteger(expectedGrandTotalPaise) ||
      expectedGrandTotalPaise < 0)
  ) {
    throw new ApiError(
      400,
      "expectedGrandTotalPaise must be a non-negative integer",
    );
  }
  if (
    expectedGrandTotalPaise !== undefined &&
    expectedGrandTotalPaise !== grandTotalPaise
  ) {
    throw new ApiError(
      409,
      "Order price changed after the quote; refresh the quote before paying",
    );
  }
  if (["cash", "cod"].includes(String(paymentMethod || "").toLowerCase())) {
    const cod = await getEffectiveCodStatus(vendor);
    if (
      cod.maximumOrderPaise > 0 &&
      Number(grandTotalPaise || 0) > cod.maximumOrderPaise
    ) {
      throw new ApiError(400, "Order total exceeds the vendor COD limit");
    }
  }
  const acceptanceDeadlineAt = new Date(
    Date.now() +
      financialConfig.settings.vendorAcceptanceTimeoutMinutes * 60 * 1000,
  );

  // Generate order number & pickup code
  const orderNumber = await generateOrderNumber();
  const pickupCode = String(Math.floor(1000 + Math.random() * 9000));

  // Create order
  const order = new Order({
    customer: customerId,
    vendor: vendorId,
    orderNumber,
    pickupCode,
    items: orderItems,
    pricing: {
      ...financials.pricing,
      discount: fromPaise(discountPaise),
      grandTotal: fromPaise(grandTotalPaise),
      breakdown: [
        ...financials.pricing.breakdown,
        ...(discountPaise > 0
          ? [{
              key: "couponDiscount",
              label: "Coupon Discount",
              amount: fromPaise(discountPaise),
              explanation: `Coupon ${couponData.coupon.code} applied`,
            }]
          : []),
      ],
    },
    commission: financials.commission,
    financialSnapshot: {
      ...financials.snapshot,
      discountPaise,
    },
    vendorAcceptanceDeadlineAt: acceptanceDeadlineAt,
    payment: {
      method: paymentMethod || "cash",
      status: "pending",
    },
    deliveryAddress,
    customerNote: customerNote || "",
    coupon: couponData
      ? {
          code: couponData.coupon.code,
          discountType: couponData.coupon.discountType,
          discountValue: couponData.coupon.discountValue,
        }
      : undefined,
    idempotencyKey: idempotencyKey || undefined,
    status: "placed",
    estimatedDeliveryAt: new Date(Date.now() + 45 * 60000),
  });

  await order.save();
  if (couponData) {
    await addCouponUsage({
      coupon: couponData.coupon,
      customerId,
      parentOrderId: null,
      orderId: order._id,
    });
  }
  await createAdminEventNotification({
    dedupeKey: `customer-order:${order._id}`,
    senderId: customerId,
    senderType: "customer",
    title: `New customer order #${order.orderNumber}`,
    message: "A new customer order has been placed.",
    type: "order",
    relatedEntityId: order._id,
    relatedEntityType: "order",
  });

  emitOrderUpdate(req, order);

  res.status(201).json({
    success: true,
    message: "Order placed successfully",
    data: { order },
  });
});

// ─── 2. CUSTOMER CANCEL ORDER ─────────────────────────────
export const cancelOrder = asyncHandler(async (req, res) => {
  if (req.userType && req.userType !== "customer") {
    throw new ApiError(403, "Customer access required");
  }
  const { orderId } = req.params;
  const { reason } = req.body;
  const customerId = req.user.id || req.user._id;

  const parent = await ParentOrder.findOne({
    _id: orderId,
    customer: customerId,
  }).lean();
  if (parent) {
    const cancelled = await cancelUnacceptedParentOrder({
      parentOrderId: parent._id,
      customerId,
      reason: reason || "Customer cancelled before vendor acceptance",
    });
    if (!cancelled) {
      throw new ApiError(
        409,
        "Order cannot be cancelled after any vendor accepts it",
      );
    }
    const refunds = [];
    for (const subOrder of cancelled.subOrders) {
      const delivery = await Delivery.findOne({ orderId: subOrder._id });
      if (delivery) {
        delivery.status = "cancelled";
        await delivery.save();
      }
      const refund = await requestCancellationRefundForOrder(subOrder, {
        reason: reason || "Customer cancelled before vendor acceptance",
        initiatedBy: "customer",
      });
      if (refund) refunds.push(refund);
    }
    const refundsDisabled = cancelled.subOrders.some(
      (subOrder) => !isAutomaticCancellationRefundEnabled(subOrder),
    );
    const io = req.app?.get("io");
    io?.to(`customer:${customerId}`).emit("order:updated", {
      order: cancelled.parentOrder,
      subOrders: cancelled.subOrders,
    });
    return res.json({
      success: true,
      message: refundsDisabled
        ? "Parent order cancelled; automatic refunds are disabled by the saved order policy for one or more items"
        : "Parent order cancelled; refunds await provider confirmation where applicable",
      data: {
        order: cancelled.parentOrder,
        subOrders: cancelled.subOrders,
        refunds,
      },
    });
  }

  const existingOrder = await Order.findOne({
    _id: orderId,
    customer: customerId,
  });
  if (!existingOrder) {
    throw new ApiError(404, "Order not found");
  }

  let order = existingOrder;
  if (
    order.status === "cancelled" &&
    order.cancellation?.cancelledBy === "customer"
  ) {
    const refund = await requestCancellationRefundForOrder(order, {
      reason: order.cancellation.reason,
      initiatedBy: "customer",
    });
    return res.json({
      success: true,
      message: isAutomaticCancellationRefundEnabled(order)
        ? "Order is already cancelled"
        : "Order is already cancelled; automatic refund is disabled by the saved order policy",
      data: { order, refund },
    });
  }
  if (!mayCustomerCancelOrder(order.status)) {
    throw new ApiError(400, "Order cannot be cancelled at this stage");
  }

  order = await Order.findOneAndUpdate(
    { _id: order._id, customer: customerId, status: "placed" },
    {
      $set: {
        status: "cancelled",
        cancellation: {
          cancelledBy: "customer",
          reason: reason || "Customer cancelled",
          cancelledAt: new Date(),
        },
      },
    },
    { returnDocument: "after", runValidators: true },
  );
  if (!order) {
    throw new ApiError(
      409,
      "Order was accepted or cancelled by another action",
    );
  }

  const delivery = await Delivery.findOne({ orderId: order._id });
  if (delivery) {
    delivery.status = "cancelled";
    await delivery.save();
  }

  const refund = await requestCancellationRefundForOrder(order, {
    reason: reason || "Customer cancelled before vendor acceptance",
    initiatedBy: "customer",
  });
  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: refund
      ? "Order cancelled; any online refund is pending provider confirmation"
      : isAutomaticCancellationRefundEnabled(order)
        ? "Order cancelled successfully"
        : "Order cancelled; automatic refund is disabled by the saved order policy",
    data: { order, refund },
  });
});

export const cancelParentSubOrder = asyncHandler(async (req, res) => {
  if (req.userType && req.userType !== "customer") {
    throw new ApiError(403, "Customer access required");
  }
  const { parentOrderId, subOrderId } = req.params;
  const customerId = req.user.id || req.user._id;
  const reason =
    req.body?.reason?.trim() || "Customer cancelled vendor sub-order";
  const parent = await ParentOrder.findOne({
    _id: parentOrderId,
    customer: customerId,
  });
  if (!parent) throw new ApiError(404, "Parent order not found");

  let subOrder = await cancelUnacceptedParentSubOrder({
    parentOrderId: parent._id,
    subOrderId,
    customerId,
    reason,
  });
  if (!subOrder) {
    const current = await Order.findOne({
      _id: subOrderId,
      parentOrderId: parent._id,
      customer: customerId,
    });
    if (!current) throw new ApiError(404, "Vendor sub-order not found");
    if (
      current.status !== "cancelled" ||
      current.cancellation?.cancelledBy !== "customer"
    ) {
      throw new ApiError(
        409,
        "Vendor sub-order cannot be cancelled after acceptance",
      );
    }
    subOrder = current;
  }

  const delivery = await Delivery.findOne({ orderId: subOrder._id });
  if (delivery) {
    delivery.status = "cancelled";
    await delivery.save();
  }
  const refund = await requestCancellationRefundForOrder(subOrder, {
    reason,
    initiatedBy: "customer",
  });
  const updatedParent = await ParentOrder.findById(parent._id).lean();
  req.app?.get("io")?.to(`customer:${customerId}`).emit("order:updated", {
    order: updatedParent,
    subOrder,
  });
  res.json({
    success: true,
    message: refund
      ? "Vendor sub-order cancelled; any online refund awaits provider confirmation"
      : isAutomaticCancellationRefundEnabled(subOrder)
        ? "Vendor sub-order cancelled"
        : "Vendor sub-order cancelled; automatic refund is disabled by the saved order policy",
    data: { order: updatedParent, subOrder, refund },
  });
});

// ─── 3. CUSTOMER REORDER ───────────────────────────────────
export const reorderOrder = asyncHandler(async (req, res) => {
  if (req.userType && req.userType !== "customer") {
    throw new ApiError(403, "Customer access required");
  }
  const { orderId } = req.params;
  const customerId = req.user.id;

  const originalOrder = await Order.findOne({
    _id: orderId,
    customer: customerId,
  });
  if (!originalOrder) {
    throw new ApiError(404, "Order not found");
  }
  if (originalOrder.status !== "delivered") {
    throw new ApiError(400, "Only delivered orders can be reordered");
  }

  // Re‑use the same items and address
  const vendorId = originalOrder.vendor;
  const items = originalOrder.items.map((item) => ({
    productId: item.product,
    quantity: item.quantity,
    variant: item.variant || {},
    addons: item.addons || [],
    customMessage: item.customMessage || "",
  }));
  const deliveryAddress = originalOrder.deliveryAddress;

  // Validate vendor
  const vendor = await Vendor.findById(vendorId);
  if (
    !vendor ||
    !vendor.isActive ||
    !vendor.isOnline ||
    !vendor.acceptingOrders
  ) {
    throw new ApiError(400, "Vendor is not available at the moment");
  }
  const serviceability = await isVendorServiceable({
    vendorId: vendor._id,
    vendorLocation: vendor.address?.location,
    deliveryLocation: deliveryAddress?.location,
    pinCode: deliveryAddress?.pincode || deliveryAddress?.postalCode,
    locality: deliveryAddress?.locality || deliveryAddress?.landmark,
  });
  if (!serviceability.serviceable) {
    throw new ApiError(
      400,
      serviceability.reason || "Delivery address is outside the vendor's service area",
    );
  }
  const route = await calculateRoadRoute({
    origin: vendor.address.location,
    destination: deliveryAddress.location,
    requestId: req.requestId,
  });

  // Recalculate pricing (same as placeOrder)
  let itemTotalPaise = 0;
  const orderItems = [];
  for (const item of items) {
    const menuItem = await MenuItem.findById(item.productId);
    if (
      !menuItem ||
      !menuItem.isAvailable ||
      String(menuItem.vendorId) !== String(vendor._id)
    ) {
      throw new ApiError(
        400,
        `Item ${menuItem?.name || "unknown"} is not available`,
      );
    }
    const qty = Number(item.quantity);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 100) {
      throw new ApiError(
        400,
        "Item quantities must be integers between 1 and 100",
      );
    }
    const unitPricePaise = toPaise(menuItem.price);
    const subtotalPaise = unitPricePaise * qty;
    if (!Number.isSafeInteger(subtotalPaise)) {
      throw new ApiError(400, "Order item amount exceeds safe paise precision");
    }
    const addonSnapshot = resolveMenuAddOnSnapshot({
      menuItem,
      selectedAddons: item.addons,
      itemQuantity: qty,
      customMessage: item.customMessage,
    });
    const lineTotalPaise = subtotalPaise + addonSnapshot.addonTotalPaise;
    if (!Number.isSafeInteger(lineTotalPaise)) {
      throw new ApiError(400, "Order item amount exceeds safe paise precision");
    }
    itemTotalPaise += lineTotalPaise;
    orderItems.push({
      product: menuItem._id,
      name: menuItem.name,
      image: menuItem.image || "",
      quantity: qty,
      unitPrice: fromPaise(unitPricePaise),
      totalPrice: fromPaise(lineTotalPaise),
      addonTotalPrice: fromPaise(addonSnapshot.addonTotalPaise),
      variant: item.variant || {},
      addons: addonSnapshot.addons,
      customMessage: addonSnapshot.customMessage,
    });
  }

  const { financialConfig, financials } = await buildOrderFinancials({
    vendor,
    itemTotalPaise,
    route,
    serviceArea: serviceability.serviceArea,
  });
  const acceptanceDeadlineAt = new Date(
    Date.now() +
      financialConfig.settings.vendorAcceptanceTimeoutMinutes * 60 * 1000,
  );

  const orderNumber = await generateOrderNumber();
  const pickupCode = String(Math.floor(1000 + Math.random() * 9000));

  const newOrder = new Order({
    customer: customerId,
    vendor: vendorId,
    orderNumber,
    pickupCode,
    items: orderItems,
    pricing: financials.pricing,
    commission: financials.commission,
    financialSnapshot: financials.snapshot,
    vendorAcceptanceDeadlineAt: acceptanceDeadlineAt,
    payment: {
      method: originalOrder.payment.method || "cash",
      status: "pending",
    },
    deliveryAddress,
    customerNote: originalOrder.customerNote || "",
    coupon: originalOrder.coupon
      ? { code: originalOrder.coupon.code }
      : undefined,
    status: "placed",
    estimatedDeliveryAt: new Date(Date.now() + 45 * 60000),
  });

  await newOrder.save();
  await createAdminEventNotification({
    dedupeKey: `customer-order:${newOrder._id}`,
    senderId: customerId,
    senderType: "customer",
    title: `New customer order #${newOrder.orderNumber}`,
    message: "A customer placed an order from their order history.",
    type: "order",
    relatedEntityId: newOrder._id,
    relatedEntityType: "order",
  });

  emitOrderUpdate(req, newOrder);

  res.status(201).json({
    success: true,
    message: "Order reordered successfully",
    data: { order: newOrder },
  });
});

// ─── 4. VENDOR: GET ORDERS (with filters) ──────────────────
export const getVendorOrders = asyncHandler(async (req, res) => {
  const vendorId = req.user.id;
  const { status, page = 1, limit = 20, type = "all" } = req.query;

  const filter = { vendor: vendorId };
  if (status) filter.status = status;
  if (type === "live") {
    filter.status = { $nin: ["delivered", "cancelled", "rejected"] };
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const orders = await Order.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate("customer", "firstName lastName phone email")
    .populate("rider", "firstName lastName phone");

  const total = await Order.countDocuments(filter);

  res.json({
    success: true,
    data: {
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    },
  });
});

// ─── Get live orders ──────────────────────────────────────
export const getVendorLiveOrders = asyncHandler(async (req, res) => {
  const vendorId = req.user.id;

  const orders = await Order.find({
    vendor: vendorId,
    status: {
      $in: [
        "placed",
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "rider_assigned",
        "picked_up",
        "on_the_way",
      ],
    },
  })
    .populate("customer", "firstName lastName phone")
    .populate("rider", "firstName lastName phone")
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    success: true,
    data: { orders },
  });
});

// ─── Get single order ─────────────────────────────────────
export const getVendorOrderById = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const vendorId = req.user.id;

  const order = await Order.findOne({ _id: orderId, vendor: vendorId })
    .populate("customer", "firstName lastName phone email")
    .populate("rider", "firstName lastName phone");

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  res.json({
    success: true,
    data: { order },
  });
});

// ─── Accept order ──────────────────────────────────────────
export const acceptVendorOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const vendorId = req.user.id || req.user._id;

  const now = new Date();
  const prior = await Order.findOne({ _id: orderId, vendor: vendorId });
  if (!prior) throw new ApiError(404, "Order not found");

  let order;
  if (prior.parentOrderId) {
    order = await transitionParentedSubOrder({
      orderId: prior._id,
      parentOrderId: prior.parentOrderId,
      vendorId,
      expectedStatus: "placed",
      status: "preparing",
      deadlineAfter: now,
      update: { "timeline.preparationStartedAt": now },
    });
  } else {
    order = await Order.findOneAndUpdate(
      {
        _id: orderId,
        vendor: vendorId,
        status: "placed",
        $or: [
          { vendorAcceptanceDeadlineAt: null },
          { vendorAcceptanceDeadlineAt: { $gt: now } },
        ],
      },
      { $set: { status: "preparing", "timeline.preparationStartedAt": now } },
      { returnDocument: "after", runValidators: true },
    );
  }
  if (!order) {
    throw new ApiError(409, "Order is no longer available for acceptance");
  }

  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: "Order accepted and moved to preparing",
    data: { order },
  });
});

// ─── Reject order ──────────────────────────────────────────
export const rejectVendorOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { reason } = req.body;
  const vendorId = req.user.id || req.user._id;

  const now = new Date();
  const cancellation = {
    cancelledBy: "vendor",
    reason: reason || "Vendor rejected the order",
    cancelledAt: now,
  };

  const prior = await Order.findOne({ _id: orderId, vendor: vendorId });
  if (!prior) throw new ApiError(404, "Order not found");

  let order;
  if (prior.parentOrderId) {
    order = await transitionParentedSubOrder({
      orderId: prior._id,
      parentOrderId: prior.parentOrderId,
      vendorId,
      expectedStatus: "placed",
      status: "rejected",
      update: { cancellation },
    });
  } else {
    order = await Order.findOneAndUpdate(
      { _id: orderId, vendor: vendorId, status: "placed" },
      {
        $set: {
          status: "rejected",
          cancellation,
        },
      },
      { returnDocument: "after", runValidators: true },
    );
  }
  if (!order) {
    throw new ApiError(409, "Order is no longer available for rejection");
  }

  const refund = await requestRefundForOrder(order, {
    reason: reason || "Vendor rejected the order",
    initiatedBy: "system",
  });

  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: refund
      ? "Order rejected; any online refund is pending provider confirmation"
      : "Order rejected",
    data: { order, refund },
  });
});

// ─── Update order status (vendor) ──────────────────────────
export const updateVendorOrderStatus = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { status } = req.body;
  const vendorId = req.user.id;

  const order = await Order.findOne({ _id: orderId, vendor: vendorId });
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  // Allowed vendor transitions follow the core lifecycle.
  const allowed = {
    placed: ["confirmed"],
    confirmed: ["preparing"],
    preparing: ["ready_for_pickup"],
  };
  const transitions = allowed[order.status] || [];
  if (!transitions.includes(status)) {
    throw new ApiError(400, `Cannot move from ${order.status} to ${status}`);
  }

  // ✅ FIX: directly update status and save
  order.status = status;
  await order.save();

  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: `Order status updated to ${status}`,
    data: { order },
  });
});

// ─── 6. VENDOR: ACCEPT ORDER (dedicated) ──────────────────
export const vendorAcceptOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const vendorId = req.user.id;

  const order = await Order.findOne({ _id: orderId, vendor: vendorId });
  if (!order) {
    throw new ApiError(404, "Order not found for this vendor");
  }

  if (order.status !== "placed") {
    throw new ApiError(400, `Order is in ${order.status} state, cannot accept`);
  }

  // Vendor acceptance should move the order into the confirmed state,
  // and the vendor can then advance it to preparing.
  await order.updateOrderStatus("confirmed");
  await order.save();

  emitOrderUpdate(req, order);

  res.status(200).json({
    success: true,
    message: "Order accepted and moved to preparing",
    data: { order },
  });
});

// ─── 7. VENDOR: MARK ORDER READY (dedicated) ──────────────
// export const vendorMarkReady = asyncHandler(async (req, res) => {
//   const { orderId } = req.params;
//   const vendorId = req.user.id;

//   const order = await Order.findOne({ _id: orderId, vendor: vendorId });
//   if (!order) {
//     throw new ApiError(404, "Order not found");
//   }

//   if (order.status !== "preparing") {
//     throw new ApiError(400, "Order must be preparing before marking ready");
//   }

//   // Change to "ready_for_pickup"
//   await order.updateOrderStatus("ready_for_pickup");
//   await order.save();

//   // Auto‑assign a nearby rider (optional)
//   const vendor = await Vendor.findById(vendorId);
//   if (vendor?.address?.location?.coordinates) {
//     const rider = await findNearbyRiders(
//       vendor.address.location.coordinates,
//       2,
//       vendorId,
//     );
//     if (rider) {
//       order.rider = rider._id;
//       await order.updateOrderStatus("rider_assigned");

//       const delivery = new Delivery({
//         orderId: order._id,
//         riderId: rider._id,
//         vendorId: vendorId,
//         customerId: order.customer,
//         pickupLocation: vendor.address.location,
//         dropoffLocation: order.deliveryAddress.location,
//         status: "assigned",
//         estimatedDuration: 30,
//         pickupCode: order.pickupCode,
//       });
//       await delivery.save();
//     }
//   }

//   await order.save();
//   emitOrderUpdate(req, order);

//   res.status(200).json({
//     success: true,
//     message: "Order is ready for pickup",
//     data: { order },
//   });
// });
export const vendorMarkReady = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const vendorId = req.user.id;

  let order = await Order.findOne({ _id: orderId, vendor: vendorId });
  if (!order) throw new ApiError(404, "Order not found");
  if (order.status !== "preparing") {
    throw new ApiError(400, "Order must be preparing before marking ready");
  }

  // ─── Transition order & issue customer delivery OTP ──────
  await order.updateOrderStatus("ready_for_pickup");
  const otpResult = await issueCustomerDeliveryOtp(order);

  const vendor = await Vendor.findById(vendorId);
  let assignedRider = null;
  if (vendor?.address?.location?.coordinates) {
    const rider = await findNearbyRiders(
      vendor.address.location.coordinates,
      2,
      vendorId,
      { requireCodClearance: order.payment?.method === "cash" },
    );
    if (rider) {
      const assignedOrder = await autoAssignReadyOrder({
        order,
        rider,
        pickupLocation: vendor.address.location,
      });
      if (assignedOrder) {
        order = assignedOrder;
        assignedRider = rider;
      }
    }
  }

  emitOrderUpdate(req, order);
  const io = req.app?.get?.("io");
  if (assignedRider) {
    emitRiderAssignment(req, order, assignedRider);
  } else if (io && order.status === "ready_for_pickup") {
    io.to("role:rider").emit("order:available", {
      orderId: order._id,
      orderNumber: order.orderNumber,
      vendor: order.vendor,
    });
  }

  res.status(200).json({
    success: true,
    message: "Order is ready for pickup",
    data: {
      order,
      deliveryOtpStatus: otpResult.deliveryStatus,
    },
  });
});
// ─── 8. VENDOR: GET ORDER DETAILS ──────────────────────────
// export const getOrderDetails = asyncHandler(async (req, res) => {
//   const { orderId } = req.params;
//   const parent = await ParentOrder.findOne({
//     _id: orderId,
//     customer: req.user.id || req.user._id,
//   }).lean();
//   if (parent) {
//     const subOrders = await Order.find({ _id: { $in: parent.subOrders } }).lean();
//     return res.status(200).json({
//       success: true,
//       data: { order: parent, subOrders },
//     });
//   }
//   const order = await Order.findById(orderId)
//     .populate("customer", "firstName lastName phone email")
//     .populate("vendor", "businessName address")
//     .populate("rider", "firstName lastName phone");

//   if (!order) {
//     throw new ApiError(404, "Order not found");
//   }

//   res.json({
//     success: true,
//     data: { order },
//   });
// });

export const getOrderDetails = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  console.log("Fetching order details for orderId:", orderId);

  // Validate MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  // First check whether this is a ParentOrder
  const parent = await ParentOrder.findById(orderId).lean();

  if (parent) {
    if (
      req.userType === "customer" &&
      String(parent.customer) !== String(req.user.id || req.user._id)
    ) {
      throw new ApiError(403, "You are not authorized to view this order");
    }

    const subOrders = await Order.find({
      _id: { $in: parent.subOrders || [] },
    })
      .populate("customer", "firstName lastName phone email")
      .populate("rider", "firstName lastName phone profileImage currentLocation")
      .lean();
    const vendorIds = subOrders
      .filter((subOrder) => subOrder.vendorType !== "tiffinHouse")
      .map((subOrder) => subOrder.vendor)
      .filter(Boolean);
    const tiffinHouseIds = subOrders
      .filter((subOrder) => subOrder.vendorType === "tiffinHouse")
      .map((subOrder) => subOrder.vendor)
      .filter(Boolean);
    const [vendors, tiffinHouses] = await Promise.all([
      vendorIds.length
        ? Vendor.find({ _id: { $in: vendorIds } })
            .select("businessName address location latitude longitude")
            .lean()
        : [],
      tiffinHouseIds.length
        ? TiffinHouse.find({ _id: { $in: tiffinHouseIds } })
            .select("businessName address location latitude longitude")
            .lean()
        : [],
    ]);
    const vendorById = new Map(
      vendors.map((vendor) => [String(vendor._id), vendor]),
    );
    const tiffinHouseById = new Map(
      tiffinHouses.map((house) => [String(house._id), house]),
    );
    const subOrdersWithVendors = subOrders.map((subOrder) => ({
      ...subOrder,
      vendor:
        subOrder.vendorType === "tiffinHouse"
          ? tiffinHouseById.get(String(subOrder.vendor)) || subOrder.vendor
          : vendorById.get(String(subOrder.vendor)) || subOrder.vendor,
    }));
    const subOrdersWithImages =
      await hydrateMissingOrderItemImages(subOrdersWithVendors);

    return res.status(200).json({
      success: true,
      data: {
        order: parent,
        subOrders: subOrdersWithImages,
      },
    });
  }

  // Otherwise, check normal Order
  const order = await Order.findById(orderId)
    .populate("customer", "firstName lastName phone email")
    .populate("rider", "firstName lastName phone profileImage currentLocation");

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (
    req.userType === "customer" &&
    String(order.customer?._id || order.customer) !==
      String(req.user.id || req.user._id)
  ) {
    throw new ApiError(403, "You are not authorized to view this order");
  }

  const VendorModel = order.vendorType === "tiffinHouse" ? TiffinHouse : Vendor;
  const vendor = await VendorModel.findById(order.vendor)
    .select("businessName address location latitude longitude")
    .lean();
  if (vendor) order.vendor = vendor;
  const [orderWithImages] = await hydrateMissingOrderItemImages([order]);

  return res.status(200).json({
    success: true,
    data: { order: orderWithImages },
  });
});

// ─── 9. RIDER: GET NEARBY ORDERS ───────────────────────────
export const getNearbyOrders = asyncHandler(async (req, res) => {
  const riderId = req.user.id;
  const rider = await Rider.findById(riderId);
  if (!rider || !rider.currentLocation?.coordinates) {
    throw new ApiError(400, "Rider location not available");
  }

  const [lng, lat] = rider.currentLocation.coordinates;
  const radius = 2; // km

  const orders = await Order.find({
    status: "ready_for_pickup",
    rider: null,
    "rejectedRiders.rider": { $ne: riderId },
  }).lean();
  const vendorIds = orders
    .filter((order) => order.vendorType !== "tiffinHouse")
    .map((order) => order.vendor);
  const tiffinHouseIds = orders
    .filter((order) => order.vendorType === "tiffinHouse")
    .map((order) => order.vendor);
  const [vendors, tiffinHouses] = await Promise.all([
    Vendor.find({ _id: { $in: vendorIds } })
      .select("businessName address location")
      .lean(),
    TiffinHouse.find({ _id: { $in: tiffinHouseIds } })
      .select("businessName address location")
      .lean(),
  ]);
  const vendorById = new Map(
    vendors.map((vendor) => [String(vendor._id), vendor]),
  );
  const tiffinHouseById = new Map(
    tiffinHouses.map((house) => [String(house._id), house]),
  );

  // Filter by distance
  const nearbyOrders = orders.filter((order) => {
    const vendor =
      order.vendorType === "tiffinHouse"
        ? tiffinHouseById.get(String(order.vendor))
        : vendorById.get(String(order.vendor));
    const coordinates =
      order.vendorType === "tiffinHouse"
        ? vendor?.location?.coordinates
        : vendor?.address?.location?.coordinates;
    if (!coordinates) return false;
    const [vLng, vLat] = coordinates;
    const dist = calculateDistance(lat, lng, vLat, vLng);
    if (dist > radius) return false;
    order.vendor = vendor;
    return true;
  });

  res.json({
    success: true,
    data: { orders: nearbyOrders },
  });
});

// ─── 10. RIDER: ACCEPT ORDER ───────────────────────────────
export const riderAcceptOrder = asyncHandler(async (req, res) => {
  const riderId = req.user.id;
  const { orderId } = req.body;

  let order = await Order.findById(orderId);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (order.status !== "ready_for_pickup") {
    throw new ApiError(400, "Order is not ready for pickup");
  }
  if (order.rider) {
    throw new ApiError(409, "Order was already accepted by another rider");
  }
  const alreadyExcluded = (order.rejectedRiders || []).some(
    (entry) => String(entry.rider) === String(riderId),
  );
  if (alreadyExcluded) {
    throw new ApiError(403, "You previously declined or cancelled this order");
  }

  const vendor =
    order.vendorType === "tiffinHouse"
      ? await TiffinHouse.findById(order.vendor)
      : await Vendor.findById(order.vendor);
  const pickupLocation =
    order.vendorType === "tiffinHouse"
      ? vendor?.location
      : vendor?.address?.location;
  if (!vendor || !pickupLocation?.coordinates) {
    throw new ApiError(400, "Vendor location missing");
  }

  const rider = await Rider.findById(riderId);
  if (!rider || !rider.currentLocation?.coordinates) {
    throw new ApiError(400, "Rider location not available");
  }

  // Check distance to vendor
  const distance = calculateDistance(
    pickupLocation.coordinates[1],
    pickupLocation.coordinates[0],
    rider.currentLocation.coordinates[1],
    rider.currentLocation.coordinates[0],
  );

  if (distance > 2) {
    throw new ApiError(400, "You are too far from this vendor");
  }

  let cashReservation = null;
  try {
    cashReservation = await reserveCashForOrder(order, riderId);
  } catch (error) {
    throw new ApiError(409, error.message);
  }
  const now = new Date();
  const assignedOrder = order.parentOrderId
    ? await transitionParentedSubOrder({
        orderId: order._id,
        parentOrderId: order.parentOrderId,
        expectedStatus: "ready_for_pickup",
        status: "rider_assigned",
        update: {
          rider: riderId,
          "timeline.riderAssignedAt": now,
        },
      })
    : await Order.findOneAndUpdate(
        {
          _id: order._id,
          status: "ready_for_pickup",
          rider: null,
          "rejectedRiders.rider": { $ne: riderId },
        },
        {
          $set: {
            rider: riderId,
            status: "rider_assigned",
            "timeline.riderAssignedAt": now,
          },
          $push: {
            assignmentHistory: {
              rider: riderId,
              action: "accepted",
              previousStatus: "ready_for_pickup",
              timestamp: now,
            },
          },
        },
        { returnDocument: "after", runValidators: true },
      );
  if (!assignedOrder) {
    if (cashReservation) {
      await releaseReservedCashForOrder(order._id, riderId);
    }
    throw new ApiError(409, "Order was assigned to another rider");
  }
  order = assignedOrder;

  if (order.parentOrderId) {
    await Order.updateOne(
      { _id: order._id },
      {
        $push: {
          assignmentHistory: {
            rider: riderId,
            action: "accepted",
            previousStatus: "ready_for_pickup",
            timestamp: now,
          },
        },
      },
    );
  }

  await Rider.findByIdAndUpdate(riderId, {
    $set: { isAvailable: false, currentOrder: order._id },
  });

  const delivery = new Delivery({
    orderId: order._id,
    riderId: riderId,
    vendorId: order.vendor,
    customerId: order.customer,
    pickupLocation,
    dropoffLocation: order.deliveryAddress.location,
    status: "assigned",
    estimatedDuration: 30,
    pickupCode: order.pickupCode,
  });
  await delivery.save();

  emitOrderUpdate(req, order);
  emitRiderAssignment(req, order, rider);
  const io = req.app?.get?.("io");
  if (io) {
    io.to("role:rider").emit("order:taken", {
      orderId: String(order._id),
      acceptedByRiderId: String(riderId),
      status: "rider_assigned",
    });
  }

  res.json({
    success: true,
    message: "Order accepted successfully",
    data: { order },
  });
});

// ─── 11. RIDER: UPDATE ORDER STATUS ─────────────────────────
export const riderUpdateOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { status, pickupCode } = req.body;
  const riderId = req.user.id;

  let order = await Order.findOne({ _id: orderId, rider: riderId });
  if (!order) {
    throw new ApiError(404, "Order not found or not assigned to you");
  }

  // Validate pickup code when picking up
  if (status === "picked_up") {
    if (!pickupCode || pickupCode !== order.pickupCode) {
      throw new ApiError(400, "Invalid pickup code");
    }
  }

  const transitions = {
    ready_for_pickup: ["picked_up"],
    rider_assigned: ["picked_up"],
    picked_up: ["on_the_way", "delivered"],
    on_the_way: ["delivered"],
  };

  if (!transitions[order.status]?.includes(status)) {
    throw new ApiError(
      400,
      `Invalid transition from ${order.status} to ${status}`,
    );
  }
  if (status === "delivered" && order.otpVerified !== true) {
    throw new ApiError(
      400,
      "Orders must be completed with the customer delivery OTP",
      [],
      "DELIVERY_OTP_REQUIRED",
    );
  }

  if (order.parentOrderId) {
    const timelineKey = {
      picked_up: "pickedUpAt",
      on_the_way: "onTheWayAt",
      delivered: "deliveredAt",
    }[status];
    const updated = await transitionParentedSubOrder({
      orderId: order._id,
      parentOrderId: order.parentOrderId,
      expectedStatus: order.status,
      status,
      update: timelineKey ? { [`timeline.${timelineKey}`]: new Date() } : {},
    });
    if (!updated) throw new ApiError(409, "Order changed; refresh and retry");
    order = updated;
  } else {
    await order.updateOrderStatus(status);
  }
  if (status === "delivered") {
    try {
      await markCashCollectedForOrder(order, riderId);
    } catch (error) {
      throw new ApiError(409, error.message);
    }
  }

  // Update delivery record
  const delivery = await Delivery.findOne({ orderId: order._id });
  if (delivery) {
    if (status === "picked_up") {
      delivery.status = "picked_up";
      delivery.pickedUpAt = new Date();
    } else if (status === "on_the_way") {
      delivery.status = "in_transit";
    } else if (status === "delivered") {
      delivery.status = "delivered";
      delivery.deliveredAt = new Date();
    }
    await delivery.save();
  }

  if (!order.parentOrderId) await order.save();
  if (status === "delivered") {
    clearDevelopmentDeliveryOtp(order._id);
    await recordRiderDeliveryEarning(order);
    await Rider.findByIdAndUpdate(riderId, {
      isAvailable: true,
      currentOrder: null,
      $inc: { "stats.completedDeliveries": 1 },
    });
  }
  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: `Order status updated to ${status}`,
    data: { order },
  });
});

// ─── 12. CUSTOMER: GET ORDERS HISTORY ──────────────────────
export const getCustomerOrders = asyncHandler(async (req, res) => {
  if (req.userType && req.userType !== "customer") {
    throw new ApiError(403, "Customer access required");
  }
  const customerId = req.user.id || req.user._id;
  const { status, type = "all" } = req.query;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(Number.parseInt(req.query.limit, 10) || 20, 1),
    50,
  );

  const skip = (page - 1) * limit;
  const legacyFilter = { customer: customerId, parentOrderId: null };
  const parentFilter = { customer: customerId };
  if (status) {
    legacyFilter.status = status;
    parentFilter.status = status;
  } else if (type === "current") {
    const completedStatuses = ["delivered", "cancelled", "rejected"];
    legacyFilter.status = { $nin: completedStatuses };
    parentFilter.status = { $nin: completedStatuses };
  } else if (type === "past") {
    const completedStatuses = ["delivered", "cancelled", "rejected"];
    legacyFilter.status = { $in: completedStatuses };
    parentFilter.status = { $in: completedStatuses };
  }
  const [legacyOrders, parentOrders, legacyTotal, parentTotal] =
    await Promise.all([
      Order.find(legacyFilter)
        .sort({ createdAt: -1 })
        .limit(skip + limit)
        .populate("vendor", "businessName profileImage"),
      ParentOrder.find(parentFilter)
        .sort({ createdAt: -1 })
        .limit(skip + limit)
        .lean(),
      Order.countDocuments(legacyFilter),
      ParentOrder.countDocuments(parentFilter),
    ]);
  const pageOrders = [...legacyOrders, ...parentOrders]
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    .slice(skip, skip + limit);
  const orders = await hydrateMissingOrderItemImages(pageOrders);
  const total = legacyTotal + parentTotal;

  res.json({
    success: true,
    data: {
      orders,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

// ─── 13. ADMIN: GET ALL ORDERS ──────────────────────────────
export const adminGetOrders = asyncHandler(async (req, res) => {
  const { status, vendorId, riderId, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (vendorId) filter.vendor = vendorId;
  if (riderId) filter.rider = riderId;

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const orders = await Order.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate("customer", "firstName lastName phone email")
    .populate("vendor", "businessName profileImage")
    .populate("rider", "firstName lastName phone");

  const total = await Order.countDocuments(filter);

  res.json({
    success: true,
    data: {
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    },
  });
});

// ─── 14. ADMIN: GET RECENT ORDERS ───────────────────────────
export const getRecentOrders = asyncHandler(async (req, res) => {
  const { limit = 10 } = req.query;

  const orders = await Order.find({})
    .sort({ createdAt: -1 })
    .limit(parseInt(limit))
    .populate("customer", "firstName lastName phone email")
    .populate("vendor", "businessName profileImage")
    .populate("rider", "firstName lastName phone");

  res.json({
    success: true,
    data: orders,
  });
});

// ─── 15. ADMIN: GET LIVE ORDERS ─────────────────────────────
export const adminGetLiveOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({
    status: {
      $in: [
        "placed",
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "rider_assigned",
        "picked_up",
        "on_the_way",
      ],
    },
  })
    .populate("vendor", "businessName address location")
    .populate("rider", "firstName lastName phone currentLocation")
    .populate("customer", "firstName lastName phone");

  res.json({
    success: true,
    data: { orders },
  });
});

// ─── 16. ADMIN: UPDATE ORDER STATUS ───────────────────────
export const adminUpdateOrderStatus = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { status, note } = req.body;

  if (!status) {
    throw new ApiError(400, "Status is required");
  }
  if (["cancelled", "rejected"].includes(status)) {
    throw new ApiError(
      400,
      "Use the exceptional cancellation endpoint with an approval reason",
    );
  }

  let order = await Order.findById(orderId);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const normalizedNote = note?.trim();

  if (status === "cancelled" || status === "rejected") {
    order.cancellation = {
      cancelledBy: "admin",
      reason:
        normalizedNote ||
        (status === "rejected"
          ? "Order rejected by admin"
          : "Order cancelled by admin"),
      cancelledAt: new Date(),
    };
  } else if (normalizedNote) {
    order.vendorNote = normalizedNote;
  }

  if (order.parentOrderId) {
    const timelineKey = {
      confirmed: "confirmedAt",
      preparing: "preparationStartedAt",
      ready_for_pickup: "readyAt",
      rider_assigned: "riderAssignedAt",
      picked_up: "pickedUpAt",
      on_the_way: "onTheWayAt",
      delivered: "deliveredAt",
    }[status];
    const updated = await transitionParentedSubOrder({
      orderId: order._id,
      parentOrderId: order.parentOrderId,
      expectedStatus: order.status,
      status,
      update: {
        ...(timelineKey ? { [`timeline.${timelineKey}`]: new Date() } : {}),
        ...(normalizedNote ? { vendorNote: normalizedNote } : {}),
      },
    });
    if (!updated) throw new ApiError(409, "Order changed; refresh and retry");
    order = updated;
  } else {
    await order.updateOrderStatus(status);
    await order.save();
  }
  if (status === "delivered") {
    await releaseSettlementForDeliveredOrder(order._id);
  }

  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: `Order status updated to ${status}`,
    data: { order },
  });
});

// ─── 17. ADMIN: ASSIGN RIDER TO ORDER ─────────────────────
export const adminAssignOrderRider = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { riderId } = req.body;

  if (!riderId) {
    throw new ApiError(400, "Rider ID is required");
  }

  let order = await Order.findById(orderId);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (["delivered", "cancelled", "rejected"].includes(order.status)) {
    throw new ApiError(400, "This order cannot be reassigned");
  }

  if (!["ready_for_pickup", "rider_assigned"].includes(order.status)) {
    throw new ApiError(
      400,
      "Order must be ready for pickup before assigning a rider",
    );
  }

  const rider = await Rider.findById(riderId);
  if (!rider) {
    throw new ApiError(404, "Rider not found");
  }

  const previousRiderId = order.rider ? String(order.rider) : null;
  if (
    order.payment?.method === "cash" &&
    previousRiderId &&
    previousRiderId !== String(rider._id)
  ) {
    throw new ApiError(
      409,
      "A COD order with an active cash reservation cannot be reassigned to another rider.",
    );
  }

  let cashReservation = null;
  if (order.payment?.method === "cash") {
    cashReservation = await reserveCashForOrder(order, rider._id);
  }

  let assignmentCommitted = false;
  try {
    let assigned;
    if (order.parentOrderId && order.status === "ready_for_pickup") {
      assigned = await transitionParentedSubOrder({
        orderId: order._id,
        parentOrderId: order.parentOrderId,
        expectedStatus: "ready_for_pickup",
        status: "rider_assigned",
        update: {
          rider: rider._id,
          "timeline.riderAssignedAt": new Date(),
        },
      });
    } else if (order.parentOrderId) {
      assigned = await Order.findOneAndUpdate(
        {
          _id: order._id,
          parentOrderId: order.parentOrderId,
          status: "rider_assigned",
          rider: order.rider || null,
        },
        { $set: { rider: rider._id } },
        { returnDocument: "after", runValidators: true },
      );
    } else {
      assigned = await Order.findOneAndUpdate(
        {
          _id: order._id,
          status: order.status,
          rider: order.rider || null,
        },
        {
          $set: {
            rider: rider._id,
            ...(order.status === "ready_for_pickup"
              ? {
                  status: "rider_assigned",
                  "timeline.riderAssignedAt": new Date(),
                }
              : {}),
          },
        },
        { returnDocument: "after", runValidators: true },
      );
    }
    if (!assigned) throw new ApiError(409, "Order changed; refresh and retry");
    order = assigned;
    assignmentCommitted = true;
  } catch (error) {
    if (cashReservation && !assignmentCommitted && !previousRiderId) {
      await releaseReservedCashForOrder(order._id, rider._id);
    }
    throw error;
  }

  const existingDelivery = await Delivery.findOne({ orderId: order._id });
  if (!existingDelivery) {
    const vendor =
      order.vendorType === "tiffinHouse"
        ? await TiffinHouse.findById(order.vendor)
        : await Vendor.findById(order.vendor);
    const pickupLocation =
      order.vendorType === "tiffinHouse"
        ? vendor?.location
        : vendor?.address?.location;
    const delivery = new Delivery({
      orderId: order._id,
      riderId: rider._id,
      vendorId: order.vendor,
      customerId: order.customer,
      pickupLocation: pickupLocation || null,
      dropoffLocation: order.deliveryAddress?.location || null,
      status: "assigned",
      estimatedDuration: 30,
      pickupCode: order.pickupCode,
    });
    await delivery.save();
  } else {
    existingDelivery.riderId = rider._id;
    await existingDelivery.save();
  }

  emitOrderUpdate(req, order);
  emitRiderAssignment(
    req,
    order,
    rider,
    Boolean(previousRiderId && previousRiderId !== String(rider._id)),
  );

  res.json({
    success: true,
    message: "Rider assigned successfully",
    data: { order },
  });
});

// ─── 18. ADMIN: CANCEL ORDER ───────────────────────────────
export const adminCancelOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { reason } = req.body;

  const reasonText = reason?.trim();
  if (!reasonText || reasonText.length < 5) {
    throw new ApiError(
      400,
      "A cancellation reason of at least 5 characters is required",
    );
  }

  const parent = await ParentOrder.findById(orderId);
  if (parent) {
    const subOrders = await Order.find({
      _id: { $in: parent.subOrders },
      status: {
        $in: [
          "placed",
          "confirmed",
          "preparing",
          "ready_for_pickup",
          "rider_assigned",
          "picked_up",
          "on_the_way",
        ],
      },
    });
    if (!subOrders.length)
      throw new ApiError(400, "No cancellable vendor orders");
    const cancelledSubOrders = [];
    const refunds = [];
    for (const subOrder of subOrders) {
      const cancelledSubOrder = await transitionParentedSubOrder({
        orderId: subOrder._id,
        parentOrderId: parent._id,
        expectedStatus: subOrder.status,
        status: "cancelled",
        update: {
          cancellation: {
            cancelledBy: "admin",
            reason: reasonText,
            cancelledAt: new Date(),
          },
        },
      });
      if (!cancelledSubOrder) continue;
      cancelledSubOrders.push(cancelledSubOrder);
      const delivery = await Delivery.findOne({
        orderId: cancelledSubOrder._id,
      });
      if (delivery) {
        delivery.status = "cancelled";
        await delivery.save();
      }
      if (cancelledSubOrder.rider) {
        await releaseReservedCashForOrder(
          cancelledSubOrder._id,
          cancelledSubOrder.rider,
        );
      }
      const refund = await requestRefundForOrder(cancelledSubOrder, {
        reason: reasonText,
        initiatedBy: "admin",
      });
      if (refund) refunds.push(refund);
    }
    const updatedParent = await refreshParentOrderStatus(parent._id);
    await createAuditLog({
      actor: {
        id: req.admin._id,
        type: "admin",
        name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
        email: req.admin.email,
      },
      action: "cancel",
      module: "order",
      target: {
        id: parent._id,
        type: "parent_order",
        name: parent.orderNumber || String(parent._id),
      },
      description: reasonText,
      req,
      metadata: {
        cancelledSubOrderIds: cancelledSubOrders.map((order) => order._id),
        refundIds: refunds.map((refund) => refund._id),
        exceptionalCancellation: true,
      },
    });
    return res.json({
      success: true,
      message: "Admin-approved cancellation processed per vendor sub-order",
      data: { order: updatedParent, subOrders: cancelledSubOrders, refunds },
    });
  }

  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      status: {
        $in: [
          "placed",
          "confirmed",
          "preparing",
          "ready_for_pickup",
          "rider_assigned",
          "picked_up",
          "on_the_way",
        ],
      },
    },
    {
      $set: {
        status: "cancelled",
        cancellation: {
          cancelledBy: "admin",
          reason: reasonText,
          cancelledAt: new Date(),
        },
      },
    },
    { returnDocument: "after", runValidators: true },
  );
  if (!order) {
    const exists = await Order.exists({ _id: orderId });
    if (!exists) throw new ApiError(404, "Order not found");
    throw new ApiError(400, "This order cannot be cancelled");
  }

  const delivery = await Delivery.findOne({ orderId: order._id });
  if (delivery) {
    delivery.status = "cancelled";
    await delivery.save();
  }
  if (order.rider) {
    await releaseReservedCashForOrder(order._id, order.rider);
  }
  const refund = await requestRefundForOrder(order, {
    reason: reasonText,
    initiatedBy: "admin",
  });
  if (order.parentOrderId) {
    await refreshParentOrderStatus(order.parentOrderId);
  }
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "cancel",
    module: "order",
    target: {
      id: order._id,
      type: "order",
      name: order.orderNumber || String(order._id),
    },
    description: reasonText,
    req,
    metadata: { refundId: refund?._id || null, exceptionalCancellation: true },
  });

  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: refund
      ? "Order cancelled; any online refund is pending provider confirmation"
      : "Order cancelled successfully",
    data: { order, refund },
  });
});

// ─── 16. SERVICE AREA CONTROLLERS ───────────────────────────

// ─── Get all service areas ──────────────────────────────
export const getServiceAreas = asyncHandler(async (req, res) => {
  const { isActive, search } = req.query;
  const filter = {};
  if (isActive !== undefined) filter.isActive = isActive === "true";
  if (search) {
    filter.name = { $regex: search, $options: "i" };
  }

  const areas = await ServiceArea.find(filter)
    .populate("createdBy", "firstName lastName email")
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    data: { areas },
  });
});

// ─── Get single service area ────────────────────────────
export const getServiceAreaById = asyncHandler(async (req, res) => {
  const { areaId } = req.params;
  const area = await ServiceArea.findById(areaId).populate(
    "createdBy",
    "firstName lastName email",
  );
  if (!area) throw new ApiError(404, "Service area not found");

  res.json({
    success: true,
    data: { area },
  });
});

// ─── Create a service area ──────────────────────────────
export const createServiceArea = asyncHandler(async (req, res) => {
  const {
    name,
    latitude,
    longitude,
    radius,
    deliveryCharge,
    minOrderAmount,
    estimatedDeliveryTime,
  } = req.body;

  if (!name) throw new ApiError(400, "Service area name is required");
  if (latitude === undefined || longitude === undefined) {
    throw new ApiError(400, "Latitude and longitude are required");
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  const radiusMetres = Number(radius ?? 5000);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new ApiError(400, "Latitude or longitude is invalid");
  }
  if (!Number.isSafeInteger(radiusMetres) || radiusMetres < 100 || radiusMetres > 50000) {
    throw new ApiError(400, "radius must be between 100 and 50000 metres");
  }

  const existing = await ServiceArea.findOne({
    name: { $regex: new RegExp(`^${name}$`, "i") },
  });
  if (existing) {
    throw new ApiError(400, "Service area with this name already exists");
  }

  const area = new ServiceArea({
    name,
    location: {
      type: "Point",
      coordinates: [parseFloat(longitude), parseFloat(latitude)],
    },
    radius: radius || 5000,
    deliveryCharge: deliveryCharge || 0,
    minOrderAmount: minOrderAmount || 0,
    estimatedDeliveryTime: estimatedDeliveryTime || 30,
    createdBy: req.admin._id,
  });

  await area.save();

  res.status(201).json({
    success: true,
    message: "Service area created successfully",
    data: { area },
  });
});

// ─── Update a service area ──────────────────────────────
export const updateServiceArea = asyncHandler(async (req, res) => {
  const { areaId } = req.params;
  const updates = req.body;

  const area = await ServiceArea.findById(areaId);
  if (!area) throw new ApiError(404, "Service area not found");

  if (updates.latitude !== undefined || updates.longitude !== undefined) {
    const lat = Number(updates.latitude);
    const lng = Number(updates.longitude);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      throw new ApiError(400, "Latitude or longitude is invalid");
    }
  }
  if (updates.radius !== undefined) {
    const radius = Number(updates.radius);
    if (!Number.isSafeInteger(radius) || radius < 100 || radius > 50000) {
      throw new ApiError(400, "radius must be between 100 and 50000 metres");
    }
  }

  if (updates.latitude !== undefined && updates.longitude !== undefined) {
    updates.location = {
      type: "Point",
      coordinates: [
        parseFloat(updates.longitude),
        parseFloat(updates.latitude),
      ],
    };
    delete updates.latitude;
    delete updates.longitude;
  }

  if (updates.name && updates.name !== area.name) {
    const existing = await ServiceArea.findOne({
      name: { $regex: new RegExp(`^${updates.name}$`, "i") },
      _id: { $ne: areaId },
    });
    if (existing) {
      throw new ApiError(400, "Service area with this name already exists");
    }
  }

  Object.assign(area, updates);
  await area.save();

  res.json({
    success: true,
    message: "Service area updated successfully",
    data: { area },
  });
});

// ─── Delete a service area ──────────────────────────────
export const deleteServiceArea = asyncHandler(async (req, res) => {
  const { areaId } = req.params;

  const area = await ServiceArea.findById(areaId);
  if (!area) throw new ApiError(404, "Service area not found");

  await area.deleteOne();

  res.json({
    success: true,
    message: "Service area deleted successfully",
  });
});

// ─── Toggle active status ──────────────────────────────
export const toggleServiceAreaStatus = asyncHandler(async (req, res) => {
  const { areaId } = req.params;
  const { isActive } = req.body;

  const area = await ServiceArea.findById(areaId);
  if (!area) throw new ApiError(404, "Service area not found");

  area.isActive = isActive !== undefined ? isActive : !area.isActive;
  await area.save();

  res.json({
    success: true,
    message: `Service area ${area.isActive ? "activated" : "deactivated"}`,
    data: { area },
  });
});

// ─── Check location coverage ────────────────────────────
export const checkServiceAreaCoverage = asyncHandler(async (req, res) => {
  const { latitude, longitude } = req.query;

  if (latitude === undefined || longitude === undefined) {
    throw new ApiError(400, "Latitude and longitude are required");
  }

  const coordinates = validateCoordinates(latitude, longitude);
  if (!coordinates) throw new ApiError(400, "Invalid coordinates");
  const area = await findServiceAreaForLocation({
    type: "Point",
    coordinates: [coordinates.longitude, coordinates.latitude],
  });

  res.json({
    success: true,
    data: {
      isCovered: !!area,
      area: area || null,
    },
  });
});

// ─── (Legacy) Vendor respond order – kept for backward compatibility ──
// export const vendorRespondOrder = asyncHandler(async (req, res) => {
//   // This is already present in your code; you can keep it or deprecate it.
//   // We'll keep it for now.
//   const { orderId } = req.params;
//   const { action, reason } = req.body;
//   const vendorId = req.user.id;

//   const order = await Order.findOne({ _id: orderId, vendor: vendorId });
//   if (!order) {
//     throw new ApiError(404, "Order not found");
//   }

//   const validActions = ["accept", "reject", "preparing", "ready"];
//   if (!validActions.includes(action)) {
//     throw new ApiError(400, "Invalid action");
//   }

//   const currentStatus = order.status;

//   if (action === "accept") {
//     if (currentStatus !== "placed") {
//       throw new ApiError(400, "Order already processed");
//     }
//     await order.updateOrderStatus("confirmed");
//     emitOrderUpdate(req, order);
//     res.json({ success: true, message: "Order accepted", data: { order } });
//   } else if (action === "reject") {
//     if (currentStatus !== "placed") {
//       throw new ApiError(400, "Order already processed");
//     }
//     order.status = "rejected";
//     order.cancellation = {
//       cancelledBy: "vendor",
//       reason: reason || "Vendor rejected the order",
//       cancelledAt: new Date(),
//     };
//     await order.save();
//     emitOrderUpdate(req, order);
//     res.json({ success: true, message: "Order rejected", data: { order } });
//   } else if (action === "preparing") {
//     if (currentStatus !== "confirmed" && currentStatus !== "placed") {
//       throw new ApiError(400, "Order must be confirmed before preparing");
//     }
//     await order.updateOrderStatus("preparing");
//     emitOrderUpdate(req, order);
//     res.json({
//       success: true,
//       message: "Order is being prepared",
//       data: { order },
//     });
//   } else if (action === "ready") {
//     if (currentStatus !== "preparing") {
//       throw new ApiError(400, "Order must be preparing before marking ready");
//     }
//     await order.updateOrderStatus("ready_for_pickup");

//     const vendor = await Vendor.findById(vendorId);
//     if (vendor?.address?.location?.coordinates) {
//       const rider = await findNearbyRiders(
//         vendor.address.location.coordinates,
//         2,
//         vendorId,
//       );
//       if (rider) {
//         order.rider = rider._id;
//         await order.updateOrderStatus("rider_assigned");
//         const delivery = new Delivery({
//           orderId: order._id,
//           riderId: rider._id,
//           vendorId: vendorId,
//           customerId: order.customer,
//           pickupLocation: vendor.address.location,
//           dropoffLocation: order.deliveryAddress.location,
//           status: "assigned",
//           estimatedDuration: 30,
//           pickupCode: order.pickupCode,
//         });
//         await delivery.save();
//       }
//     }

//     await order.save();
//     emitOrderUpdate(req, order);
//     res.json({
//       success: true,
//       message: "Order ready for pickup",
//       data: { order },
//     });
//   }
// });

export const vendorRespondOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { action, reason } = req.body;
  const vendorId = req.user.id;

  const order = await Order.findOne({ _id: orderId, vendor: vendorId });
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const validActions = ["accept", "reject", "preparing", "ready"];
  if (!validActions.includes(action)) {
    throw new ApiError(400, "Invalid action");
  }

  const currentStatus = order.status;

  if (action === "accept") {
    if (currentStatus !== "placed") {
      throw new ApiError(400, "Order already processed");
    }
    await order.updateOrderStatus("confirmed");
    emitOrderUpdate(req, order);
    return res.json({
      success: true,
      message: "Order accepted",
      data: { order },
    });
  }

  if (action === "reject") {
    if (currentStatus !== "placed") {
      throw new ApiError(400, "Order already processed");
    }
    order.status = "rejected";
    order.cancellation = {
      cancelledBy: "vendor",
      reason: reason || "Vendor rejected the order",
      cancelledAt: new Date(),
    };
    await order.save();
    emitOrderUpdate(req, order);
    return res.json({
      success: true,
      message: "Order rejected",
      data: { order },
    });
  }

  if (action === "preparing") {
    if (currentStatus !== "confirmed" && currentStatus !== "placed") {
      throw new ApiError(400, "Order must be confirmed before preparing");
    }
    await order.updateOrderStatus("preparing");
    emitOrderUpdate(req, order);
    return res.json({
      success: true,
      message: "Order is being prepared",
      data: { order },
    });
  }

  if (action === "ready") {
    if (currentStatus !== "preparing") {
      throw new ApiError(400, "Order must be preparing before marking ready");
    }

    // ─── Mark order as ready & issue customer delivery OTP ──
    await order.updateOrderStatus("ready_for_pickup");
    const otpResult = await issueCustomerDeliveryOtp(order);

    // Auto‑assign rider (optional)
    const vendor = await Vendor.findById(vendorId);
    let assignedRider = null;
    if (vendor?.address?.location?.coordinates) {
      const rider = await findNearbyRiders(
        vendor.address.location.coordinates,
        2,
        vendorId,
        { requireCodClearance: order.payment?.method === "cash" },
      );
      if (rider) {
        const assignedOrder = await autoAssignReadyOrder({
          order,
          rider,
          pickupLocation: vendor.address.location,
        });
        if (assignedOrder) {
          order = assignedOrder;
          assignedRider = rider;
        }
      }
    }

    emitOrderUpdate(req, order);
    const io = req.app?.get?.("io");
    if (assignedRider) {
      emitRiderAssignment(req, order, assignedRider);
    } else if (io && order.status === "ready_for_pickup") {
      io.to("role:rider").emit("order:available", {
        orderId: order._id,
        orderNumber: order.orderNumber,
        vendor: order.vendor,
      });
    }
    return res.json({
      success: true,
      message: "Order ready for pickup",
      data: {
        order,
        deliveryOtpStatus: otpResult.deliveryStatus,
      },
    });
  }
});
// ─── RIDER: COMPLETE ORDER WITH OTP ──────────────────────
export const riderCompleteOrderWithOTP = asyncHandler(async (req, res) => {
  const { orderId, otp } = req.body;
  if (!orderId || !isValidDeliveryOtp(otp)) {
    throw new ApiError(400, "Order ID and a valid 6-digit OTP are required");
  }

  const riderId = req.user.id;
  const order = await Order.findOne({ _id: orderId, rider: riderId }).select(
    "+deliveryOTP +deliveryOTPExpires +deliveryOTPAttempts",
  );

  if (!order) throw new ApiError(404, "Order not assigned to you");

  if (!["picked_up", "on_the_way"].includes(order.status)) {
    throw new ApiError(400, "Order is not in transit yet");
  }

  if (order.otpVerified) {
    throw new ApiError(400, "OTP already verified for this order");
  }

  if (Number(order.deliveryOTPAttempts || 0) >= DELIVERY_OTP_MAX_ATTEMPTS) {
    throw new ApiError(
      429,
      "Too many incorrect OTP attempts. Please resend the delivery OTP.",
      [],
      "DELIVERY_OTP_ATTEMPTS_EXCEEDED",
    );
  }

  const now = new Date();
  if (
    !order.deliveryOTP ||
    !order.deliveryOTPExpires ||
    new Date(order.deliveryOTPExpires) <= now
  ) {
    throw new ApiError(
      400,
      "Delivery OTP is missing or expired. Please resend the OTP.",
      [],
      "DELIVERY_OTP_EXPIRED",
    );
  }

  if (!deliveryOtpMatches(otp, order.deliveryOTP)) {
    const failed = await Order.findOneAndUpdate(
      {
        _id: order._id,
        rider: riderId,
        otpVerified: false,
        deliveryOTP: order.deliveryOTP,
      },
      { $inc: { deliveryOTPAttempts: 1 } },
      { returnDocument: "after" },
    ).select("+deliveryOTPAttempts");

    const attempts = Number(failed?.deliveryOTPAttempts || 0);
    if (attempts >= DELIVERY_OTP_MAX_ATTEMPTS) {
      await Order.updateOne(
        { _id: order._id, deliveryOTP: order.deliveryOTP },
        { $set: { deliveryOTP: null, deliveryOTPExpires: null } },
      );
      throw new ApiError(
        429,
        "Too many incorrect OTP attempts. Please resend the delivery OTP.",
        [],
        "DELIVERY_OTP_ATTEMPTS_EXCEEDED",
      );
    }

    const remaining = Math.max(DELIVERY_OTP_MAX_ATTEMPTS - attempts, 0);
    throw new ApiError(
      400,
      `Invalid delivery OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      [],
      "DELIVERY_OTP_INVALID",
    );
  }

  // Atomic guard prevents duplicate delivery completion on concurrent requests.
  const verifiedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      rider: riderId,
      status: { $in: ["picked_up", "on_the_way"] },
      otpVerified: false,
      deliveryOTP: order.deliveryOTP,
      deliveryOTPExpires: { $gt: now },
    },
    {
      $set: {
        otpVerified: true,
        status: "delivered",
        "timeline.deliveredAt": now,
        deliveryOTP: null,
        deliveryOTPExpires: null,
        deliveryOTPAttempts: 0,
        deliveryOTPVerifiedAt: now,
        deliveryOTPVerifiedBy: riderId,
      },
    },
    { returnDocument: "after" },
  );

  if (!verifiedOrder) {
    throw new ApiError(409, "Order already delivered or OTP expired. Please refresh.");
  }

  try {
    await markCashCollectedForOrder(verifiedOrder, riderId);
  } catch (error) {
    throw new ApiError(409, error.message);
  }

  clearDevelopmentDeliveryOtp(verifiedOrder._id);
  const earningResult = await recordRiderDeliveryEarning(verifiedOrder);
  await Rider.findByIdAndUpdate(riderId, {
    isAvailable: true,
    currentOrder: null,
    $inc: { "stats.completedDeliveries": 1 },
  });

  // Update Delivery record
  await Delivery.findOneAndUpdate(
    { orderId: verifiedOrder._id },
    { status: "delivered", deliveredAt: now },
  );

  emitOrderUpdate(req, verifiedOrder);

  res.json({
    success: true,
    message: "Order delivered successfully",
    data: {
      order: verifiedOrder,
      earningPaise: earningResult?.amountPaise ?? null,
    },
  });
});

// ─── RIDER/CUSTOMER: RESEND DELIVERY OTP ─────────────────
export const resendDeliveryOtp = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  const order = await Order.findById(orderId).select(
    "+deliveryOTPLastSentAt +deliveryOTPAttempts",
  );
  if (!order) throw new ApiError(404, "Order not found");

  const userId = String(req.user.id || req.user._id);
  const isAssignedRider =
    req.userType === "rider" && String(order.rider || "") === userId;
  const isOwningCustomer =
    req.userType === "customer" && String(order.customer || "") === userId;

  if (!isAssignedRider && !isOwningCustomer) {
    throw new ApiError(403, "Not authorized to resend OTP for this order");
  }

  if (!["ready_for_pickup", "rider_assigned", "picked_up", "on_the_way"].includes(order.status)) {
    throw new ApiError(400, "Delivery OTP can only be resent for active deliveries");
  }

  if (order.otpVerified) {
    throw new ApiError(400, "Delivery OTP is already verified for this order");
  }

  const result = await issueCustomerDeliveryOtp(order, { resend: true });

  res.json({
    success: true,
    message:
      result.deliveryStatus === "sent"
        ? "A new delivery OTP has been sent to the customer."
        : result.deliveryStatus === "development_only"
          ? "Delivery OTP generated in development mode (SMS unavailable)."
          : "Delivery OTP could not be delivered via SMS. Please check SMS configuration.",
    data: {
      orderId: order._id,
      deliveryOtpStatus: result.deliveryStatus,
      deliveryOtpError: result.deliveryError || undefined,
      expiresAt: result.expiresAt,
    },
  });
});

// ─── RIDER: REPORT FAILED DELIVERY ATTEMPT ───────────────
export const riderReportDeliveryFailure = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { reason, notes = "" } = req.body || {};
  const riderId = req.user.id;

  if (!reason || String(reason).trim().length < 3) {
    throw new ApiError(400, "Please provide a reason for the failed delivery attempt");
  }

  const order = await Order.findOne({ _id: orderId, rider: riderId });
  if (!order) throw new ApiError(404, "Order not assigned to you");

  if (!["picked_up", "on_the_way"].includes(order.status)) {
    throw new ApiError(400, "Failed delivery can only be reported while in transit");
  }

  const now = new Date();
  order.deliveryFailure = {
    reason: String(reason).trim().slice(0, 120),
    notes: String(notes).trim().slice(0, 500),
    reportedAt: now,
    reportedBy: riderId,
  };
  await order.save();

  await Delivery.findOneAndUpdate(
    { orderId: order._id },
    { status: "failed", failureReason: order.deliveryFailure.reason },
  );

  emitOrderUpdate(req, order);

  res.json({
    success: true,
    message: "Delivery issue reported. Support will follow up.",
    data: { order },
  });
});
