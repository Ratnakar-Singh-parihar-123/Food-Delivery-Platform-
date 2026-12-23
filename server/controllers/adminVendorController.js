import { readFile } from "node:fs/promises";
import path from "node:path";
import Vendor from "../models/vendor.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Tiffin from "../models/Tiffin.js";
import Order from "../models/order.js";
import Notification from "../models/notification.js";
import NotificationRead from "../models/notificationRead.js";
import { createAndSendNotification } from "../services/notificationService.js";
import { getIO } from "../socket/socket.js";

import asyncHandler from "../utils/asyncHandler.js";

import { ApiError } from "../utils/ApiError.js";
import { createAuditLog } from "../services/auditLogService.js";
import { getCustomerCoverImage } from "../services/vendorGalleryService.js";
import { fetchRouteLinkedAccount } from "../services/razorpayRouteService.js";
import { maskBankAccountNumber } from "../services/bankAccountEncryption.js";
import { resolveVendorRegistrationDocumentPath } from "../utils/vendorRegistrationDocuments.js";
import { validateCoordinates } from "../utils/geoUtils.js";
import axios from "axios";
import { getVendorRegistrationFeeStatus } from "../services/registrationFeeService.js";
import { getEffectiveCodStatus, getEffectiveSettlementPreference } from "../services/vendorOperationsService.js";
import { createUploadStorage } from "../services/uploadStorage.js";
// ... (existing imports and code remain unchanged)

export const getVendorOperationsControl = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const [cod, settlement] = await Promise.all([
    getEffectiveCodStatus(vendor),
    getEffectiveSettlementPreference(vendor),
  ]);
  res.status(200).json({
    success: true,
    data: {
      cod,
      settlement,
      availability: {
        isOnline: vendor.isOnline,
        acceptingOrders: vendor.acceptingOrders,
        restriction: vendor.availabilityRestriction || null,
        history: vendor.availabilityHistory || [],
      },
    },
  });
});

export const updateVendorOperationsControl = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const { codOverride, codOverrideReason, settlementPreference, settlementPreferenceStatus,
    availability, reason } = req.body;
  const before = {
    codOverride: vendor.codOverride,
    settlementPreference: vendor.settlementPreference,
    settlementPreferenceEffectiveAt: vendor.settlementPreferenceEffectiveAt || null,
    settlementPreferenceStatus: vendor.settlementPreferenceStatus,
    availabilityRestriction: vendor.availabilityRestriction,
  };

  if (codOverride !== undefined) {
    if (!["inherit", "enabled", "disabled"].includes(codOverride)) {
      throw new ApiError(400, "codOverride must be inherit, enabled or disabled");
    }
    vendor.codOverride = codOverride;
    vendor.codOverrideReason = codOverrideReason?.trim() || "";
  }
  if (settlementPreference !== undefined) {
    if (!["inherit", "weekly", "per_order"].includes(settlementPreference)) {
      throw new ApiError(400, "settlementPreference must be inherit, weekly or per_order");
    }
    if (typeof reason !== "string" || reason.trim().length < 3) {
      throw new ApiError(400, "A reason is required for settlement preference changes");
    }
    const effective = await getEffectiveSettlementPreference({
      ...vendor.toObject(),
      settlementPreference,
    });
    if (
      settlementPreference !== "inherit" &&
      !effective.options[settlementPreference === "weekly" ? "weekly" : "perOrder"]
    ) {
      throw new ApiError(409, `The ${settlementPreference} settlement option is disabled globally`);
    }
    if (vendor.settlementPreference !== settlementPreference) {
      vendor.settlementPreferenceEffectiveAt = new Date();
    }
    vendor.settlementPreference = settlementPreference;
  }
  if (settlementPreferenceStatus !== undefined) {
    if (!["active", "pending", "restricted"].includes(settlementPreferenceStatus)) {
      throw new ApiError(400, "Invalid settlementPreferenceStatus");
    }
    vendor.settlementPreferenceStatus = settlementPreferenceStatus;
  }
  if (availability !== undefined) {
    if (!["open", "closed", "paused", "admin_restricted"].includes(availability.status)) {
      throw new ApiError(400, "Invalid availability status");
    }
    if (!reason || reason.trim().length < 3) {
      throw new ApiError(400, "A reason is required for availability changes");
    }
    const now = new Date();
    if (availability.status === "open") {
      vendor.isOnline = true;
      vendor.acceptingOrders = true;
      vendor.availabilityRestriction = { restricted: false, reason: "", pausedUntil: null, restrictedBy: null, updatedAt: now };
    } else if (availability.status === "closed") {
      vendor.isOnline = false;
      vendor.acceptingOrders = false;
      vendor.availabilityRestriction = { restricted: false, reason: "", pausedUntil: null, restrictedBy: null, updatedAt: now };
    } else if (availability.status === "paused") {
      const pausedUntil = availability.pausedUntil ? new Date(availability.pausedUntil) : null;
      if (!pausedUntil || pausedUntil <= now) throw new ApiError(400, "pausedUntil must be a future date");
      vendor.acceptingOrders = false;
      vendor.availabilityRestriction = { restricted: false, reason: reason.trim(), pausedUntil, restrictedBy: req.admin._id, updatedAt: now };
    } else {
      const pausedUntil = availability.pausedUntil ? new Date(availability.pausedUntil) : null;
      vendor.isOnline = false;
      vendor.acceptingOrders = false;
      vendor.availabilityRestriction = { restricted: true, reason: reason.trim(), pausedUntil, restrictedBy: req.admin._id, updatedAt: now };
    }
    vendor.availabilityHistory = [
      ...(vendor.availabilityHistory || []).slice(-99),
      { status: availability.status, reason: reason.trim(), changedByType: "admin", changedBy: req.admin._id, pausedUntil: availability.pausedUntil ? new Date(availability.pausedUntil) : null, createdAt: now },
    ];
  }
  await vendor.save();
  await createAuditLog({
    actor: { id: req.admin._id, type: "admin", name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(), email: req.admin.email },
    action: "update",
    module: "settings",
    target: { id: vendor._id, type: "vendor", name: vendor.businessName },
    description: req.body.reason || "Updated vendor operations control",
    before,
    after: { codOverride: vendor.codOverride, settlementPreference: vendor.settlementPreference, settlementPreferenceEffectiveAt: vendor.settlementPreferenceEffectiveAt, settlementPreferenceStatus: vendor.settlementPreferenceStatus, availabilityRestriction: vendor.availabilityRestriction },
    req,
  });
  res.status(200).json({ success: true, data: await getVendorOperationsControlData(vendor) });
});

const getVendorOperationsControlData = async (vendor) => ({
  cod: await getEffectiveCodStatus(vendor),
  settlement: await getEffectiveSettlementPreference(vendor),
  availability: {
    isOnline: vendor.isOnline,
    acceptingOrders: vendor.acceptingOrders,
    restriction: vendor.availabilityRestriction || null,
    history: vendor.availabilityHistory || [],
  },
});

