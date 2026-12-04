import Payout from "../models/Payout.js";
import SubscriptionPlan from "../models/SubscriptionPlan.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Transaction from "../models/Transaction.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

const parseDateRange = (startDate, endDate) => {
  const range = {};
  if (startDate) {
    range.$gte = new Date(startDate);
    if (Number.isNaN(range.$gte.getTime())) {
      throw new ApiError(400, "Invalid startDate");
    }
  }
  if (endDate) {
    range.$lte = new Date(endDate);
    if (Number.isNaN(range.$lte.getTime())) {
      throw new ApiError(400, "Invalid endDate");
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      range.$lte.setHours(23, 59, 59, 999);
    }
  }
  if (range.$gte && range.$lte && range.$gte > range.$lte) {
    throw new ApiError(400, "startDate must be on or before endDate");
  }
  return range;
};

const amountPaiseExpression = {
  $cond: [
    { $gt: ["$amountPaise", 0] },
    "$amountPaise",
    { $round: [{ $multiply: ["$amount", 100] }, 0] },
  ],
};

export const getAdminTiffinFinancials = asyncHandler(async (req, res) => {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const query = {};
  if (typeof req.query.search === "string" && req.query.search.trim()) {
    const search = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { businessName: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
    ];
  }
  const createdAt = parseDateRange(req.query.startDate, req.query.endDate);
  const [houses, total, allHouseIds] = await Promise.all([
    TiffinHouse.find(query)
      .select("businessName ownerFirstName ownerLastName email phone")
      .sort({ businessName: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    TiffinHouse.countDocuments(query),
    TiffinHouse.distinct("_id", query),
  ]);
  if (!allHouseIds.length) {
    return res.json({
      success: true,
      data: {
        summary: {
          earningsPaise: 0,
          deductionsPaise: 0,
          paidOutPaise: 0,
          pendingPayoutPaise: 0,
          periodNetPaise: 0,
          failedPayoutPaise: 0,
        },
        houses: [],
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  }

  const transactionMatch = { tiffinHouse: { $in: allHouseIds } };
  if (Object.keys(createdAt).length) transactionMatch.createdAt = createdAt;
  const payoutMatch = { tiffinHouse: { $in: allHouseIds } };
  if (Object.keys(createdAt).length) payoutMatch.requestDate = createdAt;

  const [transactions, payouts] = await Promise.all([
    Transaction.aggregate([
      { $match: transactionMatch },
      {
        $group: {
          _id: "$tiffinHouse",
          earningsPaise: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$type", "credit"] }, { $eq: ["$status", "completed"] }] },
                amountPaiseExpression,
                0,
              ],
            },
          },
          deductionsPaise: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$type", "debit"] }, { $eq: ["$status", "completed"] }] },
                amountPaiseExpression,
                0,
              ],
            },
          },
        },
      },
    ]),
    Payout.aggregate([
      { $match: payoutMatch },
      {
        $group: {
          _id: "$tiffinHouse",
          paidOutPaise: {
            $sum: {
              $cond: [
                { $eq: ["$status", "processed"] },
                amountPaiseExpression,
                0,
              ],
            },
          },
          pendingPayoutPaise: {
            $sum: {
              $cond: [
                { $eq: ["$status", "pending"] },
                amountPaiseExpression,
                0,
              ],
            },
          },
          failedPayoutPaise: {
            $sum: {
              $cond: [
                { $eq: ["$status", "failed"] },
                amountPaiseExpression,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);
  const transactionByHouse = new Map(
    transactions.map((item) => [String(item._id), item]),
  );
  const payoutByHouse = new Map(payouts.map((item) => [String(item._id), item]));
  const rows = houses.map((house) => {
    const transaction = transactionByHouse.get(String(house._id)) || {};
    const payout = payoutByHouse.get(String(house._id)) || {};
    const earningsPaise = Number(transaction.earningsPaise || 0);
    const deductionsPaise = Number(transaction.deductionsPaise || 0);
    const paidOutPaise = Number(payout.paidOutPaise || 0);
    const pendingPayoutPaise = Number(payout.pendingPayoutPaise || 0);
    return {
      ...house,
      earningsPaise,
      deductionsPaise,
      paidOutPaise,
      pendingPayoutPaise,
      failedPayoutPaise: Number(payout.failedPayoutPaise || 0),
      periodNetPaise: Math.max(
        earningsPaise - deductionsPaise - paidOutPaise - pendingPayoutPaise,
        0,
      ),
    };
  });
  const summary = allHouseIds.reduce(
    (totalSummary, houseId) => {
      const transaction = transactionByHouse.get(String(houseId)) || {};
      const payout = payoutByHouse.get(String(houseId)) || {};
      const earningsPaise = Number(transaction.earningsPaise || 0);
      const deductionsPaise = Number(transaction.deductionsPaise || 0);
      const paidOutPaise = Number(payout.paidOutPaise || 0);
      const pendingPayoutPaise = Number(payout.pendingPayoutPaise || 0);
      const failedPayoutPaise = Number(payout.failedPayoutPaise || 0);
      totalSummary.earningsPaise += earningsPaise;
      totalSummary.deductionsPaise += deductionsPaise;
      totalSummary.paidOutPaise += paidOutPaise;
      totalSummary.pendingPayoutPaise += pendingPayoutPaise;
      totalSummary.periodNetPaise += Math.max(
        earningsPaise - deductionsPaise - paidOutPaise - pendingPayoutPaise,
        0,
      );
      totalSummary.failedPayoutPaise += failedPayoutPaise;
      return totalSummary;
    },
    {
      earningsPaise: 0,
      deductionsPaise: 0,
      paidOutPaise: 0,
      pendingPayoutPaise: 0,
      periodNetPaise: 0,
      failedPayoutPaise: 0,
    },
  );

  res.json({
    success: true,
    data: {
      summary,
      houses: rows,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getAdminTiffinSubscriptionData = asyncHandler(async (req, res) => {
  const [plans, houses] = await Promise.all([
    SubscriptionPlan.find({})
      .populate("tiffinHouse", "businessName")
      .sort({ createdAt: -1 })
      .lean(),
    TiffinHouse.find({})
      .select("businessName ownerFirstName ownerLastName subscriptionStatus subscriptionPausedUntil")
      .sort({ businessName: 1 })
      .lean(),
  ]);
  res.json({
    success: true,
    data: { plans, houseAccounts: houses },
  });
});
