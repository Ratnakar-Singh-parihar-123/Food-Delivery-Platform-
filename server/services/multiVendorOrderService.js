import mongoose from "mongoose";
import Coupon from "../models/coupon.js";
import MenuItem from "../models/MenuItem.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import Tiffin from "../models/Tiffin.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Vendor from "../models/vendor.js";
import {
  calculateOrderFinancialSnapshot,
  calculateRiderEarningPaise,
  getFinancialSettingsAt,
} from "./financialConfigurationService.js";
import { calculateRoadRoute } from "./deliveryRouteService.js";
import {
  allocateProportionalPaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";
import {
  generateOrderNumber,
  isVendorServiceable,
} from "../utils/geoUtils.js";
import { ApiError } from "../utils/ApiError.js";
import { resolveMenuAddOnSnapshot } from "./menuAddOnService.js";
import { getEffectiveCodStatus } from "./vendorOperationsService.js";
import { getRazorpayGatewayStatus } from "./paymentService.js";

const badRequest = (message) => new ApiError(400, message);

const ORDERABLE_STATUSES = [
  "placed",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "rider_assigned",
  "picked_up",
  "on_the_way",
  "delivered",
  "cancelled",
  "rejected",
];
const TERMINAL_STATUSES = new Set(["delivered", "cancelled", "rejected"]);
const CANCELLATION_STATUSES = new Set(["cancelled", "rejected"]);
const PARENTED_TRANSITIONS = {
  placed: ["confirmed", "preparing", "cancelled", "rejected"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready_for_pickup", "cancelled"],
  ready_for_pickup: ["rider_assigned", "picked_up", "cancelled"],
  rider_assigned: ["picked_up", "cancelled"],
  picked_up: ["on_the_way", "delivered"],
  on_the_way: ["delivered"],
};

export const deriveParentOrderStatus = (statuses) => {
  if (!Array.isArray(statuses) || statuses.length === 0) return "placed";
  if (statuses.every((status) => status === "delivered")) return "delivered";
  if (statuses.every((status) => CANCELLATION_STATUSES.has(status))) {
    return "cancelled";
  }
  if (
    statuses.some((status) => CANCELLATION_STATUSES.has(status)) &&
    statuses.some((status) => !CANCELLATION_STATUSES.has(status))
  ) {
    return "partially_cancelled";
  }
  if (statuses.includes("placed")) return "placed";
  const activeStatuses = statuses.filter(
    (status) => !TERMINAL_STATUSES.has(status),
  );
  if (!activeStatuses.length) return "delivered";
  const rank = [
    "placed",
    "confirmed",
    "preparing",
    "ready_for_pickup",
    "rider_assigned",
    "picked_up",
    "on_the_way",
  ];
  return rank.reduce(
    (earliest, status) =>
      activeStatuses.includes(status) &&
      rank.indexOf(status) < rank.indexOf(earliest)
        ? status
        : earliest,
    "on_the_way",
  );
};

export const refreshParentOrderStatus = async (parentOrderId) => {
  if (!parentOrderId) return null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const parent = await ParentOrder.findById(parentOrderId)
      .select("subOrders status statusRevision")
      .lean();
    if (!parent) return null;
    const subOrders = await Order.find({ _id: { $in: parent.subOrders } })
      .select("status")
      .lean();
    const status = deriveParentOrderStatus(
      subOrders.map((order) => order.status),
    );
    const updated = await ParentOrder.findOneAndUpdate(
      { _id: parentOrderId, statusRevision: parent.statusRevision || 0 },
      {
        $set: { status },
        $inc: { statusRevision: 1 },
      },
      { returnDocument: "after" },
    );
    if (updated) return updated;
  }
  throw new ApiError(
    409,
    "Parent order status changed repeatedly; retry reconciliation",
  );
};

export const transitionParentedSubOrder = async ({
  orderId,
  vendorId,
  vendorType,
  parentOrderId,
  customerId,
  expectedStatus,
  status,
  deadlineAfter,
  deadlineBefore,
  update = {},
}) => {
  if (!PARENTED_TRANSITIONS[expectedStatus]?.includes(status)) {
    throw new ApiError(
      409,
      `Invalid sub-order transition from ${expectedStatus} to ${status}`,
    );
  }
  const session = await mongoose.startSession();
  let transitioned = null;
  try {
    await session.withTransaction(async () => {
      transitioned = null;
      const filter = {
        _id: orderId,
        parentOrderId: { $ne: null },
        status: expectedStatus,
      };
      if (parentOrderId) filter.parentOrderId = parentOrderId;
      if (customerId) filter.customer = customerId;
      if (vendorId) filter.vendor = vendorId;
      if (vendorType) filter.vendorType = vendorType;
      if (deadlineAfter) {
        filter.$or = [
          { vendorAcceptanceDeadlineAt: null },
          { vendorAcceptanceDeadlineAt: { $gt: deadlineAfter } },
        ];
      }
      if (deadlineBefore) {
        filter.vendorAcceptanceDeadlineAt = { $lte: deadlineBefore };
      }
      const order = await Order.findOneAndUpdate(
        filter,
        { $set: { ...update, status } },
        { returnDocument: "after", runValidators: true, session },
      );
      if (!order) return;
      const parent = await ParentOrder.findById(order.parentOrderId).session(
        session,
      );
      if (!parent || ["cancelled", "delivered"].includes(parent.status)) {
        throw new ApiError(409, "Parent order is no longer active");
      }
      const subOrders = await Order.find({ _id: { $in: parent.subOrders } })
        .select("status")
        .session(session)
        .lean();
      const parentStatus = deriveParentOrderStatus(
        subOrders.map((subOrder) => subOrder.status),
      );
      const parentUpdated = await ParentOrder.updateOne(
        { _id: parent._id, statusRevision: parent.statusRevision },
        {
          $set: { status: parentStatus },
          $inc: { statusRevision: 1 },
        },
        { session },
      );
      if (parentUpdated.modifiedCount !== 1) {
        throw new ApiError(409, "Parent order changed during sub-order update");
      }
      transitioned = order;
    });
  } finally {
    await session.endSession();
  }
  return transitioned;
};

export const cancelUnacceptedParentSubOrder = async ({
  parentOrderId,
  subOrderId,
  customerId,
  reason,
}) =>
  transitionParentedSubOrder({
    orderId: subOrderId,
    parentOrderId,
    customerId,
    vendorType: undefined,
    expectedStatus: "placed",
    status: "cancelled",
    update: {
      cancellation: {
        cancelledBy: "customer",
        reason,
        cancelledAt: new Date(),
      },
    },
  });

const vendorLocation = (vendor, vendorType) =>
  vendorType === "tiffinHouse"
    ? vendor.location?.coordinates
    : vendor.address?.location?.coordinates;

const vendorRouteKey = (group) => `${group.vendorType}:${String(group.vendorId)}`;

const sameCoordinates = (left, right) =>
  Array.isArray(left) &&
  Array.isArray(right) &&
  left.length === 2 &&
  right.length === 2 &&
  Number(left[0]) === Number(right[0]) &&
  Number(left[1]) === Number(right[1]);

const assertVendorAvailable = (vendor, vendorType) => {
  if (
    !vendor ||
    (vendorType === "vendor" && !vendor.isActive) ||
    (vendorType === "tiffinHouse" &&
      (vendor.approvalStatus !== "approved" || !vendor.isActive))
  ) {
    throw badRequest("A selected vendor is unavailable");
  }
  if (
    !vendor.isOnline ||
    (vendorType === "vendor" && !vendor.acceptingOrders) ||
    (vendorType === "vendor" && vendor.availabilityRestriction?.restricted)
  ) {
    throw badRequest(`${vendor.businessName} is not accepting orders`);
  }
  if (!vendorLocation(vendor, vendorType)) {
    throw badRequest(`${vendor.businessName} has no delivery location`);
  }
};

// const normalizeGroups = (groups) => {
//   if (!Array.isArray(groups) || groups.length < 2 || groups.length > 10) {
//     throw badRequest("Multi-vendor checkout requires 2 to 10 vendors");
//   }
//   const seen = new Set();
//   return groups.map((group) => {
//     if (!group || typeof group !== "object") {
//       throw badRequest("Vendor groups must be objects");
//     }
//     const vendorType = group.vendorType || "vendor";
//     if (!["vendor", "tiffinHouse"].includes(vendorType)) {
//       throw badRequest("vendorType must be vendor or tiffinHouse");
//     }
//     if (!mongoose.Types.ObjectId.isValid(group.vendorId)) {
//       throw badRequest("Every vendor must have a valid ID");
//     }
//     const vendorKey = `${vendorType}:${String(group.vendorId)}`;
//     if (seen.has(vendorKey)) throw badRequest("Each vendor may appear only once");
//     seen.add(vendorKey);
//     if (!Array.isArray(group.items) || !group.items.length || group.items.length > 100) {
//       throw badRequest("Each vendor order must contain between 1 and 100 items");
//     }
//     return { vendorId: group.vendorId, vendorType, items: group.items };
//   });
// };

const normalizeGroups = (groups) => {
  if (!Array.isArray(groups) || groups.length < 1 || groups.length > 10) {
    throw badRequest("Checkout requires between 1 and 10 vendors");
  }

  const seen = new Set();

  return groups.map((group) => {
    if (!group || typeof group !== "object") {
      throw badRequest("Vendor groups must be objects");
    }

    const vendorType = group.vendorType || "vendor";

    if (!["vendor", "tiffinHouse"].includes(vendorType)) {
      throw badRequest("vendorType must be vendor or tiffinHouse");
    }

    if (!mongoose.Types.ObjectId.isValid(group.vendorId)) {
      throw badRequest("Every vendor must have a valid ID");
    }

    const vendorKey = `${vendorType}:${String(group.vendorId)}`;

    if (seen.has(vendorKey)) {
      throw badRequest("Each vendor may appear only once");
    }

    seen.add(vendorKey);

    if (
      !Array.isArray(group.items) ||
      !group.items.length ||
      group.items.length > 100
    ) {
      throw badRequest(
        "Each vendor order must contain between 1 and 100 items",
      );
    }

    return {
      vendorId: group.vendorId,
      vendorType,
      items: group.items,
    };
  });
};

export const normalizeDeliveryAddress = (address) => {
  if (!address || typeof address !== "object") {
    throw badRequest("Delivery address is required");
  }

  const name = (address.name || address.fullName || "").trim();
  const phone = (address.phone || "").trim();
  const addressLine = (address.addressLine || address.address || "").trim();
  const city = (address.city || "").trim();
  const state = (address.state || "").trim();
  const pincode = (address.pincode || "").trim();
  const landmark = (address.landmark || "").trim();

  if (!name) throw badRequest("Delivery contact name is required");
  if (!phone) throw badRequest("Delivery phone number is required");
  if (!addressLine) throw badRequest("Street address line is required");
  if (!city) throw badRequest("City is required");
  if (!pincode) throw badRequest("Pincode is required");

  let coordinates;
  if (
    Array.isArray(address.location?.coordinates) &&
    address.location.coordinates.length === 2
  ) {
    coordinates = [
      Number(address.location.coordinates[0]),
      Number(address.location.coordinates[1]),
    ];
  } else if (
    address.longitude !== undefined &&
    address.latitude !== undefined &&
    address.longitude !== null &&
    address.latitude !== null
  ) {
    coordinates = [Number(address.longitude), Number(address.latitude)];
  }

  if (
    !coordinates ||
    !Number.isFinite(coordinates[0]) ||
    !Number.isFinite(coordinates[1]) ||
    coordinates[0] < -180 ||
    coordinates[0] > 180 ||
    coordinates[1] < -90 ||
    coordinates[1] > 90 ||
    (coordinates[0] === 0 && coordinates[1] === 0)
  ) {
    throw badRequest("Valid map delivery location coordinates are required");
  }

  return {
    name,
    phone,
    addressLine,
    landmark,
    city,
    state: state || city,
    pincode,
    location: {
      type: "Point",
      coordinates,
    },
  };
};

const loadVendor = async (group, session) => {
  const Model = group.vendorType === "tiffinHouse" ? TiffinHouse : Vendor;
  const query = Model.findById(group.vendorId);
  if (session) query.session(session);
  const vendor = await query;
  assertVendorAvailable(vendor, group.vendorType);
  return vendor;
};

const buildItems = async (group, session) => {
  let itemTotalPaise = 0;
  const items = [];
  for (const requestedItem of group.items) {
    const productId =
      requestedItem.productId || requestedItem.id || requestedItem._id;
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      throw badRequest("Every item must have a valid product ID");
    }
    const Model = group.vendorType === "tiffinHouse" ? Tiffin : MenuItem;
    const query = Model.findById(productId);
    if (session) query.session(session);
    const product = await query;
    const productVendorId =
      group.vendorType === "tiffinHouse"
        ? product?.tiffinHouse
        : product?.vendorId;
    if (
      !product ||
      !product.isAvailable ||
      String(productVendorId) !== String(group.vendorId)
    ) {
      throw badRequest(
        `Item ${product?.name || "unknown"} is not available from this vendor`,
      );
    }
    const quantity =
      requestedItem.quantity === undefined ? 1 : Number(requestedItem.quantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
      throw badRequest("Item quantities must be integers between 1 and 100");
    }
    const unitPricePaise = toPaise(product.price);
    const addonSnapshot =
      group.vendorType === "tiffinHouse"
        ? { addonTotalPaise: 0, addons: [], customMessage: "" }
        : resolveMenuAddOnSnapshot({
            menuItem: product,
            selectedAddons: requestedItem.addons,
            itemQuantity: quantity,
            customMessage: requestedItem.customMessage,
          });
    const totalPricePaise =
      unitPricePaise * quantity + addonSnapshot.addonTotalPaise;
    if (!Number.isSafeInteger(totalPricePaise)) {
      throw badRequest("Order item amount exceeds safe paise precision");
    }
    itemTotalPaise += totalPricePaise;
    items.push({
      product: product._id,
      name: product.name,
      image: product.image || "",
      quantity,
      unitPrice: fromPaise(unitPricePaise),
      totalPrice: fromPaise(totalPricePaise),
      addonTotalPrice: fromPaise(addonSnapshot.addonTotalPaise),
      variant: requestedItem.variant || {},
      addons: addonSnapshot.addons,
      customMessage: addonSnapshot.customMessage,
    });
  }
  if (!Number.isSafeInteger(itemTotalPaise) || itemTotalPaise <= 0) {
    throw badRequest("Vendor item total must be a positive safe paise amount");
  }
  return { items, itemTotalPaise };
};

