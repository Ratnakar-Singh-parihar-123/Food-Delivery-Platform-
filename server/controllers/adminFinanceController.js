import mongoose from "mongoose";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import Payment from "../models/payment.js";
import VendorSettlement from "../models/VendorSettlement.js";
import FinancialLedger from "../models/FinancialLedger.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import Refund from "../models/Refund.js";
import Vendor from "../models/vendor.js";
import TiffinHouse from "../models/TiffinHouse.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  renderFinanceCsv,
  renderFinancePdf,
} from "../services/financeReportFormatters.js";

const CAPTURED_STATUSES = ["captured", "partially_refunded", "refunded"];
const PAYMENT_STATUSES = [
  "created",
  "pending",
  "authorized",
  "processing",
  "captured",
  "failed",
  "refunded",
  "partially_refunded",
  "reversed",
];
const SETTLEMENT_PENDING_STATUSES = [
  "pending",
  "eligible",
  "processing",
  "held",
];
const PAYMENT_METHODS = ["card", "upi", "netbanking", "wallet"];
const REPORT_TYPES = [
  "daily",
  "monthly",
  "payments",
  "ledger",
  "vendor-settlements",
  "commission",
  "rider-cod",
  "refunds",
  "reconciliation",
];
const MAX_PAGE_SIZE = 100;
const MAX_REPORT_ROWS = 5000;
const LEDGER_ENTRY_TYPES =
  FinancialLedgerEntry.schema.path("entryType").enumValues;

const amountPaiseExpression = (paiseField, rupeeField) => ({
  $ifNull: [
    `$${paiseField}`,
    { $round: [{ $multiply: [{ $ifNull: [`$${rupeeField}`, 0] }, 100] }, 0] },
  ],
});

export const dateRangeFromQuery = ({ startDate, endDate }) => {
  const range = {};
  const parseDate = (value, label, inclusiveEnd = false) => {
    if (typeof value !== "string" || !value.trim()) {
      throw new ApiError(400, `Invalid ${label}`);
    }
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const parsed = new Date(dateOnly ? `${value}T00:00:00.000Z` : value);
    if (
      !Number.isFinite(parsed.getTime()) ||
      (dateOnly && parsed.toISOString().slice(0, 10) !== value)
    ) {
      throw new ApiError(400, `Invalid ${label}`);
    }
    if (inclusiveEnd && dateOnly) {
      parsed.setUTCHours(23, 59, 59, 999);
    }
    return parsed;
  };
  if (startDate) {
    range.$gte = parseDate(startDate, "startDate");
  }
  if (endDate) {
    range.$lte = parseDate(endDate, "endDate", true);
  }
  if (range.$gte && range.$lte && range.$gte > range.$lte) {
    throw new ApiError(400, "startDate must be on or before endDate");
  }
  return Object.keys(range).length ? range : null;
};

const dateClause = (primaryField, fallbackField, range) => {
  if (!range) return null;
  if (!fallbackField) return { [primaryField]: range };
  return {
    $or: [
      { [primaryField]: range },
      { [primaryField]: null, [fallbackField]: range },
    ],
  };
};

const withConditions = (filter, ...conditions) => {
  const validConditions = conditions.filter(Boolean);
  return validConditions.length
    ? { $and: [filter, ...validConditions] }
    : filter;
};

const safePage = (value) => Math.max(Number.parseInt(value, 10) || 1, 1);
const safeLimit = (value) =>
  Math.min(Math.max(Number.parseInt(value, 10) || 25, 1), MAX_PAGE_SIZE);

