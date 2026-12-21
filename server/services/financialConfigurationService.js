import FinancialConfiguration from "../models/FinancialConfiguration.js";
import { ApiError } from "../utils/ApiError.js";
import {
  calculatePercentagePaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";

export const DEFAULT_FINANCIAL_SETTINGS = Object.freeze({
  vendorCommissionBps: 0,
  tiffinCommissionBps: 0,
  foodOrderCommission: {
    enabled: false,
    type: "percentage",
    rateBps: 0,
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
  packagingFeePaise: 0,
  riderBaseDeliveryPaise: 0,
  riderPerKmPaise: 0,
  riderMinimumDeliveryPaise: 0,
  riderIncentivePerDeliveryPaise: 0,
  riderCashLimitPaise: 70000,
  riderPayoutMinimumPaise: 0,
  riderPayoutHoldDays: 0,
  riderPayoutDayOfWeek: 1,
  platformFeePaise: 0,
  deliveryBaseFeePaise: 0,
  deliveryPerKmPaise: 0,
  deliveryMinimumFeePaise: 0,
  minimumOrderPaise: 0,
  vendorAcceptanceTimeoutMinutes: 10,
  settlementFrequency: "weekly",
  codEnabled: false,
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
    normalized.foodOrderCommission.enabled = normalized.vendorCommissionBps > 0;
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

export const mergeFinancialSettings = (currentSettings, updates) => {
  const merged = { ...currentSettings, ...updates };
  for (const key of [
    "foodOrderCommission",
    "tableReservationCommission",
    "eventBookingCommission",
    "roomReservationCommission",
  ]) {
    if (Object.hasOwn(updates, key)) {
      merged[key] = {
        ...(currentSettings?.[key] || {}),
        ...(updates[key] || {}),
      };
    }
  }
  return merged;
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
      rateBps: settings.tiffinCommissionBps,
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
    revision: Number(configuration?.revision || 0),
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
  distanceMeters,
  deliveryOriginCoordinates,
  deliveryDestinationCoordinates,
  deliveryRouteDurationSeconds = null,
  deliveryRoutingProvider = null,
  distanceCalculatedAt = new Date(),
  deliveryCoverage = null,
  minimumOrderPaise = 0,
} = {}) => {
  if (!Number.isSafeInteger(itemTotalPaise) || itemTotalPaise < 0) {
    throw new Error("Order item total must be a non-negative paise integer");
  }
  if (!financialConfig?.version) {
    throw new ApiError(
      503,
      "Delivery pricing is unavailable because no active Admin Financial Configuration is effective",
    );
  }
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
    throw new ApiError(400, "A valid road-route distance in meters is required");
  }
  const settings = validateFinancialSettings(
    financialConfig.settings || DEFAULT_FINANCIAL_SETTINGS,
  );
  const commissionRule = resolveFoodOrderCommissionRule({
    settings,
    vendor,
  });
  const commissionBps =
    commissionRule.type === "percentage" ? commissionRule.rateBps : 0;
  const packagingPaise = settings.packagingFeePaise;
  const platformFeePaise = settings.platformFeePaise;
  const distanceKm = distanceMeters / 1000;
  const deliveryAdditionalDistancePaise = Math.round(
    (distanceMeters * settings.deliveryPerKmPaise) / 1000,
  );
  if (!Number.isSafeInteger(deliveryAdditionalDistancePaise)) {
    throw new ApiError(400, "Calculated delivery fee exceeds safe currency precision");
  }
  const deliveryChargePaise = Math.max(
    settings.deliveryMinimumFeePaise,
    settings.deliveryBaseFeePaise + deliveryAdditionalDistancePaise,
  );

  const requiredMinimumPaise = Math.max(
    toPaise(Number(vendor?.minimumOrderAmount || 0)),
    settings.minimumOrderPaise,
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
  if (!Number.isSafeInteger(grandTotalPaise)) {
    throw new ApiError(400, "Order total exceeds safe currency precision");
  }

  const distanceMilliKm = distanceMeters;
  const deliveryBreakdown = {
    source: "admin_financial_configuration",
    distanceMeters,
    distanceKm,
    distanceMilliKm,
    routingProvider: deliveryRoutingProvider,
    origin: {
      type: "Point",
      coordinates: deliveryOriginCoordinates,
    },
    destination: {
      type: "Point",
      coordinates: deliveryDestinationCoordinates,
    },
    routeDurationSeconds: deliveryRouteDurationSeconds,
    calculatedAt: distanceCalculatedAt,
    serviceArea: deliveryCoverage,
    baseFee: fromPaise(settings.deliveryBaseFeePaise),
    perKmFee: fromPaise(settings.deliveryPerKmPaise),
    additionalDistanceCharge: fromPaise(deliveryAdditionalDistancePaise),
    minimumFee: fromPaise(settings.deliveryMinimumFeePaise),
    finalCharge: fromPaise(deliveryChargePaise),
    freeDeliveryDiscount: 0,
  };
  const breakdown = [
    {
      key: "itemSubtotal",
      label: "Item Subtotal",
      amount: fromPaise(itemTotalPaise),
      explanation: "Verified menu item and add-on prices",
    },
    ...(packagingPaise > 0
      ? [{
          key: "packagingCharge",
          label: "Packaging Charges",
          amount: fromPaise(packagingPaise),
          explanation: "Admin-configured packaging fee",
        }]
      : []),
    {
      key: "deliveryCharge",
      label: "Customer Delivery Fee",
      amount: fromPaise(deliveryChargePaise),
      explanation:
        deliveryChargePaise === 0
          ? "Delivery is free"
          : `₹${deliveryBreakdown.baseFee.toFixed(2)} base + ${distanceKm.toFixed(3)} km × ₹${deliveryBreakdown.perKmFee.toFixed(2)}/km; minimum ₹${deliveryBreakdown.minimumFee.toFixed(2)}`,
      delivery: deliveryBreakdown,
    },
    ...(platformFeePaise > 0
      ? [{
          key: "platformFee",
          label: "Platform Fee",
          amount: fromPaise(platformFeePaise),
          explanation: "Admin-configured platform fee",
        }]
      : []),
  ];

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
      delivery: deliveryBreakdown,
      breakdown,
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
      distanceMilliKm,
      deliveryDistanceMeters: distanceMeters,
      deliveryOriginCoordinates,
      deliveryDestinationCoordinates,
      deliveryRouteDurationSeconds,
      deliveryRoutingProvider,
      deliveryBaseFeePaise: settings.deliveryBaseFeePaise,
      deliveryPerKmPaise: settings.deliveryPerKmPaise,
      deliveryMinimumFeePaise: settings.deliveryMinimumFeePaise,
      deliveryAdditionalDistancePaise,
      freeDeliveryDiscountPaise: 0,
      discountPaise: 0,
      riderBaseDeliveryPaise: settings.riderBaseDeliveryPaise,
      riderPerKmPaise: settings.riderPerKmPaise,
      riderMinimumDeliveryPaise: settings.riderMinimumDeliveryPaise,
      riderIncentivePerDeliveryPaise: settings.riderIncentivePerDeliveryPaise,
      cancellationRefundBeforeAcceptance:
        settings.cancellationRefundBeforeAcceptance,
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
  if (!Number.isFinite(distanceMilliKm) || distanceMilliKm < 0) {
    throw new Error("distanceMilliKm must be a non-negative distance in meters");
  }
  for (const [field, value] of Object.entries({
    basePaise,
    perKmPaise,
    minimumPaise,
    incentivePaise,
  })) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${field} must be a non-negative integer`);
    }
  }
  const distancePayPaise = Math.round(
    (distanceMilliKm * perKmPaise) / 1000,
  );
  if (!Number.isSafeInteger(distancePayPaise)) {
    throw new Error("Rider earning exceeds safe paise precision");
  }
  return Math.max(
    minimumPaise,
    basePaise + distancePayPaise + incentivePaise,
  );
};
