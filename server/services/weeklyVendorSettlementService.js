import crypto from "node:crypto";
import mongoose from "mongoose";
import FinancialLedger from "../models/FinancialLedger.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import Order from "../models/order.js";
import Vendor from "../models/vendor.js";
import VendorCodLedger from "../models/VendorCodLedger.js";
import VendorSettlement from "../models/VendorSettlement.js";
import WeeklyVendorSettlement from "../models/WeeklyVendorSettlement.js";
import { getFinancialSettingsAt } from "./financialConfigurationService.js";
import { appendFinancialLedgerEntries } from "./financialLedgerService.js";
import {
  createRazorpayXVendorPayout,
  fetchRazorpayXPayout,
  isRazorpayXPayoutConfigured,
} from "./razorpayXPayoutService.js";
import { createAuditLog } from "./auditLogService.js";
import { getWeeklySettlementWindow } from "./weeklySettlementSchedule.js";
import { ApiError } from "../utils/ApiError.js";

const PAYABLE_ENTRY_TYPES = ["vendor_payable", "vendor_refund_deduction", "adjustment"];

const sumByDirection = (entries) =>
  entries.reduce(
    (total, entry) =>
      total + (entry.direction === "credit" ? entry.amountPaise : -entry.amountPaise),
    0,
  );

const calculateLedgerPayable = (entries) => {
  const payableEntries = entries.filter((entry) => entry.entryType === "vendor_payable");
  if (!payableEntries.length) return null;
  const vendorPayablePaise = Math.max(0, sumByDirection(payableEntries));
  const refundAdjustmentPaise = entries
    .filter((entry) => entry.entryType === "vendor_refund_deduction")
    .reduce((total, entry) => total + entry.amountPaise, 0);
  const otherAdjustmentPaise = sumByDirection(
    entries.filter((entry) => entry.entryType === "adjustment"),
  );
  return {
    vendorPayablePaise,
    refundAdjustmentPaise,
    otherAdjustmentPaise,
    netPayablePaise:
      vendorPayablePaise - refundAdjustmentPaise + otherAdjustmentPaise,
  };
};

const groupBy = (items, keyFn) => {
  const groups = new Map();
  for (const item of items) {
    const key = keyFn(item);
    const group = groups.get(key) || [];
    group.push(item);
    groups.set(key, group);
  }
  return groups;
};

const getEligibleBreakdown = async ({
  vendorId,
  settlements,
  session,
}) => {
  const orderIds = settlements.map((settlement) => settlement.orderId);
  let orderQuery = Order.find({ _id: { $in: orderIds } })
    .select("status payment.method")
    .lean();
  let ledgerQuery = FinancialLedgerEntry.find({
    vendorId,
    orderId: { $in: orderIds },
    entryType: { $in: PAYABLE_ENTRY_TYPES },
  }).lean();
  let codQuery = VendorCodLedger.find({
    vendorId,
    orderId: { $in: orderIds },
  }).lean();
  if (session) {
    orderQuery = orderQuery.session(session);
    ledgerQuery = ledgerQuery.session(session);
    codQuery = codQuery.session(session);
  }
  const [orders, entries, codLedgers] = await Promise.all([
    orderQuery,
    ledgerQuery,
    codQuery,
  ]);
  const orderById = new Map(orders.map((order) => [String(order._id), order]));
  const entriesByOrder = groupBy(entries, (entry) => String(entry.orderId));
  const codByOrder = new Map(
    codLedgers.map((ledger) => [String(ledger.orderId), ledger]),
  );

  const included = [];
  const skipped = [];
  for (const settlement of settlements) {
    const orderId = String(settlement.orderId);
    const order = orderById.get(orderId);
    if (order?.status !== "delivered") {
      skipped.push({ settlement, reason: "order_not_delivered" });
      continue;
    }
    if (order.payment?.method === "cash") {
      const cod = codByOrder.get(orderId);
      if (
        !cod ||
        !["admin_received", "remitted"].includes(cod.status) ||
        Number(cod.outstandingAmountPaise || 0) !== 0 ||
        Number(cod.shortAmountPaise || 0) !== 0 ||
        Number(cod.excessAmountPaise || 0) !== 0
      ) {
        skipped.push({ settlement, reason: "cod_reconciliation_pending" });
        continue;
      }
    }
    const ledger = calculateLedgerPayable(entriesByOrder.get(orderId) || []);
    if (!ledger) {
      skipped.push({ settlement, reason: "vendor_payable_ledger_missing" });
      continue;
    }
    const storedPayable = Number(
      settlement.netPayablePaise ?? Math.round(Number(settlement.netPayable || 0) * 100),
    );
    const ledgerMismatch = ledger.netPayablePaise !== storedPayable;
    included.push({
      settlement,
      order,
      ledger,
      ledgerMismatch,
      breakdown: {
        settlementId: settlement._id,
        orderId: settlement.orderId,
        paymentId: settlement.paymentId,
        grossAmountPaise: Number(
          settlement.grossAmountPaise ??
            Math.round(Number(settlement.grossAmount || 0) * 100),
        ),
        commissionPaise: Number(
          settlement.commissionPaise ??
            Math.round(Number(settlement.commission || 0) * 100),
        ),
        refundAdjustmentPaise: ledger.refundAdjustmentPaise,
        otherAdjustmentPaise: ledger.otherAdjustmentPaise,
        netPayablePaise: ledger.netPayablePaise,
      },
    });
  }
  return { included, skipped };
};

