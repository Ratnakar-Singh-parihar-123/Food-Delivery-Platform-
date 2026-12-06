import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import {
  dashboardAggregations,
  dateRangeFromQuery,
  getFinanceLedger,
  summarizeFinanceDashboard,
} from "../controllers/adminFinanceController.js";
import Payment from "../models/payment.js";
import VendorSettlement from "../models/VendorSettlement.js";
import FinancialLedger from "../models/FinancialLedger.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import Rider from "../models/rider.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";
import Refund from "../models/Refund.js";
import Admin from "../models/admin.js";
import adminPaymentRoutes from "../routes/adminPaymentRoutes.js";
import {
  renderFinanceCsv,
  renderFinancePdf,
} from "../services/financeReportFormatters.js";

const source = {
  paymentSummary: {
    capturedPaise: 12500,
    count: 2,
    gatewayFeePaise: 450,
    feeDataMissing: 1,
  },
  failedPayments: { count: 3, amountPaise: 99000 },
  settlementSummary: {
    pending: { payablePaise: 10000, count: 2 },
    eligible: { payablePaise: 4000, count: 1 },
    processing: { payablePaise: 6000, count: 1 },
    held: { payablePaise: 500, count: 1 },
    paid: { payablePaise: 30000, count: 4 },
    failed: { payablePaise: 99999, count: 6 },
  },
  routeFees: { routeFeePaise: 25, routeTaxPaise: 5 },
  commissionSummary: {
    grossCommissionPaise: 1800,
    netCommissionPaise: 1600,
    platformFeePaise: 200,
  },
  collections: { collectedPaise: 7000, outstandingPaise: 2000 },
  depositSummary: {
    pending: { amountPaise: 1500 },
    confirmed: { amountPaise: 5000 },
    rejected: { amountPaise: 500 },
  },
  refunds: { completedPaise: 125 },
  riderBalances: {
    outstandingPaise: 9000,
    reservedPaise: 1000,
    pendingDepositPaise: 1500,
  },
  ledgerPayments: { amountPaise: 12000 },
  missingPaymentReferences: 1,
  processingTransfers: 2,
  paidWithoutTransferReference: 0,
};

const testStatusSeparatedDashboardMetrics = () => {
  const result = summarizeFinanceDashboard(source, {
    startDate: "2026-03-01",
    endDate: "2026-03-31",
  });
  assert.equal(result.onlinePayments.capturedPaise, 12500);
  assert.equal(result.onlinePayments.failedCount, 3);
  assert.equal(result.vendorLiabilities.pendingPaise, 20500);
  assert.equal(result.vendorLiabilities.pendingCount, 5);
  assert.equal(result.vendorLiabilities.paidPaise, 30000);
  assert.equal(result.platform.commissionNetPaise, 1600);
  assert.equal(result.riderCod.periodCollectionsPaise, 7000);
  assert.equal(result.riderCod.currentOutstandingBalancePaise, 9000);
  assert.equal(result.reconciliation.paymentLedgerDifferencePaise, 500);
};

const testDateRangeBoundariesAndValidation = () => {
  const range = dateRangeFromQuery({
    startDate: "2026-03-01",
    endDate: "2026-03-31",
  });
  assert.equal(range.$gte.toISOString(), "2026-03-01T00:00:00.000Z");
  assert.equal(range.$lte.toISOString(), "2026-03-31T23:59:59.999Z");
  assert.throws(
    () => dateRangeFromQuery({ startDate: "2026-02-30" }),
    /Invalid startDate/,
  );
  assert.throws(
    () => dateRangeFromQuery({ startDate: "2026-04-01", endDate: "2026-03-31" }),
    /startDate must be on or before endDate/,
  );
};

const testCapturedPaymentAggregationStatusFilter = async () => {
  const methods = [
    [Payment, "aggregate"],
    [Payment, "countDocuments"],
    [VendorSettlement, "aggregate"],
    [VendorSettlement, "countDocuments"],
    [FinancialLedger, "aggregate"],
    [FinancialLedgerEntry, "aggregate"],
    [Rider, "aggregate"],
    [RiderCashCollection, "aggregate"],
    [RiderCashRemittance, "aggregate"],
    [Refund, "aggregate"],
  ];
  const originals = methods.map(([model, method]) => [model, method, model[method]]);
  const calls = [];
  try {
    for (const [model, method] of methods) {
      model[method] = async (...args) => {
        calls.push({ model, method, args });
        return [];
      };
    }
    await dashboardAggregations(null);
    const paymentPipelines = calls
      .filter((call) => call.model === Payment && call.method === "aggregate")
      .map((call) => call.args[0]);
    const serialized = JSON.stringify(paymentPipelines);
    assert.match(serialized, /"captured","partially_refunded","refunded"/);
    assert.match(serialized, /"status":"failed"/);
    assert.doesNotMatch(serialized, /"captured","failed"/);
  } finally {
    for (const [model, method, original] of originals.reverse()) {
      model[method] = original;
    }
  }
};

