import crypto from "node:crypto";
import RiderEarning from "../models/RiderEarning.js";
import RiderPayout from "../models/RiderPayout.js";
import { getFinancialSettingsAt } from "./financialConfigurationService.js";
import { recordRiderWalletTransaction } from "./riderFinancialService.js";
import { fromPaise, toPaise } from "../utils/money.js";
import { ApiError } from "../utils/ApiError.js";

const buildReferenceId = (prefix) => {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
};

const UNASSIGNED_PAYOUT_FILTER = {
  $or: [{ payoutId: { $exists: false } }, { payoutId: null }],
};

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

export const generateWeeklyRiderPayouts = async (
  now = new Date(),
  { force = false } = {},
) => {
  const { settings } = await getFinancialSettingsAt(now);
  if (!force && now.getUTCDay() !== settings.riderPayoutDayOfWeek) return 0;

  const { periodStart, periodEnd } = getWeeklyPayoutPeriod(
    now,
    settings.riderPayoutDayOfWeek,
  );
  const cutoff = new Date(now.getTime() - settings.riderPayoutHoldDays * 86400000);
  const eligibleThrough = force ? now : cutoff < periodEnd ? cutoff : periodEnd;
  if (!force && eligibleThrough < periodStart) return 0;

  const groupedEarnings = await RiderEarning.aggregate([
    {
      $match: {
        status: "eligible",
        ...UNASSIGNED_PAYOUT_FILTER,
        earnedAt: { $lte: eligibleThrough },
      },
    },
    {
      $group: {
        _id: "$riderId",
        grossPaise: {
          $sum: {
            $cond: [
              { $ne: ["$amountPaise", 0] },
              "$amountPaise",
              { $round: [{ $multiply: ["$amount", 100] }, 0] },
            ],
          },
        },
        count: { $sum: 1 },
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
            referenceId: buildReferenceId("RPAY"),
            periodStart,
            periodEnd,
            grossEarnings: 0,
            adjustments: 0,
            netPayable: 0,
            earningsCount: 0,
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
        ...UNASSIGNED_PAYOUT_FILTER,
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
            deliveryPaise: {
              $sum: {
                $cond: [
                  { $eq: ["$earningType", "delivery"] },
                  {
                    $cond: [
                      { $ne: ["$amountPaise", 0] },
                      "$amountPaise",
                      { $round: [{ $multiply: ["$amount", 100] }, 0] },
                    ],
                  },
                  0,
                ],
              },
            },
            adjustmentPaise: {
              $sum: {
                $cond: [
                  { $ne: ["$earningType", "delivery"] },
                  {
                    $cond: [
                      { $ne: ["$amountPaise", 0] },
                      "$amountPaise",
                      { $round: [{ $multiply: ["$amount", 100] }, 0] },
                    ],
                  },
                  0,
                ],
              },
            },
            count: { $sum: 1 },
          },
        },
      ]);

      const deliveryPaise = Number(payoutEarnings[0]?.deliveryPaise || 0);
      const adjustmentPaise = Number(payoutEarnings[0]?.adjustmentPaise || 0);
      const netPaise = Math.max(0, deliveryPaise + adjustmentPaise);
      const count = Number(payoutEarnings[0]?.count || 0);

      await RiderPayout.updateOne(
        { _id: payout._id, status: "pending" },
        {
          $set: {
            grossEarnings: fromPaise(deliveryPaise),
            adjustments: fromPaise(adjustmentPaise),
            netPayable: fromPaise(netPaise),
            earningsCount: count,
            updatedAt: new Date(),
          },
        },
      );

      await recordRiderWalletTransaction({
        riderId,
        payoutId: payout._id,
        type: "payout_reserve",
        direction: "debit",
        amountPaise: netPaise,
        paymentMethod: "bank_transfer",
        referenceId: payout.referenceId || buildReferenceId("RPAY"),
        idempotencyKey: `payout_reserve:${payout._id}`,
        description: `Reserved for weekly payout (${periodStart.toISOString().slice(0, 10)} to ${periodEnd.toISOString().slice(0, 10)})`,
      });
      created += 1;
    }
  }
  return created;
};