const getApprovalEntity = (req) => {
  const entityType = req.query.entityType || "vendor";
  if (!["vendor", "tiffinHouse"].includes(entityType)) {
    throw new ApiError(400, "entityType must be vendor or tiffinHouse");
  }
  return {
    entityType,
    isTiffinHouse: entityType === "tiffinHouse",
    Model: entityType === "tiffinHouse" ? TiffinHouse : Vendor,
  };
};

const logApprovalFailure = (action, entityType, req, error) => {
  console.error("[admin:approval] Failed", {
    action,
    entityType,
    entityId: req.params.vendorId,
    errorName: error.name,
    errorCode: error.code,
    statusCode: error.statusCode,
  });
};

const notifyVendorApprovalChange = async (vendor, admin, status, message) => {
  const updatedAt =
    status === "approved" ? vendor.approvedAt : vendor.updatedAt;
  await createAndSendNotification({
    dedupeKey: `vendor-${status}:${vendor._id}:${updatedAt?.getTime?.() || Date.now()}`,
    sender: {
      id: admin._id,
      type: "admin",
      name:
        `${admin.firstName || ""} ${admin.lastName || ""}`.trim() ||
        "Administrator",
    },
    title:
      status === "approved"
        ? "Vendor application approved"
        : "Vendor application update",
    message,
    type: "vendor",
    audience: { type: "users", userIds: [vendor._id] },
    relatedEntityId: vendor._id,
    relatedEntityType: "vendor",
  });
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const privateRegistrationDocumentFields = new Set([
  "fssaiCertificate",
  "ownerIdProof",
  "panCard",
]);
const tiffinHouseKycDocumentFields = new Set([
  "panImage",
  "aadhaarImage",
  "businessLicense",
]);
const tiffinHouseKycFileFields = [...tiffinHouseKycDocumentFields];

const withTiffinHouseKycDocumentAvailability = (house) => {
  if (!house?.kyc) return house;
  const documentAvailability = Object.fromEntries(
    tiffinHouseKycFileFields.map((field) => [
      field,
      Boolean(house.kyc[field]),
    ]),
  );
  for (const field of tiffinHouseKycFileFields) delete house.kyc[field];
  house.kyc.documentAvailability = documentAvailability;
  return house;
};

export const getVendorRegistrationDocument = asyncHandler(async (req, res) => {
  const { vendorId, field } = req.params;
  if (!privateRegistrationDocumentFields.has(field)) {
    throw new ApiError(404, "Registration document not found");
  }

  const vendor = await Vendor.findById(vendorId)
    .select(`documents.${field}`)
    .lean();
  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }

  const storedValue = vendor.documents?.[field];
  const storage = createUploadStorage();
  if (
    storedValue?.startsWith("private/vendors/registration-documents/") ||
    /^(?:supabase|r2):\/\//.test(storedValue || "")
  ) {
    if (
      /^(?:supabase|r2):\/\//.test(storedValue) ||
      storage.config.privateDriver !== "local"
    ) {
      const signedUrl = await storage.signedReadUrl(storedValue);
      res.set("Cache-Control", "private, no-store");
      return res.redirect(302, signedUrl);
    }
    let contents;
    try {
      contents = await storage.read(storedValue);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (contents) {
      const filename = path.basename(storedValue);
      const contentType = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".pdf": "application/pdf",
      }[path.extname(filename).toLowerCase()];
      res.set({
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Content-Type": contentType || "application/octet-stream",
      });
      return res.send(contents);
    }
  }

  const filePath = resolveVendorRegistrationDocumentPath(storedValue);
  if (!filePath) {
    throw new ApiError(404, "Registration document not found");
  }

  let contents;
  try {
    contents = await readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new ApiError(404, "Registration document not found");
    }
    throw error;
  }

  const contentType = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  }[path.extname(filePath).toLowerCase()];

  res.set({
    "Cache-Control": "private, no-store",
    "Content-Disposition": `inline; filename="${path.basename(filePath)}"`,
    "Content-Type": contentType || "application/octet-stream",
  });
  res.send(contents);
});

export const getTiffinHouseKycDocument = asyncHandler(async (req, res) => {
  const { tiffinHouseId, field } = req.params;
  if (!tiffinHouseKycDocumentFields.has(field)) {
    throw new ApiError(404, "Tiffin House document not found");
  }
  const house = await TiffinHouse.findById(tiffinHouseId)
    .select(`kyc.${field}`)
    .lean();
  if (!house) throw new ApiError(404, "Tiffin House not found");
  const storedValue = house.kyc?.[field];
  if (typeof storedValue !== "string" || !storedValue.trim()) {
    throw new ApiError(404, "Tiffin House document not found");
  }

  let contents;
  try {
    contents = await createUploadStorage().read(storedValue);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new ApiError(404, "Tiffin House document not found");
    }
    throw error;
  }
  const rawFilename = path.basename(
    /^(?:supabase|r2):\/\//.test(storedValue)
      ? storedValue.split("/").at(-1)
      : storedValue.startsWith("http")
        ? new URL(storedValue).pathname
        : storedValue,
  );
  const filename =
    rawFilename.replace(/[^A-Za-z0-9._-]/g, "_") || "document";
  const contentType = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  }[path.extname(filename).toLowerCase()];
  res.set({
    "Cache-Control": "private, no-store",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Content-Type": contentType || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  res.send(contents);
});

export const getVendorGalleryReviews = asyncHandler(async (req, res) => {
  const status = req.query.status || "pending";
  if (!["pending", "approved", "rejected", "all"].includes(status)) {
    throw new ApiError(400, "Invalid gallery moderation status");
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const imageStatusMatch =
    status === "all"
      ? []
      : [
          {
            $match:
              status === "approved"
                ? {
                    $or: [
                      { "gallery.moderationStatus": "approved" },
                      { "gallery.moderationStatus": { $exists: false } },
                    ],
                  }
                : { "gallery.moderationStatus": status },
          },
        ];
  const [result = { entries: [], metadata: [] }] = await Vendor.aggregate([
    { $unwind: "$gallery" },
    ...imageStatusMatch,
    { $sort: { updatedAt: -1, _id: 1, "gallery.sortOrder": 1 } },
    {
      $facet: {
        entries: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              vendorId: "$_id",
              businessName: 1,
              profileImage: 1,
              image: "$gallery",
            },
          },
        ],
        metadata: [{ $count: "total" }],
      },
    },
  ]);
  const entries = result.entries;
  const count = result.metadata[0]?.total || 0;
  res.json({
    success: true,
    data: {
      entries,
      pagination: { page, limit, total: count, pages: Math.ceil(count / limit) },
    },
  });
});

