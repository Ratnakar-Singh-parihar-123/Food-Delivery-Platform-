import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import VendorServiceAreaRequest from "../models/VendorServiceAreaRequest.js";
import ServiceArea from "../models/serviceArea.js";
import { normalizeGeoPoint } from "../utils/geoUtils.js";

const normalizeList = (value) =>
  Array.isArray(value)
    ? [...new Set(value.map((item) => String(item).trim()).filter(Boolean))]
    : [];

const validateRequest = ({
  vendor,
  name,
  latitude,
  longitude,
  radiusMetres,
  pinCodes,
  localities,
}) => {
  const cleanName = typeof name === "string" ? name.trim() : "";
  const lat = Number(latitude);
  const lng = Number(longitude);
  const radius = Number(radiusMetres);
  const pins = normalizeList(pinCodes);
  const areas = normalizeList(localities);
  const verifiedLocation = normalizeGeoPoint(vendor?.address?.location);
  if (!verifiedLocation) {
    throw new ApiError(400, "Save valid business coordinates before setting service coverage");
  }
  if (
    !cleanName ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    !Number.isSafeInteger(radius)
  ) {
    throw new ApiError(400, "Name, latitude, longitude, and radiusMetres are required");
  }
  if (lat !== verifiedLocation.coordinates[1] || lng !== verifiedLocation.coordinates[0]) {
    throw new ApiError(
      400,
      "Service-area center must match the vendor's saved business location",
    );
  }
  if (radius < 100 || radius > 50000) {
    throw new ApiError(400, "radiusMetres must be between 100 and 50000");
  }
  if (pins.some((pinCode) => !/^\d{6}$/.test(pinCode))) {
    throw new ApiError(400, "PIN codes must contain exactly 6 digits");
  }
  return {
    name: cleanName,
    latitude: lat,
    longitude: lng,
    radiusMetres: radius,
    pinCodes: pins,
    localities: areas,
  };
};

export const submitVendorServiceAreaRequest = asyncHandler(async (req, res) => {
  const values = validateRequest({ ...req.body, vendor: req.vendor });
  const pending = await VendorServiceAreaRequest.exists({
    vendorId: req.vendor._id,
    name: values.name,
    status: "pending",
  });
  if (pending) {
    throw new ApiError(409, "A pending request with this name already exists");
  }
  const request = await VendorServiceAreaRequest.create({
    vendorId: req.vendor._id,
    ...values,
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
  const values = validateRequest({
    vendor: req.vendor,
    name: req.body?.name ?? request.name,
    latitude: req.body?.latitude ?? request.latitude,
    longitude: req.body?.longitude ?? request.longitude,
    radiusMetres: req.body?.radiusMetres ?? request.radiusMetres,
    pinCodes: req.body?.pinCodes ?? request.pinCodes,
    localities: req.body?.localities ?? request.localities,
  });
  Object.assign(request, values);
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
  const [requests, activeServiceAreas] = await Promise.all([
    VendorServiceAreaRequest.find({ vendorId: req.vendor._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    ServiceArea.find({ vendorId: req.vendor._id, isActive: true })
      .select("name location radius pinCodes localities")
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  res.json({ success: true, data: { requests, activeServiceAreas } });
});
