import Rider from "../models/rider.js";
import Order from "../models/order.js"; // Agar file ka naam order.js hai to uske hisaab se change kar lena
import ServiceArea from "../models/serviceArea.js";

// =======================================================
// Calculate distance between two coordinates (KM)
// =======================================================

export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

export const validateCoordinates = (latitude, longitude) => {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (lat === 0 && lng === 0)
  ) {
    return null;
  }
  return { latitude: lat, longitude: lng };
};

export const normalizeGeoPoint = (location) => {
  const coordinates = location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  const valid = validateCoordinates(coordinates[1], coordinates[0]);
  if (!valid) return null;
  return {
    type: "Point",
    coordinates: [valid.longitude, valid.latitude],
  };
};

export const findServiceAreaForLocation = async (location) => {
  const point = normalizeGeoPoint(location);
  if (!point) return null;

  const serviceAreas = await ServiceArea.find({
    isActive: true,
    vendorId: null,
  }).lean();

  return serviceAreas
    .map((serviceArea) => {
      const areaPoint = normalizeGeoPoint(serviceArea.location);
      if (!areaPoint) return null;
      const distanceKm = calculateDistance(
        point.coordinates[1],
        point.coordinates[0],
        areaPoint.coordinates[1],
        areaPoint.coordinates[0],
      );
      const radiusMeters = Number(serviceArea.radius ?? 5000);
      return Number.isFinite(radiusMeters) &&
        radiusMeters >= 0 &&
        distanceKm * 1000 <= radiusMeters
        ? { serviceArea, distanceKm }
        : null;
    })
    .filter(Boolean)
    .sort((left, right) => left.distanceKm - right.distanceKm)[0]
    ?.serviceArea ?? null;
};

export const isVendorServiceable = async ({
  vendorId,
  vendorLocation,
  deliveryLocation,
  pinCode,
  locality,
  serviceAreas: providedServiceAreas,
}) => {
  const point = normalizeGeoPoint(deliveryLocation);
  if (!point) return { serviceable: false, reason: "Delivery location is invalid" };
  const pickupPoint = normalizeGeoPoint(vendorLocation);
  if (!pickupPoint) {
    return {
      serviceable: false,
      reason: "Vendor pickup coordinates are invalid or unavailable",
    };
  }

  const pin = String(pinCode || "").trim();
  const area = String(locality || "").trim().toLowerCase();
  let vendorAreas = Array.isArray(providedServiceAreas)
    ? providedServiceAreas.filter(
        (zone) =>
          zone.isActive !== false &&
          (zone.vendorId === null ||
            zone.vendorId === undefined ||
            String(zone.vendorId) === String(vendorId)),
      )
    : [];
  if (!Array.isArray(providedServiceAreas)) {
    try {
      vendorAreas = await ServiceArea.find({
        isActive: true,
        $or: [{ vendorId }, { vendorId: null }],
      }).lean();
    } catch (error) {
      console.error("Could not load service areas for validation", error);
      return {
        serviceable: false,
        reason: "Service-area validation is temporarily unavailable",
      };
    }
  }

  for (const zone of vendorAreas) {
    const zoneLocation = normalizeGeoPoint(zone.location);
    if (!zoneLocation) continue;

    const radiusMeters = Number(zone.radius);
    if (!Number.isFinite(radiusMeters) || radiusMeters < 100) continue;
    const coverageDistanceMeters = calculateDistance(
      point.coordinates[1],
      point.coordinates[0],
      zoneLocation.coordinates[1],
      zoneLocation.coordinates[0],
    ) * 1000;
    if (coverageDistanceMeters > radiusMeters) continue;

    const pins = Array.from(zone.pinCodes || []).map((value) =>
      String(value).trim(),
    );
    const localities = Array.from(zone.localities || []).map((value) =>
      String(value).trim().toLowerCase(),
    );
    const hasGeographicRestrictions = pins.length > 0 || localities.length > 0;
    const matchesGeographicRestriction =
      (pins.length > 0 && pins.includes(pin)) ||
      (localities.length > 0 &&
        localities.some((value) => area === value || area.includes(value)));
    if (hasGeographicRestrictions && !matchesGeographicRestriction) continue;

    return {
      serviceable: true,
      serviceArea: zone,
      coverageDistanceMeters,
      coverageRadiusMeters: radiusMeters,
    };
  }

  return { serviceable: false, reason: "Vendor is outside the delivery service area" };
};

// =======================================================
// Find nearest rider
// =======================================================

export const findNearbyRiders = async (
  locationCoords,
  radiusKm = 2,
  vendorId = null,
  { requireCodClearance = false } = {},
) => {
  const [lng, lat] = locationCoords;

  const maxDistance = radiusKm * 1000;

  const query = {
    currentLocation: {
      $near: {
        $geometry: {
          type: "Point",
          coordinates: [lng, lat],
        },
        $maxDistance: maxDistance,
      },
    },
    isOnline: true,
    isAvailable: true,
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
  };

  // Vendor filter (optional)
  if (vendorId) {
    query.vendorId = vendorId;
  }
  if (requireCodClearance) {
    query.$and = [
      {
        $or: [
          { cashOutstandingPaise: 0 },
          { cashOutstandingPaise: { $exists: false } },
        ],
      },
      {
        $or: [
          { cashReservedPaise: 0 },
          { cashReservedPaise: { $exists: false } },
        ],
      },
      {
        $or: [
          { cashRemittancePendingPaise: 0 },
          { cashRemittancePendingPaise: { $exists: false } },
        ],
      },
    ];
  }

  const rider = await Rider.findOne(query);

  return rider;
};

// =======================================================
// Generate Unique Order Number
// =======================================================

export const generateOrderNumber = async () => {
  while (true) {
    const orderNumber = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    const exists = await Order.exists({
      orderNumber,
    });

    if (!exists) {
      return orderNumber;
    }
  }
};