export const moderateVendorGalleryImage = asyncHandler(async (req, res) => {
  const { vendorId, imageId } = req.params;
  const { status, reason = "" } = req.body;
  if (!["approved", "rejected"].includes(status)) {
    throw new ApiError(400, "Gallery image status must be approved or rejected");
  }
  if (typeof reason !== "string" || reason.trim().length > 500) {
    throw new ApiError(400, "Rejection reason must be 500 characters or fewer");
  }
  if (status === "rejected" && !reason.trim()) {
    throw new ApiError(400, "A rejection reason is required");
  }
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const image = vendor.gallery.find(
    (galleryImage) => String(galleryImage._id) === imageId,
  );
  if (!image) throw new ApiError(404, "Gallery image not found");
  const previous = {
    status: image.moderationStatus || "approved",
    reason: image.moderationReason || "",
  };
  image.moderationStatus = status;
  image.moderationReason = status === "rejected" ? reason.trim() : "";
  image.reviewedAt = new Date();
  image.reviewedBy = req.admin._id;
  vendor.coverImage = getCustomerCoverImage(vendor.gallery, vendor.coverImage);
  await vendor.save();

  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email || "",
    },
    action: status === "approved" ? "approve" : "reject",
    module: "vendor_gallery",
    target: {
      id: image._id,
      type: "gallery_image",
      name: `${vendor.businessName} restaurant image`,
    },
    description:
      status === "rejected"
        ? `Gallery image rejected: ${reason.trim()}`
        : "Gallery image approved for customer display",
    before: previous,
    after: { status, reason: image.moderationReason },
    req,
    metadata: { vendorId: vendor._id },
  });

  res.json({
    success: true,
    message: `Gallery image ${status}`,
    data: {
      vendorId: vendor._id,
      image: image.toObject(),
    },
  });
});

const markRegistrationNotificationRead = async (
  entityType,
  entityId,
  adminId,
) => {
  const notification = await Notification.findOne({
    dedupeKey: `${entityType}-registration:${entityId}`,
  }).select("_id");
  if (!notification) return;
  await NotificationRead.findOneAndUpdate(
    {
      notification: notification._id,
      userId: adminId,
      userType: "admin",
    },
    { $setOnInsert: { readAt: new Date() } },
    { upsert: true, returnDocument: "after" },
  );
  getIO({ optional: true })
    ?.to(`user:${adminId}`)
    .emit("notification:read", { notificationId: notification._id });
};

