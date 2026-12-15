import FinancialConfiguration from "../models/FinancialConfiguration.js";
import {
  calculatePercentagePaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";

export const DEFAULT_FINANCIAL_SETTINGS = Object.freeze({
  vendorCommissionBps: 1500,
  tiffinCommissionBps: 1000,
  foodOrderCommission: {
    enabled: true,
    type: "percentage",
    rateBps: 1500,
    fixedPaise: 0,
  },
  tableReservationCommission: {
    enabled: false,
    type: "percentage",
    rateBps: 0,
    fixedPaise: 0,
  },
  eventBookingCommission: {
    enabled: false,
    type: "percentage",
    rateBps: 0,
    fixedPaise: 0,
  },
  roomReservationCommission: {
    enabled: false,
    type: "percentage",
    rateBps: 0,
    fixedPaise: 0,
  },
  packagingFeePaise: 1000,
  riderBaseDeliveryPaise: 0,
  riderPerKmPaise: 0,
  riderMinimumDeliveryPaise: 0,
  riderIncentivePerDeliveryPaise: 0,
  riderCashLimitPaise: 70000,
  riderPayoutMinimumPaise: 0,
  riderPayoutHoldDays: 0,
  riderPayoutDayOfWeek: 1,
  platformFeePaise: 1500,
  deliveryBaseFeePaise: 0,
  deliveryPerKmPaise: 500,
  deliveryMinimumFeePaise: 2000,
  minimumOrderPaise: 0,
  vendorAcceptanceTimeoutMinutes: 10,
  settlementFrequency: "weekly",
  codEnabled: true,
  codMaximumOrderPaise: 0,
  codRequireServiceArea: true,
  weeklySettlementEnabled: true,
  perOrderSettlementEnabled: true,
  defaultSettlementFrequency: "weekly",
  weeklySettlementDay: 1,
  settlementCutoffHour: 18,
  settlementCutoffMinute: 0,
  settlementTimezone: "UTC",
  minimumVendorPayoutPaise: 0,
  cancellationRefundBeforeAcceptance: true,
});

export const validateFinancialSettings = (settings) => {
  const normalized = { ...DEFAULT_FINANCIAL_SETTINGS, ...settings };
  normalized.foodOrderCommission = {
    ...(settings?.foodOrderCommission || {}),
    ...DEFAULT_FINANCIAL_SETTINGS.foodOrderCommission,
    ...(settings?.foodOrderCommission || {}),
  };
  if (!settings?.foodOrderCommission) {
    normalized.foodOrderCommission.rateBps = normalized.vendorCommissionBps;
  }
  for (const key of [
    "tableReservationCommission",
    "eventBookingCommission",
    "roomReservationCommission",
  ]) {
    normalized[key] = {
      ...DEFAULT_FINANCIAL_SETTINGS[key],
      ...(settings?.[key] || {}),
    };
  }
  const integerFields = [
    "vendorCommissionBps",
    "tiffinCommissionBps",
    "packagingFeePaise",
    "riderBaseDeliveryPaise",
    "riderPerKmPaise",
    "riderMinimumDeliveryPaise",
    "riderIncentivePerDeliveryPaise",
    "riderCashLimitPaise",
    "riderPayoutMinimumPaise",
    "riderPayoutHoldDays",
    "riderPayoutDayOfWeek",
    "platformFeePaise",
    "deliveryBaseFeePaise",
    "deliveryPerKmPaise",
    "deliveryMinimumFeePaise",
    "minimumOrderPaise",
    "vendorAcceptanceTimeoutMinutes",
    "codMaximumOrderPaise",
    "weeklySettlementDay",
    "settlementCutoffHour",
    "settlementCutoffMinute",
    "minimumVendorPayoutPaise",
  ];

  for (const field of integerFields) {
    if (!Number.isSafeInteger(normalized[field]) || normalized[field] < 0) {
      throw new Error(`${field} must be a non-negative integer`);
    }
  }
  if (normalized.vendorCommissionBps > 10000) {
    throw new Error("vendorCommissionBps cannot exceed 10000");
  }
  if (normalized.tiffinCommissionBps > 10000) {
    throw new Error("tiffinCommissionBps cannot exceed 10000");
  }
  for (const [field, rule] of [
    ["foodOrderCommission", normalized.foodOrderCommission],
    ["tableReservationCommission", normalized.tableReservationCommission],
    ["eventBookingCommission", normalized.eventBookingCommission],
    ["roomReservationCommission", normalized.roomReservationCommission],
  ]) {
    const unknownRuleFields = Object.keys(settings?.[field] || {}).filter(
      (key) => !["enabled", "type", "rateBps", "fixedPaise"].includes(key),
    );
    if (unknownRuleFields.length) {
      throw new Error(`${field} contains unsupported fields`);
    }
    if (
      typeof rule.enabled !== "boolean" ||
      !["percentage", "fixed"].includes(rule.type) ||
      !Number.isSafeInteger(rule.rateBps) ||
      rule.rateBps < 0 ||
      rule.rateBps > 10000 ||
      !Number.isSafeInteger(rule.fixedPaise) ||
      rule.fixedPaise < 0
    ) {
      throw new Error(`${field} must have a valid enabled, type and amount`);
    }
  }
  if (normalized.riderPayoutHoldDays > 90) {
    throw new Error("riderPayoutHoldDays cannot exceed 90");
  }
  if (normalized.riderPayoutDayOfWeek > 6) {
    throw new Error("riderPayoutDayOfWeek must be between 0 and 6");
  }
  if (
    normalized.vendorAcceptanceTimeoutMinutes < 1 ||
    normalized.vendorAcceptanceTimeoutMinutes > 1440
  ) {
    throw new Error("vendorAcceptanceTimeoutMinutes must be between 1 and 1440");
  }
  if (!["daily", "weekly"].includes(normalized.settlementFrequency)) {
    throw new Error("settlementFrequency must be daily or weekly");
  }
  if (typeof normalized.cancellationRefundBeforeAcceptance !== "boolean") {
    throw new Error("cancellationRefundBeforeAcceptance must be boolean");
  }
  for (const field of ["codEnabled", "codRequireServiceArea", "weeklySettlementEnabled", "perOrderSettlementEnabled"]) {
    if (typeof normalized[field] !== "boolean") {
      throw new Error(`${field} must be boolean`);
    }
  }
  if (!["weekly", "per_order"].includes(normalized.defaultSettlementFrequency)) {
    throw new Error("defaultSettlementFrequency must be weekly or per_order");
  }
  if (normalized.weeklySettlementDay < 0 || normalized.weeklySettlementDay > 6) {
    throw new Error("weeklySettlementDay must be between 0 and 6");
  }
  if (normalized.settlementCutoffHour < 0 || normalized.settlementCutoffHour > 23) {
    throw new Error("settlementCutoffHour must be between 0 and 23");
  }
  if (normalized.settlementCutoffMinute > 59) {
    throw new Error("settlementCutoffMinute must be between 0 and 59");
  }
  if (
    typeof normalized.settlementTimezone !== "string" ||
    !normalized.settlementTimezone.trim()
  ) {
    throw new Error("settlementTimezone must be a valid IANA timezone");
  }
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: normalized.settlementTimezone,
    }).format(new Date());
  } catch {
    throw new Error("settlementTimezone must be a valid IANA timezone");
  }
  return normalized;
};

