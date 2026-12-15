import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import {
  DEFAULT_FINANCIAL_SETTINGS,
  getFinancialSettingsAt,
  validateFinancialSettings,
} from "../services/financialConfigurationService.js";
import { createAuditLog } from "../services/auditLogService.js";

const SETTING_KEYS = Object.keys(DEFAULT_FINANCIAL_SETTINGS);

export const getFinancialConfiguration = asyncHandler(async (req, res) => {
  const [active, upcoming, history] = await Promise.all([
    getFinancialSettingsAt(),
    FinancialConfiguration.findOne({ effectiveAt: { $gt: new Date() } })
      .sort({ effectiveAt: 1 })
      .lean(),
    FinancialConfiguration.find()
      .sort({ effectiveAt: -1, createdAt: -1 })
      .limit(50)
      .populate("createdBy", "firstName lastName email")
      .lean(),
  ]);

  res.json({
    success: true,
    data: {
      active,
      upcoming,
      history,
      defaults: DEFAULT_FINANCIAL_SETTINGS,
    },
  });
});

export const updateFinancialConfiguration = asyncHandler(async (req, res) => {
  const { settings, reason, effectiveAt } = req.body;
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new ApiError(400, "A settings object is required");
  }
  if (typeof reason !== "string" || reason.trim().length < 5) {
    throw new ApiError(400, "A change reason of at least 5 characters is required");
  }

  const unknownKeys = Object.keys(settings).filter(
    (key) => !SETTING_KEYS.includes(key),
  );
  if (unknownKeys.length) {
    throw new ApiError(400, `Unknown financial settings: ${unknownKeys.join(", ")}`);
  }

  const startsAt = effectiveAt ? new Date(effectiveAt) : new Date();
  if (
    !Number.isFinite(startsAt.getTime()) ||
    (effectiveAt && startsAt.getTime() < Date.now())
  ) {
    throw new ApiError(400, "effectiveAt must be a valid current or future date");
  }

  const active = await getFinancialSettingsAt(startsAt);
  let nextSettings;
  try {
    nextSettings = validateFinancialSettings({
      ...active.settings,
      ...settings,
    });
  } catch (error) {
    throw new ApiError(400, error.message);
  }
  if (
    (!nextSettings.weeklySettlementEnabled &&
      !nextSettings.perOrderSettlementEnabled) ||
    (nextSettings.defaultSettlementFrequency === "weekly" &&
      !nextSettings.weeklySettlementEnabled) ||
    (nextSettings.defaultSettlementFrequency === "per_order" &&
      !nextSettings.perOrderSettlementEnabled)
  ) {
    throw new ApiError(
      400,
      "Enable at least one settlement mode and select an enabled default",
    );
  }

  const configuration = await FinancialConfiguration.create({
    settings: nextSettings,
    effectiveAt: startsAt,
    reason: reason.trim(),
    createdBy: req.admin._id,
  });

  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "update",
    module: "settings",
    target: {
      id: configuration._id,
      type: "configuration",
      name: `Financial configuration ${configuration._id}`,
    },
    description: reason.trim(),
    before: active.settings,
    after: nextSettings,
    req,
    metadata: { effectiveAt: startsAt, previousVersion: active.version },
  });

  res.status(201).json({
    success: true,
    message: "Financial configuration version created",
    data: { configuration },
  });
});
