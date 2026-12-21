import PlatformConfiguration from "../models/PlatformConfiguration.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { createAuditLog } from "../services/auditLogService.js";

const getConfig = () =>
  PlatformConfiguration.findOneAndUpdate(
    { key: "operations" },
    { $setOnInsert: { key: "operations" } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );

export const getPublicPlatformConfiguration = asyncHandler(async (_req, res) => {
  const config = await getConfig();
  const support = config.support || {};
  res.status(200).json({
    success: true,
    data: {
      support: {
        phone: support.phone,
        whatsapp: support.whatsapp,
        email: support.email,
        ticket: support.ticket,
        supportHours: support.supportHours,
        availableDays: support.availableDays,
        instructions: support.instructions,
        conditions: support.conditions,
        emergency: support.emergency,
        updatedAt: support.updatedAt,
      },
      appDownloads: (config.appDownloads || []).filter((app) => app.available),
    },
  });
});

export const getAdminPlatformConfiguration = asyncHandler(async (_req, res) => {
  const config = await getConfig();
  res.status(200).json({ success: true, data: config });
});

export const updatePlatformConfiguration = asyncHandler(async (req, res) => {
  const { support, appDownloads } = req.body;
  if (support !== undefined && (typeof support !== "object" || Array.isArray(support))) {
    throw new ApiError(400, "support must be an object");
  }
  if (appDownloads !== undefined && !Array.isArray(appDownloads)) {
    throw new ApiError(400, "appDownloads must be an array");
  }
  const before = await getConfig();
  const beforeSnapshot = before.support?.toObject?.()
    ? before.support.toObject()
    : JSON.parse(JSON.stringify(before.support || {}));
  const nextSupport = support
    ? { ...before.support?.toObject?.(), ...support, updatedAt: new Date() }
    : before.support;
  if (appDownloads) {
    const ids = new Set();
    for (const app of appDownloads) {
      if (!["customer", "vendor", "rider"].includes(app.appId) || ids.has(app.appId)) {
        throw new ApiError(400, "appDownloads must contain unique valid appId values");
      }
      ids.add(app.appId);
      if (
        app.available &&
        !String(app.androidUrl || app.qrUrl || "").trim()
      ) {
        throw new ApiError(400, "An available app must have a verified download destination");
      }
      if (app.androidUrl) {
        try {
          const url = new URL(app.androidUrl);
          if (!["https:", "http:"].includes(url.protocol)) throw new Error();
        } catch {
          throw new ApiError(400, "androidUrl must be a valid HTTP(S) URL");
        }
      }
    }
  }
  before.support = nextSupport;
  if (appDownloads) before.appDownloads = appDownloads;
  await before.save();
  await createAuditLog({
    actor: { id: req.admin._id, type: "admin", name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(), email: req.admin.email },
    action: "update",
    module: "platform_configuration",
    target: { id: before._id, type: "configuration", name: "operations" },
    description: "Updated central platform support and app download configuration",
    before: beforeSnapshot,
    after: nextSupport,
    req,
  });
  res.status(200).json({ success: true, data: before });
});