export const getAllTiffinHouses = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const query = {};
  const search =
    typeof req.query.search === "string" ? req.query.search.trim() : "";
  const status = req.query.status;

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    query.$or = [
      { businessName: regex },
      { ownerFirstName: regex },
      { ownerLastName: regex },
      { email: regex },
      { phone: regex },
      { "address.addressLine": regex },
      { "address.city": regex },
    ];
  }
  if (status === "suspended") {
    query.isActive = false;
  } else if (status === "approved") {
    query.approvalStatus = "approved";
    query.isActive = true;
  } else if (status) {
    if (!["approved", "pending", "rejected"].includes(status)) {
      throw new ApiError(400, "Invalid Tiffin House status");
    }
    query.approvalStatus = status;
  }

  const [houses, total] = await Promise.all([
    TiffinHouse.find(query)
      .select("-password -bankDetails.accountNumber -kyc.aadhaarNumber")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    TiffinHouse.countDocuments(query),
  ]);
  const ids = houses.map(({ _id }) => _id);
  const [mealCounts, orderCounts] = ids.length
    ? await Promise.all([
        Tiffin.aggregate([
          {
            $match: {
              tiffinHouse: { $in: ids },
              isAvailable: true,
              price: { $gt: 0 },
            },
          },
          { $group: { _id: "$tiffinHouse", count: { $sum: 1 } } },
        ]),
        Order.aggregate([
          { $match: { vendorType: "tiffinHouse", vendor: { $in: ids } } },
          { $group: { _id: "$vendor", count: { $sum: 1 } } },
        ]),
      ])
    : [[], []];
  const mealsByHouse = new Map(
    mealCounts.map(({ _id, count }) => [String(_id), count]),
  );
  const ordersByHouse = new Map(
    orderCounts.map(({ _id, count }) => [String(_id), count]),
  );

  res.status(200).json({
    success: true,
    data: {
      tiffinHouses: houses.map((house) => ({
        ...withTiffinHouseKycDocumentAvailability(house),
        availableMeals: mealsByHouse.get(String(house._id)) || 0,
        totalOrders: ordersByHouse.get(String(house._id)) || 0,
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const getTiffinHouseById = asyncHandler(async (req, res) => {
  const house = await TiffinHouse.findById(req.params.tiffinHouseId)
    .select("-password -bankDetails.accountNumber -kyc.aadhaarNumber")
    .lean();
  if (!house) throw new ApiError(404, "Tiffin House not found");

  const [availableMeals, totalOrders] = await Promise.all([
    Tiffin.countDocuments({
      tiffinHouse: house._id,
      isAvailable: true,
      price: { $gt: 0 },
    }),
    Order.countDocuments({ vendorType: "tiffinHouse", vendor: house._id }),
  ]);
  res.status(200).json({
    success: true,
    data: {
      tiffinHouse: {
        ...withTiffinHouseKycDocumentAvailability(house),
        availableMeals,
        totalOrders,
      },
    },
  });
});

export const updateTiffinHouseStatus = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  if (typeof isActive !== "boolean") {
    throw new ApiError(400, "isActive must be boolean");
  }

  const update = { isActive };
  if (!isActive) update.isOnline = false;
  const house = await TiffinHouse.findOneAndUpdate(
    { _id: req.params.tiffinHouseId, approvalStatus: "approved" },
    { $set: update },
    { returnDocument: "after", runValidators: true },
  ).select("-password -bankDetails.accountNumber -kyc.aadhaarNumber");
  if (!house) {
    const existing = await TiffinHouse.exists({
      _id: req.params.tiffinHouseId,
    });
    if (!existing) throw new ApiError(404, "Tiffin House not found");
    throw new ApiError(
      409,
      "Only approved Tiffin Houses can be activated or deactivated",
    );
  }

  res.status(200).json({
    success: true,
    message: isActive ? "Tiffin House activated" : "Tiffin House deactivated",
    data: { tiffinHouse: house },
  });
});

const normalizeTiffinHouseAddress = (address) => {
  if (address === undefined) return null;
  if (!address || typeof address !== "object" || Array.isArray(address)) {
    throw new ApiError(400, "A structured address is required");
  }

  const fields = [
    "addressLine",
    "fullAddress",
    "houseNumber",
    "street",
    "area",
    "locality",
    "landmark",
    "city",
    "state",
    "pincode",
    "country",
  ];
  const normalized = {};
  for (const field of fields) {
    if (!Object.hasOwn(address, field)) continue;
    if (typeof address[field] !== "string") {
      throw new ApiError(400, `Address field "${field}" must be text`);
    }
    normalized[field] = address[field].trim();
  }

  const addressLine = normalized.addressLine || normalized.fullAddress || "";
  if (!addressLine) throw new ApiError(400, "A complete address is required");
  normalized.addressLine = addressLine;
  normalized.fullAddress = normalized.fullAddress || addressLine;
  return normalized;
};

export const updateTiffinHouseLocation = asyncHandler(async (req, res) => {
  const houseId = req.params.tiffinHouseId;
  const { lat, lng, latitude, longitude, address, status } = req.body;
  const resolvedLatitude = Number(lat ?? latitude);
  const resolvedLongitude = Number(lng ?? longitude);
  const normalizedAddress = normalizeTiffinHouseAddress(address);

  if (
    !Number.isFinite(resolvedLatitude) ||
    resolvedLatitude < -90 ||
    resolvedLatitude > 90 ||
    !Number.isFinite(resolvedLongitude) ||
    resolvedLongitude < -180 ||
    resolvedLongitude > 180
  ) {
    throw new ApiError(400, "Valid latitude and longitude are required");
  }

  const allowedStatuses = ["verified", "needs_correction"];
  if (status && !allowedStatuses.includes(status)) {
    throw new ApiError(400, "Invalid location verification status");
  }

  const existing = await TiffinHouse.findById(houseId);
  if (!existing) throw new ApiError(404, "Tiffin House not found");

  const existingCoordinates = existing.location?.coordinates;
  const previousLatitude =
    existing.latitude ??
    (Array.isArray(existingCoordinates) ? existingCoordinates[1] : null);
  const previousLongitude =
    existing.longitude ??
    (Array.isArray(existingCoordinates) ? existingCoordinates[0] : null);
  const coordinatesChanged =
    previousLatitude === null ||
    previousLatitude === undefined ||
    previousLongitude === null ||
    previousLongitude === undefined ||
    Number(previousLatitude) !== resolvedLatitude ||
    Number(previousLongitude) !== resolvedLongitude;
  const addressChanged =
    normalizedAddress &&
    Object.entries(normalizedAddress).some(
      ([key, value]) =>
        value.trim() !== String(existing.address?.[key] || "").trim(),
    );

  const update = {
    location: {
      type: "Point",
      coordinates: [resolvedLongitude, resolvedLatitude],
    },
    latitude: resolvedLatitude,
    longitude: resolvedLongitude,
    locationStatus:
      status ||
      (coordinatesChanged || addressChanged
        ? "submitted"
        : existing.locationStatus || "pending"),
    locationUpdatedAt: new Date(),
    locationUpdatedBy: req.admin?._id || null,
    updatedAt: new Date(),
  };

  if (normalizedAddress) {
    for (const [field, value] of Object.entries(normalizedAddress)) {
      update[`address.${field}`] = value;
    }
  }

  if (status === "needs_correction") {
    update.locationCorrection = {
      reason: typeof req.body.reason === "string" ? req.body.reason.trim() : "",
      updatedAt: new Date(),
    };
  } else if (status === "verified") {
    update.locationCorrection = {
      reason: "",
      updatedAt: new Date(),
    };
  }

  const house = await TiffinHouse.findByIdAndUpdate(
    houseId,
    { $set: update },
    { returnDocument: "after", runValidators: true },
  ).select("-password -bankDetails.accountNumber -kyc.aadhaarNumber");

  res.status(200).json({
    success: true,
    message:
      status === "verified"
        ? "Tiffin House location verified"
        : status === "needs_correction"
          ? "Tiffin House marked for location correction"
          : "Tiffin House location saved",
    data: { tiffinHouse: house },
  });
});

export const reverseGeocodeTiffinHouseLocation = asyncHandler(
  async (req, res) => {
    const latitude = Number(req.body?.lat ?? req.body?.latitude);
    const longitude = Number(req.body?.lng ?? req.body?.longitude);

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new ApiError(400, "Valid latitude and longitude are required");
    }

    const googleApiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (googleApiKey) {
      try {
        const response = await axios.get(
          "https://maps.googleapis.com/maps/api/geocode/json",
          {
            params: {
              latlng: `${latitude},${longitude}`,
              key: googleApiKey,
            },
            timeout: 7000,
          },
        );
        const result = response.data?.results?.[0];
        if (response.data?.status === "OK" && result) {
          const components = result.address_components || [];
          const component = (...types) =>
            components.find((entry) =>
              types.some((type) => entry.types?.includes(type)),
            )?.long_name || "";

          return res.status(200).json({
            success: true,
            data: {
              address: {
                addressLine: result.formatted_address || "",
                fullAddress: result.formatted_address || "",
                landmark: component("point_of_interest", "sublocality"),
                city: component("locality", "postal_town", "administrative_area_level_2"),
                state: component("administrative_area_level_1"),
                pincode: component("postal_code"),
              },
              source: "google",
            },
          });
        }
      } catch (geocodeError) {
        console.warn(
          "[admin:tiffin-location] Google reverse geocoding failed",
          geocodeError.message,
        );
      }
    }

    try {
      const response = await axios.get(
        "https://nominatim.openstreetmap.org/reverse",
        {
          params: {
            format: "jsonv2",
            lat: latitude,
            lon: longitude,
          },
          headers: {
            "User-Agent": "FoodMitraAdmin/1.0",
          },
          timeout: 7000,
        },
      );
      const result = response.data;
      if (result?.display_name) {
        const address = result.address || {};
        return res.status(200).json({
          success: true,
          data: {
            address: {
              addressLine: result.display_name,
              fullAddress: result.display_name,
              landmark:
                address.suburb ||
                address.neighbourhood ||
                address.amenity ||
                "",
              city:
                address.city ||
                address.town ||
                address.village ||
                address.county ||
                "",
              state: address.state || "",
              pincode: address.postcode || "",
            },
            source: "openstreetmap",
          },
        });
      }
    } catch (geocodeError) {
      console.warn(
        "[admin:tiffin-location] OpenStreetMap reverse geocoding failed",
        geocodeError.message,
      );
    }

    throw new ApiError(
      502,
      googleApiKey
        ? "Address lookup is temporarily unavailable"
        : "Address lookup is unavailable because no geocoding service is configured",
    );
  },
);

export const getAllVendors = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const {
    search,
    status: statusFilter,
    approvalStatus,
    businessType,
    onlyTop,
    eligibleForTop,
  } = req.query;

  const query = {};

  if (search?.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), "i");
    query.$or = [
      { businessName: regex },
      { ownerFirstName: regex },
      { ownerLastName: regex },
      { email: regex },
      { phone: regex },
    ];
  }

  const status = approvalStatus || statusFilter;
  if (status) {
    query.approvalStatus = status;
  }

  if (businessType) {
    const businessTypes = String(businessType)
      .split(",")
      .map((type) => type.trim())
      .filter(Boolean);
    if (businessTypes.length) {
      query.businessType =
        businessTypes.length > 1 ? { $in: businessTypes } : businessTypes[0];
    }
  }

  if (onlyTop === "true") {
    query.isTop = true;
  }

  if (eligibleForTop === "true") {
    query.approvalStatus = "approved";
    query.isActive = true;
    query.isBlocked = { $ne: true };
    query.isTop = { $ne: true };
    query["address.location.type"] = "Point";
    query["address.location.coordinates.0"] = { $exists: true };
    query["address.location.coordinates.1"] = { $exists: true };
    query.$nor = [{ "address.location.coordinates": [0, 0] }];
  }

  const skip = (page - 1) * limit;

  const [vendors, total] = await Promise.all([
    Vendor.find(query)
      .sort({ isTop: -1, createdAt: -1 }) // ✅ top first
      .skip(skip)
      .limit(limit),
    Vendor.countDocuments(query),
  ]);

  res.status(200).json({
    success: true,
    data: {
      vendors,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

// ... existing functions ...

// ✅ New: Toggle vendor top status
export const toggleVendorTop = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const { isTop } = req.body;

  if (typeof isTop !== "boolean") {
    throw new ApiError(400, "isTop must be a boolean");
  }

  const vendor = await Vendor.findById(vendorId);
  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }

  if (isTop) {
    const coordinates = vendor.address?.location?.coordinates;
    const hasValidLocation =
      vendor.address?.location?.type === "Point" &&
      Array.isArray(coordinates) &&
      coordinates.length === 2 &&
      validateCoordinates(coordinates[1], coordinates[0]);
    if (
      vendor.approvalStatus !== "approved" ||
      vendor.isActive !== true ||
      vendor.isBlocked === true ||
      !hasValidLocation
    ) {
      throw new ApiError(
        400,
        "Only approved, active vendors with a valid map location can be featured",
      );
    }
  }

  vendor.isTop = isTop;
  await vendor.save();

  res.status(200).json({
    success: true,
    message: `Vendor ${isTop ? "marked as top" : "removed from top"}`,
    data: { isTop: vendor.isTop },
  });
});

// export const getAllVendors = asyncHandler(async (req, res) => {
//   const page = Math.max(Number(req.query.page) || 1, 1);

//   const limit = Math.min(Number(req.query.limit) || 20, 100);

//   const { search, status, businessType } = req.query;

//   const query = {};

//   if (search?.trim()) {
//     const regex = new RegExp(search.trim(), "i");

//     query.$or = [
//       {
//         businessName: regex,
//       },

//       {
//         ownerFirstName: regex,
//       },

//       {
//         ownerLastName: regex,
//       },

//       {
//         email: regex,
//       },

//       {
//         phone: regex,
//       },
//     ];
//   }

//   if (status) {
//     query.approvalStatus = status;
//   }

//   if (businessType) {
//     query.businessType = businessType;
//   }

//   const skip = (page - 1) * limit;

//   const [vendors, total] = await Promise.all([
//     Vendor.find(query)
//       .sort({
//         createdAt: -1,
//       })
//       .skip(skip)
//       .limit(limit),

//     Vendor.countDocuments(query),
//   ]);

//   res.status(200).json({
//     success: true,

//     data: {
//       vendors,

//       pagination: {
//         page,
//         limit,
//         total,

//         pages: Math.ceil(total / limit),
//       },
//     },
//   });
// });
export const getPendingVendors = asyncHandler(async (req, res) => {
  let entityType = req.query.entityType || "vendor";
  try {
    const approvalEntity = getApprovalEntity(req);
    entityType = approvalEntity.entityType;
    const filter = approvalEntity.isTiffinHouse
      ? {
          $or: [
            { approvalStatus: "pending" },
            { approvalStatus: { $exists: false } },
          ],
        }
      : { approvalStatus: "pending" };
    let query = approvalEntity.Model.find(filter);
    if (approvalEntity.isTiffinHouse) {
      query = query
        .select(
          "_id businessName ownerFirstName ownerLastName email phone isPhoneVerified businessType description address profileImage approvalStatus rejectionReason kyc.status kyc.panImage kyc.aadhaarImage kyc.businessLicense kyc.gstNumber createdAt",
        )
        .sort({ createdAt: -1 })
        .lean();
    } else {
      query = query.sort({ createdAt: 1 });
    }
    const vendors = await query;
    const safeVendors = approvalEntity.isTiffinHouse
      ? vendors.map(withTiffinHouseKycDocumentAvailability)
      : vendors;

    res.status(200).json({
      success: true,
      data: { vendors: safeVendors, total: safeVendors.length },
    });
  } catch (error) {
    logApprovalFailure("list-pending", entityType, req, error);
    throw error;
  }
});
export const getVendorById = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.vendorId).select(
    "+bankDetails.accountNumber",
  );

  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }
  const vendorData = vendor.toObject();
  const bankDetails = { ...(vendorData.bankDetails || {}) };
  delete bankDetails.accountNumber;
  vendorData.bankDetails = {
    ...bankDetails,
    ...maskBankAccountNumber(vendor.bankDetails?.accountNumber),
  };

  res.status(200).json({
    success: true,
    data: {
      vendor: vendorData,
    },
  });
});