const createVendorBatch = async ({
  vendorId,
  window,
  settings,
  now,
}) => {
  const existing = await WeeklyVendorSettlement.findOne({
    vendorId,
    periodKey: window.periodKey,
  });
  if (existing) return { created: false, batch: existing, skipped: [] };

  const session = await mongoose.startSession();
  let createdBatch;
  let skipped = [];
  try {
    await session.withTransaction(async () => {
      const settlements = await VendorSettlement.find({
        vendorId,
        vendorType: "vendor",
        settlementFrequency: "weekly",
        status: "eligible",
        eligibleAt: { $lte: window.periodEnd },
        $or: [{ weeklySettlementId: null }, { weeklySettlementId: { $exists: false } }],
      })
        .sort({ eligibleAt: 1, _id: 1 })
        .session(session);
      if (!settlements.length) return;

      const { included, skipped: skippedRows } = await getEligibleBreakdown({
        vendorId,
        settlements,
        session,
      });
      skipped = skippedRows.map(({ settlement, reason }) => ({
        settlementId: String(settlement._id),
        reason,
      }));
      if (!included.length) return;

      const totalPayablePaise = included.reduce(
        (total, item) => total + item.breakdown.netPayablePaise,
        0,
      );
      if (totalPayablePaise < Number(settings.minimumVendorPayoutPaise || 0)) {
        return;
      }
      if (totalPayablePaise <= 0) return;

      const hasLedgerMismatch = included.some((item) => item.ledgerMismatch);
      const hasNegativeOrderPayable = included.some(
        (item) => item.breakdown.netPayablePaise < 0,
      );
      const orderBreakdown = included.map((item) => item.breakdown);
      const batch = await WeeklyVendorSettlement.create(
        [
          {
            vendorId,
            periodKey: window.periodKey,
            periodStart: window.periodStart,
            periodEnd: window.periodEnd,
            orderBreakdown,
            grossAmountPaise: orderBreakdown.reduce(
              (total, item) => total + item.grossAmountPaise,
              0,
            ),
            commissionPaise: orderBreakdown.reduce(
              (total, item) => total + item.commissionPaise,
              0,
            ),
            refundAdjustmentPaise: orderBreakdown.reduce(
              (total, item) => total + item.refundAdjustmentPaise,
              0,
            ),
            otherAdjustmentPaise: orderBreakdown.reduce(
              (total, item) => total + item.otherAdjustmentPaise,
              0,
            ),
            netPayablePaise: totalPayablePaise,
            status:
              hasLedgerMismatch || hasNegativeOrderPayable ? "held" : "eligible",
            holdCode: hasLedgerMismatch
              ? "ledger_reconciliation_required"
              : hasNegativeOrderPayable
                ? "negative_order_payable"
                : "",
            failureReason: hasLedgerMismatch
              ? "The immutable financial ledger does not match the order settlement snapshot."
              : hasNegativeOrderPayable
                ? "An order has a negative payable balance and requires financial reconciliation."
                : "",
          },
        ],
        { session },
      );
      createdBatch = batch[0];

      const settlementIds = included.map((item) => item.settlement._id);
      const claim = await VendorSettlement.updateMany(
        {
          _id: { $in: settlementIds },
          status: "eligible",
          $or: [{ weeklySettlementId: null }, { weeklySettlementId: { $exists: false } }],
        },
        {
          $set: {
            status: "batched",
            weeklySettlementId: createdBatch._id,
            updatedAt: now,
          },
        },
        { session },
      );
      if (claim.modifiedCount !== settlementIds.length) {
        throw new Error("Weekly settlement source orders changed while being batched");
      }
      await FinancialLedger.updateMany(
        { orderId: { $in: included.map((item) => item.settlement.orderId) } },
        { $set: { settlementStatus: "batched", updatedAt: now } },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  if (createdBatch) {
    await createAuditLog({
      actor: { id: vendorId, type: "system", name: "weekly settlement scheduler" },
      action: "create",
      module: "payment",
      target: {
        id: createdBatch._id,
        type: "weekly_vendor_settlement",
        name: `Weekly settlement ${createdBatch.periodKey}`,
      },
      description: "Created a weekly settlement record from eligible financial ledger entries.",
      after: {
        vendorId: String(vendorId),
        periodStart: createdBatch.periodStart,
        periodEnd: createdBatch.periodEnd,
        orderCount: createdBatch.orderBreakdown.length,
        netPayablePaise: createdBatch.netPayablePaise,
        status: createdBatch.status,
      },
      metadata: { skippedSettlementCount: skipped.length },
    });
    return { created: true, batch: createdBatch, skipped };
  }
  const batch = await WeeklyVendorSettlement.findOne({
    vendorId,
    periodKey: window.periodKey,
  });
  return { created: false, batch, skipped };
};

export const generateDueWeeklyVendorSettlements = async (now = new Date()) => {
  const financial = await getFinancialSettingsAt(now);
  const settings = financial.settings;
  const window = getWeeklySettlementWindow(now, settings);
  if (window.periodEnd > now) {
    return { created: 0, batches: [], skipped: 0 };
  }
  const vendorIds = await VendorSettlement.distinct("vendorId", {
    vendorType: "vendor",
    settlementFrequency: "weekly",
    status: "eligible",
    eligibleAt: { $lte: window.periodEnd },
    $or: [{ weeklySettlementId: null }, { weeklySettlementId: { $exists: false } }],
  });
  const batches = [];
  let created = 0;
  let skipped = 0;
  for (const vendorId of vendorIds) {
    try {
      const result = await createVendorBatch({
        vendorId,
        window,
        settings,
        now,
      });
      if (result.batch) batches.push(result.batch);
      if (result.created) created += 1;
      skipped += result.skipped.length;
    } catch (error) {
      if (error?.code === 11000) continue;
      throw error;
    }
  }
  return { created, batches, skipped };
};

const commitPaidWeeklySettlement = async (
  batchId,
  payout,
  actorId = null,
  attemptId,
) => {
  if (!attemptId) throw new ApiError(409, "Payout attempt identity is required");
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const batch = await WeeklyVendorSettlement.findOneAndUpdate(
        {
          _id: batchId,
          status: { $in: ["processing", "eligible"] },
          $or: [
            { providerPayoutId: "" },
            { providerPayoutId: payout.id },
            { providerPayoutId: { $exists: false } },
          ],
        },
        {
          $set: {
            status: "paid",
            providerPayoutId: payout.id,
            providerStatus: payout.status,
            providerUtr: payout.utr || "",
            providerMode: payout.mode || "",
            processedAt: new Date(),
            processedBy: actorId,
            failureReason: "",
            holdCode: "",
            "payoutAttempts.$[attempt].status": "paid",
            "payoutAttempts.$[attempt].providerPayoutId": payout.id,
            "payoutAttempts.$[attempt].completedAt": new Date(),
          },
        },
        {
          returnDocument: "after",
          session,
          arrayFilters: [{ "attempt.attemptId": attemptId, "attempt.status": "processing" }],
        },
      );
      if (!batch) {
        const existing = await WeeklyVendorSettlement.findById(batchId).session(session);
        if (existing?.status === "paid" && existing.providerPayoutId === payout.id) {
          updated = existing;
          return;
        }
        throw new ApiError(409, "Weekly settlement changed before provider confirmation");
      }
      const settlementIds = batch.orderBreakdown.map((item) => item.settlementId);
      const sources = await VendorSettlement.find({
        _id: { $in: settlementIds },
        weeklySettlementId: batch._id,
        status: { $in: ["batched", "processing"] },
      }).session(session);
      if (sources.length !== settlementIds.length) {
        throw new ApiError(409, "Weekly settlement source orders are inconsistent");
      }
      for (const item of batch.orderBreakdown) {
        await appendFinancialLedgerEntries(
          [
            {
              idempotencyKey: `weekly-vendor-settlement:${batch._id}:${item.settlementId}`,
              entryType: "vendor_settlement",
              direction: "debit",
              amountPaise: Math.max(0, item.netPayablePaise),
              orderId: item.orderId,
              paymentId: item.paymentId,
              vendorId: batch.vendorId,
              vendorType: "vendor",
              settlementId: item.settlementId,
              providerReference: payout.id,
              description: "Weekly vendor settlement confirmed by RazorpayX",
            },
          ],
          { session },
        );
      }
      await VendorSettlement.updateMany(
        { _id: { $in: settlementIds }, weeklySettlementId: batch._id },
        { $set: { status: "paid", processedAt: new Date(), updatedAt: new Date() } },
        { session },
      );
      await FinancialLedger.updateMany(
        {
          vendorId: batch.vendorId,
          orderId: { $in: batch.orderBreakdown.map((item) => item.orderId) },
        },
        { $set: { settlementStatus: "paid", updatedAt: new Date() } },
        { session },
      );
      for (const item of batch.orderBreakdown) {
        await VendorCodLedger.updateOne(
          { orderId: item.orderId, vendorId: batch.vendorId },
          {
            $set: { settlementStatus: "paid" },
            $inc: { vendorSettledAmountPaise: Math.max(0, item.netPayablePaise) },
          },
          { session },
        );
      }
      updated = batch;
    });
  } finally {
    await session.endSession();
  }
  return updated;
};

const updatePayoutFailure = async (
  batch,
  { status, code, reason, payoutId = "", attemptId },
) => {
  if (!attemptId) throw new ApiError(409, "Payout attempt identity is required");
  const finalStatus = status === "reversed" ? "reversed" : "failed";
  const now = new Date();
  const latest = await WeeklyVendorSettlement.findOneAndUpdate(
    { _id: batch._id, status: "processing" },
    {
      $set: {
        status: finalStatus,
        providerStatus: status,
        providerPayoutId: payoutId || batch.providerPayoutId,
        failureReason: reason,
        updatedAt: now,
        ...(finalStatus === "reversed" ? { processedAt: now } : {}),
      },
      $setOnInsert: {},
    },
    { returnDocument: "after" },
  );
  if (!latest) return WeeklyVendorSettlement.findById(batch._id);
  await WeeklyVendorSettlement.updateOne(
    { _id: batch._id, "payoutAttempts.attemptId": attemptId },
    {
      $set: {
        "payoutAttempts.$.status": finalStatus,
        "payoutAttempts.$.failureCode": code || "",
        "payoutAttempts.$.failureReason": reason,
        "payoutAttempts.$.providerPayoutId": payoutId,
        "payoutAttempts.$.completedAt": now,
      },
    },
  );
  await VendorSettlement.updateMany(
    { weeklySettlementId: batch._id, status: { $in: ["batched", "processing"] } },
    { $set: { status: "failed", failureReason: reason, updatedAt: now } },
  );
  return latest;
};

const commitReversedWeeklySettlement = async (batch, payout) => {
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const current = await WeeklyVendorSettlement.findOneAndUpdate(
        {
          _id: batch._id,
          status: "paid",
          providerPayoutId: payout.id,
        },
        {
          $set: {
            status: "reversed",
            providerStatus: "reversed",
            providerUtr: payout.utr || batch.providerUtr,
            failureReason: "RazorpayX confirmed that the weekly payout was reversed.",
          },
        },
        { returnDocument: "after", session },
      );
      if (!current) {
        updated = await WeeklyVendorSettlement.findById(batch._id).session(session);
        return;
      }
      for (const item of current.orderBreakdown) {
        await appendFinancialLedgerEntries(
          [
            {
              idempotencyKey: `weekly-vendor-settlement-reversal:${current._id}:${item.settlementId}`,
              entryType: "vendor_settlement_reversal",
              direction: "credit",
              amountPaise: Math.max(0, item.netPayablePaise),
              orderId: item.orderId,
              paymentId: item.paymentId,
              vendorId: current.vendorId,
              vendorType: "vendor",
              settlementId: item.settlementId,
              providerReference: payout.id,
              description: "Weekly vendor settlement reversal confirmed by RazorpayX",
            },
          ],
          { session },
        );
        const codLedger = await VendorCodLedger.findOne({
          orderId: item.orderId,
          vendorId: current.vendorId,
        }).session(session);
        if (codLedger) {
          const codUpdate = await VendorCodLedger.updateOne(
            {
              _id: codLedger._id,
              vendorSettledAmountPaise: {
                $gte: Math.max(0, item.netPayablePaise),
              },
            },
            {
              $set: { settlementStatus: "reversed" },
              $inc: {
                vendorSettledAmountPaise: -Math.max(0, item.netPayablePaise),
              },
            },
            { session },
          );
          if (codUpdate.modifiedCount !== 1) {
            throw new ApiError(409, "COD settlement balance is inconsistent during reversal");
          }
        }
      }
      await VendorSettlement.updateMany(
        { weeklySettlementId: current._id, status: "paid" },
        { $set: { status: "reversed", updatedAt: new Date() } },
        { session },
      );
      await FinancialLedger.updateMany(
        {
          vendorId: current.vendorId,
          orderId: { $in: current.orderBreakdown.map((item) => item.orderId) },
        },
        { $set: { settlementStatus: "reversed", updatedAt: new Date() } },
        { session },
      );
      updated = current;
    });
  } finally {
    await session.endSession();
  }
  return updated;
};

