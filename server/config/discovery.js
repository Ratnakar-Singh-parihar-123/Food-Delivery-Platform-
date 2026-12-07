export const DEFAULT_TIFFIN_DISCOVERY_MAX_RADIUS_KM = 10;
export const MAX_TIFFIN_DISCOVERY_RADIUS_KM = 10;

export const parseTiffinDiscoveryMaxRadiusKm = value => {
  if (value === undefined || String(value).trim() === "") {
    return DEFAULT_TIFFIN_DISCOVERY_MAX_RADIUS_KM;
  }

  const radiusKm = Number(value);
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
    throw new Error("TIFFIN_DISCOVERY_MAX_RADIUS_KM must be a positive number");
  }

  return Math.min(radiusKm, MAX_TIFFIN_DISCOVERY_RADIUS_KM);
};

export const TIFFIN_DISCOVERY_MAX_RADIUS_KM = parseTiffinDiscoveryMaxRadiusKm(
  process.env.TIFFIN_DISCOVERY_MAX_RADIUS_KM,
);