const assertObjectId = (value, label) => {
  if (value && !mongoose.isValidObjectId(value)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return value ? new mongoose.Types.ObjectId(value) : null;
};

const getCommissionValueExpression = () => ({
  $multiply: [
    {
      $cond: [
        { $eq: [{ $type: "$platformCommission" }, "missing"] },
        { $ifNull: ["$commissionAmount", 0] },
        {
          $subtract: [
            "$platformCommission",
            { $ifNull: ["$platformFeeAmount", 0] },
          ],
        },
      ],
    },
    100,
  ],
});

const netCommissionRupees = (entry) =>
  entry.platformCommission === undefined || entry.platformCommission === null
    ? Number(entry.commissionAmount || 0)
    : Number(entry.platformCommission || 0) -
      Number(entry.platformFeeAmount || 0);

const enrichVendorNames = async (rows, getId = (row) => row.vendorId) => {
  const vendors = new Set();
  const houses = new Set();
  for (const row of rows) {
    const id = getId(row);
    if (!id) continue;
    if (row.vendorType === "tiffinHouse") houses.add(String(id));
    else vendors.add(String(id));
  }
  const [vendorDocs, houseDocs] = await Promise.all([
    vendors.size
      ? Vendor.find({ _id: { $in: [...vendors] } })
          .select("businessName")
          .lean()
      : [],
    houses.size
      ? TiffinHouse.find({ _id: { $in: [...houses] } })
          .select("businessName")
          .lean()
      : [],
  ]);
  const names = new Map(
    [...vendorDocs, ...houseDocs].map((vendor) => [
      String(vendor._id),
      vendor.businessName || "Vendor",
    ]),
  );
  return rows.map((row) => ({
    ...row,
    vendorName: names.get(String(getId(row))) || "Unknown vendor",
  }));
};

export const dashboardAggregations = async (range) => {
  const paymentPeriod = withConditions(
    { currency: "INR" },
    { status: { $in: CAPTURED_STATUSES } },
    dateClause("capturedAt", "createdAt", range),
  );
  const failedPaymentPeriod = withConditions(
    { currency: "INR", status: "failed" },
    dateClause("createdAt", null, range),
  );
  const settlementPeriod = withConditions(
    {},
    dateClause("createdAt", null, range),
  );
  const ledgerPeriod = withConditions(
    {},
    dateClause("financialSnapshot.capturedAt", "createdAt", range),
  );
  const collectionPeriod = withConditions(
    { status: { $in: ["collected", "remitted"] } },
    dateClause("collectedAt", "createdAt", range),
  );
  const depositPeriod = range
    ? {
        $or: [
          { status: "confirmed", ...dateClause("processedAt", "createdAt", range) },
          { status: { $ne: "confirmed" }, createdAt: range },
        ],
      }
    : {};

  const [
    paymentSummary,
    failedPayments,
    settlementSummary,
    routeFees,
    commissionSummary,
    collections,
    depositSummary,
    refundSummary,
    riderBalances,
    ledgerPayments,
    missingPaymentReferences,
    processingTransfers,
    paidWithoutTransferReference,
  ] = await Promise.all([
    Payment.aggregate([
      { $match: paymentPeriod },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          capturedPaise: {
            $sum: amountPaiseExpression("amountPaise", "amount"),
          },
          gatewayFeePaise: { $sum: { $ifNull: ["$gatewayFeePaise", 0] } },
          feeDataMissing: {
            $sum: { $cond: [{ $eq: ["$gatewayFeePaise", null] }, 1, 0] },
          },
        },
      },
    ]),
    Payment.aggregate([
      { $match: failedPaymentPeriod },
      { $group: { _id: null, count: { $sum: 1 } } },
    ]),
    VendorSettlement.aggregate([
      { $match: settlementPeriod },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          payablePaise: {
            $sum: amountPaiseExpression("netPayablePaise", "netPayable"),
          },
        },
      },
    ]),
    VendorSettlement.aggregate([
      { $unwind: "$attempts" },
      {
        $match: withConditions(
          { "attempts.routeFeePaise": { $ne: null } },
          range
            ? {
                $or: [
                  { "attempts.processedAt": range },
                  {
                    "attempts.processedAt": null,
                    "attempts.createdAt": range,
                  },
                  {
                    "attempts.processedAt": null,
                    "attempts.createdAt": null,
                    createdAt: range,
                  },
                ],
              }
            : null,
        ),
      },
      {
        $group: {
          _id: null,
          routeFeePaise: { $sum: "$attempts.routeFeePaise" },
          routeTaxPaise: {
            $sum: { $ifNull: ["$attempts.routeTaxPaise", 0] },
          },
        },
      },
    ]),
    FinancialLedger.aggregate([
      { $match: ledgerPeriod },
      {
        $group: {
          _id: null,
          grossCommissionPaise: {
            $sum: {
              $multiply: [{ $ifNull: ["$commissionAmount", 0] }, 100],
            },
          },
          netCommissionPaise: { $sum: getCommissionValueExpression() },
          platformFeePaise: {
            $sum: {
              $multiply: [{ $ifNull: ["$platformFeeAmount", 0] }, 100],
            },
          },
        },
      },
    ]),
    RiderCashCollection.aggregate([
      { $match: collectionPeriod },
      {
        $group: {
          _id: null,
          collectedPaise: { $sum: "$amountPaise" },
          outstandingPaise: {
            $sum: {
              $max: [
                0,
                {
                  $subtract: [
                    "$amountPaise",
                    { $ifNull: ["$remittedAmountPaise", 0] },
                  ],
                },
              ],
            },
          },
        },
      },
    ]),
    RiderCashRemittance.aggregate([
      { $match: depositPeriod },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          amountPaise: { $sum: "$amountPaise" },
        },
      },
    ]),
    Refund.aggregate([
      {
        $match: withConditions(
          { status: "completed" },
          dateClause("processedAt", "createdAt", range),
        ),
      },
      {
        $group: {
          _id: null,
          completedPaise: {
            $sum: {
              $round: [
                { $multiply: [{ $ifNull: ["$amount", 0] }, 100] },
                0,
              ],
            },
          },
        },
      },
    ]),
    Rider.aggregate([
      {
        $group: {
          _id: null,
          outstandingPaise: { $sum: { $ifNull: ["$cashOutstandingPaise", 0] } },
          reservedPaise: { $sum: { $ifNull: ["$cashReservedPaise", 0] } },
          pendingDepositPaise: {
            $sum: { $ifNull: ["$cashRemittancePendingPaise", 0] },
          },
        },
      },
    ]),
    FinancialLedgerEntry.aggregate([
      {
        $match: {
          entryType: "customer_payment",
          direction: "credit",
          ...((range && { recordedAt: range }) || {}),
        },
      },
      { $group: { _id: null, amountPaise: { $sum: "$amountPaise" } } },
    ]),
    Payment.countDocuments({
      $and: [
        paymentPeriod,
        {
          $or: [
            { razorpayPaymentId: { $exists: false } },
            { razorpayPaymentId: null },
            { razorpayPaymentId: "" },
          ],
        },
      ],
    }),
    VendorSettlement.countDocuments({
      status: "processing",
      ...(range ? { createdAt: range } : {}),
    }),
    VendorSettlement.countDocuments({
      status: "paid",
      $or: [{ transferId: { $exists: false } }, { transferId: "" }, { transferId: null }],
      ...(range ? { createdAt: range } : {}),
    }),
  ]);

  return {
    paymentSummary: paymentSummary[0] || {},
    failedPayments: failedPayments[0] || {},
    settlementSummary: Object.fromEntries(
      settlementSummary.map((item) => [item._id, item]),
    ),
    routeFees: routeFees[0] || {},
    commissionSummary: commissionSummary[0] || {},
    collections: collections[0] || {},
    depositSummary: Object.fromEntries(
      depositSummary.map((item) => [item._id, item]),
    ),
    refunds: refundSummary[0] || {},
    riderBalances: riderBalances[0] || {},
    ledgerPayments: ledgerPayments[0] || {},
    missingPaymentReferences,
    processingTransfers,
    paidWithoutTransferReference,
  };
};