export const calculateCommissionPaise = (grossAmountPaise, rule) => {
  if (!Number.isSafeInteger(grossAmountPaise) || grossAmountPaise < 0) {
    throw new Error("Gross amount must be a non-negative paise integer");
  }
  if (!rule?.enabled) return 0;
  if (rule.type === "percentage") {
    return calculatePercentagePaise(grossAmountPaise, rule.rateBps);
  }
  if (rule.type === "fixed") {
    if (!Number.isSafeInteger(rule.fixedPaise) || rule.fixedPaise < 0) {
      throw new Error("Fixed commission must be a non-negative paise integer");
    }
    return Math.min(grossAmountPaise, rule.fixedPaise);
  }
  throw new Error("Commission type must be percentage or fixed");
};

const resolveFoodOrderCommissionRule = ({
  settings,
  vendor,
  hasConfiguredVersion,
}) => {
  const override = vendor?.commissionOverrides?.foodOrders;
  if (override && typeof override.enabled === "boolean") {
    return {
      enabled: override.enabled,
      type: override.type || "percentage",
      rateBps: override.rateBps ?? 0,
      fixedPaise: override.fixedPaise ?? 0,
    };
  }
  if (vendor?.commissionOverrideBps !== null &&
      vendor?.commissionOverrideBps !== undefined) {
    return {
      enabled: true,
      type: "percentage",
      rateBps: vendor.commissionOverrideBps,
      fixedPaise: 0,
    };
  }
  if (vendor?.vendorType === "tiffinHouse") {
    return {
      enabled: true,
      type: "percentage",
      rateBps: hasConfiguredVersion
        ? settings.tiffinCommissionBps
        : Math.round(Number(vendor?.commissionPercentage || 0) * 100),
      fixedPaise: 0,
    };
  }
  if (!hasConfiguredVersion) {
    return {
      enabled: true,
      type: "percentage",
      rateBps: Math.round(Number(vendor?.commissionPercentage || 0) * 100),
      fixedPaise: 0,
    };
  }
  return settings.foodOrderCommission;
};

export const getFinancialSettingsAt = async (date = new Date()) => {
  const configuration = await FinancialConfiguration.findOne({
    effectiveAt: { $lte: date },
  })
    .sort({ effectiveAt: -1, createdAt: -1 })
    .lean();

  return {
    version: configuration?._id?.toString() || null,
    effectiveAt: configuration?.effectiveAt || null,
    settings: validateFinancialSettings(
      configuration?.settings || DEFAULT_FINANCIAL_SETTINGS,
    ),
  };
};

