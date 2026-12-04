import Order from "../models/order.js";
import Delivery from "../models/Delivery.js";
import Rider from "../models/rider.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import RiderEarning from "../models/RiderEarning.js";
import { ApiError } from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

export const getRiderEarnings = asyncHandler(async (req, res) => {
  const riderId = req.user.id;
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(
    todayStart.getUTCDate() - ((todayStart.getUTCDay() + 6) % 7),
  );
  const [earnings, deliveries, totalOrders, rider, remittances] =
    await Promise.all([
      RiderEarning.aggregate([
        { $match: { riderId, status: { $ne: "reversed" } } },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            today: {
              $sum: {
                $cond: [{ $gte: ["$earnedAt", todayStart] }, "$amount", 0],
              },
            },
            week: {
              $sum: {
                $cond: [{ $gte: ["$earnedAt", weekStart] }, "$amount", 0],
              },
            },
          },
        },
      ]),
      Delivery.countDocuments({ riderId, status: "delivered" }),
      Order.countDocuments({ rider: riderId }),
      Rider.findById(riderId).select(
        "rating.average cashOutstandingPaise cashCollectedPaise cashRemittancePendingPaise",
      ),
      RiderCashRemittance.find({ riderId })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);
  const finance = earnings[0] || {};

  res.json({
    success: true,
    data: {
      total: Number(finance.total || 0),
      today: Number(finance.today || 0),
      week: Number(finance.week || 0),
      orders: totalOrders,
      deliveries,
      rating: Number(rider?.rating?.average || 0),
      cash: {
        outstandingPaise: Number(rider?.cashOutstandingPaise || 0),
        collectedPaise: Number(rider?.cashCollectedPaise || 0),
        remittancePendingPaise: Number(rider?.cashRemittancePendingPaise || 0),
      },
      recentRemittances: remittances,
    },
  });
});

export const submitRiderCashRemittance = asyncHandler(async (req, res) => {
  const amountPaise = Number(req.body?.amountPaise);
  const reference =
    typeof req.body?.reference === "string" ? req.body.reference.trim() : "";
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new ApiError(400, "amountPaise must be a positive integer");
  }
  if (reference.length > 120) {
    throw new ApiError(400, "Reference must be 120 characters or fewer");
  }

  const rider = await Rider.findOneAndUpdate(
    {
      _id: req.user.id,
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
    { new: true },
  );
  if (!rider) {
    throw new ApiError(409, "Remittance amount exceeds collected cash available");
  }

  try {
    const remittance = await RiderCashRemittance.create({
      riderId: rider._id,
      amountPaise,
      reference,
    });
    res.status(201).json({
      success: true,
      message: "Cash remittance submitted for Admin confirmation",
      data: { remittance },
    });
  } catch (error) {
    await Rider.updateOne(
      { _id: rider._id, cashRemittancePendingPaise: { $gte: amountPaise } },
      { $inc: { cashRemittancePendingPaise: -amountPaise } },
    );
    throw error;
  }
});