export const validateAndCalculateCoupon = async ({
  couponCode,
  customerId,
  itemTotalPaise,
  vendors,
  session,
}) => {
  if (!couponCode) return null;
  const couponQuery = Coupon.findOne({
    code: String(couponCode).trim().toUpperCase(),
    isActive: true,
  });
  if (session) couponQuery.session(session);
  const coupon = await couponQuery;
  if (!coupon) throw badRequest("Invalid coupon code");
  const now = new Date();
  if (coupon.startsAt && now < coupon.startsAt)
    throw badRequest("Coupon is not active yet");
  if (now > coupon.expiresAt) throw badRequest("Coupon has expired");
  const itemTotal = fromPaise(itemTotalPaise);
  if (itemTotal < Number(coupon.minimumOrderAmount || 0)) {
    throw badRequest(`Minimum order amount is ₹${coupon.minimumOrderAmount}`);
  }
  if (coupon.scope === "vendor") {
    if (
      vendors.length !== 1 ||
      String(coupon.vendor) !== String(vendors[0].vendorId)
    ) {
      throw badRequest(
        "Vendor-specific coupons cannot be used across multiple vendors",
      );
    }
  }
  if (coupon.totalUsageLimit && coupon.usedCount >= coupon.totalUsageLimit) {
    throw badRequest("Coupon usage limit reached");
  }
  const usageCount = coupon.usages.filter(
    (usage) => String(usage.customer) === String(customerId),
  ).length;
  if (usageCount >= coupon.perCustomerLimit) {
    throw badRequest("You have already used this coupon");
  }
  if (coupon.firstOrderOnly) {
    const orderQuery = Order.exists({
      customer: customerId,
      status: {
        $in: ORDERABLE_STATUSES.filter((status) => status !== "placed"),
      },
    });
    if (session) orderQuery.session(session);
    const previousOrder = await orderQuery;
    if (previousOrder) throw badRequest("This coupon is only for first order");
  }
  let discountPaise =
    coupon.discountType === "percentage"
      ? Math.round((itemTotalPaise * Number(coupon.discountValue)) / 100)
      : toPaise(coupon.discountValue);
  if (coupon.maxDiscount != null) {
    discountPaise = Math.min(discountPaise, toPaise(coupon.maxDiscount));
  }
  discountPaise = Math.min(discountPaise, itemTotalPaise);
  return { coupon, discountPaise };
};

