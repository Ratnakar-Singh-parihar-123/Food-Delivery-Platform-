export const DEFAULT_TIFFIN_DISCOVERY_MAX_RADIUS_KM = 10;

export const parseTiffinDiscoveryMaxRadiusKm = value => {
  if (value === undefined || String(value).trim() === "") {
    return DEFAULT_TIFFIN_DISCOVERY_MAX_RADIUS_KM;
  }

  const radiusKm = Number(value);
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
    throw new Error("TIFFIN_DISCOVERY_MAX_RADIUS_KM must be a positive number");
  }

  return radiusKm;
};

export const TIFFIN_DISCOVERY_MAX_RADIUS_KM = parseTiffinDiscoveryMaxRadiusKm(
  process.env.TIFFIN_DISCOVERY_MAX_RADIUS_KM,
);