const testFinanceLedgerFilteringAndResponseShape = async () => {
  const originalFind = FinancialLedgerEntry.find;
  const originalCount = FinancialLedgerEntry.countDocuments;
  const entry = {
    _id: "ledger-cod-1",
    entryType: "rider_cash_deposit",
    direction: "credit",
    amountPaise: 1200,
    providerReference: "payment_cod_1",
    recordedAt: new Date("2026-03-15T12:00:00.000Z"),
  };
  let capturedFilter;
  FinancialLedgerEntry.find = (filter) => {
    capturedFilter = filter;
    const query = {
      select() { return this; },
      populate() { return this; },
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      lean: async () => [entry],
    };
    return query;
  };
  FinancialLedgerEntry.countDocuments = async () => 1;
  let responseBody;
  let nextError;
  try {
    await getFinanceLedger(
      {
        query: {
          type: "rider_cash_deposit",
          direction: "credit",
          startDate: "2026-03-01",
          endDate: "2026-03-31",
          page: "1",
          limit: "25",
        },
      },
      {
        json: (body) => {
          responseBody = body;
        },
      },
      (error) => {
        nextError = error;
      },
    );
    assert.equal(nextError, undefined);
    assert.equal(capturedFilter.$and[0].entryType, "rider_cash_deposit");
    assert.equal(capturedFilter.$and[1].direction, "credit");
    assert.equal(responseBody.data.entries[0].providerReference, "payment_cod_1");
    assert.equal(responseBody.data.pagination.total, 1);
    assert.ok(responseBody.data.entryTypes.includes("rider_cash_deposit"));
  } finally {
    FinancialLedgerEntry.find = originalFind;
    FinancialLedgerEntry.countDocuments = originalCount;
  }
};

const testFinanceRoutesRequireAdminReadPermission = async () => {
  const originalSecret = process.env.JWT_ADMIN_SECRET;
  const originalFindById = Admin.findById;
  process.env.JWT_ADMIN_SECRET = "finance-test-secret";
  Admin.findById = async () => ({
    _id: "finance-test-admin",
    role: "support_admin",
    permissions: [],
    isActive: true,
  });

  const app = express();
  app.use("/payments", adminPaymentRoutes);
  app.use((error, _req, res, _next) => {
    res.status(error.statusCode || 500).json({ message: error.message });
  });
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const url = `http://127.0.0.1:${server.address().port}/payments/finance/overview`;
    const unauthenticated = await fetch(url);
    assert.equal(unauthenticated.status, 401);

    const token = jwt.sign(
      { id: "finance-test-admin", type: "admin" },
      process.env.JWT_ADMIN_SECRET,
      { issuer: "food-delivery-platform", audience: "admin-panel" },
    );
    const unauthorizedRole = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(unauthorizedRole.status, 403);
  } finally {
    Admin.findById = originalFindById;
    if (originalSecret === undefined) delete process.env.JWT_ADMIN_SECRET;
    else process.env.JWT_ADMIN_SECRET = originalSecret;
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
};

const testCsvEscapingAndPdfStructure = () => {
  const csv = renderFinanceCsv({
    title: "Finance report",
    rows: [{ order: '=HYPERLINK("bad")', amountPaise: 1234 }],
  });
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /INR 12\.34/);

  const pdf = renderFinancePdf({ title: "Finance report", rows: [{ amountPaise: 1234 }] });
  const text = pdf.toString("ascii");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.match(text, /xref/);
  assert.match(text, /startxref/);
  assert.match(text, /INR 12\.34/);
};

testStatusSeparatedDashboardMetrics();
testDateRangeBoundariesAndValidation();
await testCapturedPaymentAggregationStatusFilter();
await testFinanceLedgerFilteringAndResponseShape();
await testFinanceRoutesRequireAdminReadPermission();
testCsvEscapingAndPdfStructure();
console.log("Admin finance centre tests passed");