export const addCouponUsage = async ({
  coupon,
  customerId,
  parentOrderId,
  orderId,
  session,
}) => {
  if (!coupon) return;
  const updated = await Coupon.updateOne(
    {
      _id: coupon._id,
      isActive: true,
      ...(coupon.totalUsageLimit
        ? { usedCount: { $lt: coupon.totalUsageLimit } }
        : {}),
    },
    {
      $inc: { usedCount: 1 },
      $push: {
        usages: {
          customer: customerId,
          order: orderId,
          parentOrder: parentOrderId,
          usedAt: new Date(),
        },
      },
    },
    { session },
  );
  if (updated.modifiedCount !== 1)
    throw badRequest("Coupon usage limit was reached");
};

export const quoteMultiVendorOrder = async ({
  customerId,
  groups: requestedGroups,
  deliveryAddress: rawAddress,
  couponCode,
  requestId,
}) => {
  const groups = normalizeGroups(requestedGroups);
  const deliveryAddress = normalizeDeliveryAddress(rawAddress);

  const financialConfig = await getFinancialSettingsAt();
  if (!financialConfig.version) {
    throw new ApiError(
      503,
      "Delivery pricing is unavailable because no active Admin Financial Configuration is effective",
    );
  }
  const vendorContexts = [];
  let totalItemPaise = 0;
  let codAvailableForAllVendors = true;

  for (const group of groups) {
    const vendor = await loadVendor(group);
    let codStatus;
    if (group.vendorType === "tiffinHouse") {
      codStatus = await getEffectiveCodStatus(vendor);
      codAvailableForAllVendors =
        codAvailableForAllVendors && codStatus.enabled;
    } else {
      codStatus = await getEffectiveCodStatus(vendor);
      codAvailableForAllVendors =
        codAvailableForAllVendors && codStatus.enabled;
    }
    const coordinates = vendorLocation(vendor, group.vendorType);
    const pickupLocation = { type: "Point", coordinates };
    const serviceability = await isVendorServiceable({
      vendorId: vendor._id,
      vendorLocation: pickupLocation,
      deliveryLocation: deliveryAddress.location,
      pinCode: deliveryAddress.pincode || deliveryAddress.postalCode,
      locality: deliveryAddress.locality || deliveryAddress.landmark,
    });
    if (!serviceability.serviceable) {
      throw badRequest(
        serviceability.reason ||
          "Delivery address is outside this vendor's service area",
      );
    }
    const products = await buildItems(group);
    const route = await calculateRoadRoute({
      origin: pickupLocation,
      destination: deliveryAddress.location,
      requestId,
    });

    const commissionOverrideBps =
      group.vendorType === "tiffinHouse"
        ? (vendor.commissionOverrideBps ??
          financialConfig.settings.tiffinCommissionBps)
        : vendor.commissionOverrideBps;

    const financials = calculateOrderFinancialSnapshot({
      financialConfig,
      vendor: {
        ...(vendor.toObject ? vendor.toObject() : vendor),
        commissionOverrideBps,
        vendorType: group.vendorType,
      },
      itemTotalPaise: products.itemTotalPaise,
      distanceMeters: route.distanceMeters,
      deliveryOriginCoordinates: route.origin.coordinates,
      deliveryDestinationCoordinates: route.destination.coordinates,
      deliveryRouteDurationSeconds: route.durationSeconds,
      deliveryRoutingProvider: route.provider,
      distanceCalculatedAt: route.calculatedAt,
      deliveryCoverage: {
        name: serviceability.serviceArea.name,
        radiusMeters: serviceability.coverageRadiusMeters,
      },
      minimumOrderPaise: toPaise(
        Number(serviceability.serviceArea?.minOrderAmount || 0),
      ),
    });

    totalItemPaise += products.itemTotalPaise;
    vendorContexts.push({
      ...group,
      businessName: vendor.businessName,
      vendor,
      products,
      financials,
      distanceMeters: route.distanceMeters,
      distanceKm: route.distanceKm,
      route,
      serviceArea: serviceability.serviceArea,
      deliveryCoverage: {
        name: serviceability.serviceArea.name,
        radiusMeters: serviceability.coverageRadiusMeters,
      },
      codStatus,
    });
  }

  const couponData = await validateAndCalculateCoupon({
    couponCode,
    customerId,
    itemTotalPaise: totalItemPaise,
    vendors: groups,
  });

  const discountAllocations = couponData
    ? allocateProportionalPaise(
        couponData.discountPaise,
        vendorContexts.map((context) => context.products.itemTotalPaise),
      )
    : vendorContexts.map(() => 0);

  const vendorQuotes = vendorContexts.map((context, index) => {
    const discountPaise = discountAllocations[index];
    const subGrandPaise = context.financials.grandTotalPaise - discountPaise;
    const breakdown = context.financials.pricing.breakdown.map((entry) =>
      entry.key === "discount"
        ? entry
        : { ...entry },
    );
    if (discountPaise > 0) {
      breakdown.push({
        key: "couponDiscount",
        label: "Coupon Discount",
        amount: fromPaise(discountPaise),
        explanation: couponData
          ? `Coupon ${couponData.coupon.code}`
          : "Coupon discount",
      });
    }
    return {
      vendorId: context.vendorId,
      vendorType: context.vendorType,
      businessName: context.businessName,
      distanceKm: context.distanceKm,
      distanceMeters: context.distanceMeters,
      delivery: context.financials.pricing.delivery,
      deliveryCoverage: {
        name: context.serviceArea?.name || "",
        radiusMeters: context.financials.pricing.delivery.serviceArea?.radiusMeters,
      },
      items: context.products.items,
      itemTotal: fromPaise(context.products.itemTotalPaise),
      packagingCharge: fromPaise(
        context.financials.snapshot.packagingFeePaise,
      ),
      deliveryCharge: fromPaise(
        context.financials.snapshot.deliveryChargePaise,
      ),
      platformFee: fromPaise(context.financials.snapshot.platformFeePaise),
      tax: 0,
      discount: fromPaise(discountPaise),
      grandTotal: fromPaise(subGrandPaise),
      breakdown,
    };
  });

  const total = (key) =>
    vendorContexts.reduce((sum, context, index) => {
      const value =
        key === "discountPaise"
          ? discountAllocations[index]
          : key === "grandTotalPaise"
            ? context.financials.grandTotalPaise - discountAllocations[index]
            : context.financials.snapshot[key];
      return sum + Number(value || 0);
    }, 0);

  const totalGrandPaise = vendorQuotes.reduce(
    (sum, vq) => sum + toPaise(vq.grandTotal),
    0,
  );
  const pricingBreakdown = [
    {
      key: "itemSubtotal",
      label: "Item Subtotal",
      amount: fromPaise(totalItemPaise),
      explanation: "Verified menu item and add-on prices",
    },
  ];
  if (total("packagingFeePaise") > 0) {
    pricingBreakdown.push({
      key: "packagingCharge",
      label: "Packaging Charges",
      amount: fromPaise(total("packagingFeePaise")),
      explanation: "Admin-configured packaging fee",
    });
  }
  if (total("deliveryChargePaise") > 0) {
    pricingBreakdown.push({
      key: "deliveryCharge",
      label: "Customer Delivery Fee",
      amount: fromPaise(total("deliveryChargePaise")),
      explanation: "Vendor-wise confirmed distance delivery charges",
      vendors: vendorQuotes.map((vendor) => ({
        vendorId: vendor.vendorId,
        vendorType: vendor.vendorType,
        businessName: vendor.businessName,
        distanceKm: vendor.distanceKm,
        distanceMeters: vendor.distanceMeters,
        delivery: vendor.delivery,
      })),
    });
  } else {
    pricingBreakdown.push({
      key: "deliveryCharge",
      label: "Customer Delivery Fee",
      amount: 0,
      explanation: "Delivery is free",
    });
  }
  if (total("platformFeePaise") > 0) {
    pricingBreakdown.push({
      key: "platformFee",
      label: "Platform Fee",
      amount: fromPaise(total("platformFeePaise")),
      explanation: "Admin-configured platform fee",
    });
  }
  if (total("discountPaise") > 0) {
    pricingBreakdown.push({
      key: "couponDiscount",
      label: "Coupon Discount",
      amount: fromPaise(total("discountPaise")),
      explanation: couponData
        ? `Coupon ${couponData.coupon.code} applied`
        : "Coupon discount",
    });
  }
  const gatewayStatus = getRazorpayGatewayStatus();
  const onlineEnabled = gatewayStatus.configured;
  const codEligible =
    codAvailableForAllVendors &&
    financialConfig.settings.codEnabled &&
    vendorContexts.every((context, index) => {
      const limit = context.codStatus?.maximumOrderPaise || 0;
      return limit <= 0 || toPaise(vendorQuotes[index].grandTotal) <= limit;
    });

  return {
    vendors: vendorQuotes,
    pricing: {
      itemTotal: fromPaise(totalItemPaise),
      packagingCharge: fromPaise(total("packagingFeePaise")),
      deliveryCharge: fromPaise(total("deliveryChargePaise")),
      platformFee: fromPaise(total("platformFeePaise")),
      tax: 0,
      discount: fromPaise(total("discountPaise")),
      tip: 0,
      grandTotal: fromPaise(totalGrandPaise),
      delivery: {
        vendors: vendorQuotes.map((vendor) => ({
          vendorId: vendor.vendorId,
          vendorType: vendor.vendorType,
          businessName: vendor.businessName,
          distanceKm: vendor.distanceKm,
          distanceMeters: vendor.distanceMeters,
          delivery: vendor.delivery,
        })),
      },
      breakdown: pricingBreakdown,
    },
    coupon: couponData
      ? {
          code: couponData.coupon.code,
          discountType: couponData.coupon.discountType,
          discountValue: couponData.coupon.discountValue,
          discountAmount: fromPaise(couponData.discountPaise),
        }
      : null,
    paymentMethods: [
      ...(onlineEnabled
        ? [{
            id: "razorpay",
            type: "online",
            title: "UPI / Online Payment",
            description: "UPI, cards, net banking and supported wallets",
            enabled: true,
          }]
        : []),
      ...(codEligible
        ? [{
            id: "cash",
            type: "cod",
            title: "Cash on Delivery",
            description: "Pay when the order is delivered",
            enabled: true,
          }]
        : []),
    ],
    deliveryAddress,
  };
};

