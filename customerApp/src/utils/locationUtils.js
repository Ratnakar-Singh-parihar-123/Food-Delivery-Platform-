export const getAddressCoordinates = address => {
  const latitude = Number(
    address?.latitude ??
      address?.lat ??
      address?.coordinates?.latitude ??
      address?.location?.coordinates?.[1],
  );
  const longitude = Number(
    address?.longitude ??
      address?.lng ??
      address?.coordinates?.longitude ??
      address?.location?.coordinates?.[0],
  );
  return Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    !(latitude === 0 && longitude === 0)
    ? { lat: latitude, lng: longitude }
    : null;
};

export const getAddressServiceabilityParams = (address, locationCoords) => {
  const addressCoords = getAddressCoordinates(address);
  const latitude = Number(locationCoords?.lat);
  const longitude = Number(locationCoords?.lng);
  if (
    !addressCoords ||
    addressCoords.lat !== latitude ||
    addressCoords.lng !== longitude
  ) {
    return {};
  }

  const pinCode = String(address?.postalCode || address?.pincode || '').trim();
  const locality = String(address?.locality || address?.area || '').trim();
  return {
    ...(pinCode ? { pinCode } : {}),
    ...(locality ? { locality } : {}),
  };
};