export const verifyVendorBankDetails = asyncHandler(async (req, res) => {
  const { status, remarks = "" } = req.body;
  if (!["verified", "rejected", "requires_correction"].includes(status)) {
    throw new ApiError(
      400,
      "status must be verified, rejected, or requires_correction",
    );
  }
  if (
    ["rejected", "requires_correction"].includes(status) &&
    (typeof remarks !== "string" || remarks.trim().length < 5)
  ) {
    throw new ApiError(
      400,
      "A verification reason of at least 5 characters is required",
    );
  }

  const vendor = await Vendor.findById(req.params.vendorId).select(
    "+bankDetails.accountNumber",
  );
  if (!vendor) throw new ApiError(404, "Vendor not found");

  const bankBefore = vendor.bankDetails ? vendor.bankDetails.toObject() : {};
  const bankBeforeAccountNumber = String(vendor.bankDetails?.accountNumber || "");
  delete bankBefore.accountNumber;
  Object.assign(bankBefore, maskBankAccountNumber(bankBeforeAccountNumber));
  const actorId = req.admin?._id || req.user?.id || null;
  const actorName =
    `${req.admin?.firstName || ""} ${req.admin?.lastName || ""}`.trim() ||
    "Administrator";
  vendor.bankDetails.isVerified = status === "verified";
  vendor.bankDetails.verificationStatus = status;
  vendor.bankDetails.verificationRemarks = remarks.trim();
  vendor.bankDetails.verifiedAt = status === "verified" ? new Date() : null;
  vendor.bankDetails.verifiedBy =
    status === "verified" ? actorId : null;
  vendor.bankDetails.verificationHistory = [
    ...(vendor.bankDetails.verificationHistory || []),
    {
      status,
      remarks: remarks.trim(),
      actorId,
      actorName,
      createdAt: new Date(),
    },
  ];
  await vendor.save();

  await createAuditLog({
    actor: { id: actorId, type: "admin", name: actorName },
    action: "update",
    module: "payment",
    target: { id: vendor._id, type: "vendor", name: vendor.businessName },
    description: `Bank details verification status changed to ${status}`,
    before: { bankDetails: bankBefore },
    after: {
      verificationStatus: status,
      isVerified: status === "verified",
      remarks: remarks.trim(),
    },
    req,
  });

  await createAndSendNotification({
    dedupeKey: `vendor-bank-${vendor._id}-${status}-${Date.now()}`,
    sender: { id: actorId, type: "admin", name: actorName },
    title: "Bank verification update",
    message:
      status === "verified"
        ? "Your bank details have been verified."
        : `Your bank details require attention: ${remarks.trim()}`,
    type: "vendor",
    audience: { type: "users", userIds: [vendor._id] },
    relatedEntityId: vendor._id,
    relatedEntityType: "vendor",
  });

  res.status(200).json({
    success: true,
    message: `Bank details marked ${status}`,
  });
});
// export const approveVendor = asyncHandler(async (req, res) => {
//   const vendor = await Vendor.findById(req.params.vendorId);

//   if (!vendor) {
//     throw new ApiError(404, "Vendor not found");
//   }

//   if (!vendor.isEmailVerified) {
//     throw new ApiError(400, "Vendor email is not verified");
//   }

//   vendor.approvalStatus = "approved";

//   vendor.approvedAt = new Date();

//   vendor.approvedBy = req.admin._id;

