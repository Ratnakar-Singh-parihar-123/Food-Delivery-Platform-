import assert from "node:assert/strict";
import {
  DEFAULT_FINANCIAL_SETTINGS,
  calculateCommissionPaise,
  calculateRiderEarningPaise,
  calculateOrderFinancialSnapshot,
  validateFinancialSettings,
} from "../services/financialConfigurationService.js";
import {
  validateVendorCommissionOverrides,
  validateTiffinHouseCommissionRule,
} from "../controllers/adminVendorController.js";
import { getWeeklyPayoutPeriod } from "../services/riderPayoutService.js";
import {
  calculateProportionalPaise,
  calculatePercentagePaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";

assert.equal(DEFAULT_FINANCIAL_SETTINGS.riderCashLimitPaise, 70000);
assert.equal(validateFinancialSettings({}).vendorCommissionBps, 1500);
assert.equal(
  validateFinancialSettings({ vendorCommissionBps: 1250 }).vendorCommissionBps,
  1250,
);
assert.equal(
calculateCommissionPaise(12345, {
  enabled: true,
  type: "fixed",
  rateBps: 0,
  fixedPaise: 250,
}),
250,
);
assert.equal(
calculateCommissionPaise(12345, {
  enabled: true,
  type: "fixed",
  rateBps: 0,
  fixedPaise: 20000,
}),
12345,
);
assert.equal(
calculateCommissionPaise(12345, {
  enabled: false,
  type: "percentage",
  rateBps: 1500,
  fixedPaise: 0,
}),
0,
);
assert.throws(
  () => validateFinancialSettings({ vendorCommissionBps: 10001 }),
  /cannot exceed/,
);
assert.throws(
  () => validateFinancialSettings({ riderCashLimitPaise: 700.5 }),
  /non-negative integer/,
);
assert.deepEqual(
  validateVendorCommissionOverrides({
    foodOrders: null,
    tableReservations: null,
    eventBookings: {
      enabled: true,
      type: "fixed",
      rateBps: 0,
      fixedPaise: 500,
    },
  }).eventBookings,
  {
    enabled: true,
    type: "fixed",
    rateBps: 0,
    fixedPaise: 500,
  },
);
assert.throws(
  () =>
    validateVendorCommissionOverrides({
      foodOrders: null,
      tableReservations: null,
      eventBookings: { enabled: true, type: "fixed", fixedPaise: 100 },
    }),
  /invalid/,
);
assert.deepEqual(
  validateTiffinHouseCommissionRule({
    enabled: true,
    type: "percentage",
    rateBps: 1250,
    fixedPaise: 0,
  }),
  {
    enabled: true,
    type: "percentage",
    rateBps: 1250,
    fixedPaise: 0,
  },
);
assert.equal(validateTiffinHouseCommissionRule(null), null);
assert.throws(
  () =>
    validateTiffinHouseCommissionRule({
      enabled: true,
      type: "percentage",
      rateBps: 10001,
      fixedPaise: 0,
    }),
  /invalid/,
);
assert.equal(toPaise(12.34), 1234);
assert.equal(fromPaise(1234), 12.34);
assert.equal(calculatePercentagePaise(12345, 1250), 1543);
assert.equal(
  calculateProportionalPaise({
    refundPaise: 2500,
    paymentPaise: 10000,
    basePaise: 8000,
  }),
  2000,
);
assert.equal(
  calculateProportionalPaise({
    refundPaise: 1,
    paymentPaise: 3,
    basePaise: 1,
  }),
  0,
);
assert.equal(
  calculateProportionalPaise({
    refundPaise: 7000,
    paymentPaise: 10000,
    basePaise: 8000,
    priorPaise: 2000,
    isFinalRefund: true,
  }),
  6000,
);

const orderSnapshot = calculateOrderFinancialSnapshot({
  financialConfig: {
    version: "config-v1",
    settings: {
      ...DEFAULT_FINANCIAL_SETTINGS,
      vendorCommissionBps: 1000,
      foodOrderCommission: {
        enabled: true,
        type: "percentage",
        rateBps: 1000,
        fixedPaise: 0,
      },
      packagingFeePaise: 100,
      platformFeePaise: 50,
      deliveryBaseFeePaise: 200,
      deliveryPerKmPaise: 100,
      deliveryMinimumFeePaise: 0,
    },
  },
  vendor: { commissionOverrideBps: null },
  itemTotalPaise: 10000,
  distanceKm: 2,
});
assert.equal(orderSnapshot.commissionPaise, 1000);
assert.equal(orderSnapshot.vendorPayablePaise, 9000);
assert.equal(orderSnapshot.pricing.grandTotal, 105.5);
assert.equal(orderSnapshot.snapshot.configurationVersion, "config-v1");
assert.equal(orderSnapshot.snapshot.commissionType, "percentage");

const vendorSpecificFixedCommission = calculateOrderFinancialSnapshot({
  financialConfig: {
    version: "config-v2",
    settings: DEFAULT_FINANCIAL_SETTINGS,
  },
  vendor: {
    commissionOverrides: {
      foodOrders: {
        enabled: true,
        type: "fixed",
        rateBps: 0,
        fixedPaise: 325,
      },
    },
  },
  itemTotalPaise: 10000,
  distanceKm: 0,
});
assert.equal(vendorSpecificFixedCommission.commissionPaise, 325);
assert.equal(vendorSpecificFixedCommission.snapshot.commissionType, "fixed");
assert.equal(vendorSpecificFixedCommission.snapshot.commissionFixedPaise, 325);

const globalFixedCommission = calculateOrderFinancialSnapshot({
  financialConfig: {
    version: "config-fixed",
    settings: {
      ...DEFAULT_FINANCIAL_SETTINGS,
      foodOrderCommission: {
        enabled: true,
        type: "fixed",
        rateBps: 0,
        fixedPaise: 425,
      },
    },
  },
  vendor: { commissionOverrideBps: null },
  itemTotalPaise: 10000,
  distanceKm: 0,
});
assert.equal(globalFixedCommission.commissionPaise, 425);
assert.equal(globalFixedCommission.snapshot.commissionType, "fixed");
assert.equal(globalFixedCommission.snapshot.commissionFixedPaise, 425);

const disabledCommission = calculateOrderFinancialSnapshot({
  financialConfig: {
    version: "config-v2",
    settings: DEFAULT_FINANCIAL_SETTINGS,
  },
  vendor: {
    commissionOverrides: {
      foodOrders: {
        enabled: false,
        type: "percentage",
        rateBps: 10000,
        fixedPaise: 0,
      },
    },
  },
  itemTotalPaise: 10000,
  distanceKm: 0,
});
assert.equal(disabledCommission.commissionPaise, 0);
assert.equal(disabledCommission.vendorPayablePaise, 10000);
const tiffinHouseOverride = calculateOrderFinancialSnapshot({
  financialConfig: {
    version: "tiffin-global",
    settings: {
      ...DEFAULT_FINANCIAL_SETTINGS,
      tiffinCommissionBps: 1200,
    },
  },
  vendor: {
    vendorType: "tiffinHouse",
    commissionOverrideBps: null,
    commissionOverrides: {
      foodOrders: {
        enabled: true,
        type: "fixed",
        rateBps: 0,
        fixedPaise: 275,
      },
    },
  },
  itemTotalPaise: 10000,
  distanceKm: 0,
});
assert.equal(tiffinHouseOverride.commissionPaise, 275);
assert.equal(tiffinHouseOverride.snapshot.commissionFixedPaise, 275);
const tiffinHouseGlobalFallback = calculateOrderFinancialSnapshot({
  financialConfig: {
    version: "tiffin-global-v2",
    settings: {
      ...DEFAULT_FINANCIAL_SETTINGS,
      tiffinCommissionBps: 1200,
    },
  },
  vendor: {
    vendorType: "tiffinHouse",
    commissionOverrideBps: null,
  },
  itemTotalPaise: 10000,
  distanceKm: 0,
});
assert.equal(tiffinHouseGlobalFallback.commissionPaise, 1200);
assert.equal(tiffinHouseGlobalFallback.snapshot.configurationVersion, "tiffin-global-v2");
const historicalTiffinSnapshot = structuredClone(tiffinHouseOverride.snapshot);
assert.equal(historicalTiffinSnapshot.commissionPaise, 275);
assert.equal(historicalTiffinSnapshot.commissionType, "fixed");
assert.equal(
  calculateRiderEarningPaise({
    distanceMilliKm: 1500,
    basePaise: 2000,
    perKmPaise: 1000,
    minimumPaise: 0,
    incentivePaise: 100,
  }),
  3600,
);
const payoutPeriod = getWeeklyPayoutPeriod(
  new Date("2026-03-16T12:00:00.000Z"),
  1,
);
assert.equal(payoutPeriod.periodStart.toISOString(), "2026-03-09T00:00:00.000Z");
assert.equal(
  payoutPeriod.periodEnd.toISOString(),
  "2026-03-15T23:59:59.999Z",
);
const TuesdayPayoutPeriod = getWeeklyPayoutPeriod(
  new Date("2026-03-17T12:00:00.000Z"),
  2,
);
assert.deepEqual(TuesdayPayoutPeriod, payoutPeriod);

console.log("financial configuration and paise logic ok");
