// controllers/searchController.js
import Vendor from "../models/vendor.js";
import MenuItem from "../models/MenuItem.js";
import VendorCategory from "../models/VendorCategory.js";
import ServiceArea from "../models/serviceArea.js";
import { ApiError } from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  calculateDistance,
  isVendorServiceable,
  validateCoordinates,
} from "../utils/geoUtils.js";

// ─── Helper: build vendor filter with foodType ──────────
const buildVendorFilter = (foodType) => {
  const filter = {
    isActive: true,
    approvalStatus: "approved",
    isBlocked: false,
  };
  if (foodType === "veg") filter.foodType = "veg";
  else if (foodType === "non-veg") filter.foodType = "non-veg";
  return filter;
};

// ─── Search ──────────────────────────────────────────────
export const search = asyncHandler(async (req, res) => {
  const {
    q = "",
    foodType = "both",
    lat,
    lng,
    radius = 10,
    limit = 20,
  } = req.query;

  if (!q.trim()) {
    throw new ApiError(400, "Search query is required");
  }

  const searchTerm = q.trim();
  const parsedLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 20, 1),
    50,
  );
  const hasLocationInput = lat !== undefined || lng !== undefined;
  const coordinates = hasLocationInput ? validateCoordinates(lat, lng) : null;
  if (hasLocationInput && !coordinates) {
    throw new ApiError(400, "Invalid coordinates");
  }
  const hasLocation = Boolean(coordinates);
  const userLat = coordinates?.latitude ?? null;
  const userLng = coordinates?.longitude ?? null;
  const radiusKm = Number(radius);

  if (
    hasLocation &&
    (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 50)
  ) {
    throw new ApiError(400, "Radius must be between 0 and 50 km");
  }

  console.log(
    `🔍 Search: "${searchTerm}" | foodType: ${foodType} | location: ${hasLocation}`,
  );

  // ─── 1. Build vendor filter ────────────────────────────
  const vendorFilter = {
    ...buildVendorFilter(foodType),
    $or: [
      { businessName: { $regex: searchTerm, $options: "i" } },
      { description: { $regex: searchTerm, $options: "i" } },
      { cuisine: { $regex: searchTerm, $options: "i" } },
    ],
  };

  // ─── 2. Fetch vendors ──────────────────────────────────
  let vendorQuery = Vendor.find(vendorFilter).select(
    "businessName description cuisine foodType address profileImage rating",
  );
  if (!hasLocation) vendorQuery = vendorQuery.limit(parsedLimit);
  let vendors = await vendorQuery.lean();

  // ─── 3. Fetch menu items with aggregation ─────────────
  const itemPipeline = [
    {
      $match: {
        $or: [
          { name: { $regex: searchTerm, $options: "i" } },
          { description: { $regex: searchTerm, $options: "i" } },
        ],
        isAvailable: true,
        ...(foodType === "veg" ? { isVeg: true } : {}),
        ...(foodType === "non-veg" ? { isVeg: false } : {}),
      },
    },
    {
      $lookup: {
        from: "vendors",
        localField: "vendorId", // adjust if your field is 'vendor' or 'vendorId'
        foreignField: "_id",
        as: "vendor",
      },
    },
    { $unwind: { path: "$vendor", preserveNullAndEmptyArrays: false } },
    {
      $match: {
        "vendor.isActive": true,
        "vendor.approvalStatus": "approved",
        "vendor.isBlocked": false,
      },
    },
    {
      $project: {
        _id: 1,
        name: 1,
        description: 1,
        price: 1,
        image: 1,
        rating: 1,
        isVeg: 1,
        vendor: {
          _id: 1,
          businessName: 1,
          businessType: 1,
          profileImage: 1,
          address: 1,
        },
      },
    },
    ...(!hasLocation ? [{ $limit: parsedLimit * 2 }] : []),
  ];

  let menuItems = await MenuItem.aggregate(itemPipeline);

  // ─── 4. Add distance to vendors ────────────────────────
  if (hasLocation) {
    vendors = vendors.map((v) => {
      if (v.address?.location?.coordinates) {
        const [lng, lat] = v.address.location.coordinates;
        const distance = calculateDistance(userLat, userLng, lat, lng);
        return { ...v, distance: Math.round(distance * 100) / 100 };
      }
      return { ...v, distance: null };
    });

    menuItems = menuItems.map((item) => {
      if (item.vendor?.address?.location?.coordinates) {
        const [lng, lat] = item.vendor.address.location.coordinates;
        const distance = calculateDistance(userLat, userLng, lat, lng);
        return { ...item, distance: Math.round(distance * 100) / 100 };
      }
      return { ...item, distance: null };
    });

    vendors = vendors.filter(
      (vendor) => Number.isFinite(vendor.distance) && vendor.distance <= radiusKm,
    );
    menuItems = menuItems.filter(
      (item) => Number.isFinite(item.distance) && item.distance <= radiusKm,
    );

    const candidateVendors = new Map(
      [...vendors, ...menuItems.map((item) => item.vendor)]
        .filter((vendor) => vendor?._id)
        .map((vendor) => [String(vendor._id), vendor]),
    );
    const candidateList = [...candidateVendors.values()];
    const serviceAreas = candidateList.length
      ? await ServiceArea.find({
          isActive: true,
          $or: [
            { vendorId: { $in: candidateList.map((vendor) => vendor._id) } },
            { vendorId: null },
          ],
        }).lean()
      : [];
    const serviceabilityResults = await Promise.all(
      candidateList.map((vendor) =>
        isVendorServiceable({
          vendorId: vendor._id,
          vendorLocation: vendor.address?.location,
          deliveryLocation: {
            type: "Point",
            coordinates: [userLng, userLat],
          },
          pinCode: req.query.pinCode,
          locality: req.query.locality,
          serviceAreas,
        }),
      ),
    );
    const serviceableVendorIds = new Set(
      candidateList
        .filter((_vendor, index) => serviceabilityResults[index].serviceable)
        .map((vendor) => String(vendor._id)),
    );
    vendors = vendors.filter((vendor) =>
      serviceableVendorIds.has(String(vendor._id)),
    );
    menuItems = menuItems.filter((item) =>
      serviceableVendorIds.has(String(item.vendor?._id)),
    );

    vendors.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    menuItems.sort(
      (a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity),
    );
    vendors = vendors.slice(0, parsedLimit);
  }

  // Trim to requested limit
  menuItems = menuItems.slice(0, parsedLimit);

  // ─── 5. Search categories ──────────────────────────────
  const categories = await VendorCategory.find({
    name: { $regex: searchTerm, $options: "i" },
  })
    .limit(parsedLimit)
    .select("name image")
    .lean();

  console.log(
    `✅ Vendors: ${vendors.length}, Items: ${menuItems.length}, Categories: ${categories.length}`,
  );

  // ─── Response ──────────────────────────────────────────
  res.json({
    success: true,
    data: {
      query: searchTerm,
      foodType,
      vendors,
      items: menuItems,
      categories,
    },
  });
});
