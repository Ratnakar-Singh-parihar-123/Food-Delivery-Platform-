import asyncHandler from "../utils/asyncHandler.js";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import Vendor from "../models/vendor.js";
import Rider from "../models/rider.js";
import Customer from "../models/customer.js";
import TiffinHouse from "../models/TiffinHouse.js";
import SupportTicket from "../models/supportTicket.js";
import ServiceArea from "../models/serviceArea.js";
import Payment from "../models/payment.js";
import VendorSettlement from "../models/VendorSettlement.js";
import RiderEarning from "../models/RiderEarning.js";
import Refund from "../models/Refund.js";

const safeNumber = (value) => Number(value || 0);

const getGrossOrderValue = async () => {
  const [parentOrders, legacyOrders] = await Promise.all([
    ParentOrder.aggregate([
      { $group: { _id: null, total: { $sum: "$pricing.grandTotal" } } },
    ]),
    Order.aggregate([
      { $match: { parentOrderId: null } },
      { $group: { _id: null, total: { $sum: "$pricing.grandTotal" } } },
    ]),
  ]);
  return safeNumber(parentOrders[0]?.total) + safeNumber(legacyOrders[0]?.total);
};

const getCustomerOrderStats = async () => {
  const [parentCounts, legacyCounts] = await Promise.all([
    ParentOrder.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { parentOrderId: null } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);
  const counts = new Map();
  for (const { _id, count } of [...parentCounts, ...legacyCounts]) {
    counts.set(_id, (counts.get(_id) || 0) + count);
  }
  const countStatuses = (statuses) =>
    statuses.reduce((total, status) => total + (counts.get(status) || 0), 0);

  return {
    totalOrders: [...counts.values()].reduce((total, count) => total + count, 0),
    pendingOrders: countStatuses(["placed"]),
    confirmedOrders: countStatuses(["confirmed"]),
    preparingOrders: countStatuses(["preparing"]),
    outForDeliveryOrders: countStatuses([
      "rider_assigned",
      "picked_up",
      "on_the_way",
    ]),
    deliveredOrders: countStatuses(["delivered"]),
    cancelledOrders: countStatuses([
      "cancelled",
      "partially_cancelled",
      "rejected",
    ]),
  };
};

export const getDashboardStats = asyncHandler(async (req, res) => {
  const [
    customerOrderStats,
    totalCustomers,
    totalVendors,
    totalRestaurants,
    totalTiffinHouses,
    totalRiders,
    grossOrderValue,
    successfulPayments,
    pendingPayments,
    failedPayments,
    totalRefunds,
    platformRevenue,
    vendorPayables,
    riderPayables,
    pendingSettlements,
    completedSettlements,
    activeVendors,
    onlineRiders,
  ] = await Promise.all([
    getCustomerOrderStats(),
    Customer.countDocuments(),
    Vendor.countDocuments(),
    Vendor.countDocuments({ businessType: { $in: ["restaurant", "dhaba", "cafe", "cloud_kitchen", "fast_food", "bakery", "sweet_shop", "other"] } }),
    TiffinHouse.countDocuments(),
    Rider.countDocuments(),
    getGrossOrderValue(),
    Payment.countDocuments({ status: "captured" }),
    Payment.countDocuments({ status: { $in: ["created", "pending", "authorized"] } }),
    Payment.countDocuments({ status: "failed" }),
    Refund.aggregate([{ $match: { status: "completed" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
    Order.aggregate([
      { $group: { _id: null, total: { $sum: { $add: ["$pricing.platformFee", "$commission.amount"] } } } },
    ]),
    VendorSettlement.aggregate([
      { $match: { status: { $in: ["eligible", "processing", "paid"] } } },
      { $group: { _id: null, total: { $sum: "$netPayable" } } },
    ]),
    RiderEarning.aggregate([
      { $match: { status: { $in: ["eligible", "paid"] } } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    VendorSettlement.countDocuments({ status: { $in: ["pending", "eligible", "processing"] } }),
    VendorSettlement.countDocuments({ status: "paid" }),
    Vendor.countDocuments({ isActive: true, approvalStatus: "approved" }),
    Rider.countDocuments({ isOnline: true }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      ...customerOrderStats,
      totalCustomers,
      totalVendors,
      totalRestaurants,
      totalTiffinHouses,
      totalRiders,
      grossOrderValue,
      successfulPayments,
      pendingPayments,
      failedPayments,
      totalRefunds: safeNumber(totalRefunds[0]?.total),
      platformRevenue: safeNumber(platformRevenue[0]?.total),
      vendorPayables: safeNumber(vendorPayables[0]?.total),
      riderPayables: safeNumber(riderPayables[0]?.total),
      pendingSettlements,
      completedSettlements,
      activeVendors,
      onlineRiders,
    },
  });
});

export const getOrdersOverview = asyncHandler(async (req, res) => {
  const { period = "today" } = req.query;

  let startDate = new Date();
  if (period === "today") {
    startDate.setHours(0, 0, 0, 0);
  } else if (period === "7days") {
    startDate.setDate(startDate.getDate() - 7);
  } else if (period === "30days") {
    startDate.setDate(startDate.getDate() - 30);
  } else {
    startDate = new Date(0);
  }

  const [parentOrders, legacyOrders] = await Promise.all([
    ParentOrder.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: startDate }, parentOrderId: null } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);
  const dailyCounts = new Map();
  for (const { _id, count } of [...parentOrders, ...legacyOrders]) {
    dailyCounts.set(_id, (dailyCounts.get(_id) || 0) + count);
  }
  const data = [...dailyCounts]
    .sort(([dayA], [dayB]) => dayA.localeCompare(dayB))
    .map(([day, orders]) => ({ day, orders }));
  res.status(200).json({ success: true, data });
});

export const getRevenueBreakdown = asyncHandler(async (req, res) => {
  const breakdown = await Order.aggregate([
    {
      $group: {
        _id: null,
        platformFee: { $sum: "$pricing.platformFee" },
        deliveryFee: { $sum: "$pricing.deliveryCharge" },
        commission: { $sum: "$commission.amount" },
        discounts: { $sum: "$pricing.discount" },
      },
    },
  ]);

  const result = breakdown[0] || {};
  const data = [
    { name: "Platform Fee", value: safeNumber(result.platformFee) },
    { name: "Delivery Fee", value: safeNumber(result.deliveryFee) },
    { name: "Commission", value: safeNumber(result.commission) },
    { name: "Discounts", value: safeNumber(result.discounts) },
  ].filter((item) => item.value > 0);

  res.status(200).json({ success: true, data });
});

export const getActiveOrders = asyncHandler(async (req, res) => {
  const statuses = [
    "confirmed",
    "preparing",
    "ready_for_pickup",
    "rider_assigned",
    "picked_up",
    "on_the_way",
  ];

  const [parentCounts, legacyCounts] = await Promise.all([
    ParentOrder.aggregate([
      { $match: { status: { $in: statuses } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { parentOrderId: null, status: { $in: statuses } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);
  const byStatus = new Map();
  for (const { _id, count } of [...parentCounts, ...legacyCounts]) {
    byStatus.set(_id, (byStatus.get(_id) || 0) + count);
  }
  const counts = [...byStatus].map(([_id, count]) => ({ _id, count }));

  const result = {
    total: 0,
    preparing: 0,
    waitingForRider: 0,
    pickedUp: 0,
    onTheWay: 0,
  };

  counts.forEach((item) => {
    result.total += item.count;
    if (item._id === "preparing") result.preparing = item.count;
    if (item._id === "ready_for_pickup") result.waitingForRider = item.count;
    if (item._id === "picked_up") result.pickedUp = item.count;
    if (item._id === "on_the_way") result.onTheWay = item.count;
  });

  res.status(200).json({ success: true, data: result });
});

export const getRiderStatus = asyncHandler(async (req, res) => {
  const result = {
    total: 0,
    online: 0,
    busy: 0,
    available: 0,
    offline: 0,
  };

  const allRiders = await Rider.find({}).lean();
  result.total = allRiders.length;

  allRiders.forEach((rider) => {
    if (rider.isOnline) {
      result.online += 1;
      if (rider.isBusy) result.busy += 1;
      else result.available += 1;
    } else {
      result.offline += 1;
    }
  });

  res.status(200).json({ success: true, data: result });
});

export const getRecentOrders = asyncHandler(async (req, res) => {
  const limit = parseInt(req.query.limit) || 10;

  const [parentOrders, legacyOrders] = await Promise.all([
    ParentOrder.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("customer", "firstName lastName")
      .lean(),
    Order.find({ parentOrderId: null })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("customer", "firstName lastName")
      .populate("vendor", "businessName")
      .populate("rider", "firstName lastName")
      .lean(),
  ]);
  const recent = [
    ...parentOrders.map((order) => ({
      ...order,
      vendorNames: order.vendors?.map(({ businessName }) => businessName) || [],
    })),
    ...legacyOrders,
  ]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, limit);

  const orders = recent.map((order) => ({
    id: order._id,
    customer: `${order.customer?.firstName || ""} ${order.customer?.lastName || ""}`.trim() || "Unknown",
    vendor:
      order.vendorNames?.join(", ") || order.vendor?.businessName || "Unknown",
    rider: order.rider ? `${order.rider.firstName || ""} ${order.rider.lastName || ""}`.trim() : "Unassigned",
    amount: safeNumber(order.pricing?.grandTotal),
    payment: order.payment?.method || "Online",
    status: order.status,
    time: new Date(order.createdAt).toLocaleTimeString(),
  }));

  res.status(200).json({ success: true, data: orders });
});

export const getTopVendors = asyncHandler(async (req, res) => {
  const vendors = await Order.aggregate([
    {
      $group: {
        _id: "$vendor",
        orderCount: { $sum: 1 },
        revenue: { $sum: "$pricing.grandTotal" },
      },
    },
    { $sort: { revenue: -1 } },
    { $limit: 5 },
    {
      $lookup: {
        from: "vendors",
        localField: "_id",
        foreignField: "_id",
        as: "vendorData",
      },
    },
    { $unwind: "$vendorData" },
    {
      $project: {
        name: "$vendorData.businessName",
        type: "$vendorData.businessType",
        orders: "$orderCount",
        revenue: 1,
        rating: "$vendorData.rating",
        status: {
          $cond: [{ $eq: ["$vendorData.isActive", true] }, "Open", "Closed"],
        },
      },
    },
  ]);

  const data = vendors.map((v) => ({
    name: v.name,
    type: v.type || "Restaurant",
    orders: v.orders || 0,
    revenue: safeNumber(v.revenue),
    rating: safeNumber(v.rating),
    status: v.status || "Closed",
  }));

  res.status(200).json({ success: true, data });
});

export const getPendingVendors = asyncHandler(async (req, res) => {
  const pending = await Vendor.find({ approvalStatus: "pending" })
    .select("businessName businessType ownerFirstName ownerLastName createdAt")
    .lean();

  const data = pending.map((v) => ({
    business: v.businessName,
    type: v.businessType,
    owner: `${v.ownerFirstName || ""} ${v.ownerLastName || ""}`.trim() || "Unknown",
    date: new Date(v.createdAt).toLocaleDateString(),
  }));

  res.status(200).json({ success: true, data });
});

export const getPendingRiders = asyncHandler(async (req, res) => {
  const riders = await Rider.find({
    $or: [{ approvalStatus: "pending" }, { kycStatus: "pending" }],
  })
    .select(
      "_id firstName lastName email phone vehicleType vehicleNumber drivingLicense idProof vehicleRc profileImage city createdAt approvalStatus kycStatus isOnline isBlocked isActive",
    )
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: { riders, total: riders.length },
  });
});

export const getSupportTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ status: "open" })
    .sort({ priority: -1, createdAt: 1 })
    .limit(5)
    .select("ticketId issue priority type")
    .lean();

  const data = tickets.map((t) => ({
    id: t.ticketId,
    issue: t.issue,
    priority: t.priority,
    type: t.type,
  }));

  res.status(200).json({ success: true, data });
});

export const getServiceAreas = asyncHandler(async (req, res) => {
  const areas = await ServiceArea.find().select("name active").lean();
  res.status(200).json({ success: true, data: areas });
});