export const initiateWeeklyVendorSettlement = async ({
  settlementId,
  processedBy = null,
  provider = createRazorpayXVendorPayout,
  providerConfigured = isRazorpayXPayoutConfigured(),
}) => {
  let batch = await WeeklyVendorSettlement.findById(settlementId);
  if (!batch) throw new ApiError(404, "Weekly settlement not found");
  if (batch.status === "processing") {
    throw new ApiError(409, "Weekly payout is already processing; await provider confirmation");
  }
  if (!["eligible", "failed", "held"].includes(batch.status)) {
    throw new ApiError(409, "Weekly settlement is not eligible for processing");
  }
  if (batch.status === "held" && batch.holdCode !== "minimum_payout_threshold") {
    throw new ApiError(409, "Weekly settlement is held for reconciliation");
  }
  const financial = await getFinancialSettingsAt();
  if (
    batch.netPayablePaise < 100 ||
    batch.netPayablePaise < Number(financial.settings.minimumVendorPayoutPaise || 0)
  ) {
    await WeeklyVendorSettlement.updateOne(
      { _id: batch._id, status: { $in: ["eligible", "failed", "held"] } },
      {
        $set: {
          status: "held",
          holdCode: "minimum_payout_threshold",
          failureReason: "Net payable is below the configured minimum payout threshold.",
        },
      },
    );
    throw new ApiError(409, "Weekly settlement is below the minimum payout threshold");
  }
  if (!providerConfigured) {
    throw new ApiError(503, "RazorpayX weekly payout configuration is unavailable");
  }

  const orderIds = batch.orderBreakdown.map((item) => item.orderId);
  const [orders, entries] = await Promise.all([
    Order.find({ _id: { $in: orderIds } }).select("status").lean(),
    FinancialLedgerEntry.find({
      vendorId: batch.vendorId,
      orderId: { $in: orderIds },
      entryType: { $in: PAYABLE_ENTRY_TYPES },
      recordedAt: { $gt: batch.createdAt },
    }).select("entryType orderId").lean(),
  ]);
  if (
    orders.length !== orderIds.length ||
    orders.some((order) => order.status !== "delivered") ||
    entries.length
  ) {
    await WeeklyVendorSettlement.updateOne(
      { _id: batch._id, status: { $in: ["eligible", "failed", "held"] } },
      {
        $set: {
          status: "held",
          holdCode: "post_batch_financial_change",
          failureReason: "An included order changed or has new ledger adjustments after batch creation.",
        },
      },
    );
    throw new ApiError(409, "Weekly settlement requires financial reconciliation before payout");
  }

  const vendor = await Vendor.findById(batch.vendorId)
    .select(
      "businessName email phone bankDetails.accountHolderName bankDetails.ifscCode bankDetails.isVerified bankDetails.verificationStatus +bankDetails.accountNumber",
    );
  if (!vendor) throw new ApiError(404, "Vendor not found");
  if (
    vendor.bankDetails?.isVerified !== true ||
    vendor.bankDetails?.verificationStatus !== "verified"
  ) {
    throw new ApiError(409, "Verified vendor bank details are required");
  }

  const attemptId = crypto.randomUUID();
  const idempotencyKey = crypto.randomUUID();
  const providerReference = `FMWS-${batch._id}-${attemptId.slice(0, 8)}`;
  const claimed = await WeeklyVendorSettlement.findOneAndUpdate(
    { _id: batch._id, status: { $in: ["eligible", "failed", "held"] } },
    {
      $set: {
        status: "processing",
        providerReference,
        providerPayoutId: "",
        processedBy,
        failureReason: "",
        holdCode: "",
        providerStatus: "initiating",
      },
      $push: {
        payoutAttempts: {
          attemptId,
          idempotencyKey,
          providerReference,
          status: "processing",
          createdAt: new Date(),
        },
      },
    },
    { returnDocument: "after" },
  );
  if (!claimed) throw new ApiError(409, "Weekly payout was claimed by another request");
  await VendorSettlement.updateMany(
    { weeklySettlementId: batch._id, status: { $in: ["batched", "failed"] } },
    { $set: { status: "processing", updatedAt: new Date() } },
  );

  let payout;
  try {
    payout = await provider({
      vendor,
      amountPaise: claimed.netPayablePaise,
      referenceId: providerReference,
      idempotencyKey,
    });
  } catch (error) {
    if (error.definitive) {
      await updatePayoutFailure(claimed, {
        status: "failed",
        code: error.code,
        reason: error.message,
        attemptId,
      });
    }
    throw error;
  }
  if (
    !payout?.id ||
    payout.amountPaise !== claimed.netPayablePaise ||
    payout.currency !== "INR" ||
    payout.referenceId !== providerReference
  ) {
    await WeeklyVendorSettlement.updateOne(
      { _id: claimed._id, status: "processing" },
      {
        $set: {
          status: "held",
          holdCode: "provider_response_mismatch",
          failureReason: "RazorpayX response did not match the requested settlement.",
          ...(payout?.id ? { providerPayoutId: String(payout.id) } : {}),
          ...(payout?.status ? { providerStatus: String(payout.status) } : {}),
          ...(payout?.mode ? { providerMode: String(payout.mode) } : {}),
          ...(payout?.utr ? { providerUtr: String(payout.utr) } : {}),
          ...(payout?.id
            ? { "payoutAttempts.$[attempt].providerPayoutId": String(payout.id) }
            : {}),
        },
      },
      { arrayFilters: [{ "attempt.attemptId": attemptId }] },
    );
    throw new ApiError(502, "RazorpayX payout response did not match the settlement");
  }

  const responseStatus = payout.status.toLowerCase();
  await WeeklyVendorSettlement.updateOne(
    { _id: claimed._id, status: "processing" },
    {
      $set: {
        providerPayoutId: payout.id,
        providerStatus: responseStatus,
        providerMode: payout.mode || "",
        providerUtr: payout.utr || "",
        bankAccountLast4: String(vendor.bankDetails?.accountNumber || "").slice(-4),
        "payoutAttempts.$[attempt].providerPayoutId": payout.id,
      },
    },
    { arrayFilters: [{ "attempt.attemptId": attemptId }] },
  );
  if (responseStatus === "processed") {
    await commitPaidWeeklySettlement(
      claimed._id,
      payout,
      processedBy,
      attemptId,
    );
  } else if (["failed", "rejected", "cancelled", "reversed"].includes(responseStatus)) {
    await updatePayoutFailure(claimed, {
      status: responseStatus === "reversed" ? "reversed" : "failed",
      code: responseStatus,
      reason: `RazorpayX payout ${responseStatus}.`,
      payoutId: payout.id,
      attemptId,
    });
  }
  return WeeklyVendorSettlement.findById(claimed._id);
};

