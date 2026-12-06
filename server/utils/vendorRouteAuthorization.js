import { ApiError } from "./ApiError.js";

export const assertVendorPathOwnership = (authenticatedVendorId, pathVendorId) => {
  if (
    !authenticatedVendorId ||
    !pathVendorId ||
    String(authenticatedVendorId) !== String(pathVendorId)
  ) {
    throw new ApiError(403, "You can only manage your own vendor categories");
  }
  return String(authenticatedVendorId);
};