//   vendor.rejectionReason = "";

//   vendor.isActive = true;

//   await vendor.save();

//   res.status(200).json({
//     success: true,

//     message: "Vendor approved successfully",

//     data: {
//       vendor,
//     },
//   });
// });
export const approveVendor = asyncHandler(async (req, res) => {
  let entityType = req.query.entityType || "vendor";
  try {
    const approvalEntity = getApprovalEntity(req);
    entityType = approvalEntity.entityType;
    if (approvalEntity.isTiffinHouse) {
      const tiffinHouse = await TiffinHouse.findOneAndUpdate(
        {
          _id: req.params.vendorId,
          $or: [
            { approvalStatus: "pending" },
            { approvalStatus: { $exists: false } },
          ],
        },
        {
          $set: {
            approvalStatus: "approved",
            approvedAt: new Date(),
            approvedBy: req.admin._id,
            rejectionReason: "",
            isActive: true,
            isOnline: false,
          },
        },
        { returnDocument: "after", runValidators: true },
      );
      if (!tiffinHouse) {
        const existingHouse = await TiffinHouse.findById(req.params.vendorId);
        if (!existingHouse) throw new ApiError(404, "Tiffin House not found");
        throw new ApiError(
          409,
          "Tiffin House application is no longer pending",
        );
      }

      await createAndSendNotification({
        dedupeKey: `tiffin-house-approved:${tiffinHouse._id}`,
        sender: {
          id: req.admin._id,
          type: "admin",
          name:
            `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim() ||
            "Administrator",
        },
        title: "Tiffin House approved",
        message: "Your Tiffin House application has been approved.",
        type: "vendor",
        audience: { type: "users", userIds: [tiffinHouse._id] },
        relatedEntityId: tiffinHouse._id,
        relatedEntityType: "tiffinHouse",
      });
      await markRegistrationNotificationRead(
        "tiffin-house",
        tiffinHouse._id,
        req.admin._id,
      );
      getIO({ optional: true })?.to("role:admin").emit("admin:counts:updated");

      res.status(200).json({
        success: true,
        message: "Tiffin House approved successfully",
        data: { tiffinHouse },
      });
      return;
    }

    const record = await Vendor.findById(req.params.vendorId);
    if (!record) {
      throw new ApiError(404, "Vendor not found");
    }

    if (record.registrationFeeStatus === "pending") {
      const registrationFeeStatus =
        await getVendorRegistrationFeeStatus(record);
      if (
        record.approvalStatus !== "approved" &&
        registrationFeeStatus.required &&
        registrationFeeStatus.status !== "verified"
      ) {
        throw new ApiError(
          409,
          "Vendor registration fee is pending or not verified",
        );
      }
    }

    const approvalChanged = record.approvalStatus !== "approved";
    record.approvalStatus = "approved";
    record.approvedAt = new Date();
    record.approvedBy = req.admin._id;
    record.rejectionReason = "";
    record.isActive = true;
    record.isEmailVerified = true;
    record.emailOtp = undefined;
    record.emailOtpExpire = undefined;
    record.isBlocked = false;
    record.blockReason = "";

    await record.save();
    await markRegistrationNotificationRead("vendor", record._id, req.admin._id);
    if (approvalChanged) {
      await notifyVendorApprovalChange(
        record,
        req.admin,
        "approved",
        "Your vendor application has been approved.",
      );
    }
    res.status(200).json({
      success: true,
      message: "Vendor approved successfully",
      data: { vendor: record },
    });
  } catch (error) {
    logApprovalFailure("approve", entityType, req, error);
    throw error;
  }
});
export const rejectVendor = asyncHandler(async (req, res) => {
  let entityType = req.query.entityType || "vendor";
  try {
    const approvalEntity = getApprovalEntity(req);
    entityType = approvalEntity.entityType;
    const reason =
      typeof req.body.reason === "string" ? req.body.reason.trim() : "";
    if (!reason) {
      throw new ApiError(400, "Rejection reason required");
    }

    if (approvalEntity.isTiffinHouse) {
      const tiffinHouse = await TiffinHouse.findOneAndUpdate(
        {
          _id: req.params.vendorId,
          $or: [
            { approvalStatus: "pending" },
            { approvalStatus: { $exists: false } },
          ],
        },
        {
          $set: {
            approvalStatus: "rejected",
            rejectionReason: reason,
            isOnline: false,
          },
        },
        { returnDocument: "after", runValidators: true },
      );
      if (!tiffinHouse) {
        const existingHouse = await TiffinHouse.findById(req.params.vendorId);
        if (!existingHouse) throw new ApiError(404, "Tiffin House not found");
        throw new ApiError(
          409,
          "Tiffin House application is no longer pending",
        );
      }

      await createAndSendNotification({
        dedupeKey: `tiffin-house-rejected:${tiffinHouse._id}`,
        sender: {
          id: req.admin._id,
          type: "admin",
          name:
            `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim() ||
            "Administrator",
        },
        title: "Tiffin House application update",
        message: `Your application was rejected: ${reason}`,
        type: "vendor",
        audience: { type: "users", userIds: [tiffinHouse._id] },
        relatedEntityId: tiffinHouse._id,
        relatedEntityType: "tiffinHouse",
      });
      await markRegistrationNotificationRead(
        "tiffin-house",
        tiffinHouse._id,
        req.admin._id,
      );
      getIO({ optional: true })?.to("role:admin").emit("admin:counts:updated");

      res.status(200).json({
        success: true,
        message: "Tiffin House rejected",
        data: { tiffinHouse },
      });
      return;
    }

    const record = await Vendor.findById(req.params.vendorId);
    if (!record) throw new ApiError(404, "Vendor not found");
    const approvalChanged = record.approvalStatus !== "rejected";
    record.approvalStatus = "rejected";
    record.rejectionReason = reason;
    record.isOnline = false;
    record.acceptingOrders = false;
    await record.save();
    await markRegistrationNotificationRead("vendor", record._id, req.admin._id);
    if (approvalChanged) {
      await notifyVendorApprovalChange(
        record,
        req.admin,
        "rejected",
        `Your vendor application was rejected: ${reason}`,
      );
    }

    res.status(200).json({
      success: true,
      message: "Vendor rejected",
      data: { vendor: record },
    });
  } catch (error) {
    logApprovalFailure("reject", entityType, req, error);
    throw error;
  }
});
export const blockVendor = asyncHandler(async (req, res) => {
  const { reason } = req.body;

  if (!reason?.trim()) {
    throw new ApiError(400, "Block reason required");
  }

  const vendor = await Vendor.findById(req.params.vendorId);

  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }

  vendor.isBlocked = true;

  vendor.blockReason = reason.trim();

  vendor.blockedAt = new Date();

  vendor.blockedBy = req.admin._id;

  vendor.isOnline = false;

  vendor.acceptingOrders = false;

  await vendor.save();

  res.status(200).json({
    success: true,

    message: "Vendor blocked successfully",
  });
});
export const unblockVendor = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.vendorId);

  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }

  vendor.isBlocked = false;

  vendor.blockReason = "";

  vendor.blockedAt = null;

  vendor.blockedBy = null;

  vendor.failedLoginAttempts = 0;

  vendor.lockUntil = null;

  await vendor.save();

  res.status(200).json({
    success: true,

    message: "Vendor unblocked successfully",
  });
});
export const updateVendorCommission = asyncHandler(async (req, res) => {
  const { commissionPercentage } = req.body;

  const commission = Number(commissionPercentage);

  if (Number.isNaN(commission) || commission < 0 || commission > 100) {
    throw new ApiError(400, "Commission must be between 0 and 100");
  }

  const vendor = await Vendor.findById(req.params.vendorId);

  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }
  const before = {
    commissionPercentage: vendor.commissionPercentage,
    commissionOverrideBps: vendor.commissionOverrideBps,
    commissionOverrides: vendor.commissionOverrides?.toObject?.() || vendor.commissionOverrides,
  };
  vendor.commissionPercentage = commission;
  vendor.commissionOverrideBps = Math.round(commission * 100);
  vendor.commissionOverrides = {
    ...(vendor.commissionOverrides?.toObject?.() || vendor.commissionOverrides || {}),
    foodOrders: {
      enabled: true,
      type: "percentage",
      rateBps: Math.round(commission * 100),
      fixedPaise: 0,
    },
  };
  await vendor.save();

  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "update",
    module: "vendor_commission",
    target: {
      id: vendor._id,
      type: "vendor",
      name: vendor.businessName,
    },
    description: `Vendor commission set to ${commission}%`,
    before,
    after: {
      commissionPercentage: vendor.commissionPercentage,
      commissionOverrideBps: vendor.commissionOverrideBps,
      commissionOverrides: vendor.commissionOverrides,
    },
    req,
  });

  res.status(200).json({
    success: true,

    message: "Vendor commission updated",

    data: {
      commissionPercentage: vendor.commissionPercentage,
      commissionOverrideBps: vendor.commissionOverrideBps,
      commissionOverrides: vendor.commissionOverrides,
    },
  });
});