export const applyRazorpayXPayoutUpdate = async (payout) => {
  if (!payout?.id || !payout?.reference_id || !payout?.status) return null;
  const batch = await WeeklyVendorSettlement.findOne({
    $or: [
      { providerPayoutId: payout.id },
      { "payoutAttempts.providerPayoutId": payout.id },
      { providerReference: payout.reference_id },
      { "payoutAttempts.providerReference": payout.reference_id },
    ],
  });
  if (!batch) return null;
  const attempt = batch.payoutAttempts.find(
    (item) =>
      item.providerReference === payout.reference_id ||
      item.providerPayoutId === payout.id,
  );
  if (
    !attempt ||
    (attempt.providerPayoutId && attempt.providerPayoutId !== payout.id)
  ) {
    return batch;
  }
  if (
    Number(payout.amount) !== batch.netPayablePaise ||
    String(payout.currency || "") !== "INR" ||
    payout.reference_id !== attempt.providerReference
  ) {
    throw new ApiError(409, "RazorpayX payout webhook does not match the weekly settlement");
  }
  const status = String(payout.status).toLowerCase();
  const normalized = {
    id: String(payout.id),
    amountPaise: Number(payout.amount),
    currency: String(payout.currency),
    status,
    mode: String(payout.mode || ""),
    utr: String(payout.utr || ""),
    referenceId: String(payout.reference_id),
    attemptId: attempt.attemptId,
  };
  if (
    status === "reversed" &&
    attempt.status === "paid" &&
    batch.status === "paid" &&
    batch.providerPayoutId === normalized.id
  ) {
    return commitReversedWeeklySettlement(batch, normalized);
  }
  if (
    attempt.status === "paid" &&
    batch.status === "paid" &&
    batch.providerPayoutId === normalized.id
  ) {
    return WeeklyVendorSettlement.findOneAndUpdate(
      { _id: batch._id, status: "paid" },
      {
        $set: {
          providerStatus: status,
          providerUtr: normalized.utr || batch.providerUtr,
        },
      },
      { returnDocument: "after" },
    );
  }
  if (attempt.status !== "processing" || batch.status !== "processing") {
    return batch;
  }
  if (status === "processed") {
    return commitPaidWeeklySettlement(
      batch._id,
      normalized,
      null,
      attempt.attemptId,
    );
  }
  if (["failed", "rejected", "cancelled", "reversed"].includes(status)) {
    return updatePayoutFailure(batch, {
      status: status === "reversed" ? "reversed" : "failed",
      code: status,
      reason: `RazorpayX payout ${status}.`,
      payoutId: normalized.id,
      attemptId: attempt.attemptId,
    });
  }
  const updated = await WeeklyVendorSettlement.findOneAndUpdate(
    { _id: batch._id, status: "processing" },
    {
      $set: {
        status: "processing",
        providerPayoutId: normalized.id,
        providerStatus: status,
        providerMode: normalized.mode,
        providerUtr: normalized.utr,
        "payoutAttempts.$[attempt].providerPayoutId": normalized.id,
      },
    },
    {
      returnDocument: "after",
      arrayFilters: [{ "attempt.attemptId": attempt.attemptId }],
    },
  );
  return updated || WeeklyVendorSettlement.findById(batch._id);
};

