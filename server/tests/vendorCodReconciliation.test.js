import assert from "node:assert/strict";
import {
  calculateCodDiscrepancyPaise,
  summarizeVendorCodEntries,
} from "../services/riderFinancialService.js";

const exact = calculateCodDiscrepancyPaise({
  submittedAmountPaise: 5000,
  physicallyReceivedPaise: 5000,
});
assert.deepEqual(exact, {
  reconciledAmountPaise: 5000,
  discrepancyPaise: 0,
  discrepancyType: "none",
});

const short = calculateCodDiscrepancyPaise({
  submittedAmountPaise: 5000,
  physicallyReceivedPaise: 4200,
});
assert.deepEqual(short, {
  reconciledAmountPaise: 4200,
  discrepancyPaise: 800,
  discrepancyType: "short",
});

const excess = calculateCodDiscrepancyPaise({
  submittedAmountPaise: 5000,
  physicallyReceivedPaise: 5300,
});
assert.deepEqual(excess, {
  reconciledAmountPaise: 5000,
  discrepancyPaise: 300,
  discrepancyType: "excess",
});

assert.throws(
  () =>
    calculateCodDiscrepancyPaise({
      submittedAmountPaise: 0,
      physicallyReceivedPaise: 100,
    }),
  /positive integers/,
);

const summary = summarizeVendorCodEntries([
  {
    vendorId: "vendor-a",
    collectedAmountPaise: 5000,
    remittedAmountPaise: 4200,
    adminReceivedAmountPaise: 4200,
    outstandingAmountPaise: 800,
    shortAmountPaise: 800,
    excessAmountPaise: 0,
    vendorPayablePaise: 4200,
    vendorSettledAmountPaise: 0,
  },
  {
    vendorId: "vendor-b",
    collectedAmountPaise: 3000,
    remittedAmountPaise: 3000,
    adminReceivedAmountPaise: 3000,
    outstandingAmountPaise: 0,
    shortAmountPaise: 0,
    excessAmountPaise: 200,
    vendorPayablePaise: 2500,
    vendorSettledAmountPaise: 0,
  },
]);
assert.equal(summary.get("vendor-a").collectedPaise, 5000);
assert.equal(summary.get("vendor-a").outstandingPaise, 800);
assert.equal(summary.get("vendor-b").adminReceivedPaise, 3000);
assert.equal(summary.get("vendor-b").excessPaise, 200);
assert.equal(summary.get("vendor-a").orderCount, 1);

console.log("vendor COD reconciliation calculations and aggregation passed");