export const validateVendorCommissionOverrides = (value) => {
  const allowedRules = [
    "foodOrders",
    "tableReservations",
    "eventBookings",
    "roomReservations",
  ];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError(400, "Commission overrides must be an object");
  }
  const unknownRules = Object.keys(value).filter(
    (key) => !allowedRules.includes(key),
  );
  if (unknownRules.length) {
    throw new ApiError(400, `Unsupported commission rules: ${unknownRules.join(", ")}`);
  }
  for (const key of allowedRules) {
    if (!Object.hasOwn(value, key)) {
      if (key === "roomReservations") continue;
      throw new ApiError(400, `Commission override ${key} is required`);
    }
    const rule = value[key];
    if (rule === null) continue;
    if (
      !rule ||
      typeof rule !== "object" ||
      Array.isArray(rule) ||
      typeof rule.enabled !== "boolean" ||
      !["percentage", "fixed"].includes(rule.type) ||
      !Number.isSafeInteger(rule.rateBps) ||
      rule.rateBps < 0 ||
      rule.rateBps > 10000 ||
      !Number.isSafeInteger(rule.fixedPaise) ||
      rule.fixedPaise < 0 ||
      Object.keys(rule).some(
        (field) =>
          !["enabled", "type", "rateBps", "fixedPaise"].includes(field),
      )
    ) {
      throw new ApiError(400, `Commission override ${key} is invalid`);
    }
  }
  return value;
};

export const updateVendorCommissionRules = asyncHandler(async (req, res) => {
  const commissionOverrides = validateVendorCommissionOverrides(
    req.body?.commissionOverrides,
  );
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const before = vendor.commissionOverrides?.toObject?.() ||
    vendor.commissionOverrides || {};
  vendor.commissionOverrides = commissionOverrides;
  const foodOrderRule = commissionOverrides.foodOrders;
  if (!foodOrderRule) {
    vendor.commissionOverrideBps = null;
  } else if (foodOrderRule.type === "percentage" && foodOrderRule.enabled) {
    vendor.commissionOverrideBps = foodOrderRule.rateBps;
  } else {
    vendor.commissionOverrideBps = null;
  }
  await vendor.save();
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "update",
    module: "vendor_commission",
    target: { id: vendor._id, type: "vendor", name: vendor.businessName },
    description: "Updated vendor transaction commission rules",
    before,
    after: commissionOverrides,
    req,
  });
  res.json({
    success: true,
    message: "Vendor commission overrides updated",
    data: { commissionOverrides: vendor.commissionOverrides },
  });
});

export const validateTiffinHouseCommissionRule = (rule) => {
  if (rule !== null && (
    !rule ||
    typeof rule !== "object" ||
    Array.isArray(rule) ||
    typeof rule.enabled !== "boolean" ||
    !["percentage", "fixed"].includes(rule.type) ||
    !Number.isSafeInteger(rule.rateBps) ||
    rule.rateBps < 0 ||
    rule.rateBps > 10000 ||
    !Number.isSafeInteger(rule.fixedPaise) ||
    rule.fixedPaise < 0 ||
    Object.keys(rule).some(
      (field) =>
        !["enabled", "type", "rateBps", "fixedPaise"].includes(field),
    )
  )) {
    throw new ApiError(400, "Tiffin House food commission override is invalid");
  }
  return rule;
};

export const updateTiffinHouseCommissionRule = asyncHandler(async (req, res) => {
  const { tiffinHouseId } = req.params;
  const rule = validateTiffinHouseCommissionRule(
    req.body?.commissionOverrides?.foodOrders,
  );
  const tiffinHouse = await TiffinHouse.findById(tiffinHouseId);
  if (!tiffinHouse) throw new ApiError(404, "Tiffin House not found");
  const before = {
    commissionOverrideBps: tiffinHouse.commissionOverrideBps,
    commissionOverrides:
      tiffinHouse.commissionOverrides?.toObject?.() ||
      tiffinHouse.commissionOverrides ||
      {},
  };
  tiffinHouse.commissionOverrides = rule
    ? { foodOrders: rule }
    : undefined;
  tiffinHouse.commissionOverrideBps =
    rule?.enabled && rule.type === "percentage" ? rule.rateBps : null;
  await tiffinHouse.save();

  const after = {
    commissionOverrideBps: tiffinHouse.commissionOverrideBps,
    commissionOverrides: tiffinHouse.commissionOverrides,
  };
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email || "",
    },
    action: "update",
    module: "settings",
    target: {
      id: tiffinHouse._id,
      type: "tiffin_house",
      name: tiffinHouse.businessName,
    },
    description: rule
      ? "Updated Tiffin House food-order commission override"
      : "Removed Tiffin House food-order commission override; global default will apply",
    before,
    after,
    req,
  });
  res.json({
    success: true,
    message: "Tiffin House commission override saved",
    data: { commissionOverrideBps: tiffinHouse.commissionOverrideBps, commissionOverrides: tiffinHouse.commissionOverrides },
  });
});

