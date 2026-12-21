import crypto from "node:crypto";
import mongoose from "mongoose";
import FinancialLedger from "../models/FinancialLedger.js";
import Order from "../models/order.js";
import Payment from "../models/payment.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Vendor from "../models/vendor.js";
import VendorSettlement from "../models/VendorSettlement.js";
import { appendFinancialLedgerEntries } from "./financialLedgerService.js";
import { fetchRouteLinkedAccount } from "./razorpayRouteService.js";
import { getRazorpayClient, isRazorpayRouteEnabled } from "./razorpayClient.js";
import { toPaise } from "../utils/money.js";
import { ApiError } from "../utils/ApiError.js";
import VendorCodLedger from "../models/VendorCodLedger.js";
import { getFinancialSettingsAt } from "./financialConfigurationService.js";

const syncVendorCodSettlementStatus = async (
  orderId,
  settlementStatus,
  settledAmountPaise = 0,
) => {
  if (!mongoose.isValidObjectId(orderId)) return;
  await VendorCodLedger.updateOne(
    { orderId },
    {
      $set: { settlementStatus },
      ...(settledAmountPaise > 0
        ? { $inc: { vendorSettledAmountPaise: settledAmountPaise } }
        : {}),
    },
  );
};

const ROUTE_ACCOUNT_COOLING_PERIOD_MS = 24 * 60 * 60 * 1000;