export const createMultiVendorParentOrder = async ({
  customerId,
  groups: requestedGroups,
  deliveryAddress: rawDeliveryAddress,
  paymentMethod = "cash",
  customerNote = "",
  couponCode,
  idempotencyKey,
  expectedGrandTotalPaise,
  requestId,
}) => {
  const groups = normalizeGroups(requestedGroups);
  const deliveryAddress = normalizeDeliveryAddress(rawDeliveryAddress);

  if (
    !["cash", "upi", "card", "netbanking", "wallet"].includes(paymentMethod)
  ) {
    throw badRequest("Unsupported payment method");
  }
  if (
    idempotencyKey &&
    (typeof idempotencyKey !== "string" ||
      idempotencyKey.length < 8 ||
      idempotencyKey.length > 128)
  ) {
    throw badRequest("idempotencyKey must be between 8 and 128 characters");
  }
  if (!idempotencyKey) {
    throw badRequest("idempotencyKey is required for multi-vendor checkout");
  }
  if (
    expectedGrandTotalPaise !== undefined &&
    (!Number.isSafeInteger(expectedGrandTotalPaise) ||
      expectedGrandTotalPaise < 0)
  ) {
    throw badRequest("expectedGrandTotalPaise must be a non-negative integer");
  }
  const priorOrder = await ParentOrder.findOne({
    customer: customerId,
    idempotencyKey,
  }).lean();
  if (priorOrder) {
    return {
      parentOrder: priorOrder,
      subOrders: await Order.find({
        _id: { $in: priorOrder.subOrders },
      }).lean(),
      reused: true,
    };
  }

  let financialConfig = await getFinancialSettingsAt();
  if (!financialConfig.version) {
    throw new ApiError(
      503,
      "Delivery pricing is unavailable because no active Admin Financial Configuration is effective",
    );
  }
  const routeSnapshots = new Map();
  for (const group of groups) {
    const vendor = await loadVendor(group);
    const pickupLocation = {
      type: "Point",
      coordinates: vendorLocation(vendor, group.vendorType),
    };
    const serviceability = await isVendorServiceable({
      vendorId: vendor._id,
      vendorLocation: pickupLocation,
      deliveryLocation: deliveryAddress.location,
      pinCode: deliveryAddress.pincode || deliveryAddress.postalCode,
      locality: deliveryAddress.locality || deliveryAddress.landmark,
    });
    if (!serviceability.serviceable) {
      throw badRequest(
        serviceability.reason ||
          "Delivery address is outside this vendor's service area",
      );
    }
    const route = await calculateRoadRoute({
      origin: pickupLocation,
      destination: deliveryAddress.location,
      requestId,
    });
    routeSnapshots.set(vendorRouteKey(group), route);
  }
  financialConfig = await getFinancialSettingsAt();
  if (!financialConfig.version) {
    throw new ApiError(
      503,
      "Delivery pricing is unavailable because no active Admin Financial Configuration is effective",
    );
  }

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      if (idempotencyKey) {
        const existing = await ParentOrder.findOne({
          customer: customerId,
          idempotencyKey,
        })
          .session(session)
          .lean();
        if (existing) {
          result = {
            parentOrder: existing,
            subOrders: await Order.find({ _id: { $in: existing.subOrders } })
              .session(session)
              .lean(),
            reused: true,
          };
          return;
        }
      }

      const vendorContexts = [];
      let totalItemPaise = 0;
      for (const group of groups) {
        const vendor = await loadVendor(group, session);
        if (
          ["cash", "cod"].includes(String(paymentMethod || "").toLowerCase())
        ) {
          const codStatus = await getEffectiveCodStatus(vendor);
          if (!codStatus.enabled) {
            throw badRequest("COD is not available for every vendor in this cart");
          }
        }
        const coordinates = vendorLocation(vendor, group.vendorType);
        const route = routeSnapshots.get(vendorRouteKey(group));
        if (!route || !sameCoordinates(route.origin.coordinates, coordinates)) {
          throw new ApiError(
            409,
            "Vendor pickup location changed during checkout; refresh the quote",
          );
        }
        const serviceability = await isVendorServiceable({
          vendorId: vendor._id,
          vendorLocation: { type: "Point", coordinates },
          deliveryLocation: deliveryAddress.location,
          pinCode: deliveryAddress.pincode || deliveryAddress.postalCode,
          locality: deliveryAddress.locality || deliveryAddress.landmark,
        });
        if (!serviceability.serviceable) {
          throw badRequest(
            serviceability.reason ||
              "Delivery address is outside this vendor's service area",
          );
        }
        const products = await buildItems(group, session);
        const commissionOverrideBps =
          group.vendorType === "tiffinHouse"
            ? (vendor.commissionOverrideBps ??
              financialConfig.settings.tiffinCommissionBps)
            : vendor.commissionOverrideBps;
        const financials = calculateOrderFinancialSnapshot({
          financialConfig,
          vendor: {
            ...vendor.toObject(),
            commissionOverrideBps,
            vendorType: group.vendorType,
          },
          itemTotalPaise: products.itemTotalPaise,
          distanceMeters: route.distanceMeters,
          deliveryOriginCoordinates: route.origin.coordinates,
          deliveryDestinationCoordinates: route.destination.coordinates,
          deliveryRouteDurationSeconds: route.durationSeconds,
          deliveryRoutingProvider: route.provider,
          distanceCalculatedAt: route.calculatedAt,
          deliveryCoverage: {
            name: serviceability.serviceArea.name,
            radiusMeters: serviceability.coverageRadiusMeters,
          },
          minimumOrderPaise: toPaise(
            Number(serviceability.serviceArea?.minOrderAmount || 0),
          ),
        });
        const riderDeliveryFeePaise = calculateRiderEarningPaise({
          distanceMilliKm: financials.snapshot.deliveryDistanceMeters,
          basePaise: financials.snapshot.riderBaseDeliveryPaise,
          perKmPaise: financials.snapshot.riderPerKmPaise,
          minimumPaise: financials.snapshot.riderMinimumDeliveryPaise,
          incentivePaise: financials.snapshot.riderIncentivePerDeliveryPaise,
        });
        financials.snapshot.riderDeliveryFeePaise = riderDeliveryFeePaise;
        totalItemPaise += products.itemTotalPaise;
        vendorContexts.push({
          ...group,
          vendor,
          products,
          financials,
          route,
          serviceArea: serviceability.serviceArea,
          riderDeliveryFeePaise,
          codStatus: await getEffectiveCodStatus(vendor),
        });
      }
      if (!Number.isSafeInteger(totalItemPaise)) {
        throw badRequest(
          "Parent order item total exceeds safe paise precision",
        );
      }

      const couponData = await validateAndCalculateCoupon({
        couponCode,
        customerId,
        itemTotalPaise: totalItemPaise,
        vendors: groups,
        session,
      });

      const parentOrderId = new mongoose.Types.ObjectId();
      const parentOrderNumber = await generateOrderNumber();
      const discountAllocations = couponData
        ? allocateProportionalPaise(
            couponData.discountPaise,
            vendorContexts.map((context) => context.products.itemTotalPaise),
          )
        : vendorContexts.map(() => 0);

      const deadlineAt = new Date(
        Date.now() +
          financialConfig.settings.vendorAcceptanceTimeoutMinutes * 60 * 1000,
      );
      const subOrders = [];
      for (const [index, context] of vendorContexts.entries()) {
        const financials = context.financials;
        const discountPaise = discountAllocations[index];
        if (
          ["cash", "cod"].includes(String(paymentMethod || "").toLowerCase())
        ) {
          const limit = context.codStatus?.maximumOrderPaise || 0;
          const subGrandPaise = financials.grandTotalPaise - discountPaise;
          if (limit > 0 && subGrandPaise > limit) {
            throw badRequest(
              `Order total exceeds the COD limit for ${context.vendor.businessName}`,
            );
          }
        }
        const allocation = {
          itemTotalPaise: context.products.itemTotalPaise,
          discountPaise,
          taxPaise: 0,
          deliveryChargePaise: financials.snapshot.deliveryChargePaise,
          platformFeePaise: financials.snapshot.platformFeePaise,
          commissionEnabled: financials.snapshot.commissionEnabled,
          commissionType: financials.snapshot.commissionType,
          commissionBps: financials.snapshot.commissionBps,
          commissionFixedPaise: financials.snapshot.commissionFixedPaise,
          commissionPaise: financials.snapshot.commissionPaise,
          vendorPayablePaise: financials.snapshot.vendorPayablePaise,
          riderDeliveryFeePaise: context.riderDeliveryFeePaise,
          refundablePaise: financials.grandTotalPaise - discountPaise,
          configurationVersion: financialConfig.version,
          capturedAt: new Date(),
        };
        if (
          !Number.isSafeInteger(allocation.refundablePaise) ||
          allocation.refundablePaise <= 0
        ) {
          throw badRequest("Sub-order refundable amount must be positive");
        }
        const subOrder = new Order({
          _id: new mongoose.Types.ObjectId(),
          parentOrderId,
          customer: customerId,
          vendor: context.vendor._id,
          vendorType: context.vendorType,
          orderNumber: await generateOrderNumber(),
          pickupCode: String(Math.floor(1000 + Math.random() * 9000)),
          items: context.products.items,
          pricing: {
            ...financials.pricing,
            discount: fromPaise(discountPaise),
            grandTotal: fromPaise(allocation.refundablePaise),
            breakdown: [
              ...financials.pricing.breakdown,
              ...(discountPaise > 0
                ? [{
                    key: "couponDiscount",
                    label: "Coupon Discount",
                    amount: fromPaise(discountPaise),
                    explanation: couponData
                      ? `Coupon ${couponData.coupon.code} applied`
                      : "Coupon discount",
                  }]
                : []),
            ],
          },
          commission: financials.commission,
          financialSnapshot: financials.snapshot,
          financialAllocation: allocation,
          vendorAcceptanceDeadlineAt: deadlineAt,
          payment: { method: paymentMethod, status: "pending" },
          deliveryAddress,
          customerNote,
          coupon: couponData
            ? {
                code: couponData.coupon.code,
                discountType: couponData.coupon.discountType,
                discountValue: couponData.coupon.discountValue,
              }
            : undefined,
          status: "placed",
          estimatedDeliveryAt: new Date(Date.now() + 45 * 60 * 1000),
        });
        await subOrder.save({ session });
        subOrders.push(subOrder);
      }

      const total = (key) =>
        vendorContexts.reduce((sum, context, index) => {
          const value =
            key === "discountPaise"
              ? discountAllocations[index]
              : key === "grandTotalPaise"
                ? context.financials.grandTotalPaise -
                  discountAllocations[index]
                : context.financials.snapshot[key];
          return sum + Number(value || 0);
        }, 0);
      const totalGrandPaise = subOrders.reduce(
        (sum, subOrder) => sum + toPaise(subOrder.pricing.grandTotal),
        0,
      );
      if (
        expectedGrandTotalPaise !== undefined &&
        expectedGrandTotalPaise !== totalGrandPaise
      ) {
        throw new ApiError(
          409,
          "Order price changed after the quote; refresh the quote before paying",
        );
      }
      const allocations = subOrders.map((subOrder) => ({
        subOrderId: subOrder._id,
        vendorId: subOrder.vendor,
        vendorType: subOrder.vendorType,
        ...subOrder.financialAllocation,
      }));
      const parentBreakdown = [
        {
          key: "itemSubtotal",
          label: "Item Subtotal",
          amount: fromPaise(totalItemPaise),
          explanation: "Verified menu item and add-on prices",
        },
        ...(total("packagingFeePaise") > 0
          ? [{
              key: "packagingCharge",
              label: "Packaging Charges",
              amount: fromPaise(total("packagingFeePaise")),
              explanation: "Admin-configured packaging fee",
            }]
          : []),
        {
          key: "deliveryCharge",
          label: "Delivery Partner Fee",
          amount: fromPaise(total("deliveryChargePaise")),
          explanation:
            total("deliveryChargePaise") > 0
              ? "Vendor-wise confirmed distance delivery charges"
              : "Delivery is free",
        },
        ...(total("platformFeePaise") > 0
          ? [{
              key: "platformFee",
              label: "Platform Fee",
              amount: fromPaise(total("platformFeePaise")),
              explanation: "Admin-configured platform fee",
            }]
          : []),
        ...(total("discountPaise") > 0
          ? [{
              key: "couponDiscount",
              label: "Coupon Discount",
              amount: fromPaise(total("discountPaise")),
              explanation: couponData
                ? `Coupon ${couponData.coupon.code} applied`
                : "Coupon discount",
            }]
          : []),
      ];
      const parentOrder = new ParentOrder({
        _id: parentOrderId,
        orderNumber: parentOrderNumber,
        customer: customerId,
        subOrders: subOrders.map((subOrder) => subOrder._id),
        vendors: vendorContexts.map((context) => ({
          vendorId: context.vendor._id,
          vendorType: context.vendorType,
          businessName: context.vendor.businessName,
        })),
        status: "placed",
        payment: { method: paymentMethod, status: "pending" },
        pricing: {
          itemTotal: fromPaise(totalItemPaise),
          packagingCharge: fromPaise(total("packagingFeePaise")),
          deliveryCharge: fromPaise(total("deliveryChargePaise")),
          platformFee: fromPaise(total("platformFeePaise")),
          tax: fromPaise(total("taxPaise")),
          discount: fromPaise(total("discountPaise")),
          tip: 0,
          grandTotal: fromPaise(totalGrandPaise),
          delivery: {
            vendors: subOrders.map((subOrder) => ({
              vendorId: subOrder.vendor,
              vendorType: subOrder.vendorType,
              businessName:
                vendorContexts.find(
                  (context) =>
                    String(context.vendor._id) === String(subOrder.vendor),
                )?.vendor.businessName || "Vendor",
              distanceMeters:
                subOrder.financialSnapshot?.deliveryDistanceMeters ??
                subOrder.financialSnapshot?.distanceMilliKm ??
                null,
              distanceKm:
                Number(
                  subOrder.financialSnapshot?.deliveryDistanceMeters ??
                    subOrder.financialSnapshot?.distanceMilliKm ??
                    0,
                ) / 1000,
              delivery: subOrder.pricing.delivery || null,
            })),
          },
          breakdown: parentBreakdown,
        },
        deliveryAddress,
        customerNote,
        coupon: couponData
          ? {
              code: couponData.coupon.code,
              discountType: couponData.coupon.discountType,
              discountValue: couponData.coupon.discountValue,
            }
          : undefined,
        financialSnapshot: {
          configurationVersion: financialConfig.version,
          capturedAt: new Date(),
          allocations,
        },
        idempotencyKey,
      });
      await parentOrder.save({ session });
      if (couponData) {
        await addCouponUsage({
          coupon: couponData.coupon,
          customerId,
          parentOrderId,
          orderId: subOrders[0]._id,
          session,
        });
      }
      result = { parentOrder, subOrders, reused: false };
    });
  } catch (error) {
    if (error?.code === 11000 && idempotencyKey) {
      const existing = await ParentOrder.findOne({
        customer: customerId,
        idempotencyKey,
      }).lean();
      if (existing) {
        return {
          parentOrder: existing,
          subOrders: await Order.find({
            _id: { $in: existing.subOrders },
          }).lean(),
          reused: true,
        };
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return result;
};

export const cancelUnacceptedParentOrder = async ({
  parentOrderId,
  customerId,
  reason,
}) => {
  const session = await mongoose.startSession();
  let parentOrder;
  let subOrders = [];
  try {
    await session.withTransaction(async () => {
      parentOrder = await ParentOrder.findOne({
        _id: parentOrderId,
        customer: customerId,
        status: { $in: ["placed", "partially_cancelled"] },
      }).session(session);
      if (!parentOrder) return;
      const currentSubOrders = await Order.find({
        _id: { $in: parentOrder.subOrders },
      })
        .session(session)
        .lean();
      if (
        currentSubOrders.some(
          (order) =>
            !["placed", "cancelled", "rejected"].includes(order.status),
        )
      ) {
        parentOrder = null;
        return;
      }

      const now = new Date();
      await Order.updateMany(
        {
          _id: { $in: parentOrder.subOrders },
          status: "placed",
        },
        {
          $set: {
            status: "cancelled",
            cancellation: { cancelledBy: "customer", reason, cancelledAt: now },
          },
        },
        { session },
      );
      subOrders = await Order.find({
        _id: { $in: parentOrder.subOrders },
      }).session(session);
      const status = deriveParentOrderStatus(
        subOrders.map((order) => order.status),
      );
      const updatedParent = await ParentOrder.findOneAndUpdate(
        {
          _id: parentOrder._id,
          customer: customerId,
          statusRevision: parentOrder.statusRevision,
          status: { $in: ["placed", "partially_cancelled"] },
        },
        {
          $set: {
            status,
            cancellation: {
              cancelledBy: "customer",
              reason,
              cancelledAt: now,
            },
          },
          $inc: { statusRevision: 1 },
        },
        { returnDocument: "after", session },
      );
      if (!updatedParent) {
        throw new ApiError(409, "Parent order changed during cancellation");
      }
      parentOrder = updatedParent;
    });
  } finally {
    await session.endSession();
  }
  return parentOrder ? { parentOrder, subOrders } : null;
};
