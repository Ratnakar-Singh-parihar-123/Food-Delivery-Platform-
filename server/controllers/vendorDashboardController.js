import Order from "../models/order.js";
import MenuItem from "../models/MenuItem.js";
import RestaurantBooking from "../models/RestaurantBooking.js";
import EventBooking from "../models/EventBooking.js";
import asyncHandler from "../utils/asyncHandler.js";

const startOfToday = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};

export const getVendorDashboard = asyncHandler(async (req, res) => {
  const vendorId = req.vendor._id;
  const today = startOfToday();

  // 7 days ago start
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [
    todayOrders,
    totalOrders,
    pendingOrders,
    acceptedOrders,
    completedToday,
    completedOrders,
    cancelledOrders,
    recentOrders,
    todayRevenueResult,
    allTimeRevenueResult,
    totalMenuItems,
    activeMenuItems,
    statusBreakdownResult,
    sevenDayTrendsResult,
    weeklyRevenueTrendsResult,
    monthRevenueResult,
    popularItems,
    tableBookings,
    eventBookings,
  ] = await Promise.all([
    // Today orders
    Order.countDocuments({
      vendor: vendorId,
      createdAt: { $gte: today },
    }),

    // Total all-time orders
    Order.countDocuments({
      vendor: vendorId,
    }),

    // Pending orders (placed, awaiting confirmation)
    Order.countDocuments({
      vendor: vendorId,
      status: "placed",
    }),

    // Accepted / in-progress orders
    Order.countDocuments({
      vendor: vendorId,
      status: {
        $in: [
          "confirmed",
          "preparing",
          "ready_for_pickup",
          "rider_assigned",
          "picked_up",
          "on_the_way",
        ],
      },
    }),

    // Completed today
    Order.countDocuments({
      vendor: vendorId,
      status: "delivered",
      "timeline.deliveredAt": {
        $gte: today,
      },
    }),

    // Total completed all time
    Order.countDocuments({
      vendor: vendorId,
      status: "delivered",
    }),

    // Total cancelled or rejected all time
    Order.countDocuments({
      vendor: vendorId,
      status: { $in: ["cancelled", "rejected"] },
    }),

    // Recent orders (last 10)
    Order.find({
      vendor: vendorId,
    })
      .populate("customer", "firstName lastName phone profileImage")
      .populate("rider", "firstName lastName phone profileImage")
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean(),

    // Today's revenue aggregation
    Order.aggregate([
      {
        $match: {
          vendor: vendorId,
          status: "delivered",
          "timeline.deliveredAt": {
            $gte: today,
          },
        },
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$pricing.grandTotal" },
          vendorEarning: { $sum: "$commission.vendorEarning" },
          platformCommission: { $sum: "$commission.amount" },
          avgOrderValue: { $avg: "$pricing.grandTotal" },
        },
      },
    ]),

    // All-time revenue aggregation
    Order.aggregate([
      {
        $match: {
          vendor: vendorId,
          status: "delivered",
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$pricing.grandTotal" },
          totalVendorEarnings: { $sum: "$commission.vendorEarning" },
          avgOrderValue: { $avg: "$pricing.grandTotal" },
        },
      },
    ]),

    // Menu Item stats
    MenuItem.countDocuments({
      $or: [{ vendor: vendorId }, { vendorId: vendorId }],
    }),
    MenuItem.countDocuments({
      $or: [{ vendor: vendorId }, { vendorId: vendorId }],
      isAvailable: true,
    }),

    // Status breakdown
    Order.aggregate([
      { $match: { vendor: vendorId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),

    // 7 days trend
    Order.aggregate([
      {
        $match: {
          vendor: vendorId,
          createdAt: { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
          },
          orders: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [{ $eq: ["$status", "delivered"] }, "$pricing.grandTotal", 0],
            },
          },
          earnings: {
            $sum: {
              $cond: [{ $eq: ["$status", "delivered"] }, "$commission.vendorEarning", 0],
            },
          },
          delivered: {
            $sum: {
              $cond: [{ $eq: ["$status", "delivered"] }, 1, 0],
            },
          },
          cancelled: {
            $sum: {
              $cond: [{ $in: ["$status", ["cancelled", "rejected"]] }, 1, 0],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    Order.aggregate([
      {
        $match: {
          vendor: vendorId,
          status: "delivered",
          "timeline.deliveredAt": { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$timeline.deliveredAt",
            },
          },
          revenue: { $sum: "$pricing.grandTotal" },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    Order.aggregate([
      {
        $match: {
          vendor: vendorId,
          status: "delivered",
          "timeline.deliveredAt": { $gte: monthStart },
        },
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$pricing.grandTotal" },
          vendorEarning: { $sum: "$commission.vendorEarning" },
          platformCommission: { $sum: "$commission.amount" },
        },
      },
    ]),

    Order.aggregate([
      {
        $match: {
          vendor: vendorId,
          status: "delivered",
          "timeline.deliveredAt": { $gte: monthStart },
        },
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.name",
          image: { $first: "$items.image" },
          quantity: { $sum: "$items.quantity" },
          revenue: { $sum: "$items.totalPrice" },
        },
      },
      { $sort: { quantity: -1, revenue: -1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          name: "$_id",
          image: 1,
          quantity: 1,
          revenue: 1,
        },
      },
    ]),

    RestaurantBooking.countDocuments({
      vendor: vendorId,
      status: { $in: ["pending", "confirmed"] },
    }),

    EventBooking.countDocuments({
      vendor: vendorId,
      status: { $in: ["pending", "quoted", "awaiting_payment", "confirmed"] },
    }),
  ]);

  const todayFinance = todayRevenueResult[0] || {};
  const allTimeFinance = allTimeRevenueResult[0] || {};

  // Build continuous 7-day trend array
  const trendMap = new Map();
  sevenDayTrendsResult.forEach((t) => trendMap.set(t._id, t));
  const revenueTrendMap = new Map(
    weeklyRevenueTrendsResult.map((item) => [item._id, item.revenue]),
  );

  const daysOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const trends = [];
  const revenueTrends = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(sevenDaysAgo);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split("T")[0];
    const dayLabel = `${daysOfWeek[d.getDay()]} ${d.getDate()}`;
    const item = trendMap.get(dateStr) || {
      orders: 0,
      revenue: 0,
      earnings: 0,
      delivered: 0,
      cancelled: 0,
    };
    trends.push({
      date: dateStr,
      day: dayLabel,
      orders: item.orders,
      revenue: Number(item.revenue.toFixed(2)),
      earnings: Number((item.earnings || 0).toFixed(2)),
      delivered: item.delivered,
      cancelled: item.cancelled,
    });
    revenueTrends.push({
      date: dateStr,
      day: dayLabel,
      revenue: Number((revenueTrendMap.get(dateStr) || 0).toFixed(2)),
    });
  }

  // Format status breakdown
  const statusCounts = {};
  statusBreakdownResult.forEach((item) => {
    if (item._id) statusCounts[item._id] = item.count;
  });

  const avgOrderValue =
    allTimeFinance.avgOrderValue || todayFinance.avgOrderValue || 0;

  res.status(200).json({
    success: true,
    data: {
      vendor: {
        id: req.vendor._id,
        businessName: req.vendor.businessName,
        profileImage: req.vendor.profileImage,
        isOnline: req.vendor.isOnline,
        acceptingOrders: req.vendor.acceptingOrders,
        rating: req.vendor.rating,
        commissionPercentage: req.vendor.commissionPercentage,
      },
      stats: {
        totalOrders,
        todayOrders,
        pendingOrders,
        acceptedOrders,
        completedToday,
        completedOrders,
        cancelledOrders,
        todayRevenue: todayFinance.revenue || 0,
        weeklyRevenue: weeklyRevenueTrendsResult.reduce(
          (sum, item) => sum + Number(item.revenue || 0),
          0,
        ),
        monthlyRevenue: monthRevenueResult[0]?.revenue || 0,
        monthlyVendorEarning: monthRevenueResult[0]?.vendorEarning || 0,
        monthlyPlatformCommission:
          monthRevenueResult[0]?.platformCommission || 0,
        totalRevenue: allTimeFinance.totalRevenue || 0,
        vendorEarning: todayFinance.vendorEarning || 0,
        totalVendorEarnings: allTimeFinance.totalVendorEarnings || 0,
        platformCommission: todayFinance.platformCommission || 0,
        averageOrderValue: Number(avgOrderValue.toFixed(2)),
      },
      menuStats: {
        totalItems: totalMenuItems,
        activeItems: activeMenuItems,
        inactiveItems: Math.max(0, totalMenuItems - activeMenuItems),
      },
      statusBreakdown: statusCounts,
      orderTrends: trends,
      revenueTrends,
      popularItems,
      bookingSummary: {
        tableBookings,
        eventBookings,
      },
      recentOrders,
    },
  });
});
