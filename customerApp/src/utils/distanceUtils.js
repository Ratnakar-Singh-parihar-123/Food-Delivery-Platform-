export const formatDistance = distanceInMeters => {
  if (
    typeof distanceInMeters !== 'number' ||
    !Number.isFinite(distanceInMeters) ||
    distanceInMeters < 0
  ) {
    return null;
  }

  if (distanceInMeters < 1000) {
    return `${Math.round(distanceInMeters)} m`;
  }

  return `${(distanceInMeters / 1000).toFixed(1).replace(/\.0$/, '')} km`;
};

export const formatDistanceKm = distanceInKm => {
  if (
    typeof distanceInKm !== 'number' ||
    !Number.isFinite(distanceInKm) ||
    distanceInKm < 0
  ) {
    return null;
  }

  return formatDistance(distanceInKm * 1000);
};

export const calculateDistanceMeters = (lat1, lon1, lat2, lon2) => {
  if (
    lat1 === null ||
    lat1 === undefined ||
    lon1 === null ||
    lon1 === undefined ||
    lat2 === null ||
    lat2 === undefined ||
    lon2 === null ||
    lon2 === undefined ||
    typeof lat1 === 'boolean' ||
    typeof lon1 === 'boolean' ||
    typeof lat2 === 'boolean' ||
    typeof lon2 === 'boolean'
  ) {
    return null;
  }

  const pLat1 = Number(lat1);
  const pLon1 = Number(lon1);
  const pLat2 = Number(lat2);
  const pLon2 = Number(lon2);

  if (
    !Number.isFinite(pLat1) ||
    !Number.isFinite(pLon1) ||
    !Number.isFinite(pLat2) ||
    !Number.isFinite(pLon2) ||
    pLat1 < -90 ||
    pLat1 > 90 ||
    pLat2 < -90 ||
    pLat2 > 90 ||
    pLon1 < -180 ||
    pLon1 > 180 ||
    pLon2 < -180 ||
    pLon2 > 180
  ) {
    return null;
  }

  const R = 6371000; // Earth's mean radius in meters
  const dLat = ((pLat2 - pLat1) * Math.PI) / 180;
  const dLon = ((pLon2 - pLon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((pLat1 * Math.PI) / 180) *
      Math.cos((pLat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const meters = calculateDistanceMeters(lat1, lon1, lat2, lon2);
  return meters !== null ? meters / 1000 : null;
};

export const extractCoordinates = entity => {
  if (!entity || typeof entity !== 'object') return null;

  // 1. Direct location GeoJSON (TiffinHouse: location.coordinates = [lng, lat])
  if (Array.isArray(entity.location?.coordinates)) {
    const [lng, lat] = entity.location.coordinates;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }

  // 2. Vendor address location (Vendor: address.location.coordinates = [lng, lat])
  if (Array.isArray(entity.address?.location?.coordinates)) {
    const [lng, lat] = entity.address.location.coordinates;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }

  // 3. Nested vendor in menuItem / popularFood
  if (entity.vendor && typeof entity.vendor === 'object') {
    const nested = extractCoordinates(entity.vendor);
    if (nested) return nested;
  }

  // 4. Object properties lat/lng or latitude/longitude
  const lat = Number(entity.lat ?? entity.latitude);
  const lng = Number(entity.lng ?? entity.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
    return { lat, lng };
  }

  return null;
};

export const normalizeUserCoordinates = userCoords => {
  if (!userCoords) return null;
  if (Array.isArray(userCoords) && userCoords.length >= 2) {
    const [lng, lat] = userCoords;
    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      return { lat: Number(lat), lng: Number(lng) };
    }
  }
  const lat = Number(userCoords.lat ?? userCoords.latitude);
  const lng = Number(userCoords.lng ?? userCoords.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90) {
    return { lat, lng };
  }
  return null;
};

export const resolveDistanceInMeters = (
  entityOrDistance,
  userCoords = null,
) => {
  if (entityOrDistance === null || entityOrDistance === undefined) return null;

  // If a direct number is passed
  if (
    typeof entityOrDistance === 'number' &&
    Number.isFinite(entityOrDistance)
  ) {
    // If > 100, assume it's already in meters; if <= 100, assume km from backend
    return entityOrDistance > 100 ? entityOrDistance : entityOrDistance * 1000;
  }

  if (typeof entityOrDistance !== 'object') return null;

  // 1. If customer coordinates are provided and entity has coordinates, calculate live
  const normalizedUser = normalizeUserCoordinates(userCoords);
  const entityCoords = extractCoordinates(entityOrDistance);
  if (normalizedUser && entityCoords) {
    const liveMeters = calculateDistanceMeters(
      normalizedUser.lat,
      normalizedUser.lng,
      entityCoords.lat,
      entityCoords.lng,
    );
    if (liveMeters !== null) {
      return liveMeters;
    }
  }

  // 2. Direct distanceMeters property
  if (
    Number.isFinite(entityOrDistance.distanceMeters) &&
    entityOrDistance.distanceMeters >= 0
  ) {
    return Number(entityOrDistance.distanceMeters);
  }

  // 3. Backend distance property (typically in km from MongoDB $geoNear)
  if (
    Number.isFinite(entityOrDistance.distance) &&
    entityOrDistance.distance >= 0
  ) {
    return Number(entityOrDistance.distance) * 1000;
  }

  // 4. Nested in vendor
  if (entityOrDistance.vendor && typeof entityOrDistance.vendor === 'object') {
    return resolveDistanceInMeters(entityOrDistance.vendor, userCoords);
  }

  return null;
};

export const getFormattedDistance = (entityOrDistance, userCoords = null) => {
  const meters = resolveDistanceInMeters(entityOrDistance, userCoords);
  return formatDistance(meters);
};