export const updateVendorLinkedAccount = asyncHandler(async (req, res) => {
  if (
    req.query.entityType &&
    !["vendor", "tiffinHouse"].includes(req.query.entityType)
  ) {
    throw new ApiError(400, "entityType must be vendor or tiffinHouse");
  }
  const entityType =
    req.query.entityType === "tiffinHouse" ? "tiffinHouse" : "vendor";
  const Entity = entityType === "tiffinHouse" ? TiffinHouse : Vendor;
  const accountId =
    typeof req.body?.accountId === "string" ? req.body.accountId.trim() : "";
  const clearAccount = req.body?.clearAccount === true;
  const reason =
    typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (Object.hasOwn(req.body || {}, "providerVerified")) {
    throw new ApiError(
      400,
      "Provider verification is fetched from Razorpay and cannot be supplied by the client",
    );
  }
  if (
    (clearAccount && accountId) ||
    (!clearAccount && !/^acc_[A-Za-z0-9]+$/.test(accountId))
  ) {
    throw new ApiError(400, "A valid Razorpay linked-account ID is required");
  }
  const vendor = await Entity.findById(
    req.params.vendorId || req.params.tiffinHouseId,
  ).select(
    "+razorpayLinkedAccountId razorpayLinkedAccountVerified bankDetails.isVerified",
  );
  if (!vendor)
    throw new ApiError(
      404,
      `${entityType === "tiffinHouse" ? "Tiffin House" : "Vendor"} not found`,
    );
  if (reason.length < 5) {
    throw new ApiError(400, "A verification note of at least five characters is required");
  }

  let providerAccount = {
    status: "not_submitted",
    reason: "Linked account was removed by an administrator.",
    createdAt: null,
  };
  if (!clearAccount) {
    try {
      providerAccount = await fetchRouteLinkedAccount(
        accountId,
        String(vendor._id),
      );
    } catch (error) {
      if (/not associated with this vendor/i.test(error.message)) {
        throw new ApiError(400, "Razorpay account reference does not match this vendor");
      }
      console.error("Razorpay linked-account verification failed:", {
        entityType,
        entityId: String(vendor._id),
        errorName: error.name,
        errorCode: error.code,
      });
      throw new ApiError(502, "Could not verify the linked account with Razorpay");
    }
  }
  const bankVerified = vendor.bankDetails?.isVerified === true;
  const routeStatus =
    providerAccount.status === "verified" && !bankVerified
      ? "pending"
      : providerAccount.status;
  const routeReason =
    providerAccount.status === "verified" && !bankVerified
      ? "Vendor bank details must be verified before settlements can be enabled."
      : providerAccount.reason;
  const before = {
    accountConfigured: Boolean(vendor.razorpayLinkedAccountId),
    routeStatus: vendor.razorpayRouteStatus,
    bankVerified,
  };
  vendor.razorpayLinkedAccountId = clearAccount ? "" : accountId;
  vendor.razorpayLinkedAccountVerified =
    routeStatus === "verified" && bankVerified;
  vendor.razorpayRouteStatus = routeStatus;
  vendor.razorpayRouteStatusReason = routeReason;
  vendor.razorpayRouteCheckedAt = new Date();
  vendor.razorpayRouteVerifiedAt =
    vendor.razorpayLinkedAccountVerified ? new Date() : null;
  vendor.razorpayRouteCreatedAt = providerAccount.createdAt;
  await vendor.save();

  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: "update",
    module: `${entityType}_linked_account`,
    target: { id: vendor._id, type: entityType, name: vendor.businessName },
    description:
      reason || `${entityType} payment linked-account configuration updated`,
    before,
    after: {
      accountConfigured: Boolean(vendor.razorpayLinkedAccountId),
      providerVerified: vendor.razorpayLinkedAccountVerified,
      routeStatus,
      bankVerified,
    },
    req,
  });
  res.json({
    success: true,
    message: clearAccount
      ? "Linked account removed; settlement transfers are disabled"
      : vendor.razorpayLinkedAccountVerified
        ? "Razorpay Route linked account verified"
        : "Linked account saved; settlement eligibility remains pending",
    data: {
      entityId: vendor._id,
      entityType,
      accountConfigured: Boolean(vendor.razorpayLinkedAccountId),
      providerVerified: vendor.razorpayLinkedAccountVerified,
      routeStatus,
      routeStatusReason: routeReason,
      bankVerified,
      checkedAt: vendor.razorpayRouteCheckedAt,
      verifiedAt: vendor.razorpayRouteVerifiedAt,
    },
  });
});

export const getVendorLinkedAccount = asyncHandler(async (req, res) => {
  if (
    req.query.entityType &&
    !["vendor", "tiffinHouse"].includes(req.query.entityType)
  ) {
    throw new ApiError(400, "entityType must be vendor or tiffinHouse");
  }
  const entityType =
    req.query.entityType === "tiffinHouse" ? "tiffinHouse" : "vendor";
  const Entity = entityType === "tiffinHouse" ? TiffinHouse : Vendor;
  const vendor = await Entity.findById(
    req.params.vendorId || req.params.tiffinHouseId,
  )
    .select(
      "+razorpayLinkedAccountId razorpayLinkedAccountVerified bankDetails.isVerified razorpayRouteStatus razorpayRouteStatusReason razorpayRouteCheckedAt razorpayRouteVerifiedAt",
    )
    .lean();
  if (!vendor)
    throw new ApiError(
      404,
      `${entityType === "tiffinHouse" ? "Tiffin House" : "Vendor"} not found`,
    );
  res.json({
    success: true,
    data: {
      entityId: vendor._id,
      entityType,
      vendorName: vendor.businessName,
      accountConfigured: Boolean(vendor.razorpayLinkedAccountId),
      providerVerified: Boolean(vendor.razorpayLinkedAccountVerified),
      routeStatus: vendor.razorpayRouteStatus,
      routeStatusReason: vendor.razorpayRouteStatusReason,
      checkedAt: vendor.razorpayRouteCheckedAt,
      verifiedAt: vendor.razorpayRouteVerifiedAt,
      bankVerified: Boolean(vendor.bankDetails?.isVerified),
    },
  });
});

export const updateVendorStatus = asyncHandler(async (req, res) => {
  const { isActive } = req.body;

  if (typeof isActive !== "boolean") {
    throw new ApiError(400, "isActive must be boolean");
  }

  const vendor = await Vendor.findById(req.params.vendorId);

  if (!vendor) {
    throw new ApiError(404, "Vendor not found");
  }

  vendor.isActive = isActive;

  if (!isActive) {
    vendor.isOnline = false;

    vendor.acceptingOrders = false;
  }

  await vendor.save();

  res.status(200).json({
    success: true,

    message: isActive ? "Vendor activated" : "Vendor deactivated",
  });
});
export const getVendorStats = asyncHandler(async (req, res) => {
  const [total, approved, pending, rejected, blocked, online] =
    await Promise.all([
      Vendor.countDocuments(),

      Vendor.countDocuments({
        approvalStatus: "approved",
      }),

      Vendor.countDocuments({
        approvalStatus: "pending",
      }),

      Vendor.countDocuments({
        approvalStatus: "rejected",
      }),

      Vendor.countDocuments({
        isBlocked: true,
      }),

      Vendor.countDocuments({
        isOnline: true,

        approvalStatus: "approved",
      }),
    ]);

  res.status(200).json({
    success: true,

    data: {
      total,
      approved,
      pending,
      rejected,
      blocked,
      online,
    },
  });
});