export const reconcileWeeklyVendorSettlement = async (settlementId) => {
  const batch = await WeeklyVendorSettlement.findById(settlementId);
  if (!batch) throw new ApiError(404, "Weekly settlement not found");
  if (!batch.providerPayoutId) {
    throw new ApiError(
      409,
      "RazorpayX has not returned a payout reference; reconcile through the provider dashboard or wait for its signed webhook.",
    );
  }
  const payout = await fetchRazorpayXPayout(batch.providerPayoutId);
  const update = {
    id: payout.id,
    reference_id: payout.referenceId,
    amount: payout.amountPaise,
    currency: payout.currency,
    status: payout.status,
    mode: payout.mode,
    utr: payout.utr,
  };
  const reconciled = await applyRazorpayXPayoutUpdate(update);
  if (!reconciled) throw new ApiError(404, "Weekly settlement not found for provider payout");
  return reconciled;
};

export const markWeeklySettlementAttempted = async (batchId, actor, req) => {
  const batch = await WeeklyVendorSettlement.findById(batchId);
  if (!batch) return null;
  await createAuditLog({
    actor: {
      id: actor?._id || batch.vendorId,
      type: actor ? "admin" : "system",
      name: actor ? `${actor.firstName || ""} ${actor.lastName || ""}`.trim() : "RazorpayX webhook",
      email: actor?.email || "",
    },
    action: "payment",
    module: "payment",
    target: {
      id: batch._id,
      type: "weekly_vendor_settlement",
      name: batch.providerReference || String(batch._id),
    },
    description: "Weekly vendor settlement payout was submitted or reconciled.",
    after: {
      status: batch.status,
      providerPayoutId: batch.providerPayoutId,
      netPayablePaise: batch.netPayablePaise,
    },
    req,
  });
  return batch;
};