export const approveRiderPayoutById = async (payoutId, adminId, notes = "") => {
  const payout = await RiderPayout.findOneAndUpdate(
    { _id: payoutId, status: "pending" },
    {
      $set: {
        status: "approved",
        approvedAt: new Date(),
        approvedBy: adminId,
        processedBy: adminId,
        ...(notes ? { notes: String(notes).trim().slice(0, 500) } : {}),
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  if (!payout) {
    throw new ApiError(404, "Pending rider payout not found");
  }
  return payout;
};

export const rejectRiderPayoutById = async (payoutId, adminId, reason = "") => {
  if (!reason || String(reason).trim().length < 3) {
    throw new ApiError(400, "Rejection reason is required");
  }

  const payout = await RiderPayout.findOneAndUpdate(
    { _id: payoutId, status: { $in: ["pending", "approved"] } },
    {
      $set: {
        status: "rejected",
        rejectionReason: String(reason).trim().slice(0, 500),
        rejectedAt: new Date(),
        rejectedBy: adminId,
        processedBy: adminId,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  if (!payout) {
    throw new ApiError(404, "Pending or approved rider payout not found");
  }

  // Release linked earnings back to eligible so they can be included in the next payout.
  await RiderEarning.updateMany(
    { payoutId: payout._id, status: "pending" },
    { $set: { status: "eligible", payoutId: null, updatedAt: new Date() } },
  );

  const releasePaise = toPaise(payout.netPayable || 0);
  if (releasePaise > 0) {
    await recordRiderWalletTransaction({
      riderId: payout.riderId,
      payoutId: payout._id,
      type: "payout_release",
      direction: "credit",
      amountPaise: releasePaise,
      paymentMethod: "system",
      referenceId: payout.referenceId || buildReferenceId("RPAY-REL"),
      idempotencyKey: `payout_release:${payout._id}`,
      description: `Payout rejected & released back to wallet: ${payout.rejectionReason}`,
      createdBy: adminId,
    });
  }

  return payout;
};

export const markRiderPayoutPaidById = async (
  payoutId,
  adminId,
  { paymentReference, notes = "" } = {},
) => {
  const ref = String(paymentReference || "").trim();
  if (ref.length < 3) {
    throw new ApiError(400, "A valid bank/UTR payment reference is required");
  }

  const now = new Date();
  const payout = await RiderPayout.findOneAndUpdate(
    { _id: payoutId, status: { $in: ["approved", "processing"] } },
    {
      $set: {
        status: "paid",
        paymentReference: ref,
        payoutId: ref,
        paidAt: now,
        paidBy: adminId,
        processedAt: now,
        processedBy: adminId,
        ...(notes ? { notes: String(notes).trim().slice(0, 500) } : {}),
        updatedAt: now,
      },
    },
    { returnDocument: "after" },
  );
  if (!payout) {
    throw new ApiError(404, "Approved rider payout not found");
  }

  await RiderEarning.updateMany(
    { payoutId: payout._id, status: "pending" },
    { $set: { status: "paid", updatedAt: now } },
  );

  const paidPaise = toPaise(payout.netPayable || 0);
  if (paidPaise > 0) {
    await recordRiderWalletTransaction({
      riderId: payout.riderId,
      payoutId: payout._id,
      type: "payout_paid",
      direction: "debit",
      amountPaise: paidPaise,
      paymentMethod: "bank_transfer",
      referenceId: ref,
      idempotencyKey: `payout_paid:${payout._id}`,
      description: `Weekly payout transferred (Ref: ${ref})`,
      createdBy: adminId,
    });
  }

  return payout;
};

export const createRiderAdjustment = async ({
  riderId,
  type,
  amountRupees,
  description,
  orderId = null,
  adminId,
}) => {
  if (!["bonus", "incentive", "penalty", "adjustment"].includes(type)) {
    throw new ApiError(400, "Invalid adjustment type");
  }
  const numericAmount = Number(amountRupees);
  if (!Number.isFinite(numericAmount) || numericAmount === 0) {
    throw new ApiError(400, "Amount must be a non-zero number");
  }
  const desc = String(description || "").trim();
  if (desc.length < 3) {
    throw new ApiError(400, "Description is required");
  }

  const rawPaise = Math.round(Math.abs(numericAmount) * 100);
  const signedPaise =
    type === "penalty" ? -rawPaise : type === "adjustment" && numericAmount < 0 ? -rawPaise : rawPaise;
  const referenceId = buildReferenceId(type.toUpperCase().slice(0, 4));

  const earning = await RiderEarning.create({
    riderId,
    orderId: orderId || null,
    amount: fromPaise(signedPaise),
    amountPaise: signedPaise,
    earningType: type,
    status: "eligible",
    referenceId,
    description: desc.slice(0, 300),
    createdBy: adminId || null,
    earnedAt: new Date(),
  });

  await recordRiderWalletTransaction({
    riderId,
    orderId: orderId || null,
    earningId: earning._id,
    type,
    direction: signedPaise >= 0 ? "credit" : "debit",
    amountPaise: Math.abs(signedPaise),
    paymentMethod: "system",
    referenceId,
    idempotencyKey: `adjustment:${earning._id}`,
    description: desc.slice(0, 300),
    createdBy: adminId || null,
  });

  return earning;
};
