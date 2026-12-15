import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import VendorServiceAreaRequest from "../models/VendorServiceAreaRequest.js";
import ServiceArea from "../models/serviceArea.js";

const normalizeList = (value) =>
  Array.isArray(value)
    ? [...new Set(value.map((item) => String(item).trim()).filter(Boolean))]
    : [];

export const submitVendorServiceAreaRequest = asyncHandler(async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const latitude = Number(req.body?.latitude);
  const longitude = Number(req.body?.longitude);
  const radiusMetres = Number(req.body?.radiusMetres);
  const pinCodes = normalizeList(req.body?.pinCodes);
  const localities = normalizeList(req.body?.localities);
  if (
    !name ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    !Number.isSafeInteger(radiusMetres)
  ) {
    throw new ApiError(
      400,
      "Name, latitude, longitude, and radiusMetres are required",
    );
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new ApiError(400, "Invalid latitude or longitude");
  }
  if (radiusMetres < 100 || radiusMetres > 50000) {
    throw new ApiError(400, "radiusMetres must be between 100 and 50000");
  }
  if (pinCodes.some((pinCode) => !/^\d{6}$/.test(pinCode))) {
    throw new ApiError(400, "PIN codes must contain exactly 6 digits");
  }
  const pending = await VendorServiceAreaRequest.exists({
    vendorId: req.vendor._id,
    name,
    status: "pending",
  });
  if (pending) {
    throw new ApiError(409, "A pending request with this name already exists");
  }
  const request = await VendorServiceAreaRequest.create({
    vendorId: req.vendor._id,
    name,
    latitude,
    longitude,
    radiusMetres,
    pinCodes,
    localities,
  });
  res.status(201).json({ success: true, data: { request } });
});

export const updateVendorServiceAreaRequest = asyncHandler(async (req, res) => {
  const request = await VendorServiceAreaRequest.findOne({
    _id: req.params.requestId,
    vendorId: req.vendor._id,
  });
  if (!request) throw new ApiError(404, "Service-area request not found");
  if (!["rejected", "pending"].includes(request.status)) {
    throw new ApiError(409, "Approved service-area requests cannot be edited here");
  }
  const allowed = ["name", "latitude", "longitude", "radiusMetres", "pinCodes", "localities"];
  for (const field of allowed) {
    if (req.body?.[field] !== undefined) request[field] = req.body[field];
  }
  if (Array.isArray(request.pinCodes) && request.pinCodes.some((pinCode) => !/^\d{6}$/.test(String(pinCode)))) {
    throw new ApiError(400, "PIN codes must contain exactly 6 digits");
  }
  if (
    request.latitude < -90 ||
    request.latitude > 90 ||
    request.longitude < -180 ||
    request.longitude > 180
  ) {
    throw new ApiError(400, "Invalid latitude or longitude");
  }
  if (request.radiusMetres < 100 || request.radiusMetres > 50000) {
    throw new ApiError(400, "radiusMetres must be between 100 and 50000");
  }
  if (request.status === "rejected") {
    request.status = "pending";
    request.rejectionReason = "";
    request.reviewedBy = null;
    request.reviewedAt = null;
  }
  await request.save();
  res.status(200).json({ success: true, data: { request } });
});

export const getVendorServiceAreaRequests = asyncHandler(async (req, res) => {
  const requests = await VendorServiceAreaRequest.find({
    vendorId: req.vendor._id,
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ success: true, data: { requests } });
});
