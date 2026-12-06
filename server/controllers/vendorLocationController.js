import Vendor from "../models/vendor.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import axios from "axios";
import { validateCoordinates } from "../utils/geoUtils.js";

// ─── Update vendor address with location ─────────────────
export const updateVendorAddress = asyncHandler(async (req, res) => {
  const {
    addressLine,
    landmark,
    formattedAddress,
    locality,
    city,
    state,
    pincode,
    postalCode,
    country,
    latitude,
    longitude,
  } = req.body;

  const vendor = await Vendor.findById(req.vendor._id);
  if (!vendor) throw new ApiError(404, "Vendor not found");

  if (addressLine !== undefined) vendor.address.addressLine = String(addressLine).trim();
  if (landmark !== undefined) vendor.address.landmark = String(landmark).trim();
  if (formattedAddress !== undefined) {
    vendor.address.formattedAddress = String(formattedAddress).trim();
  }
  if (locality !== undefined) vendor.address.locality = String(locality).trim();
  if (city !== undefined) vendor.address.city = String(city).trim();
  if (state !== undefined) vendor.address.state = String(state).trim();
  if (pincode !== undefined) vendor.address.pincode = String(pincode).trim();
  if (postalCode !== undefined) vendor.address.postalCode = String(postalCode).trim();
  if (country !== undefined) vendor.address.country = String(country).trim();

  if (latitude !== undefined && longitude !== undefined) {
    const valid = validateCoordinates(latitude, longitude);
    if (!valid) {
      throw new ApiError(400, "Valid latitude and longitude are required");
    }
    vendor.address.location = {
      type: "Point",
      coordinates: [valid.longitude, valid.latitude],
    };
  } else if (
    latitude === undefined &&
    longitude === undefined &&
    vendor.address.location
  ) {
    // Keep existing location if not provided
  } else {
    // If only one is provided, we might want to clear? Better to require both.
    throw new ApiError(
      400,
      "Both latitude and longitude are required to update location",
    );
  }

  await vendor.save();
  res.status(200).json({ success: true, data: { address: vendor.address } });
});

// ─── Auto‑fetch address from coordinates (reverse geocoding) ──
export const reverseGeocodeVendor = asyncHandler(async (req, res) => {
  const { lat, lng } = req.body;
  if (lat === undefined || lng === undefined) {
    throw new ApiError(400, "Latitude and longitude are required");
  }
  const valid = validateCoordinates(lat, lng);
  if (!valid) {
    throw new ApiError(400, "Valid latitude and longitude are required");
  }

  // Try Google Geocoding (you need API_KEY)
  const GOOGLE_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  let addressData = {};

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_API_KEY}`;
    const response = await axios.get(url);
    if (response.data.status === "OK" && response.data.results.length > 0) {
      const result = response.data.results[0];
      const components = result.address_components;
      let city = "",
        state = "",
        pincode = "",
        addressLine = "",
        landmark = "",
        locality = "",
        country = "India";

      components.forEach((comp) => {
        const types = comp.types;
        if (types.includes("locality")) city = comp.long_name;
        if (types.includes("administrative_area_level_1"))
          state = comp.long_name;
        if (types.includes("postal_code")) pincode = comp.long_name;
        if (types.includes("route")) addressLine = comp.long_name;
        if (types.includes("point_of_interest")) landmark = comp.long_name;
        if (
          types.includes("sublocality_level_1") ||
          types.includes("neighborhood")
        ) {
          locality = comp.long_name;
        }
        if (types.includes("country")) country = comp.long_name;
      });

      addressData = {
        formattedAddress: result.formatted_address || "",
        city,
        state,
        pincode,
        addressLine,
        landmark,
        locality,
        country,
      };
    }
  } catch (error) {
    // Fallback to OpenStreetMap Nominatim
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
      const response = await axios.get(url, {
        headers: { "User-Agent": "KhaoJiApp" },
      });
      const data = response.data;
      if (data && data.address) {
        const addr = data.address;
        addressData = {
          formattedAddress: data.display_name || "",
          city: addr.city || addr.town || addr.village || "",
          state: addr.state || "",
          pincode: addr.postcode || "",
          addressLine: addr.road || "",
          landmark: addr.suburb || "",
          locality: addr.suburb || addr.neighbourhood || "",
          country: addr.country || "India",
        };
      }
    } catch (e) {
      console.warn("Reverse geocoding fallback failed");
    }
  }

  // Update vendor
  const vendor = await Vendor.findById(req.vendor._id);
  if (!vendor) throw new ApiError(404, "Vendor not found");

  if (!vendor.address.addressLine && addressData.addressLine) {
    vendor.address.addressLine = addressData.addressLine;
  }
  if (!vendor.address.landmark && addressData.landmark) {
    vendor.address.landmark = addressData.landmark;
  }
  if (!vendor.address.formattedAddress && addressData.formattedAddress) {
    vendor.address.formattedAddress = addressData.formattedAddress;
  }
  if (!vendor.address.locality && addressData.locality) {
    vendor.address.locality = addressData.locality;
  }
  if (!vendor.address.city && addressData.city) {
    vendor.address.city = addressData.city;
  }
  if (!vendor.address.state && addressData.state) {
    vendor.address.state = addressData.state;
  }
  if (!vendor.address.pincode && addressData.pincode) {
    vendor.address.pincode = addressData.pincode;
  }
  if (!vendor.address.postalCode && addressData.pincode) {
    vendor.address.postalCode = addressData.pincode;
  }
  if (!vendor.address.country && addressData.country) {
    vendor.address.country = addressData.country;
  }

  vendor.address.location = {
    type: "Point",
    coordinates: [valid.longitude, valid.latitude],
  };

  await vendor.save();

  res.status(200).json({
    success: true,
    data: { address: vendor.address },
    resolved: addressData,
  });
});