export const summarizeFinanceDashboard = (source, period = {}) => {
  const pendingSettlementPaise = SETTLEMENT_PENDING_STATUSES.reduce(
    (total, status) =>
      total + Number(source.settlementSummary[status]?.payablePaise || 0),
    0,
  );
  const paidSettlementPaise = Number(
    source.settlementSummary.paid?.payablePaise || 0,
  );
  const deposits = source.depositSummary;
  const capturedPaise = Number(source.paymentSummary.capturedPaise || 0);
  const ledgerCapturedPaise = Number(source.ledgerPayments.amountPaise || 0);

  return {
    period,
    onlinePayments: {
      capturedPaise,
      capturedCount: Number(source.paymentSummary.count || 0),
      gatewayFeePaise: Number(source.paymentSummary.gatewayFeePaise || 0),
      feeRecordsMissing: Number(source.paymentSummary.feeDataMissing || 0),
      failedCount: Number(source.failedPayments.count || 0),
    },
    vendorLiabilities: {
      pendingPaise: pendingSettlementPaise,
      paidPaise: paidSettlementPaise,
      pendingCount: SETTLEMENT_PENDING_STATUSES.reduce(
        (total, status) =>
          total + Number(source.settlementSummary[status]?.count || 0),
        0,
      ),
      paidCount: Number(source.settlementSummary.paid?.count || 0),
    },
    platform: {
      commissionGrossPaise: Number(
        source.commissionSummary.grossCommissionPaise || 0,
      ),
      commissionNetPaise: Number(
        source.commissionSummary.netCommissionPaise || 0,
      ),
      commissionAdjustmentsPaise:
        Number(source.commissionSummary.netCommissionPaise || 0) -
        Number(source.commissionSummary.grossCommissionPaise || 0),
      platformFeePaise: Number(source.commissionSummary.platformFeePaise || 0),
      routeFeePaise: Number(source.routeFees.routeFeePaise || 0),
      routeTaxPaise: Number(source.routeFees.routeTaxPaise || 0),
    },
    refunds: {
      completedPaise: Number(source.refunds?.completedPaise || 0),
    },
    riderCod: {
      periodCollectionsPaise: Number(source.collections.collectedPaise || 0),
      periodCollectionOutstandingPaise: Number(
        source.collections.outstandingPaise || 0,
      ),
      currentOutstandingBalancePaise: Number(
        source.riderBalances.outstandingPaise || 0,
      ),
      currentReservedPaise: Number(source.riderBalances.reservedPaise || 0),
      currentPendingDepositsPaise: Number(
        source.riderBalances.pendingDepositPaise || 0,
      ),
      pendingVerificationPaise: Number(deposits.pending?.amountPaise || 0),
      verifiedDepositsPaise: Number(deposits.confirmed?.amountPaise || 0),
      rejectedDepositsPaise: Number(deposits.rejected?.amountPaise || 0),
    },
    reconciliation: {
      capturedPaymentPaise: capturedPaise,
      customerPaymentLedgerPaise: ledgerCapturedPaise,
      paymentLedgerDifferencePaise: capturedPaise - ledgerCapturedPaise,
      capturedPaymentsMissingProviderReference: source.missingPaymentReferences,
      pendingTransfers: source.processingTransfers,
      paidSettlementsMissingTransferReference:
        source.paidWithoutTransferReference,
    },
  };
};

export const getFinanceDashboard = asyncHandler(async (req, res) => {
  const range = dateRangeFromQuery(req.query);
  const source = await dashboardAggregations(range);
  res.json({
    success: true,
    data: summarizeFinanceDashboard(source, {
      startDate: req.query.startDate || null,
      endDate: req.query.endDate || null,
    }),
  });
});

