import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import {
  DEFAULT_FINANCIAL_SETTINGS,
  getFinancialSettingsAt,
  mergeFinancialSettings,
  validateFinancialSettings,
} from "../services/financialConfigurationService.js";
import { createAuditLog } from "../services/auditLogService.js";

const SETTING_KEYS = Object.keys(DEFAULT_FINANCIAL_SETTINGS);
const INITIAL_CONFIGURATION_ID = "00000000000000000000f1a1";

export const getFinancialConfiguration = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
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
  const {
    settings,
    reason,
    effectiveAt,
    expectedVersion,
    expectedRevision,
  } = req.body;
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
  const current = await getFinancialSettingsAt();
  if (
    expectedRevision !== undefined &&
    (!Number.isSafeInteger(expectedRevision) ||
      expectedRevision !== current.revision)
  ) {
    throw new ApiError(
      409,
      "Financial settings changed in another Admin session. Reload the latest configuration before saving.",
    );
  }
  if (
    expectedVersion !== undefined &&
    expectedVersion !== (current.version || "")
  ) {
    throw new ApiError(
      409,
      "Financial settings changed in another Admin session. Reload the latest configuration before saving.",
    );
  }
  let nextSettings;
  try {
    nextSettings = validateFinancialSettings(
      mergeFinancialSettings(active.settings, settings),
    );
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

  if (current.version && expectedVersion !== undefined) {
    const revisionFilter = {
      _id: current.version,
      $or: [
        { revision: current.revision },
        ...(current.revision === 0 ? [{ revision: { $exists: false } }] : []),
      ],
    };
    const claimedVersion = await FinancialConfiguration.findOneAndUpdate(
      revisionFilter,
      { $inc: { revision: 1 } },
      { returnDocument: "after" },
    );
    if (!claimedVersion) {
      throw new ApiError(
        409,
        "Financial settings changed in another Admin session. Reload the latest configuration before saving.",
      );
    }
  }

  let configuration;
  try {
    configuration = await FinancialConfiguration.create({
      ...(!current.version ? { _id: INITIAL_CONFIGURATION_ID } : {}),
      settings: nextSettings,
      effectiveAt: startsAt,
      reason: reason.trim(),
      createdBy: req.admin._id,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(
        409,
        "Financial settings were saved by another Admin session. Reload the latest configuration before saving.",
      );
    }
    throw error;
  }
  const savedConfiguration = await FinancialConfiguration.findById(
    configuration._id,
  ).lean();
  const latestActive = await getFinancialSettingsAt();
  if (
    !savedConfiguration ||
    !savedConfiguration.settings ||
    String(savedConfiguration._id) !== String(configuration._id)
  ) {
    throw new ApiError(500, "Financial configuration was not persisted");
  }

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
      id: savedConfiguration._id,
      type: "configuration",
      name: `Financial configuration ${savedConfiguration._id}`,
    },
    description: reason.trim(),
    before: active.settings,
    after: savedConfiguration.settings,
    req,
    metadata: {
      effectiveAt: startsAt,
      previousVersion: current.version,
      revision: savedConfiguration.revision,
    },
  });

  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.status(201).json({
    success: true,
    message: "Financial configuration version created",
    data: {
      configuration: savedConfiguration,
      currentVersion: latestActive.version || "",
      currentRevision: latestActive.revision,
    },
  });
});
