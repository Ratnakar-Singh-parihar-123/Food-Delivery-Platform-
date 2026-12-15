import { getFinancialSettingsAt } from "./financialConfigurationService.js";

export const resolveEffectiveCodStatus = ({
  platformEnabled,
  vendorOverride = "inherit",
  maximumOrderPaise = 0,
  requireServiceArea = true,
}) => {
  const enabled =
    Boolean(platformEnabled) &&
    (vendorOverride === "inherit" ? true : vendorOverride === "enabled");
  return {
    enabled,
    source: !platformEnabled
      ? "platform"
      : vendorOverride === "inherit"
        ? "platform_default"
        : "vendor_override",
    platformEnabled: Boolean(platformEnabled),
    vendorOverride,
    maximumOrderPaise: Number(maximumOrderPaise || 0),
    requireServiceArea: Boolean(requireServiceArea),
  };
};

export const getEffectiveCodStatus = async (vendor) => {
  const financial = await getFinancialSettingsAt();
  const platformEnabled = Boolean(financial.settings.codEnabled);
  const override = vendor?.codOverride || "inherit";
  const enabled =
    platformEnabled &&
    (override === "inherit" ? true : override === "enabled");
  return resolveEffectiveCodStatus({
    platformEnabled,
    vendorOverride: override,
    maximumOrderPaise: financial.settings.codMaximumOrderPaise,
    requireServiceArea: financial.settings.codRequireServiceArea,
  });
};

export const getEffectiveSettlementPreference = async (vendor) => {
  const financial = await getFinancialSettingsAt();
  const preferred =
    vendor?.settlementPreference && vendor.settlementPreference !== "inherit"
      ? vendor.settlementPreference
      : financial.settings.defaultSettlementFrequency;
  const enabled =
    preferred === "weekly"
      ? Boolean(financial.settings.weeklySettlementEnabled)
      : Boolean(financial.settings.perOrderSettlementEnabled);
  const defaultEnabled =
    financial.settings.defaultSettlementFrequency === "weekly"
      ? Boolean(financial.settings.weeklySettlementEnabled)
      : Boolean(financial.settings.perOrderSettlementEnabled);
  const fallbackFrequency = defaultEnabled
    ? financial.settings.defaultSettlementFrequency
    : financial.settings.perOrderSettlementEnabled
      ? "per_order"
      : financial.settings.weeklySettlementEnabled
        ? "weekly"
        : preferred;
  const frequency = enabled ? preferred : fallbackFrequency;
  return {
    frequency,
    preferred,
    enabled,
    effectiveModeEnabled:
      frequency === "weekly"
        ? Boolean(financial.settings.weeklySettlementEnabled)
        : Boolean(financial.settings.perOrderSettlementEnabled),
    effectiveAt: vendor?.settlementPreferenceEffectiveAt || financial.effectiveAt,
    status: vendor?.settlementPreferenceStatus || "active",
    options: {
      weekly: Boolean(financial.settings.weeklySettlementEnabled),
      perOrder: Boolean(financial.settings.perOrderSettlementEnabled),
    },
    weeklyDay: Number(financial.settings.weeklySettlementDay),
    cutoffHour: Number(financial.settings.settlementCutoffHour),
    cutoffMinute: Number(financial.settings.settlementCutoffMinute || 0),
    timezone: financial.settings.settlementTimezone || "UTC",
    minimumPayoutPaise: Number(financial.settings.minimumVendorPayoutPaise || 0),
  };
};

export const getEffectiveAvailability = (vendor, now = new Date()) => {
  const restriction = vendor?.availabilityRestriction || null;
  if (restriction?.restricted) {
    return {
      status: "admin_restricted",
      isOnline: false,
      acceptingOrders: false,
      restricted: true,
      reason: restriction.reason || "Restricted by Admin",
    };
  }
  if (restriction?.pausedUntil) {
    const pausedUntil = new Date(restriction.pausedUntil);
    if (pausedUntil > now) {
      return {
        status: "paused",
        isOnline: Boolean(vendor.isOnline),
        acceptingOrders: false,
        restricted: false,
        reason: restriction.reason || "Temporarily paused",
        pausedUntil,
      };
    }
  }
  return {
    status: vendor?.isOnline ? "open" : "closed",
    isOnline: Boolean(vendor?.isOnline),
    acceptingOrders: Boolean(vendor?.acceptingOrders),
    restricted: false,
    reason: "",
  };
};