export const getFinanceLedger = asyncHandler(async (req, res) => {
  const range = dateRangeFromQuery(req.query);
  const page = safePage(req.query.page);
  const limit = safeLimit(req.query.limit);
  const vendorId = assertObjectId(req.query.vendorId, "vendorId");
  const riderId = assertObjectId(req.query.riderId, "riderId");
  const orderId = assertObjectId(req.query.orderId, "orderId");
  if (req.query.type && !LEDGER_ENTRY_TYPES.includes(req.query.type)) {
    throw new ApiError(400, "Invalid financial ledger entry type");
  }
  if (req.query.direction && !["debit", "credit"].includes(req.query.direction)) {
    throw new ApiError(400, "Invalid financial ledger direction");
  }

  const conditions = [];
  if (req.query.type) conditions.push({ entryType: req.query.type });
  if (req.query.direction) conditions.push({ direction: req.query.direction });
  if (vendorId) conditions.push({ vendorId });
  if (riderId) conditions.push({ riderId });
  if (orderId) {
    conditions.push({
      $or: [{ orderId }, { parentOrderId: orderId }],
    });
  }
  if (range) conditions.push({ recordedAt: range });
  const filter = conditions.length ? { $and: conditions } : {};
  const [entries, total] = await Promise.all([
    FinancialLedgerEntry.find(filter)
      .select(
        "_id entryType direction amountPaise currency orderId parentOrderId paymentId vendorId vendorType refundId settlementId roomReservationId roomSettlementId riderId cashCollectionId cashRemittanceId providerReference description metadata recordedAt",
      )
      .populate("orderId", "orderNumber")
      .populate("parentOrderId", "orderNumber")
      .populate("paymentId", "razorpayPaymentId paymentMethod status capturedAt")
      .populate("riderId", "firstName lastName phone")
      .sort({ recordedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    FinancialLedgerEntry.countDocuments(filter),
  ]);
  const rows = await enrichVendorNames(entries);
  res.json({
    success: true,
    data: {
      entries: rows,
      entryTypes: LEDGER_ENTRY_TYPES,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

const parsePaymentFilters = (query) => {
  const range = dateRangeFromQuery(query);
  const page = safePage(query.page);
  const limit = safeLimit(query.limit);
  const vendorId = assertObjectId(query.vendorId, "vendorId");
  const orderId = assertObjectId(query.orderId, "orderId");
  if (query.status && !PAYMENT_STATUSES.includes(query.status)) {
    throw new ApiError(400, "Invalid payment status");
  }
  if (query.paymentMethod && !PAYMENT_METHODS.includes(query.paymentMethod)) {
    throw new ApiError(400, "Invalid payment method");
  }
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.paymentMethod) filter.paymentMethod = query.paymentMethod;
  const conditions = [];
  if (vendorId) {
    conditions.push({
      $or: [
        { vendorId },
        { "vendorAllocations.vendorId": vendorId },
      ],
    });
  }
  if (orderId) {
    conditions.push({
      $or: [{ orderId }, { "vendorAllocations.subOrderId": orderId }],
    });
  }
  const date = dateClause("capturedAt", "createdAt", range);
  if (date) conditions.push(date);
  return { filter: withConditions(filter, ...conditions), page, limit, range, vendorId };
};

export const getFinancePayments = asyncHandler(async (req, res) => {
  const { filter, page, limit, vendorId } = parsePaymentFilters(req.query);
  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate("orderId", "orderNumber vendor vendorType")
      .sort({ capturedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);
  const paymentIds = payments.map((payment) => payment._id);
  const ledgerRows = paymentIds.length
    ? await FinancialLedger.find({ paymentId: { $in: paymentIds } }).lean()
    : [];
  const ledgerByPayment = new Map();
  for (const row of ledgerRows) {
    const key = String(row.paymentId);
    const group = ledgerByPayment.get(key) || [];
    group.push(row);
    ledgerByPayment.set(key, group);
  }
  const results = payments.map((payment) => {
    const ledger = (ledgerByPayment.get(String(payment._id)) || []).filter(
      (row) => !vendorId || String(row.vendorId) === String(vendorId),
    );
    const allocationRows = (payment.vendorAllocations || []).filter(
      (item) => !vendorId || String(item.vendorId) === String(vendorId),
    );
    const hasAllocations = (payment.vendorAllocations || []).length > 0;
    const amountPaise = vendorId && hasAllocations
      ? allocationRows.reduce((totalAmount, item) => totalAmount + Number(item.amountPaise || 0), 0)
      : Number(
          payment.amountPaise ??
            Math.round(Number(payment.amount || 0) * 100),
        );
    const feePaise = vendorId
      ? null
      : payment.gatewayFeePaise == null
        ? null
        : Number(payment.gatewayFeePaise);
    const ledgerCommissionPaise = ledger.reduce(
      (totalAmount, row) =>
        totalAmount +
        Math.round(netCommissionRupees(row) * 100),
      0,
    );
    const ledgerVendorPayablePaise = ledger.reduce(
      (totalAmount, row) => totalAmount + Math.round(Number(row.vendorAmount || 0) * 100),
      0,
    );
    return {
      _id: payment._id,
      paymentId: payment.razorpayPaymentId || "",
      providerOrderId: payment.razorpayOrderId || "",
      internalOrderId: payment.orderId?._id || payment.orderId,
      orderNumber: payment.orderId?.orderNumber || "",
      status: payment.status,
      method: payment.paymentMethod || "",
      currency: payment.currency || "INR",
      capturedAt: payment.capturedAt || payment.createdAt,
      amountPaise,
      gatewayFeePaise: feePaise,
      commissionPaise:
        vendorId && allocationRows.length
          ? allocationRows.reduce((sum, item) => sum + Number(item.commissionPaise || 0), 0)
          : ledgerCommissionPaise,
      vendorPayablePaise:
        vendorId && allocationRows.length
          ? allocationRows.reduce((sum, item) => sum + Number(item.vendorPayablePaise || 0), 0)
          : ledgerVendorPayablePaise,
      refundStatus: payment.status === "refunded" || payment.status === "partially_refunded"
        ? payment.status
        : "none",
      vendorId: vendorId || payment.vendorId,
      vendorType:
        allocationRows[0]?.vendorType ||
        ledger[0]?.vendorType ||
        payment.orderId?.vendorType ||
        "vendor",
    };
  });
  const enriched = await enrichVendorNames(results, (row) => row.vendorId);
  res.json({
    success: true,
    data: {
      payments: enriched,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getFinanceCommission = asyncHandler(async (req, res) => {
  const range = dateRangeFromQuery(req.query);
  const vendorId = assertObjectId(req.query.vendorId, "vendorId");
  const orderId = assertObjectId(req.query.orderId, "orderId");
  const page = safePage(req.query.page);
  const limit = safeLimit(req.query.limit);
  const conditions = [
    dateClause("financialSnapshot.capturedAt", "createdAt", range),
  ];
  if (vendorId) conditions.push({ vendorId });
  if (orderId) conditions.push({ orderId });
  const filter = withConditions({}, ...conditions);
  const [ledger, total, summary, vendorSummary, dailySummary] = await Promise.all([
    FinancialLedger.find(filter)
      .populate("orderId", "orderNumber")
      .populate("paymentId", "razorpayPaymentId")
      .sort({ "financialSnapshot.capturedAt": -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    FinancialLedger.countDocuments(filter),
    FinancialLedger.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          grossCommissionPaise: {
            $sum: { $multiply: [{ $ifNull: ["$commissionAmount", 0] }, 100] },
          },
          netCommissionPaise: { $sum: getCommissionValueExpression() },
          adjustmentPaise: {
            $sum: {
              $subtract: [
                getCommissionValueExpression(),
                { $multiply: [{ $ifNull: ["$commissionAmount", 0] }, 100] },
              ],
            },
          },
        },
      },
    ]),
    FinancialLedger.aggregate([
      { $match: filter },
      {
        $group: {
          _id: { vendorId: "$vendorId", vendorType: "$vendorType" },
          grossCommissionPaise: {
            $sum: { $multiply: [{ $ifNull: ["$commissionAmount", 0] }, 100] },
          },
          netCommissionPaise: { $sum: getCommissionValueExpression() },
          orderCount: { $sum: 1 },
        },
      },
    ]),
    FinancialLedger.aggregate([
      { $match: filter },
      {
        $project: {
          vendorId: 1,
          vendorType: 1,
          date: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: {
                $ifNull: ["$financialSnapshot.capturedAt", "$createdAt"],
              },
            },
          },
          netCommissionPaise: getCommissionValueExpression(),
        },
      },
      {
        $group: {
          _id: "$date",
          netCommissionPaise: { $sum: "$netCommissionPaise" },
          orderCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const rows = ledger.map((entry) => {
    const grossCommissionPaise = Math.round(Number(entry.commissionAmount || 0) * 100);
    const netCommissionPaise = Math.round(netCommissionRupees(entry) * 100);
    return {
      orderId: entry.orderId?._id || entry.orderId,
      orderNumber: entry.orderId?.orderNumber || "",
      paymentReference:
        entry.paymentId?.razorpayPaymentId || String(entry.paymentId?._id || ""),
      vendorId: entry.vendorId,
      vendorType: entry.vendorType,
      capturedAt:
        entry.financialSnapshot?.capturedAt || entry.createdAt,
      commissionType: entry.commissionType,
      commissionRateBps: Number(entry.commissionRateBps || 0),
      commissionFixedPaise: Math.round(Number(entry.commissionFixedAmount || 0) * 100),
      grossCommissionPaise,
      netCommissionPaise,
      refundAdjustmentPaise: netCommissionPaise - grossCommissionPaise,
      refundPaise: Math.round(Number(entry.refund || 0) * 100),
    };
  });
  const enriched = await enrichVendorNames(rows);
  const vendors = await enrichVendorNames(
    vendorSummary.map((item) => ({
      vendorId: item._id.vendorId,
      vendorType: item._id.vendorType,
    })),
  );
  const vendorNames = new Map(
    vendors.map((item) => [String(item.vendorId), item.vendorName]),
  );
  res.json({
    success: true,
    data: {
      rows: enriched,
      summary: summary[0] || {
        grossCommissionPaise: 0,
        netCommissionPaise: 0,
        adjustmentPaise: 0,
      },
      byVendor: vendorSummary.map((item) => ({
        ...item,
        vendorName: vendorNames.get(String(item._id.vendorId)) || "Unknown vendor",
      })),
      byDay: dailySummary,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

const getPaymentMismatchRows = (range) =>
  Payment.aggregate([
    {
      $match: withConditions(
        { status: { $in: CAPTURED_STATUSES }, currency: "INR" },
        dateClause("capturedAt", "createdAt", range),
      ),
    },
    {
      $lookup: {
        from: FinancialLedgerEntry.collection.name,
        localField: "_id",
        foreignField: "paymentId",
        as: "entries",
      },
    },
    {
      $addFields: {
        customerEntries: {
          $filter: {
            input: "$entries",
            as: "entry",
            cond: {
              $and: [
                { $eq: ["$$entry.entryType", "customer_payment"] },
                { $eq: ["$$entry.direction", "credit"] },
              ],
            },
          },
        },
        expectedPaise: amountPaiseExpression("amountPaise", "amount"),
      },
    },
    {
      $addFields: {
        ledgerPaise: {
          $sum: {
            $map: {
              input: "$customerEntries",
              as: "entry",
              in: "$$entry.amountPaise",
            },
          },
        },
      },
    },
    {
      $match: {
        $expr: { $ne: ["$expectedPaise", { $ifNull: ["$ledgerPaise", 0] }] },
      },
    },
    { $sort: { capturedAt: -1, createdAt: -1 } },
    { $limit: 100 },
    {
      $project: {
        paymentId: "$_id",
        providerReference: "$razorpayPaymentId",
        status: 1,
        expectedPaise: 1,
        ledgerPaise: { $ifNull: ["$ledgerPaise", 0] },
        differencePaise: {
          $subtract: ["$expectedPaise", { $ifNull: ["$ledgerPaise", 0] }],
        },
        capturedAt: { $ifNull: ["$capturedAt", "$createdAt"] },
      },
    },
  ]);

export const getFinanceReconciliation = asyncHandler(async (req, res) => {
  const range = dateRangeFromQuery(req.query);
  const data = await loadReconciliationData(range);
  res.json({
    success: true,
    data: {
      generatedAt: new Date().toISOString(),
      readOnly: true,
      ...data,
    },
  });
});

const getDayMonthRows = async (range, granularity) => {
  const dateFormat = granularity === "monthly" ? "%Y-%m" : "%Y-%m-%d";
  const [payments, collections, deposits, refunds, settlements] = await Promise.all([
    Payment.aggregate([
      {
        $match: withConditions(
          { status: { $in: CAPTURED_STATUSES }, currency: "INR" },
          dateClause("capturedAt", "createdAt", range),
        ),
      },
      {
        $project: {
          date: {
            $dateToString: {
              format: dateFormat,
              date: { $ifNull: ["$capturedAt", "$createdAt"] },
            },
          },
          amountPaise: amountPaiseExpression("amountPaise", "amount"),
        },
      },
      {
        $group: {
          _id: "$date",
          capturedOnlinePaise: { $sum: "$amountPaise" },
          paymentCount: { $sum: 1 },
        },
      },
    ]),
    RiderCashCollection.aggregate([
      {
        $match: withConditions(
          { status: { $in: ["collected", "remitted"] } },
          dateClause("collectedAt", "createdAt", range),
        ),
      },
      {
        $project: {
          date: {
            $dateToString: {
              format: dateFormat,
              date: { $ifNull: ["$collectedAt", "$createdAt"] },
            },
          },
          amountPaise: 1,
        },
      },
      {
        $group: {
          _id: "$date",
          codCollectedPaise: { $sum: "$amountPaise" },
          codOrderCount: { $sum: 1 },
        },
      },
    ]),
    RiderCashRemittance.aggregate([
      {
        $match: withConditions(
          { status: "confirmed" },
          dateClause("processedAt", "createdAt", range),
        ),
      },
      {
        $project: {
          date: {
            $dateToString: {
              format: dateFormat,
              date: { $ifNull: ["$processedAt", "$createdAt"] },
            },
          },
          amountPaise: 1,
        },
      },
      { $group: { _id: "$date", riderDepositsPaise: { $sum: "$amountPaise" } } },
    ]),
    Refund.aggregate([
      {
        $match: withConditions(
          { status: "completed" },
          dateClause("processedAt", "createdAt", range),
        ),
      },
      {
        $project: {
          date: {
            $dateToString: {
              format: dateFormat,
              date: { $ifNull: ["$processedAt", "$createdAt"] },
            },
          },
          amountPaise: {
            $round: [{ $multiply: [{ $ifNull: ["$amount", 0] }, 100] }, 0],
          },
        },
      },
      { $group: { _id: "$date", refundsPaise: { $sum: "$amountPaise" } } },
    ]),
    VendorSettlement.aggregate([
      { $match: withConditions({}, dateClause("createdAt", null, range)) },
      {
        $group: {
          _id: {
            date: {
              $dateToString: { format: dateFormat, date: "$createdAt" },
            },
            status: "$status",
          },
          payablePaise: {
            $sum: amountPaiseExpression("netPayablePaise", "netPayable"),
          },
        },
      },
    ]),
  ]);
  const byDate = new Map();
  const get = (date) => {
    const row = byDate.get(date) || { date };
    byDate.set(date, row);
    return row;
  };
  for (const row of payments) Object.assign(get(row._id), row, { date: row._id });
  for (const row of collections) Object.assign(get(row._id), row, { date: row._id });
  for (const row of deposits) Object.assign(get(row._id), row, { date: row._id });
  for (const row of refunds) Object.assign(get(row._id), row, { date: row._id });
  for (const row of settlements) {
    const target = get(row._id.date);
    const payablePaise = Number(row.payablePaise || 0);
    if (["paid"].includes(row._id.status)) {
      target.vendorSettledPaise = Number(target.vendorSettledPaise || 0) + payablePaise;
    } else if (SETTLEMENT_PENDING_STATUSES.includes(row._id.status)) {
      target.vendorPendingPaise = Number(target.vendorPendingPaise || 0) + payablePaise;
    }
  }
  return [...byDate.values()]
    .map((row) => {
      const { _id, ...rest } = row;
      return rest;
    })
    .sort((left, right) => left.date.localeCompare(right.date));
};

const getReportRows = async (type, query) => {
  const range = dateRangeFromQuery(query);
  const vendorId = assertObjectId(query.vendorId, "vendorId");
  const status = query.status;
  if (type === "daily" || type === "monthly") {
    const rows = await getDayMonthRows(range, type);
    return {
      rows,
      summary: rows.reduce(
        (summary, row) => {
          for (const [key, value] of Object.entries(row)) {
            if (key === "date" || typeof value !== "number") continue;
            summary[key] = Number(summary[key] || 0) + value;
          }
          return summary;
        },
        {},
      ),
    };
  }
  if (type === "payments") {
    const { filter } = parsePaymentFilters({
      ...query,
      page: 1,
      limit: MAX_REPORT_ROWS,
    });
    const rows = await Payment.find(filter)
      .populate("orderId", "orderNumber")
      .sort({ capturedAt: -1, createdAt: -1 })
      .limit(MAX_REPORT_ROWS)
      .lean();
    return {
      rows: rows.map((payment) => ({
        paymentId: payment.razorpayPaymentId || "",
        providerOrderId: payment.razorpayOrderId || "",
        orderNumber: payment.orderId?.orderNumber || "",
        status: payment.status,
        paymentMethod: payment.paymentMethod || "",
        capturedAt: payment.capturedAt || payment.createdAt,
        amountPaise: Number(payment.amountPaise ?? Math.round(payment.amount * 100)),
        gatewayFeePaise: Number(payment.gatewayFeePaise || 0),
      })),
      summary: { exportedRows: rows.length, maximumRows: MAX_REPORT_ROWS },
    };
  }
  if (type === "ledger") {
    const riderId = assertObjectId(query.riderId, "riderId");
    const orderId = assertObjectId(query.orderId, "orderId");
    const filter = withConditions(
      {},
      dateClause("recordedAt", null, range),
      vendorId ? { vendorId } : null,
      riderId ? { riderId } : null,
      orderId
        ? { $or: [{ orderId }, { parentOrderId: orderId }] }
        : null,
    );
    const entries = await FinancialLedgerEntry.find(filter)
      .populate("orderId", "orderNumber")
      .populate("parentOrderId", "orderNumber")
      .populate("riderId", "firstName lastName")
      .sort({ recordedAt: -1, _id: -1 })
      .limit(MAX_REPORT_ROWS)
      .lean();
    const namedEntries = await enrichVendorNames(entries);
    const rows = namedEntries.map((entry) => ({
      recordedAt: entry.recordedAt,
      entryType: entry.entryType,
      direction: entry.direction,
      amountPaise: entry.amountPaise,
      orderNumber:
        entry.orderId?.orderNumber || entry.parentOrderId?.orderNumber || "",
      vendorName: entry.vendorId ? entry.vendorName : "",
      rider: entry.riderId
        ? `${entry.riderId.firstName || ""} ${entry.riderId.lastName || ""}`.trim()
        : "",
      providerReference: entry.providerReference || "",
      description: entry.description || "",
    }));
    return {
      rows,
      summary: { exportedRows: rows.length, maximumRows: MAX_REPORT_ROWS },
    };
  }
  if (type === "vendor-settlements") {
    if (status && !["pending", "eligible", "processing", "paid", "failed", "held", "reversed", "partially_reversed"].includes(status)) {
      throw new ApiError(400, "Invalid settlement status");
    }
    const filter = withConditions(
      status ? { status } : {},
      dateClause("createdAt", null, range),
      vendorId ? { vendorId } : null,
    );
    const settlements = await VendorSettlement.find(filter)
      .populate("orderId", "orderNumber")
      .sort({ createdAt: -1 })
      .limit(MAX_REPORT_ROWS)
      .lean();
    const rows = await enrichVendorNames(
      settlements.map((item) => ({
        settlementId: item._id,
        orderNumber: item.orderId?.orderNumber || "",
        vendorId: item.vendorId,
        vendorType: item.vendorType,
        status: item.status,
        createdAt: item.createdAt,
        processedAt: item.processedAt || null,
        grossPaise: Number(item.grossAmountPaise ?? Math.round(Number(item.grossAmount || 0) * 100)),
        commissionPaise: Number(item.commissionPaise ?? Math.round(Number(item.commission || 0) * 100)),
        netPayablePaise: Number(item.netPayablePaise ?? Math.round(Number(item.netPayable || 0) * 100)),
        gatewayFeePaise: item.gatewayFeePaise,
        transferId: item.transferId || "",
      })),
    );
    return { rows, summary: { exportedRows: rows.length, maximumRows: MAX_REPORT_ROWS } };
  }
  if (type === "commission") {
    const response = await getCommissionRowsForReport({ range, vendorId });
    return response;
  }
  if (type === "rider-cod") {
    const riderId = assertObjectId(query.riderId, "riderId");
    const validDepositStatuses = ["pending", "processing", "confirmed", "rejected"];
    if (status && !validDepositStatuses.includes(status)) {
      throw new ApiError(400, "Invalid rider deposit status");
    }
    const [collections, deposits] = await Promise.all([
      RiderCashCollection.find(
        withConditions(
          {
            status: { $in: ["collected", "remitted"] },
            ...(riderId ? { riderId } : {}),
          },
          dateClause("collectedAt", "createdAt", range),
        ),
      )
        .populate("orderId", "orderNumber")
        .populate("riderId", "firstName lastName phone")
        .sort({ collectedAt: -1 })
        .limit(MAX_REPORT_ROWS)
        .lean(),
      RiderCashRemittance.find(
        withConditions(
          { ...(status ? { status } : {}), ...(riderId ? { riderId } : {}) },
          dateClause("createdAt", null, range),
        ),
      )
        .populate("riderId", "firstName lastName phone")
        .sort({ createdAt: -1 })
        .limit(MAX_REPORT_ROWS)
        .lean(),
    ]);
    const rows = [
      ...collections.map((item) => ({
        recordType: "collection",
        recordedAt: item.collectedAt || item.createdAt,
        orderNumber: item.orderId?.orderNumber || "",
        rider: `${item.riderId?.firstName || ""} ${item.riderId?.lastName || ""}`.trim(),
        riderPhone: item.riderId?.phone || "",
        amountPaise: item.amountPaise,
        outstandingPaise: Math.max(item.amountPaise - Number(item.remittedAmountPaise || 0), 0),
        status: item.status,
      })),
      ...deposits.map((item) => ({
        recordType: "deposit",
        recordedAt: item.processedAt || item.createdAt,
        orderNumber: "",
        rider: `${item.riderId?.firstName || ""} ${item.riderId?.lastName || ""}`.trim(),
        riderPhone: item.riderId?.phone || "",
        amountPaise: item.amountPaise,
        outstandingPaise: null,
        status: item.status,
        reference: item.reference || "",
      })),
    ].sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt));
    return { rows, summary: { exportedRows: rows.length, maximumRows: MAX_REPORT_ROWS } };
  }
  if (type === "refunds") {
    const allowed = ["requested", "processing", "completed", "failed"];
    if (status && !allowed.includes(status)) throw new ApiError(400, "Invalid refund status");
    const refunds = await Refund.find(
      withConditions(
        status ? { status } : {},
        dateClause("createdAt", null, range),
      ),
    )
      .populate("orderId", "orderNumber")
      .populate("paymentId", "razorpayPaymentId")
      .sort({ createdAt: -1 })
      .limit(MAX_REPORT_ROWS)
      .lean();
    return {
      rows: refunds.map((item) => ({
        refundId: item._id,
        orderNumber: item.orderId?.orderNumber || "",
        paymentReference: item.paymentId?.razorpayPaymentId || "",
        status: item.status,
        amountPaise: Math.round(Number(item.amount || 0) * 100),
        providerRefundReference: item.razorpayRefundId || "",
        reason: item.reason,
        requestedAt: item.createdAt,
        processedAt: item.processedAt || null,
      })),
      summary: { exportedRows: refunds.length, maximumRows: MAX_REPORT_ROWS },
    };
  }
  if (type === "reconciliation") {
    const data = await loadReconciliationData(range);
    return {
      rows: [
        ...data.issues.paymentLedgerMismatches.map((row) => ({ issueType: "payment-ledger-mismatch", ...row })),
        ...data.issues.missingProviderReferences.map((row) => ({ issueType: "missing-provider-reference", ...row })),
        ...data.issues.unmatchedLedgerEntries.map((row) => ({ issueType: "unmatched-ledger-entry", ...row })),
        ...data.issues.duplicateProviderReferences.map((row) => ({ issueType: "duplicate-provider-reference", ...row })),
        ...data.issues.pendingOrUnreferencedTransfers.map((row) => ({ issueType: "pending-or-unreferenced-transfer", ...row })),
      ],
      summary: data.counts,
    };
  }
  throw new ApiError(400, "Unsupported finance report type");
};

const getCommissionRowsForReport = async ({ range, vendorId }) => {
  const filter = withConditions(
    {},
    dateClause("financialSnapshot.capturedAt", "createdAt", range),
    vendorId ? { vendorId } : null,
  );
  const ledger = await FinancialLedger.find(filter)
    .populate("orderId", "orderNumber")
    .sort({ createdAt: -1 })
    .limit(MAX_REPORT_ROWS)
    .lean();
  const rows = ledger.map((entry) => {
    const grossCommissionPaise = Math.round(Number(entry.commissionAmount || 0) * 100);
    const netCommissionPaise = Math.round(netCommissionRupees(entry) * 100);
    return {
      orderId: entry.orderId?._id || entry.orderId,
      orderNumber: entry.orderId?.orderNumber || "",
      vendorId: entry.vendorId,
      vendorType: entry.vendorType,
      capturedAt: entry.financialSnapshot?.capturedAt || entry.createdAt,
      commissionRateBps: Number(entry.commissionRateBps || 0),
      grossCommissionPaise,
      netCommissionPaise,
      refundAdjustmentPaise: netCommissionPaise - grossCommissionPaise,
    };
  });
  return { rows, summary: { exportedRows: rows.length, maximumRows: MAX_REPORT_ROWS } };
};

const loadReconciliationData = async (range) => {
  const [paymentLedgerMismatches, missingProviderReferences, unmatchedLedgerEntries, duplicateProviderReferences, pendingOrUnreferencedTransfers] =
    await Promise.all([
      getPaymentMismatchRows(range),
      Payment.find(
        withConditions(
          {
            status: { $in: CAPTURED_STATUSES },
            $or: [
              { razorpayPaymentId: { $exists: false } },
              { razorpayPaymentId: null },
              { razorpayPaymentId: "" },
            ],
          },
          dateClause("capturedAt", "createdAt", range),
        ),
      )
        .select("razorpayOrderId orderId amount amountPaise status capturedAt createdAt")
        .sort({ capturedAt: -1, createdAt: -1 })
        .limit(100)
        .populate("orderId", "orderNumber")
        .lean(),
      FinancialLedgerEntry.aggregate([
        {
          $match: withConditions(
            { paymentId: { $ne: null } },
            range ? { recordedAt: range } : null,
          ),
        },
        {
          $lookup: {
            from: Payment.collection.name,
            localField: "paymentId",
            foreignField: "_id",
            as: "payment",
          },
        },
        { $match: { payment: { $size: 0 } } },
        { $sort: { recordedAt: -1 } },
        { $limit: 100 },
      ]),
      FinancialLedgerEntry.aggregate([
        {
          $match: withConditions(
            {
              entryType: "customer_payment",
              direction: "credit",
              providerReference: { $nin: ["", null] },
              paymentId: { $ne: null },
            },
            range ? { recordedAt: range } : null,
          ),
        },
        {
          $group: {
            _id: "$providerReference",
            paymentIds: { $addToSet: "$paymentId" },
            entryCount: { $sum: 1 },
          },
        },
        { $match: { $expr: { $gt: [{ $size: "$paymentIds" }, 1] } } },
        { $limit: 100 },
      ]),
      VendorSettlement.find(
        withConditions(
          {
            $or: [
              { status: "processing" },
              {
                status: { $in: ["paid", "partially_reversed", "reversed"] },
                $or: [
                  { transferId: { $exists: false } },
                  { transferId: null },
                  { transferId: "" },
                ],
              },
            ],
          },
          dateClause("createdAt", null, range),
        ),
      )
        .select("vendorId vendorType orderId paymentId netPayablePaise netPayable status transferId attempts updatedAt")
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
    ]);
  return {
    issues: {
      paymentLedgerMismatches,
      missingProviderReferences,
      unmatchedLedgerEntries,
      duplicateProviderReferences,
      pendingOrUnreferencedTransfers,
    },
    counts: {
      paymentLedgerMismatches: paymentLedgerMismatches.length,
      missingProviderReferences: missingProviderReferences.length,
      unmatchedLedgerEntries: unmatchedLedgerEntries.length,
      duplicateProviderReferences: duplicateProviderReferences.length,
      pendingOrUnreferencedTransfers: pendingOrUnreferencedTransfers.length,
    },
  };
};

export const getFinanceReport = asyncHandler(async (req, res) => {
  const { type, format = "json" } = req.query;
  if (!REPORT_TYPES.includes(type)) throw new ApiError(400, "Invalid finance report type");
  if (!["json", "csv", "pdf"].includes(format)) {
    throw new ApiError(400, "format must be json, csv, or pdf");
  }
  const { rows, summary } = await getReportRows(type, req.query);
  const title = `FoodMitra ${type} finance report`;
  if (format === "json") {
    return res.json({
      success: true,
      data: {
        title,
        type,
        summary,
        rows,
        rowLimit: MAX_REPORT_ROWS,
        truncated: rows.length === MAX_REPORT_ROWS,
      },
    });
  }
  const filename = `${type}-finance-report-${new Date().toISOString().slice(0, 10)}`;
  await createAuditLog({
    actor: {
      id: req.admin?._id,
      type: "admin",
      name: req.admin?.name || "Administrator",
      email: req.admin?.email || "",
    },
    action: "export",
    module: "admin_finance",
    target: { id: type, type: "finance_report", name: title },
    description: `Downloaded ${type} finance report as ${format.toUpperCase()}`,
    req,
  });
  if (format === "csv") {
    const csv = renderFinanceCsv({ title, summary, rows });
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="${filename}.csv"`);
    return res.send(`\uFEFF${csv}`);
  }
  const pdf = renderFinancePdf({ title, summary, rows });
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="${filename}.pdf"`);
  return res.send(pdf);
});