async function holdSettlement(settlementId, holdCode, reason) {
  const settlement = await VendorSettlement.findOneAndUpdate(
    { _id: settlementId, status: { $in: ["eligible", "failed", "held"] } },
    {
      $set: {
        status: "held",
        holdCode,
        failureReason: reason,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  if (settlement) {
    await syncVendorCodSettlementStatus(settlement.orderId, "held");
  }
  return settlement || VendorSettlement.findById(settlementId);
}

function getAllocation(payment, settlement) {
  return payment.vendorAllocations?.find(
    (allocation) =>
      String(allocation.subOrderId) === String(settlement.orderId) &&
      String(allocation.vendorId) === String(settlement.vendorId) &&
      (allocation.vendorType || "vendor") ===
        (settlement.vendorType || "vendor"),
  );
}

async function recordRouteTransferFees(settlement, attempt, transfer) {
  const routeFeeTotalPaise = transfer.fees;
  const routeTaxPaise = transfer.tax;
  const hasTaxBreakdown =
    Number.isSafeInteger(routeTaxPaise) &&
    routeTaxPaise >= 0 &&
    Number.isSafeInteger(routeFeeTotalPaise) &&
    routeTaxPaise <= routeFeeTotalPaise;
  const feeExcludingTaxPaise = Number.isSafeInteger(routeFeeTotalPaise)
    ? Math.max(
        routeFeeTotalPaise - (hasTaxBreakdown ? routeTaxPaise : 0),
        0,
      )
    : null;
  const entries = [
    ...(feeExcludingTaxPaise > 0
      ? [
          {
            entryType: "gateway_fee",
            direction: "debit",
            amountPaise: feeExcludingTaxPaise,
            description: "Razorpay Route transfer fee absorbed by platform",
          },
        ]
      : []),
    ...(hasTaxBreakdown && routeTaxPaise > 0
      ? [
          {
            entryType: "gateway_fee_tax",
            direction: "debit",
            amountPaise: routeTaxPaise,
            description: "Tax on Razorpay Route transfer fee absorbed by platform",
          },
        ]
      : []),
  ];
  if (!entries.length) return;
  await appendFinancialLedgerEntries(
    entries.map((entry) => ({
      ...entry,
      idempotencyKey: `route-transfer:${transfer.id}:${entry.entryType}`,
      orderId: settlement.orderId,
      paymentId: settlement.paymentId,
      vendorId: settlement.vendorId,
      vendorType: settlement.vendorType || "vendor",
      settlementId: settlement._id,
      providerReference: transfer.id,
    })),
  );
  await VendorSettlement.updateOne(
    {
      _id: settlement._id,
      attempts: { $elemMatch: { attemptId: attempt.attemptId, transferId: transfer.id } },
    },
    {
      $set: {
        "attempts.$.routeFeePaise":
          Number.isSafeInteger(transfer.fees) ? transfer.fees : null,
        "attempts.$.routeTaxPaise":
          Number.isSafeInteger(transfer.tax) ? transfer.tax : null,
        updatedAt: new Date(),
      },
    },
  );
}

export async function initiateVendorSettlement({
  settlementId,
  processedBy = null,
  provider = null,
  routeEnabled = isRazorpayRouteEnabled(),
}) {
  const candidate = await VendorSettlement.findById(settlementId);
  if (!candidate) throw new ApiError(404, "Settlement not found.");
  if (
    candidate.settlementFrequency === "weekly" ||
    candidate.weeklySettlementId
  ) {
    throw new ApiError(
      409,
      "Weekly-preference orders can only be paid through their weekly settlement.",
    );
  }
  if (!["eligible", "failed", "held"].includes(candidate.status)) {
    throw new ApiError(409, "Settlement is not eligible for processing.");
  }
  const order = await Order.findById(candidate.orderId).select("status");
  if (order?.status !== "delivered") {
    throw new ApiError(409, "Settlement cannot be processed before delivery.");
  }
  const financial = await getFinancialSettingsAt();
  const amountPaise =
    candidate.netPayablePaise ?? toPaise(candidate.netPayable || 0);
  if (
    Number.isSafeInteger(amountPaise) &&
    amountPaise > 0 &&
    amountPaise < Number(financial.settings.minimumVendorPayoutPaise || 0)
  ) {
    const settlement = await holdSettlement(
      settlementId,
      "minimum_payout_threshold",
      "Net payable amount is below the configured minimum payout threshold.",
    );
    return { settlement, transfer: null, initiated: false };
  }
  if (!routeEnabled) {
    const settlement = await holdSettlement(
      settlementId,
      "route_not_enabled",
      "Razorpay Route is not enabled for this merchant account.",
    );
    return { settlement, transfer: null, initiated: false };
  }
  const razorpay = provider || getRazorpayClient();

  const Entity = candidate.vendorType === "tiffinHouse" ? TiffinHouse : Vendor;
  const vendor = await Entity.findById(candidate.vendorId)
    .select(
      "+razorpayLinkedAccountId razorpayLinkedAccountVerified razorpayRouteStatus razorpayRouteCreatedAt bankDetails.isVerified",
    )
    .lean();
  if (
    !vendor?.razorpayLinkedAccountId ||
    vendor.razorpayRouteStatus !== "verified" ||
    !vendor.razorpayLinkedAccountVerified ||
    vendor.bankDetails?.isVerified !== true
  ) {
    const settlement = await holdSettlement(
      settlementId,
      "linked_account_unverified",
      "The vendor's Razorpay linked account and bank verification must both be verified.",
    );
    return { settlement, transfer: null, initiated: false };
  }

  let linkedAccount;
  try {
    linkedAccount = await fetchRouteLinkedAccount(
      vendor.razorpayLinkedAccountId,
      String(candidate.vendorId),
      razorpay,
    );
  } catch (error) {
    if (/not associated with this vendor|valid Razorpay linked account ID/i.test(error.message)) {
      const settlement = await holdSettlement(
        settlementId,
        "linked_account_mismatch",
        "The provider linked account does not match this vendor.",
      );
      return { settlement, transfer: null, initiated: false };
    }
    console.error("Razorpay linked-account verification unavailable:", {
      settlementId: String(candidate._id),
      errorName: error.name,
      errorCode: error.code,
    });
    throw new ApiError(502, "Could not verify the vendor linked account with Razorpay.");
  }
  if (linkedAccount.status !== "verified") {
    const reason =
      linkedAccount.reason || "Razorpay linked-account verification is pending.";
    await Entity.updateOne(
      { _id: candidate.vendorId },
      {
        $set: {
          razorpayRouteStatus: linkedAccount.status,
          razorpayRouteStatusReason: reason,
          razorpayRouteCheckedAt: new Date(),
          razorpayLinkedAccountVerified: false,
        },
      },
    );
    const settlement = await holdSettlement(
      settlementId,
      "linked_account_unverified",
      reason,
    );
    return { settlement, transfer: null, initiated: false };
  }

  const createdAt = vendor.razorpayRouteCreatedAt || linkedAccount.createdAt;
  const createdAtMs = createdAt ? new Date(createdAt).getTime() : NaN;
  if (
    !Number.isFinite(createdAtMs) ||
    Date.now() - createdAtMs < ROUTE_ACCOUNT_COOLING_PERIOD_MS
  ) {
    const settlement = await holdSettlement(
      settlementId,
      "linked_account_cooling_period",
      "Razorpay requires a 24-hour cooling period after linked-account creation.",
    );
    return { settlement, transfer: null, initiated: false };
  }

  const payment = await Payment.findById(candidate.paymentId);
  if (
    !payment ||
    !["captured", "partially_refunded"].includes(payment.status) ||
    !payment.razorpayPaymentId ||
    payment.currency !== "INR"
  ) {
    const settlement = await holdSettlement(
      settlementId,
      "payment_not_settleable",
      "A captured INR provider payment is required before settlement.",
    );
    return { settlement, transfer: null, initiated: false };
  }
  const allocation = getAllocation(payment, candidate);
  const candidateAmountPaise =
    candidate.netPayablePaise ?? toPaise(candidate.netPayable || 0);
  if (
    !allocation ||
    !Number.isSafeInteger(candidateAmountPaise) ||
    candidateAmountPaise <= 0 ||
    candidateAmountPaise > Number(allocation.vendorPayablePaise || 0)
  ) {
    const settlement = await holdSettlement(
      settlementId,
      "invalid_payable",
      "Settlement amount does not match the captured vendor allocation.",
    );
    return { settlement, transfer: null, initiated: false };
  }
  if (
    !Number.isSafeInteger(payment.amountPaise) ||
    !Number.isSafeInteger(payment.gatewayFeePaise) ||
    (payment.gatewayTaxPaise != null &&
      (!Number.isSafeInteger(payment.gatewayTaxPaise) ||
        payment.gatewayTaxPaise < 0 ||
        payment.gatewayTaxPaise > payment.gatewayFeePaise)) ||
    payment.gatewayFeePaise < 0
  ) {
    const settlement = await holdSettlement(
      settlementId,
      "payment_fee_unreconciled",
      "Provider fee data is unavailable. Reconcile the captured payment before settlement.",
    );
    return { settlement, transfer: null, initiated: false };
  }
  const availablePaise = payment.amountPaise - payment.gatewayFeePaise;
  if (candidateAmountPaise >= payment.amountPaise || candidateAmountPaise > availablePaise) {
    const settlement = await holdSettlement(
      settlementId,
      "payment_balance_insufficient",
      "Vendor transfer exceeds the captured payment balance after gateway fees.",
    );
    return { settlement, transfer: null, initiated: false };
  }
  const existingSettlements = await VendorSettlement.find({
    paymentId: payment._id,
    _id: { $ne: candidate._id },
  })
    .select("status netPayablePaise netPayable attempts")
    .lean();
  const alreadyCommittedPaise = existingSettlements.reduce((total, item) => {
    if (item.attempts?.length) {
      return (
        total +
        item.attempts.reduce((sum, attempt) => {
          if (attempt.status === "failed") return sum;
          return (
            sum +
            Math.max(
              Number(attempt.amountPaise || 0) -
                Number(attempt.reversedAmountPaise || 0),
              0,
            )
          );
        }, 0)
      );
    }
    if (["processing", "paid"].includes(item.status)) {
      return (
        total +
        Number(item.netPayablePaise ?? toPaise(item.netPayable || 0))
      );
    }
    return total;
  }, 0);
  if (alreadyCommittedPaise + candidateAmountPaise > availablePaise) {
    const settlement = await holdSettlement(
      settlementId,
      "payment_balance_insufficient",
      "Existing transfers and this settlement exceed the captured payment balance after gateway fees.",
    );
    return { settlement, transfer: null, initiated: false };
  }

  const claimed = await VendorSettlement.findOneAndUpdate(
    { _id: settlementId, status: { $in: ["eligible", "failed", "held"] } },
    {
      $set: {
        status: "processing",
        holdCode: "",
        failureReason: "",
        processedAt: null,
        processedBy,
        updatedAt: new Date(),
      },
      $inc: { attemptCount: 1 },
    },
    { returnDocument: "after" },
  );
  if (!claimed) {
    throw new ApiError(409, "Settlement was claimed by another request.");
  }

  const attemptId = crypto.randomUUID();
  claimed.attempts.push({
    attemptId,
    linkedAccountId: vendor.razorpayLinkedAccountId,
    amountPaise: candidateAmountPaise,
    status: "processing",
    createdAt: new Date(),
  });
  await claimed.save();
  await FinancialLedger.updateOne(
    { orderId: claimed.orderId },
    { $set: { settlementStatus: "processing", updatedAt: new Date() } },
  );
  await syncVendorCodSettlementStatus(claimed.orderId, "processing");

  try {
    const result = await razorpay.payments.transfer(
      payment.razorpayPaymentId,
      {
        transfers: [
          {
            account: vendor.razorpayLinkedAccountId,
            amount: candidateAmountPaise,
            currency: "INR",
            notes: {
              settlement_id: String(claimed._id),
              settlement_attempt_id: attemptId,
            },
          },
        ],
      },
    );
    const transfer = result?.items?.[0] || result?.transfers?.[0];
    if (!transfer?.id) {
      throw new Error("Razorpay did not return a transfer reference.");
    }
    const savedAttempt = await VendorSettlement.updateOne(
      {
        _id: claimed._id,
        attempts: { $elemMatch: { attemptId, status: "processing" } },
      },
      {
        $set: {
          "attempts.$.transferId": transfer.id,
          transferId: transfer.id,
          updatedAt: new Date(),
        },
      },
    );
    if (!savedAttempt.modifiedCount) {
      throw new Error("Settlement attempt could not be linked to the provider transfer.");
    }
    const settlement = await confirmVendorTransferFromProvider({
      ...transfer,
      notes: {
        ...(transfer.notes || {}),
        settlement_id: String(claimed._id),
        settlement_attempt_id: attemptId,
      },
    });
    return {
      settlement: settlement || await VendorSettlement.findById(claimed._id),
      transfer,
      initiated: true,
    };
  } catch (error) {
    await VendorSettlement.updateOne(
      {
        _id: claimed._id,
        attempts: { $elemMatch: { attemptId, status: "processing" } },
      },
      {
        $set: {
          failureReason:
            "Transfer request outcome is uncertain; reconcile with Razorpay before retrying.",
          updatedAt: new Date(),
        },
      },
    );
    console.error("Razorpay vendor transfer request needs reconciliation:", {
      settlementId: String(claimed._id),
      attemptId,
      errorName: error.name,
    });
    throw new ApiError(
      502,
      "Transfer request outcome is uncertain. Reconcile with Razorpay before retrying.",
    );
  }
}

export async function confirmVendorTransferFromProvider(providerTransfer) {
  if (!providerTransfer?.id) return null;
  const attemptId = providerTransfer.notes?.settlement_attempt_id;
  const match = [
    { "attempts.transferId": providerTransfer.id },
    ...(attemptId ? [{ "attempts.attemptId": attemptId }] : []),
  ];
  const settlement = await VendorSettlement.findOne({ $or: match });
  if (!settlement) return null;
  const attempt = settlement.attempts.find(
    (entry) =>
      entry.transferId === providerTransfer.id ||
      (attemptId && entry.attemptId === attemptId),
  );
  if (!attempt) return null;

  const payment = await Payment.findById(settlement.paymentId).select(
    "razorpayPaymentId",
  );
  const recipient = providerTransfer.recipient || providerTransfer.account;
  if (
    !Number.isSafeInteger(Number(providerTransfer.amount)) ||
    Number(providerTransfer.amount) !== attempt.amountPaise ||
    providerTransfer.currency !== "INR" ||
    recipient !== attempt.linkedAccountId ||
    !payment?.razorpayPaymentId ||
    providerTransfer.source !== payment.razorpayPaymentId
  ) {
    throw new Error("Razorpay transfer details do not match the settlement attempt.");
  }
  await recordRouteTransferFees(settlement, attempt, providerTransfer);

  const now = new Date();
  if (providerTransfer.status === "processed") {
    if (attempt.status === "processing") {
      const result = await VendorSettlement.updateOne(
        {
          _id: settlement._id,
          status: "processing",
          attempts: { $elemMatch: { attemptId: attempt.attemptId, status: "processing" } },
        },
        {
          $set: {
            status: "paid",
            holdCode: "",
            failureReason: "",
            processedAt: now,
            updatedAt: now,
            "attempts.$.status": "paid",
            "attempts.$.processedAt": now,
            "attempts.$.failureReason": "",
          },
        },
      );
      if (!result.modifiedCount) {
        const latest = await VendorSettlement.findById(settlement._id);
        const latestAttempt = latest?.attempts.find(
          (entry) => entry.attemptId === attempt.attemptId,
        );
        if (latestAttempt?.status !== "paid") return latest || settlement;
      }
    } else if (attempt.status !== "paid") {
      return settlement;
    }

    await appendFinancialLedgerEntries([
      {
        idempotencyKey: `vendor-settlement:${settlement._id}:${attempt.attemptId}`,
        entryType: "vendor_settlement",
        direction: "debit",
        amountPaise: attempt.amountPaise,
        orderId: settlement.orderId,
        paymentId: settlement.paymentId,
        vendorId: settlement.vendorId,
        vendorType: settlement.vendorType || "vendor",
        settlementId: settlement._id,
        providerReference: providerTransfer.id,
        description: "Vendor settlement confirmed by Razorpay Route",
      },
    ]);
    await FinancialLedger.updateOne(
      { orderId: settlement.orderId },
      { $set: { settlementStatus: "paid", updatedAt: now } },
    );
    await syncVendorCodSettlementStatus(
      settlement.orderId,
      "paid",
      attempt.amountPaise,
    );
    return VendorSettlement.findById(settlement._id);
  }

  if (providerTransfer.status === "failed") {
    if (attempt.status === "processing") {
      const result = await VendorSettlement.updateOne(
        {
          _id: settlement._id,
          status: "processing",
          attempts: { $elemMatch: { attemptId: attempt.attemptId, status: "processing" } },
        },
        {
          $set: {
            status: "failed",
            failureReason:
              providerTransfer.failure_reason ||
              providerTransfer.status_details?.description ||
              "Vendor transfer failed at the payment provider.",
            processedAt: now,
            updatedAt: now,
            "attempts.$.status": "failed",
            "attempts.$.processedAt": now,
            "attempts.$.failureReason":
              providerTransfer.failure_reason ||
              providerTransfer.status_details?.description ||
              "Vendor transfer failed at the payment provider.",
          },
        },
      );
      if (!result.modifiedCount) {
        const latest = await VendorSettlement.findById(settlement._id);
        const latestAttempt = latest?.attempts.find(
          (entry) => entry.attemptId === attempt.attemptId,
        );
        if (latestAttempt?.status !== "failed") return latest || settlement;
      }
    } else if (attempt.status !== "failed") {
      return settlement;
    }
    await FinancialLedger.updateOne(
      { orderId: settlement.orderId },
      { $set: { settlementStatus: "failed", updatedAt: now } },
    );
    return VendorSettlement.findById(settlement._id);
  }

  if (["reversed", "partially_reversed"].includes(providerTransfer.status)) {
    if (!["paid", "reversed"].includes(attempt.status)) {
      throw new Error("Razorpay cannot reverse a transfer that was not processed.");
    }
    const reversedAmountPaise = Number(
      providerTransfer.amount_reversed ??
        providerTransfer.reversed_amount ??
        (providerTransfer.status === "reversed" ? attempt.amountPaise : 0),
    );
    if (
      !Number.isSafeInteger(reversedAmountPaise) ||
      reversedAmountPaise <= attempt.reversedAmountPaise ||
      reversedAmountPaise > attempt.amountPaise
    ) {
      if (reversedAmountPaise === attempt.reversedAmountPaise) {
        return settlement;
      }
      throw new Error("Razorpay returned an invalid transfer reversal amount.");
    }
    const reversalDeltaPaise =
      reversedAmountPaise - attempt.reversedAmountPaise;
    const nextStatus =
      reversedAmountPaise === attempt.amountPaise
        ? "reversed"
        : "partially_reversed";
    await VendorSettlement.updateOne(
      { _id: settlement._id },
      {
        $set: {
          status: nextStatus,
          updatedAt: now,
          "attempts.$[attempt].status": "reversed",
          "attempts.$[attempt].reversedAmountPaise": reversedAmountPaise,
          "attempts.$[attempt].processedAt": now,
        },
      },
      { arrayFilters: [{ "attempt.attemptId": attempt.attemptId }] },
    );
    await appendFinancialLedgerEntries([
      {
        idempotencyKey: `vendor-settlement-reversal:${settlement._id}:${attempt.attemptId}:${reversedAmountPaise}`,
        entryType: "vendor_settlement_reversal",
        direction: "credit",
        amountPaise: reversalDeltaPaise,
        orderId: settlement.orderId,
        paymentId: settlement.paymentId,
        vendorId: settlement.vendorId,
        vendorType: settlement.vendorType || "vendor",
        settlementId: settlement._id,
        providerReference: providerTransfer.id,
        description: "Vendor settlement reversal confirmed by Razorpay Route",
      },
    ]);
    await FinancialLedger.updateOne(
      { orderId: settlement.orderId },
      { $set: { settlementStatus: nextStatus, updatedAt: now } },
    );
    return VendorSettlement.findById(settlement._id);
  }

  return settlement;
}

export async function reconcileVendorSettlement({
  settlementId,
  provider = null,
}) {
  const settlement = await VendorSettlement.findById(settlementId);
  if (!settlement) throw new ApiError(404, "Settlement not found.");
  if (!["processing", "paid", "reversed", "partially_reversed"].includes(settlement.status)) {
    throw new ApiError(409, "Settlement has no provider transfer to reconcile.");
  }
  const payment = await Payment.findById(settlement.paymentId);
  if (!payment?.razorpayPaymentId) {
    throw new ApiError(409, "Settlement has no captured Razorpay payment.");
  }
  const razorpay = provider || getRazorpayClient();
  const result = await razorpay.payments.fetchTransfer(payment.razorpayPaymentId);
  const attempts = settlement.attempts || [];
  const matchingTransfers = (result?.items || []).filter((transfer) =>
    attempts.some(
      (attempt) =>
        attempt.transferId === transfer.id ||
        (attempt.attemptId &&
          transfer.notes?.settlement_attempt_id === attempt.attemptId),
    ),
  );
  for (const transfer of matchingTransfers) {
    await confirmVendorTransferFromProvider(transfer);
  }
  return {
    settlement: await VendorSettlement.findById(settlementId),
    matchedTransfers: matchingTransfers.length,
  };
}
