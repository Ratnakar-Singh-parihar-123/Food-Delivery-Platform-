import RiderEarning from "../models/RiderEarning.js";
import RiderPayout from "../models/RiderPayout.js";
import { getFinancialSettingsAt } from "./financialConfigurationService.js";
import { fromPaise } from "../utils/money.js";

export const getWeeklyPayoutPeriod = (date, payoutDayOfWeek) => {
  if (!Number.isInteger(payoutDayOfWeek) || payoutDayOfWeek < 0 || payoutDayOfWeek > 6) {
    throw new Error("Payout weekday must be between 0 and 6");
  }
  const currentWeekStart = new Date(date);
  currentWeekStart.setUTCHours(0, 0, 0, 0);
  currentWeekStart.setUTCDate(
    currentWeekStart.getUTCDate() - ((currentWeekStart.getUTCDay() + 6) % 7),
  );
  const periodEnd = new Date(currentWeekStart.getTime() - 1);
  const periodStart = new Date(periodEnd);
  periodStart.setUTCHours(0, 0, 0, 0);
  periodStart.setUTCDate(periodStart.getUTCDate() - 6);
  return { periodStart, periodEnd };
};

export const generateWeeklyRiderPayouts = async (now = new Date()) => {
  const { settings } = await getFinancialSettingsAt(now);
  if (now.getUTCDay() !== settings.riderPayoutDayOfWeek) return 0;

  const { periodStart, periodEnd } = getWeeklyPayoutPeriod(
    now,
    settings.riderPayoutDayOfWeek,
  );
  const cutoff = new Date(now.getTime() - settings.riderPayoutHoldDays * 86400000);
  const eligibleThrough =
    cutoff < periodEnd ? cutoff : periodEnd;
  if (eligibleThrough < periodStart) return 0;
  const groupedEarnings = await RiderEarning.aggregate([
    {
      $match: {
        status: "eligible",
        payoutId: { $exists: false },
        earnedAt: { $lte: eligibleThrough },
      },
    },
    {
      $group: {
        _id: "$riderId",
        grossPaise: {
          $sum: {
            $cond: [
              { $gt: ["$amountPaise", 0] },
              "$amountPaise",
              { $round: [{ $multiply: ["$amount", 100] }, 0] },
            ],
          },
        },
      },
    },
  ]);

  let created = 0;
  for (const { _id: riderId, grossPaise } of groupedEarnings) {
    if (!Number.isSafeInteger(grossPaise) || grossPaise < settings.riderPayoutMinimumPaise) {
      continue;
    }

    let payout;
    try {
      payout = await RiderPayout.findOneAndUpdate(
        { riderId, periodStart, periodEnd },
        {
          $setOnInsert: {
            riderId,
            periodStart,
            periodEnd,
            grossEarnings: 0,
            adjustments: 0,
            netPayable: 0,
            status: "pending",
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      );
    } catch (error) {
      if (error?.code !== 11000) throw error;
      payout = await RiderPayout.findOne({ riderId, periodStart, periodEnd });
      if (!payout) throw error;
    }
    if (payout.status !== "pending") continue;

    const assigned = await RiderEarning.updateMany(
      {
        riderId,
        status: "eligible",
        payoutId: { $exists: false },
        earnedAt: { $lte: eligibleThrough },
      },
      { $set: { status: "pending", payoutId: payout._id } },
    );
    if (assigned.modifiedCount > 0) {
      const payoutEarnings = await RiderEarning.aggregate([
        { $match: { payoutId: payout._id, status: "pending" } },
        {
          $group: {
            _id: null,
            totalPaise: {
              $sum: {
                $cond: [
                  { $gt: ["$amountPaise", 0] },
                  "$amountPaise",
                  { $round: [{ $multiply: ["$amount", 100] }, 0] },
                ],
              },
            },
          },
        },
      ]);
      const totalPaise = Number(payoutEarnings[0]?.totalPaise || 0);
      await RiderPayout.updateOne(
        { _id: payout._id, status: "pending" },
        {
          $set: {
            grossEarnings: fromPaise(totalPaise),
            netPayable: fromPaise(totalPaise),
          },
        },
      );
      created += 1;
    }
  }
  return created;
};