export const calculateOrderFinancialSnapshot = ({
  financialConfig,
  vendor,
  itemTotalPaise,
  distanceKm,
  serviceAreaDeliveryCharge = 0,
  deliveryChargeRule = null,
  minimumOrderPaise = 0,
} = {}) => {
  if (!Number.isSafeInteger(itemTotalPaise) || itemTotalPaise < 0) {
    throw new Error("Order item total must be a non-negative paise integer");
  }
  const settings = financialConfig?.settings || DEFAULT_FINANCIAL_SETTINGS;
  const hasConfiguredVersion = Boolean(financialConfig?.version);
  const commissionRule = resolveFoodOrderCommissionRule({
    settings,
    vendor,
    hasConfiguredVersion,
  });
  const commissionBps =
    commissionRule.type === "percentage" ? commissionRule.rateBps : 0;
  const itemTotalRupees = fromPaise(itemTotalPaise);
  const packagingPaise = hasConfiguredVersion
    ? settings.packagingFeePaise
    : 1000;
  const platformFeePaise = hasConfiguredVersion
    ? settings.platformFeePaise
    : 1500;

  let deliveryChargePaise;
  if (Number(serviceAreaDeliveryCharge) > 0) {
    deliveryChargePaise = toPaise(serviceAreaDeliveryCharge);
  } else if (deliveryChargeRule) {
    deliveryChargePaise = toPaise(deliveryChargeRule);
  } else if (hasConfiguredVersion) {
    deliveryChargePaise = Math.max(
      settings.deliveryMinimumFeePaise,
      settings.deliveryBaseFeePaise +
        Math.round(Number(distanceKm || 0) * settings.deliveryPerKmPaise),
    );
  } else {
    deliveryChargePaise = toPaise(
      Math.max(20, Math.round(Number(distanceKm || 0) * 5)),
    );
  }

  const requiredMinimumPaise = Math.max(
    toPaise(Number(vendor?.minimumOrderAmount || 0)),
    hasConfiguredVersion ? settings.minimumOrderPaise : 0,
    minimumOrderPaise,
  );
  if (itemTotalPaise < requiredMinimumPaise) {
    throw new Error(
      `Minimum order amount is ₹${fromPaise(requiredMinimumPaise)}`,
    );
  }

  const commissionPaise = calculateCommissionPaise(
    itemTotalPaise,
    commissionRule,
  );
  const vendorPayablePaise = Math.max(itemTotalPaise - commissionPaise, 0);
  const grandTotalPaise =
    itemTotalPaise + packagingPaise + deliveryChargePaise + platformFeePaise;

  return {
    commissionBps,
    commissionPaise,
    vendorPayablePaise,
    itemTotalPaise,
    packagingPaise,
    deliveryChargePaise,
    platformFeePaise,
    grandTotalPaise,
    pricing: {
      itemTotal: fromPaise(itemTotalPaise),
      packagingCharge: fromPaise(packagingPaise),
      deliveryCharge: fromPaise(deliveryChargePaise),
      platformFee: fromPaise(platformFeePaise),
      tax: 0,
      discount: 0,
      tip: 0,
      grandTotal: fromPaise(grandTotalPaise),
    },
    commission: {
      percentage: commissionRule.type === "percentage" ? commissionBps / 100 : 0,
      amount: fromPaise(commissionPaise),
      vendorEarning: fromPaise(vendorPayablePaise),
    },
    snapshot: {
      configurationVersion: financialConfig?.version || null,
      commissionEnabled: commissionRule.enabled,
      commissionType: commissionRule.type,
      commissionBps,
      commissionFixedPaise: commissionRule.fixedPaise,
      commissionBasePaise: itemTotalPaise,
      commissionPaise,
      vendorPayablePaise,
      packagingFeePaise: packagingPaise,
      platformFeePaise,
      deliveryChargePaise,
      distanceMilliKm: Math.round(Number(distanceKm || 0) * 1000),
      riderBaseDeliveryPaise: settings.riderBaseDeliveryPaise,
      riderPerKmPaise: settings.riderPerKmPaise,
      riderMinimumDeliveryPaise: settings.riderMinimumDeliveryPaise,
      riderIncentivePerDeliveryPaise: settings.riderIncentivePerDeliveryPaise,
      capturedAt: new Date(),
    },
  };
};

export const calculateRiderEarningPaise = ({
  distanceMilliKm,
  basePaise,
  perKmPaise,
  minimumPaise,
  incentivePaise = 0,
}) => {
  for (const [field, value] of Object.entries({
    distanceMilliKm,
    basePaise,
    perKmPaise,
    minimumPaise,
    incentivePaise,
  })) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${field} must be a non-negative integer`);
    }
  }
  const distancePayPaise = Number(
    (BigInt(distanceMilliKm) * BigInt(perKmPaise) + 500n) / 1000n,
  );
  if (!Number.isSafeInteger(distancePayPaise)) {
    throw new Error("Rider earning exceeds safe paise precision");
  }
  return Math.max(
    minimumPaise,
    basePaise + distancePayPaise + incentivePaise,
  );
};
