import fs from "fs";
import path from "path";
import crypto from "crypto";
import axios from "axios";
import mongoose from "mongoose";

import Vendor from "../models/vendor.js";
import ServiceArea from "../models/serviceArea.js";
import { buildVendorRegistrationDocuments } from "../utils/vendorRegistrationDocuments.js";
import { assertVendorPathOwnership } from "../utils/vendorRouteAuthorization.js";
import MenuItem from "../models/MenuItem.js";
import Category from "../models/VendorCategory.js"; // vendor‑specific categories
import FoodCategory from "../models/FoodCategory.js"; // global categories
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { removeStoredMenuImage } from "../services/menuImageStorage.js";
import {
  createVendorAuthSession,
  revokeAllVendorAuthSessions,
  revokeOtherVendorAuthSessions,
  revokeVendorAuthSession,
} from "../services/vendorAuthSessionService.js";
import { sendEmailOtp } from "../services/email.js";
import { createAdminEventNotification } from "../services/notificationService.js";
import {
  getCustomerCoverImage,
  getCustomerVisibleGallery,
} from "../services/vendorGalleryService.js";
import { isBankAccountEncryptionConfigured } from "../services/bankAccountEncryption.js";
import { isVendorServiceable, validateCoordinates } from "../utils/geoUtils.js";
import { getVendorRegistrationFeeStatus } from "../services/registrationFeeService.js";
import { getEffectiveCodStatus, getEffectiveSettlementPreference, getEffectiveAvailability } from "../services/vendorOperationsService.js";
import { createAuditLog } from "../services/auditLogService.js";

// ─── Cookie options ──────────────────────────────────────
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

// ─── Format vendor object for response ──────────────────
const formatVendor = (vendor) => {
  const address = vendor.address || {};
  const bankDetails = vendor.bankDetails || {};
  const accountNumber = String(bankDetails.accountNumber || "");
  const maskedAccountNumber = accountNumber
    ? `${"*".repeat(Math.max(accountNumber.length - 4, 0))}${accountNumber.slice(-4)}`
    : "";
  return {
    id: vendor._id,
    ownerFirstName: vendor.ownerFirstName || "",
    ownerLastName: vendor.ownerLastName || "",
    email: vendor.email || "",
    phone: vendor.phone || "",
    businessName: vendor.businessName || "",
    businessType: vendor.businessType || "",
    foodType: vendor.foodType || "veg_non_veg",
    fssaiNumber: vendor.fssaiNumber || "",
    gstNumber: vendor.gstNumber || "",
    panNumber: vendor.panNumber || "",
    description: vendor.description || "",
    profileImage: vendor.profileImage || "",
    coverImage: vendor.coverImage || "",
    gallery: Array.isArray(vendor.gallery)
      ? vendor.gallery.map((image, index) => ({
          _id: image._id,
          url: image.url,
          category: image.category || "additional",
          altText: image.altText || "",
          mimeType: image.mimeType || "",
          sizeBytes: image.sizeBytes || 0,
          sortOrder: image.sortOrder ?? index,
          isCover: Boolean(image.isCover),
          moderationStatus: image.moderationStatus || "approved",
          moderationReason: image.moderationReason || "",
          reviewedAt: image.reviewedAt || null,
          uploadedAt: image.uploadedAt || null,
        }))
      : [],
    address: {
      addressLine: address.addressLine || "",
      landmark: address.landmark || "",
      formattedAddress: address.formattedAddress || "",
      locality: address.locality || address.landmark || "",
      city: address.city || "",
      state: address.state || "",
      pincode: address.pincode || "",
      postalCode: address.postalCode || address.pincode || "",
      country: address.country || "India",
      location: address.location || null,
    },
    timings: vendor.timings || [],
    approvalStatus: vendor.approvalStatus || "pending",
    rejectionReason: vendor.rejectionReason || "",
    documents: vendor.documents || {},
    isEmailVerified: vendor.isEmailVerified || false,
    isActive: vendor.isActive !== undefined ? vendor.isActive : true,
    isBlocked: vendor.isBlocked || false,
    isOnline: vendor.isOnline || false,
    acceptingOrders: vendor.acceptingOrders || false,
    tableBookingEnabled: Boolean(
      vendor.tableBooking?.enabled &&
        vendor.tableBooking?.startsAt &&
        vendor.tableBooking?.expiresAt &&
        new Date(vendor.tableBooking.startsAt).getTime() <= Date.now() &&
        new Date(vendor.tableBooking.expiresAt).getTime() > Date.now() &&
        vendor.tableBooking.days?.length &&
        vendor.tableBooking.slots?.length,
    ),
    eventBookingEnabled: Boolean(
      vendor.eventBooking?.enabled &&
        vendor.eventBooking?.startsAt &&
        vendor.eventBooking?.expiresAt &&
        new Date(vendor.eventBooking.startsAt).getTime() <= Date.now() &&
        new Date(vendor.eventBooking.expiresAt).getTime() > Date.now(),
    ),
    commissionPercentage: vendor.commissionPercentage || 15,
    minimumOrderAmount: vendor.minimumOrderAmount || 0,
    averagePreparationTime: vendor.averagePreparationTime || 30,
    rating: vendor.rating || 0,
    totalRatings: vendor.totalRatings || 0,
    totalOrders: vendor.totalOrders || 0,
    completedOrders: vendor.completedOrders || 0,
    totalRevenue: vendor.totalRevenue || 0,
    lastLoginAt: vendor.lastLoginAt || null,
    createdAt: vendor.createdAt || null,
    updatedAt: vendor.updatedAt || null,
    bankDetails: {
      accountHolderName: bankDetails.accountHolderName || "",
      accountNumber: maskedAccountNumber,
      accountNumberLast4: accountNumber ? accountNumber.slice(-4) : "",
      ifscCode: bankDetails.ifscCode || "",
      bankName: bankDetails.bankName || "",
      branchName: bankDetails.branchName || "",
      upiId: bankDetails.upiId || "",
      isVerified: bankDetails.isVerified || false,
      verificationStatus: bankDetails.verificationStatus || "not_submitted",
      submittedAt: bankDetails.submittedAt || null,
      verificationRemarks: bankDetails.verificationRemarks || "",
      verifiedAt: bankDetails.verifiedAt || null,
    },
  };
};

// ─── Helper – Fetch address from coordinates ────────────
const fetchAddressFromCoords = async (latitude, longitude) => {
  const GOOGLE_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  if (GOOGLE_API_KEY) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_API_KEY}`;
      const response = await axios.get(url);
      if (response.data.status === "OK" && response.data.results.length > 0) {
        const result = response.data.results[0];
        const components = result.address_components;
        let city = "",
          state = "",
          pincode = "",
          addressLine = "",
          landmark = "";
        components.forEach((comp) => {
          const types = comp.types;
          if (types.includes("locality")) city = comp.long_name;
          if (types.includes("administrative_area_level_1"))
            state = comp.long_name;
          if (types.includes("postal_code")) pincode = comp.long_name;
          if (types.includes("route")) addressLine = comp.long_name;
          if (types.includes("point_of_interest")) landmark = comp.long_name;
        });
        return {
          city,
          state,
          pincode,
          addressLine: addressLine || result.formatted_address || "",
          landmark,
        };
      }
    } catch (error) {
      console.warn("Google Geocoding failed:", error.message);
    }
  }
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
    const response = await axios.get(url, {
      headers: { "User-Agent": "KhaoJiApp/1.0 (https://khaoji.in)" },
      timeout: 10000,
    });
    const data = response.data;
    if (data && data.address) {
      const addr = data.address;
      return {
        city: addr.city || addr.town || addr.village || "",
        state: addr.state || "",
        pincode: addr.postcode || "",
        addressLine: addr.road || addr.pedestrian || "",
        landmark: addr.suburb || addr.neighbourhood || "",
      };
    }
  } catch (error) {
    console.warn("Nominatim fallback failed:", error.message);
  }
  return null;
};

/* ============================================================
   AUTH & PROFILE
============================================================ */

// ─── REGISTER ──────────────────────────────────────────────
export const registerVendor = asyncHandler(async (req, res) => {
  const {
    ownerFirstName,
    ownerLastName,
    email,
    phone,
    password,
    confirmPassword,
    businessName,
    businessType,
    foodType,
    fssaiNumber,
    panNumber,
    addressLine,
    landmark,
    city,
    state,
    pincode,
    latitude,
    longitude,
    timings, // this will be a JSON string from FormData
    accountHolderName,
    accountNumber,
    ifscCode,
    bankName,
    upiId,
  } = req.body;

  // ─── Validation ──────────────────────────────────────────
  if (
    !ownerFirstName ||
    !email ||
    !password ||
    !businessName ||
    !businessType
  ) {
    throw new ApiError(400, "Required fields missing");
  }
  if (accountNumber?.trim() && !isBankAccountEncryptionConfigured()) {
    throw new ApiError(
      503,
      "Bank account updates are unavailable until encryption is configured",
    );
  }
  if (password.length < 8) {
    throw new ApiError(400, "Password must be at least 8 characters");
  }
  if (password !== confirmPassword) {
    throw new ApiError(400, "Passwords do not match");
  }

  const normalizedEmail = email.trim().toLowerCase();

  // ─── Check existing vendor ──────────────────────────────
  const existing = await Vendor.findOne({
    $or: [{ email: normalizedEmail }, { phone }],
  });
  if (existing) {
    throw new ApiError(
      409,
      "Vendor already registered with this email or phone",
    );
  }

  // ─── Parse Timings (from JSON string) ────────────────────
  let parsedTimings = [];
  if (timings) {
    try {
      const parsed =
        typeof timings === "string" ? JSON.parse(timings) : timings;
      if (!Array.isArray(parsed)) {
        throw new ApiError(400, "Timings must be an array");
      }
      for (const t of parsed) {
        if (!t.day || !t.openTime || !t.closeTime) {
          throw new ApiError(
            400,
            "Each timing object must have day, openTime, and closeTime",
          );
        }
      }
      parsedTimings = parsed.map((t) => ({
        day: t.day.toLowerCase(),
        openTime: t.openTime,
        closeTime: t.closeTime,
        isClosed: t.isClosed || false,
      }));
    } catch (error) {
      throw new ApiError(400, "Invalid timings format");
    }
  } else {
    // Default timings for all days
    parsedTimings = [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ].map((day) => ({
      day,
      openTime: "09:00",
      closeTime: "22:00",
      isClosed: false,
    }));
  }

  // ─── Build vendorData ─────────────────────────────────────
  const vendorData = {
    ownerFirstName: ownerFirstName.trim(),
    ownerLastName: ownerLastName?.trim() || "",
    email: normalizedEmail,
    phone: phone?.trim() || "",
    password,
    businessName: businessName.trim(),
    businessType,
    foodType: foodType || "veg_non_veg",
    fssaiNumber: fssaiNumber?.trim() || "",
    panNumber: panNumber?.trim().toUpperCase() || "",
    description: req.body.description?.trim() || "",
    address: {
      addressLine: addressLine?.trim() || "",
      landmark: landmark?.trim() || "",
      formattedAddress: req.body.formattedAddress?.trim() || "",
      locality: req.body.locality?.trim() || landmark?.trim() || "",
      city: city?.trim() || "",
      state: state?.trim() || "",
      pincode: pincode?.trim() || "",
      postalCode: req.body.postalCode?.trim() || pincode?.trim() || "",
      country: req.body.country?.trim() || "India",
    },
    bankDetails: {
      accountHolderName: accountHolderName?.trim() || "",
      accountNumber: accountNumber?.trim() || "",
      ifscCode: ifscCode?.trim().toUpperCase() || "",
      bankName: bankName?.trim() || "",
      upiId: upiId?.trim() || "",
      isVerified: false,
    },
    documents: buildVendorRegistrationDocuments(req.files),
    timings: parsedTimings,
    approvalStatus: "pending",
    isEmailVerified: false,
    isActive: true,
  };

  // ─── Location ──────────────────────────────────────────────
  if (latitude !== undefined && longitude !== undefined) {
    const valid = validateCoordinates(latitude, longitude);
    if (!valid) throw new ApiError(400, "Valid latitude and longitude are required");
    vendorData.address.location = {
      type: "Point",
      coordinates: [valid.longitude, valid.latitude],
    };
    const addressData = await fetchAddressFromCoords(
      valid.latitude,
      valid.longitude,
    );
    if (addressData) {
      if (!vendorData.address.addressLine) {
        vendorData.address.addressLine = addressData.addressLine || "";
      }
      if (!vendorData.address.formattedAddress) {
        vendorData.address.formattedAddress = addressData.display || "";
      }
      if (!vendorData.address.locality) {
        vendorData.address.locality = addressData.area || "";
      }
      if (!vendorData.address.city) {
        vendorData.address.city = addressData.city || "";
      }
      if (!vendorData.address.state) {
        vendorData.address.state = addressData.state || "";
      }
      if (!vendorData.address.pincode) {
        vendorData.address.pincode = addressData.pincode || "";
      }
      if (!vendorData.address.postalCode) {
        vendorData.address.postalCode = addressData.pincode || "";
      }
    }
  }

  const vendor = new Vendor(vendorData);

  // ─── Create and send OTP ──────────────────────────────────
  const otp = vendor.createEmailOtp();
  await vendor.save({ validateBeforeSave: false });
  const registrationFeeStatus =
    await getVendorRegistrationFeeStatus(vendor);
  vendor.registrationFeeStatus = registrationFeeStatus.status;
  await vendor.save({ validateBeforeSave: false });
  await createAdminEventNotification({
    dedupeKey: `vendor-registration:${vendor._id}`,
    senderId: vendor._id,
    senderType: "vendor",
    senderName: vendor.businessName,
    title: "New vendor registration",
    message: `${vendor.businessName} is waiting for approval.`,
    type: "vendor",
    relatedEntityId: vendor._id,
    relatedEntityType: "vendor",
  });

  await sendEmailOtp({
    email: vendor.email,
    otp,
    purpose: "vendor_email_verification",
  });

  const response = {
    success: true,
    message: "Vendor registered. Please verify your email.",
    data: {
      vendorId: vendor._id,
      email: vendor.email,
    },
  };

  if (process.env.NODE_ENV !== "production") {
    response.debugOtp = otp;
  }

  res.status(201).json(response);
});

// ─── VERIFY EMAIL OTP ─────────────────────────────────────
export const verifyVendorEmail = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) throw new ApiError(400, "Email and OTP required");

  const vendor = await Vendor.findOne({
    email: email.trim().toLowerCase(),
  }).select("+emailOtp +emailOtpExpires +emailOtpAttempts +authVersion");

  if (!vendor) throw new ApiError(400, "Invalid email or OTP");

  if (vendor.isEmailVerified) {
    throw new ApiError(400, "Email already verified");
  }

  if (vendor.emailOtpAttempts >= 5) {
    throw new ApiError(
      429,
      "Too many incorrect OTP attempts. Request a new OTP.",
    );
  }

  const valid = vendor.verifyEmailOtp(otp);
  if (!valid) {
    vendor.emailOtpAttempts += 1;
    await vendor.save({ validateBeforeSave: false });
    throw new ApiError(400, "Invalid or expired OTP");
  }

  vendor.isEmailVerified = true;
  vendor.emailOtp = undefined;
  vendor.emailOtpExpires = undefined;
  vendor.emailOtpAttempts = 0;
  await vendor.save({ validateBeforeSave: false });

  const token = await createVendorAuthSession(vendor, {
    clientType: req.get("x-client-platform"),
    userAgent: req.get("user-agent"),
  });
  res.cookie("vendorToken", token, cookieOptions);

  res.status(200).json({
    success: true,
    message: "Email verified successfully",
    data: {
      vendor: formatVendor(vendor),
      token,
    },
  });
});

// ─── LOGIN ──────────────────────────────────────────────────
export const loginVendor = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new ApiError(400, "Email and password required");
  }

  const vendor = await Vendor.findOne({
    email: email.trim().toLowerCase(),
  }).select("+password +authVersion");

  if (!vendor) {
    throw new ApiError(401, "Invalid credentials");
  }

  if (vendor.isBlocked) {
    throw new ApiError(
      403,
      vendor.blockReason || "Your account has been blocked",
    );
  }

  if (!vendor.isActive) {
    throw new ApiError(403, "Your account is inactive");
  }

  // ─── Email must be verified ──────────────────────────
  if (!vendor.isEmailVerified) {
    return res.status(403).json({
      success: false,
      code: "EMAIL_NOT_VERIFIED",
      message: "Please verify your email before login",
      data: { email: vendor.email },
    });
  }

  // ─── Check approval status ───────────────────────────
  if (vendor.approvalStatus === "pending") {
    return res.status(403).json({
      success: false,
      code: "PENDING_APPROVAL",
      message: "Your application is under review",
      data: { approvalStatus: "pending" },
    });
  }

  if (vendor.approvalStatus === "rejected") {
    return res.status(403).json({
      success: false,
      code: "REJECTED",
      message: "Your application has been rejected",
      data: { rejectionReason: vendor.rejectionReason },
    });
  }

  // ─── Check lock ───────────────────────────────────────
  if (vendor.lockUntil && vendor.lockUntil > Date.now()) {
    throw new ApiError(423, "Account temporarily locked. Try again later.");
  }

  // ─── Password match ──────────────────────────────────
  const matched = await vendor.comparePassword(password);
  if (!matched) {
    vendor.failedLoginAttempts += 1;
    if (vendor.failedLoginAttempts >= 5) {
      vendor.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      vendor.failedLoginAttempts = 0;
    }
    await vendor.save({ validateBeforeSave: false });
    throw new ApiError(401, "Invalid credentials");
  }

  // ─── Reset login attempts ────────────────────────────
  vendor.failedLoginAttempts = 0;
  vendor.lockUntil = null;
  vendor.lastLoginAt = new Date();
  vendor.lastLoginIp = req.ip || req.headers["x-forwarded-for"] || "";
  await vendor.save({ validateBeforeSave: false });

  const token = await createVendorAuthSession(vendor, {
    clientType: req.get("x-client-platform"),
    userAgent: req.get("user-agent"),
  });
  res.cookie("vendorToken", token, cookieOptions);

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: {
      vendor: formatVendor(vendor),
      token,
    },
  });
});

// ─── MOBILE PUSH DEVICE TOKEN ──────────────────────────────
export const registerVendorPushToken = asyncHandler(async (req, res) => {
  const token =
    typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const vendor = await Vendor.findById(req.vendor._id).select("+pushTokens");
  if (!vendor) throw new ApiError(404, "Vendor not found");

  if (!token) {
    await Vendor.updateOne(
      { _id: vendor._id },
      { $pull: { pushTokens: req.body?.removeToken } },
    );
  } else {
    await Vendor.updateOne(
      { _id: vendor._id },
      { $addToSet: { pushTokens: token } },
    );
  }

  res.status(200).json({
    success: true,
    message: token ? "Device token registered" : "Device token removed",
  });
});

export const removeVendorPushToken = asyncHandler(async (req, res) => {
  const token =
    typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (token) {
    await Vendor.updateOne(
      { _id: req.vendor._id },
      { $pull: { pushTokens: token } },
    );
  }
  res.status(200).json({ success: true, message: "Device token removed" });
});

// ─── LOGOUT ──────────────────────────────────────────────────
export const logoutVendor = asyncHandler(async (req, res) => {
  await revokeVendorAuthSession(req.vendor._id, req.vendorSessionId);
  res.clearCookie("vendorToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  });
  res.status(200).json({ success: true, message: "Logged out" });
});

export const revokeOtherVendorSessions = asyncHandler(async (req, res) => {
  const revokedCount = await revokeOtherVendorAuthSessions(
    req.vendor._id,
    req.vendorSessionId,
  );
  res.status(200).json({
    success: true,
    data: { revokedCount },
  });
});

export const revokeAllVendorSessions = asyncHandler(async (req, res) => {
  const revoked = await revokeAllVendorAuthSessions(req.vendor._id);
  if (!revoked) throw new ApiError(404, "Vendor not found");
  res.status(200).json({
    success: true,
    message: "All vendor sessions have been revoked",
  });
});

// ─── GET PROFILE ────────────────────────────────────────────
export const getVendorProfile = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.vendor._id).select(
    "+bankDetails.accountNumber",
  );
  if (!vendor) throw new ApiError(404, "Vendor not found");
  res.status(200).json({
    success: true,
    data: {
      vendor: formatVendor(vendor),
      approvalStatus: vendor.approvalStatus,
    },
  });
});

// ─── UPDATE PROFILE ─────────────────────────────────────────
export const updateVendorProfile = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.vendor._id);
  const { ownerFirstName, ownerLastName, phone } = req.body;
  if (ownerFirstName !== undefined)
    vendor.ownerFirstName = ownerFirstName.trim();
  if (ownerLastName !== undefined) vendor.ownerLastName = ownerLastName.trim();
  if (phone !== undefined) vendor.phone = phone.trim();
  await vendor.save();
  res.status(200).json({
    success: true,
    message: "Profile updated",
    data: { vendor: formatVendor(vendor) },
  });
});

// ─── UPDATE BUSINESS ────────────────────────────────────────
export const updateVendorBusiness = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.vendor._id);
  const allowed = [
    "businessName",
    "businessType",
    "foodType",
    "description",
    "fssaiNumber",
    "gstNumber",
    "panNumber",
    "minimumOrderAmount",
    "averagePreparationTime",
  ];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) vendor[field] = req.body[field];
  });
  await vendor.save();
  res.status(200).json({
    success: true,
    message: "Business details updated",
    data: { vendor: formatVendor(vendor) },
  });
});

// ─── UPDATE ADDRESS ─────────────────────────────────────────
// export const updateVendorAddress = asyncHandler(async (req, res) => {
//   const vendor = await Vendor.findById(req.vendor._id);
//   const { addressLine, landmark, city, state, pincode, latitude, longitude } =
//     req.body;
//   vendor.address.addressLine = addressLine || vendor.address.addressLine || "";
//   vendor.address.landmark = landmark || vendor.address.landmark || "";
//   vendor.address.city = city || vendor.address.city || "";
//   vendor.address.state = state || vendor.address.state || "";
//   vendor.address.pincode = pincode || vendor.address.pincode || "";
//   if (latitude !== undefined && longitude !== undefined) {
//     vendor.address.location = {
//       type: "Point",
//       coordinates: [Number(longitude), Number(latitude)],
//     };
//   }
//   await vendor.save();
//   res.status(200).json({
//     success: true,
//     message: "Address updated",
//     data: { address: vendor.address },
//   });
// });
export const updateVendorAddress = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.vendor._id);
  if (!vendor) throw new ApiError(404, "Vendor not found");

  // Ensure address sub‑document exists
  if (!vendor.address) vendor.address = {};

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

  // Update only provided fields
  if (addressLine !== undefined)
    vendor.address.addressLine = addressLine.trim();
  if (landmark !== undefined) vendor.address.landmark = landmark.trim();
  if (city !== undefined) vendor.address.city = city.trim();
  if (state !== undefined) vendor.address.state = state.trim();
  if (pincode !== undefined) vendor.address.pincode = pincode.trim();
  if (formattedAddress !== undefined) {
    vendor.address.formattedAddress = formattedAddress.trim();
  }
  if (locality !== undefined) vendor.address.locality = locality.trim();
  if (postalCode !== undefined) vendor.address.postalCode = postalCode.trim();
  if (country !== undefined) vendor.address.country = country.trim();

  if (latitude !== undefined && longitude !== undefined) {
    const valid = validateCoordinates(latitude, longitude);
    if (!valid) {
      throw new ApiError(400, "Valid latitude and longitude are required");
    }
    vendor.address.location = {
      type: "Point",
      coordinates: [valid.longitude, valid.latitude],
    };
  }

  await vendor.save();

  res.status(200).json({
    success: true,
    message: "Address updated",
    data: { address: vendor.address },
  });
});
// ─── UPDATE TIMINGS ──────────────────────────────────────────
export const updateVendorTimings = asyncHandler(async (req, res) => {
  const { timings } = req.body;
  if (!Array.isArray(timings))
    throw new ApiError(400, "Timings must be an array");
  const vendor = await Vendor.findById(req.vendor._id);
  vendor.timings = timings;
  await vendor.save();
  res.status(200).json({ success: true, data: { timings } });
});

// ─── TOGGLE ONLINE ──────────────────────────────────────────
export const updateVendorOnlineStatus = asyncHandler(async (req, res) => {
  const { isOnline } = req.body;
  if (typeof isOnline !== "boolean")
    throw new ApiError(400, "isOnline must be boolean");
  const vendor = await Vendor.findById(req.vendor._id);
  const effective = getEffectiveAvailability(vendor);
  if (effective.status === "admin_restricted") {
    throw new ApiError(403, vendor.availabilityRestriction.reason || "Your store is restricted by Admin");
  }
  if (effective.status === "paused") {
    throw new ApiError(409, "Your temporary pause is still active");
  }
  vendor.isOnline = isOnline;
  vendor.acceptingOrders = isOnline;
  vendor.availabilityHistory = [
    ...(vendor.availabilityHistory || []).slice(-99),
    {
      status: isOnline ? "open" : "closed",
      reason: isOnline ? "Vendor opened store" : "Vendor closed store",
      changedByType: "vendor",
      changedBy: vendor._id,
      createdAt: new Date(),
    },
  ];
  await vendor.save();
  res.status(200).json({
    success: true,
    message: isOnline ? "Online" : "Offline",
    data: { isOnline, acceptingOrders: vendor.acceptingOrders },
  });
});

export const getVendorOperationsPreferences = asyncHandler(async (req, res) => {
  const [cod, settlement] = await Promise.all([
    getEffectiveCodStatus(req.vendor),
    getEffectiveSettlementPreference(req.vendor),
  ]);
  res.status(200).json({
    success: true,
    data: {
      cod,
      settlement,
      availability: {
        isOnline: req.vendor.isOnline,
        acceptingOrders: req.vendor.acceptingOrders,
        restriction: req.vendor.availabilityRestriction || null,
        history: req.vendor.availabilityHistory || [],
      },
    },
  });
});

export const updateVendorSettlementPreference = asyncHandler(async (req, res) => {
  const frequency = req.body?.frequency;
  if (!["inherit", "weekly", "per_order"].includes(frequency)) {
    throw new ApiError(400, "frequency must be inherit, weekly or per_order");
  }
  const effective = await getEffectiveSettlementPreference({ ...req.vendor.toObject(), settlementPreference: frequency });
  if (frequency !== "inherit" && !effective.options[frequency === "weekly" ? "weekly" : "perOrder"]) {
    throw new ApiError(409, `The ${frequency} settlement option is disabled by Admin`);
  }
  const before = {
    settlementPreference: req.vendor.settlementPreference,
    effectiveAt: req.vendor.settlementPreferenceEffectiveAt || null,
  };
  if (req.vendor.settlementPreference !== frequency) {
    req.vendor.settlementPreference = frequency;
    req.vendor.settlementPreferenceEffectiveAt = new Date();
  }
  req.vendor.settlementPreferenceStatus = "active";
  await req.vendor.save();
  await createAuditLog({
    actor: { id: req.vendor._id, type: "vendor", name: req.vendor.businessName, email: req.vendor.email },
    action: "update",
    module: "payment",
    target: { id: req.vendor._id, type: "vendor", name: req.vendor.businessName },
    description: `Vendor selected settlement preference: ${frequency}`,
    before,
    after: {
      settlementPreference: frequency,
      effectiveAt: req.vendor.settlementPreferenceEffectiveAt,
    },
    req,
  });
  const settlement = await getEffectiveSettlementPreference(req.vendor);
  res.status(200).json({ success: true, data: { settlement } });
});

// ─── UPDATE PROFILE IMAGE ───────────────────────────────────
export const updateVendorProfileImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "Please select an image");
  const vendor = await Vendor.findById(req.vendor._id);
  if (vendor.profileImage) {
    const oldPath = path.resolve(vendor.profileImage.replace(/^\/+/, ""));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }
  vendor.profileImage = `/uploads/vendors/profiles/${req.file.filename}`;
  await vendor.save();
  res.status(200).json({
    success: true,
    message: "Image updated",
    data: { profileImage: vendor.profileImage },
  });
});

const galleryCategories = new Set([
  "cover",
  "exterior",
  "interior",
  "dining",
  "food",
  "additional",
]);
const galleryDirectory = path.resolve("uploads/vendors/gallery");

const isValidGalleryImage = (file) => {
  const descriptor = {
    "image/jpeg": (buffer) => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
    "image/png": (buffer) =>
      buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/webp": (buffer) =>
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP",
  }[file.mimetype];
  if (!descriptor || file.size > 8 * 1024 * 1024) return false;

  const fd = fs.openSync(file.path, "r");
  try {
    const header = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, header, 0, header.length, 0);
    return descriptor(header.subarray(0, bytesRead));
  } finally {
    fs.closeSync(fd);
  }
};

const galleryFilePath = (url) => {
  const prefix = "/uploads/vendors/gallery/";
  if (typeof url !== "string" || !url.startsWith(prefix)) return null;
  const filename = url.slice(prefix.length);
  if (!filename || path.basename(filename) !== filename) return null;
  return path.join(galleryDirectory, filename);
};

const removeUploadedGalleryFiles = async (files) => {
  await Promise.all(
    files.map((file) =>
      fs.promises.unlink(file.path).catch((error) => {
        if (error.code !== "ENOENT") {
          console.error("Failed to remove an uncommitted gallery image:", error);
        }
      }),
    ),
  );
};

export const updateVendorGallery = asyncHandler(async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  let saved = false;
  let vendor;

  try {
    vendor = await Vendor.findById(req.vendor._id);
    if (!vendor) throw new ApiError(404, "Vendor not found");
    if (typeof req.body.gallery !== "string") {
      throw new ApiError(400, "Gallery details are required");
    }

    let entries;
    try {
      entries = JSON.parse(req.body.gallery);
    } catch {
      throw new ApiError(400, "Gallery details are invalid");
    }

    if (!Array.isArray(entries) || entries.length < 1 || entries.length > 20) {
      throw new ApiError(400, "Add between 1 and 20 restaurant images");
    }
    if (files.some((file) => !isValidGalleryImage(file))) {
      throw new ApiError(400, "One or more uploaded images are invalid");
    }

    const currentImages = vendor.gallery || [];
    const existingById = new Map(
      currentImages.map((image) => [String(image._id), image]),
    );
    const existingHashes = new Set(
      currentImages
        .map((image) => String(image.contentHash || "").trim())
        .filter(Boolean),
    );
    for (const image of currentImages) {
      if (image.contentHash) continue;
      const filePath = galleryFilePath(image.url);
      if (!filePath) continue;
      try {
        existingHashes.add(
          crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex"),
        );
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    const uploadHashes = new Set();
    for (const file of files) {
      const contentHash = crypto
        .createHash("sha256")
        .update(fs.readFileSync(file.path))
        .digest("hex");
      if (existingHashes.has(contentHash) || uploadHashes.has(contentHash)) {
        throw new ApiError(409, "Duplicate gallery image is not allowed");
      }
      uploadHashes.add(contentHash);
    }
    const usedFileIndexes = new Set();
    const usedImageIds = new Set();
    let coverCount = 0;

    const gallery = entries.map((entry, sortOrder) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new ApiError(400, "Gallery image details are invalid");
      }
      if (!galleryCategories.has(entry.category)) {
        throw new ApiError(400, "Gallery image category is invalid");
      }
      if (typeof entry.isCover !== "boolean") {
        throw new ApiError(400, "Select one primary cover image");
      }
      if (entry.isCover) coverCount += 1;
      const altText =
        typeof entry.altText === "string" ? entry.altText.trim() : "";
      if (altText.length > 120) {
        throw new ApiError(400, "Image description must be 120 characters or fewer");
      }

      if (Number.isInteger(entry.uploadIndex)) {
        const { uploadIndex } = entry;
        const file = files[uploadIndex];
        if (!file || usedFileIndexes.has(uploadIndex)) {
          throw new ApiError(400, "Uploaded gallery image references are invalid");
        }
        usedFileIndexes.add(uploadIndex);
        const contentHash = crypto
          .createHash("sha256")
          .update(fs.readFileSync(file.path))
          .digest("hex");
        return {
          url: `/uploads/vendors/gallery/${file.filename}`,
          category: entry.category,
          altText,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          contentHash,
          sortOrder,
          isCover: entry.isCover,
          moderationStatus: "pending",
          moderationReason: "",
          reviewedAt: null,
          reviewedBy: null,
          uploadedAt: new Date(),
        };
      }

      if (typeof entry._id === "string") {
        const id = entry._id;
        const image = existingById.get(id);
        if (!image || usedImageIds.has(id)) {
          throw new ApiError(400, "Gallery image references are invalid");
        }
        usedImageIds.add(id);
        return {
          _id: image._id,
          url: image.url,
          category: entry.category,
          altText,
          mimeType: image.mimeType,
          sizeBytes: image.sizeBytes,
          contentHash: image.contentHash || "",
          sortOrder,
          isCover: entry.isCover,
          moderationStatus: image.moderationStatus || "approved",
          moderationReason: image.moderationReason || "",
          reviewedAt: image.reviewedAt || null,
          reviewedBy: image.reviewedBy || null,
          uploadedAt: image.uploadedAt,
        };
      }

      if (
        entry.legacy === true &&
        vendor.coverImage &&
        entry.url === vendor.coverImage
      ) {
        return {
          url: vendor.coverImage,
          category: entry.category,
          altText,
          sortOrder,
          isCover: entry.isCover,
          moderationStatus: "approved",
        };
      }

      throw new ApiError(400, "Gallery image references are invalid");
    });

    if (usedFileIndexes.size !== files.length) {
      throw new ApiError(400, "Every uploaded image must be included in the gallery");
    }
    if (coverCount !== 1) {
      throw new ApiError(400, "Select exactly one primary cover image");
    }

    const previousGalleryUrls = currentImages.map((image) => image.url);
    const coverImage = gallery.find((image) => image.isCover);
    const approvedImages = getCustomerVisibleGallery(gallery);
    vendor.gallery = gallery;
    vendor.coverImage =
      coverImage.moderationStatus === "approved"
        ? coverImage.url
        : approvedImages.find((image) => image.isCover)?.url ||
          approvedImages[0]?.url ||
          (gallery.length ? "" : vendor.coverImage || "");
    await vendor.save();
    saved = true;

    const retainedUrls = new Set(gallery.map((image) => image.url));
    const removedPaths = [...new Set(previousGalleryUrls)]
      .filter((url) => !retainedUrls.has(url))
      .map(galleryFilePath)
      .filter(Boolean);
    await Promise.all(
      removedPaths.map((filePath) =>
        fs.promises.unlink(filePath).catch((error) => {
          if (error.code !== "ENOENT") {
            console.error("Failed to remove a replaced gallery image:", error);
          }
        }),
      ),
    );

    res.status(200).json({
      success: true,
      message: "Restaurant gallery updated",
      data: { vendor: formatVendor(vendor) },
    });
  } catch (error) {
    if (!saved) await removeUploadedGalleryFiles(files);
    throw error;
  }
});

// ─── DELETE PROFILE IMAGE ───────────────────────────────────
export const deleteVendorProfileImage = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.vendor._id);
  if (vendor.profileImage) {
    const oldPath = path.resolve(vendor.profileImage.replace(/^\/+/, ""));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    vendor.profileImage = "";
    await vendor.save();
  }
  res.status(200).json({ success: true, message: "Image removed" });
});

// ─── UPDATE BANK DETAILS ────────────────────────────────────
export const updateVendorBank = asyncHandler(async (req, res) => {
  const { accountHolderName, accountNumber, ifscCode, bankName, branchName, upiId } =
    req.body;
  if (
    typeof accountHolderName !== "string" ||
    typeof accountNumber !== "string" ||
    typeof ifscCode !== "string" ||
    !accountHolderName.trim() ||
    !/^\d{6,18}$/.test(accountNumber.trim()) ||
    !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(ifscCode.trim())
  )
    throw new ApiError(400, "Required bank details missing");
  if (!isBankAccountEncryptionConfigured()) {
    throw new ApiError(
      503,
      "Bank account updates are unavailable until encryption is configured",
    );
  }
  const vendor = await Vendor.findById(req.vendor._id);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  vendor.bankDetails = {
    accountHolderName: accountHolderName.trim(),
    accountNumber: accountNumber.trim(),
    ifscCode: ifscCode.trim().toUpperCase(),
    bankName: typeof bankName === "string" ? bankName.trim() : "",
    branchName: typeof branchName === "string" ? branchName.trim() : "",
    upiId: typeof upiId === "string" ? upiId.trim() : "",
    isVerified: false,
    verificationStatus: "pending",
    submittedAt: new Date(),
    verificationRemarks: "",
    verifiedAt: null,
    verifiedBy: null,
    verificationHistory: [
      ...(vendor.bankDetails?.verificationHistory || []),
      {
        status: "pending",
        remarks: "Bank details submitted for verification",
        createdAt: new Date(),
      },
    ],
  };
  vendor.razorpayLinkedAccountId = "";
  vendor.razorpayLinkedAccountVerified = false;
  vendor.razorpayRouteStatus = "not_submitted";
  vendor.razorpayRouteStatusReason =
    "Bank details changed; associate and verify the updated settlement account.";
  vendor.razorpayRouteCheckedAt = null;
  vendor.razorpayRouteVerifiedAt = null;
  vendor.razorpayRouteCreatedAt = null;
  await vendor.save();
  res.status(200).json({
    success: true,
    message: "Bank details submitted for verification",
  });
});

// ─── CHANGE PASSWORD ────────────────────────────────────────
export const changeVendorPassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  if (!currentPassword || !newPassword || !confirmPassword)
    throw new ApiError(400, "All fields required");
  if (newPassword !== confirmPassword)
    throw new ApiError(400, "Passwords do not match");
  if (newPassword.length < 8) throw new ApiError(400, "Minimum 8 characters");
  const vendor = await Vendor.findById(req.vendor._id).select(
    "+password +authVersion",
  );
  const correct = await vendor.comparePassword(currentPassword);
  if (!correct) throw new ApiError(401, "Current password incorrect");
  const same = await vendor.comparePassword(newPassword);
  if (same) throw new ApiError(400, "New password must be different");
  vendor.password = newPassword;
  vendor.authVersion = Number(vendor.authVersion || 0) + 1;
  await vendor.save();
  await revokeOtherVendorAuthSessions(vendor._id);
  const token = await createVendorAuthSession(vendor, {
    clientType: req.get("x-client-platform"),
    userAgent: req.get("user-agent"),
  });
  res.cookie("vendorToken", token, cookieOptions);
  res.status(200).json({
    success: true,
    message: "Password changed",
    data: { token },
  });
});

// ─── FORGOT PASSWORD – SEND OTP ────────────────────────────
export const forgotVendorPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) throw new ApiError(400, "Email required");
  const vendor = await Vendor.findOne({
    email: email.trim().toLowerCase(),
  }).select("+passwordResetOtp +passwordResetOtpExpires");
  if (!vendor) {
    return res
      .status(200)
      .json({ success: true, message: "If vendor exists, reset OTP sent." });
  }
  const otp = vendor.createPasswordResetOtp();
  await vendor.save({ validateBeforeSave: false });
  await sendEmailOtp({
    email: vendor.email,
    otp,
    purpose: "vendor_password_reset",
  });
  const response = {
    success: true,
    message: "If vendor exists, reset OTP sent.",
  };
  if (process.env.NODE_ENV !== "production") response.debugOtp = otp;
  res.status(200).json(response);
});

// ─── VERIFY RESET OTP ──────────────────────────────────────
export const verifyVendorResetOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  const vendor = await Vendor.findOne({
    email: email?.trim().toLowerCase(),
  }).select(
    "+passwordResetOtp +passwordResetOtpExpires +passwordResetVerified",
  );
  if (!vendor || !vendor.verifyPasswordResetOtp(otp))
    throw new ApiError(400, "Invalid or expired OTP");
  vendor.passwordResetVerified = true;
  await vendor.save({ validateBeforeSave: false });
  res.status(200).json({ success: true, message: "OTP verified" });
});

// ─── RESET PASSWORD ─────────────────────────────────────────
export const resetVendorPassword = asyncHandler(async (req, res) => {
  const { email, password, confirmPassword } = req.body;
  if (!email || !password || !confirmPassword)
    throw new ApiError(400, "Missing fields");
  if (password !== confirmPassword)
    throw new ApiError(400, "Passwords do not match");
  const vendor = await Vendor.findOne({
    email: email.trim().toLowerCase(),
  }).select(
    "+passwordResetOtp +passwordResetOtpExpires +passwordResetVerified",
  );
  if (!vendor || !vendor.passwordResetVerified)
    throw new ApiError(403, "Verify reset OTP first");
  vendor.password = password;
  vendor.passwordResetOtp = undefined;
  vendor.passwordResetOtpExpires = undefined;
  vendor.passwordResetVerified = false;
  vendor.failedLoginAttempts = 0;
  vendor.lockUntil = null;
  await vendor.save();
  res
    .status(200)
    .json({ success: true, message: "Password reset successfully" });
});

// ─── RESEND EMAIL OTP ──────────────────────────────────────
export const resendVendorEmailOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email?.trim()) throw new ApiError(400, "Email required");
  const vendor = await Vendor.findOne({
    email: email.trim().toLowerCase(),
  }).select("+emailOtp +emailOtpExpires +otpAttempts +lastOtpSentAt");
  if (!vendor) throw new ApiError(404, "Vendor not found");
  if (vendor.isEmailVerified) throw new ApiError(400, "Email already verified");
  if (
    vendor.lastOtpSentAt &&
    Date.now() - new Date(vendor.lastOtpSentAt).getTime() < 60 * 1000
  ) {
    const remaining = Math.ceil(
      (60 * 1000 - (Date.now() - new Date(vendor.lastOtpSentAt).getTime())) /
        1000,
    );
    throw new ApiError(429, `Wait ${remaining} seconds`);
  }
  const otp = vendor.createEmailOtp();
  await vendor.save({ validateBeforeSave: false });
  await sendEmailOtp({
    email: vendor.email,
    otp,
    purpose: "vendor_email_verification",
  });
  const response = { success: true, message: "OTP sent" };
  if (process.env.NODE_ENV !== "production") response.debugOtp = otp;
  res.status(200).json(response);
});

// ─── REVERSE GEOCODE ──────────────────────────────────────
export const reverseGeocodeVendor = asyncHandler(async (req, res) => {
  const { lat, lng } = req.body;
  const valid = validateCoordinates(lat, lng);
  if (!valid) throw new ApiError(400, "Valid latitude and longitude required");
  const vendor = await Vendor.findById(req.vendor._id);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const addressData = await fetchAddressFromCoords(valid.latitude, valid.longitude);
  if (addressData) {
    if (!vendor.address.addressLine && addressData.addressLine) {
      vendor.address.addressLine = addressData.addressLine;
    }
    if (!vendor.address.landmark && addressData.landmark) {
      vendor.address.landmark = addressData.landmark;
    }
    if (!vendor.address.formattedAddress && addressData.display) {
      vendor.address.formattedAddress = addressData.display;
    }
    if (!vendor.address.locality && addressData.area) {
      vendor.address.locality = addressData.area;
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
  }
  vendor.address.location = {
    type: "Point",
    coordinates: [valid.longitude, valid.latitude],
  };
  await vendor.save();
  res.status(200).json({
    success: true,
    message: "Address auto-fetched",
    data: { address: vendor.address },
  });
});
export const getNearbyVendors = asyncHandler(async (req, res) => {
  const {
    lat,
    lng,
    radius = 5,
    businessType,
    sortBy = "distance",
    onlyTop = false, // new: if true, return only top vendors
    maxTime,
    minRating,
    isVeg,
    onlineOnly = false,
    pinCode,
    locality,
    page = 1,
    limit = 10,
  } = req.query;

  if (!lat || !lng) throw new ApiError(400, "Latitude and longitude required");
  const latitude = parseFloat(lat);
  const longitude = parseFloat(lng);
  const validCoordinates = validateCoordinates(latitude, longitude);
  if (!validCoordinates)
    throw new ApiError(400, "Invalid coordinates");

  const radiusKm = Number(radius);
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
    throw new ApiError(400, "Invalid search radius");
  }
  const parsedPage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const parsedLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 10, 1),
    50,
  );
  const skip = (parsedPage - 1) * parsedLimit;
  const parsedRadius = radiusKm * 1000;

  const match = {
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
    "address.location": { $exists: true, $ne: null },
  };
  if (businessType) match.businessType = businessType;
  if (onlyTop === "true" || onlyTop === true) match.isTop = true; // filter only top
  if (maxTime !== undefined && Number.isFinite(Number(maxTime))) {
    match.averagePreparationTime = { $lte: Number(maxTime) };
  }
  if (minRating !== undefined && Number.isFinite(Number(minRating))) {
    match.rating = { $gte: Number(minRating) };
  }
  if (isVeg === "true" || isVeg === true) match.isVeg = true;
  if (isVeg === "false" || isVeg === false) match.isVeg = false;
  if (onlineOnly === "true" || onlineOnly === true) match.isOnline = true;

  const pipeline = [
    {
      $geoNear: {
        near: { type: "Point", coordinates: [longitude, latitude] },
        distanceField: "distance",
        distanceMultiplier: 0.001,
        maxDistance: parsedRadius,
        spherical: true,
        query: match,
      },
    },
    {
      $project: {
        ownerFirstName: 1,
        ownerLastName: 1,
        businessName: 1,
        businessType: 1,
        foodType: 1,
        description: 1,
        profileImage: 1,
        coverImage: 1,
        address: 1,
        timings: 1,
        isOnline: 1,
        acceptingOrders: 1,
        rating: 1,
        totalRatings: 1,
        totalOrders: 1,
        completedOrders: 1,
        minimumOrderAmount: 1,
        averagePreparationTime: 1,
        distance: 1,
        isTop: 1,
      },
    },
  ];

  // Sorting: top first, then user choice
  if (sortBy === "rating") {
    pipeline.push({ $sort: { isTop: -1, rating: -1, distance: 1 } });
  } else {
    pipeline.push({ $sort: { isTop: -1, distance: 1 } });
  }

  const candidates = await Vendor.aggregate(pipeline);
  let serviceAreas = [];
  if (candidates.length > 0) {
    serviceAreas = await ServiceArea.find({
      isActive: true,
      $or: [
        { vendorId: { $in: candidates.map((vendor) => vendor._id) } },
        { vendorId: null },
      ],
    }).lean();
  }
  const serviceabilityResults = await Promise.all(
    candidates.map(async (vendor) =>
      isVendorServiceable({
        vendorId: vendor._id,
        vendorLocation: vendor.address?.location,
        deliveryLocation: {
          type: "Point",
          coordinates: [validCoordinates.longitude, validCoordinates.latitude],
        },
        pinCode,
        locality,
        serviceAreas,
      }),
    ),
  );
  const serviceableVendors = candidates.filter(
    (_vendor, index) => serviceabilityResults[index].serviceable,
  );
  const total = serviceableVendors.length;
  const vendors = serviceableVendors.slice(skip, skip + parsedLimit);

  res.status(200).json({
    success: true,
    data: {
      vendors,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total,
        pages: Math.ceil(total / parsedLimit),
      },
    },
  });
});

// ─── GET NEARBY VENDORS (public) ──────────────────────────
// export const getNearbyVendors = asyncHandler(async (req, res) => {
//   const {
//     lat,
//     lng,
//     radius = 5,
//     businessType,
//     sortBy = "distance",
//     page = 1,
//     limit = 20,
//   } = req.query;
//   if (!lat || !lng) throw new ApiError(400, "Latitude and longitude required");
//   const latitude = parseFloat(lat),
//     longitude = parseFloat(lng);
//   if (isNaN(latitude) || isNaN(longitude))
//     throw new ApiError(400, "Invalid coordinates");
//   const parsedRadius = parseFloat(radius) * 1000;
//   const skip = (parseInt(page) - 1) * parseInt(limit);
//   const parsedLimit = parseInt(limit);
//   const match = {
//     approvalStatus: "approved",
//     isActive: true,
//     isBlocked: false,
//     "address.location": { $exists: true, $ne: null },
//   };
//   if (businessType) match.businessType = businessType;
//   console.log(JSON.stringify(result[0].data, null, 2));
//   const pipeline = [
//     {
//       $geoNear: {
//         near: {
//           type: "Point",
//           coordinates: [longitude, latitude],
//         },
//         distanceField: "distance",
//         distanceMultiplier: 0.001, // Meter → Kilometer
//         maxDistance: parsedRadius,
//         spherical: true,
//         query: match,
//       },
//     },
//     {
//       $project: {
//         ownerFirstName: 1,
//         ownerLastName: 1,
//         businessName: 1,
//         businessType: 1,
//         foodType: 1,
//         description: 1,
//         profileImage: 1,
//         coverImage: 1,
//         address: 1,
//         timings: 1,
//         isOnline: 1,
//         acceptingOrders: 1,
//         rating: 1,
//         totalRatings: 1,
//         totalOrders: 1,
//         completedOrders: 1,
//         minimumOrderAmount: 1,
//         averagePreparationTime: 1,
//         distance: 1,
//       },
//     },
//   ];
//   if (sortBy === "rating")
//     pipeline.push({ $sort: { rating: -1, distance: 1 } });
//   pipeline.push({
//     $facet: {
//       metadata: [{ $count: "total" }],
//       data: [{ $skip: skip }, { $limit: parsedLimit }],
//     },
//   });
//   const result = await Vendor.aggregate(pipeline);
//   const vendors = result[0]?.data || [];
//   const total = result[0]?.metadata[0]?.total || 0;
//   res.status(200).json({
//     success: true,
//     data: {
//       vendors,
//       pagination: {
//         page: parseInt(page),
//         limit: parsedLimit,
//         total,
//         pages: Math.ceil(total / parsedLimit),
//       },
//     },
//   });
// });
// export const getNearbyVendors = asyncHandler(async (req, res) => {
//   const {
//     lat,
//     lng,
//     radius = 5,
//     businessType,
//     sortBy = "distance",
//     page = 1,
//     limit = 10,
//   } = req.query;

//   if (!lat || !lng) throw new ApiError(400, "Latitude and longitude required");
//   const latitude = parseFloat(lat),
//     longitude = parseFloat(lng);
//   if (isNaN(latitude) || isNaN(longitude))
//     throw new ApiError(400, "Invalid coordinates");

//   const parsedRadius = parseFloat(radius) * 1000; // km → meters
//   const skip = (parseInt(page) - 1) * parseInt(limit);
//   const parsedLimit = parseInt(limit);

//   const match = {
//     approvalStatus: "approved",
//     isActive: true,
//     isBlocked: false,
//     "address.location": { $exists: true, $ne: null },
//   };
//   if (businessType) match.businessType = businessType;

//   const pipeline = [
//     {
//       $geoNear: {
//         near: {
//           type: "Point",
//           coordinates: [longitude, latitude],
//         },
//         distanceField: "distance",
//         distanceMultiplier: 0.001, // meters → km
//         maxDistance: parsedRadius,
//         spherical: true,
//         query: match,
//       },
//     },
//     {
//       $project: {
//         ownerFirstName: 1,
//         ownerLastName: 1,
//         businessName: 1,
//         businessType: 1,
//         foodType: 1,
//         description: 1,
//         profileImage: 1,
//         coverImage: 1,
//         address: 1,
//         timings: 1,
//         isOnline: 1,
//         acceptingOrders: 1,
//         rating: 1,
//         totalRatings: 1,
//         totalOrders: 1,
//         completedOrders: 1,
//         minimumOrderAmount: 1,
//         averagePreparationTime: 1,
//         distance: 1,
//       },
//     },
//   ];

//   // Sorting: default is distance (ascending) from $geoNear, but we can override
//   if (sortBy === "rating") {
//     pipeline.push({ $sort: { rating: -1, distance: 1 } });
//   }
//   // If sortBy is "distance" (or any other), we keep the default geoNear sorting.

//   pipeline.push({
//     $facet: {
//       metadata: [{ $count: "total" }],
//       data: [{ $skip: skip }, { $limit: parsedLimit }],
//     },
//   });

//   const result = await Vendor.aggregate(pipeline);

//   // ✅ Log safely after result is available (optional)
//   if (result && result[0]?.data) {
//     console.log(JSON.stringify(result[0].data, null, 2));
//   }

//   const vendors = result[0]?.data || [];
//   const total = result[0]?.metadata[0]?.total || 0;

//   res.status(200).json({
//     success: true,
//     data: {
//       vendors,
//       pagination: {
//         page: parseInt(page),
//         limit: parsedLimit,
//         total,
//         pages: Math.ceil(total / parsedLimit),
//       },
//     },
//   });
// });

// ─── GET VENDOR BY ID (public) ────────────────────────────
export const getVendorById = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const vendor = await Vendor.findById(vendorId).select(
    "-password -bankDetails -resetPasswordOtp -resetPasswordOtpExpires -emailOtp -emailOtpExpires",
  );
  if (!vendor) throw new ApiError(404, "Vendor not found");

  let categoryQuery = Category.find({ vendorId, isActive: true });
  if (typeof categoryQuery.populate === "function") {
    categoryQuery = categoryQuery
      .populate("globalCategoryId", "name status isActive image icon")
      .populate("globalCategory", "name status isActive image icon");
  }
  const categories = await categoryQuery.sort("sortOrder");

  // Filter out any categories whose underlying global category is Inactive on platform level
  const activeCategories = categories.filter((category) => {
    const gc = category.globalCategoryId || category.globalCategory;
    if (gc && (gc.status === "Inactive" || gc.isActive === false)) {
      return false;
    }
    return true;
  });

  let categoriesWithItems;
  if (req.query.includeMenuItems === "false") {
    const categoryIds = activeCategories.map((category) => category._id);
    const counts = categoryIds.length
      ? await MenuItem.aggregate([
          {
            $match: {
              categoryId: { $in: categoryIds },
              isAvailable: true,
            },
          },
          { $group: { _id: "$categoryId", count: { $sum: 1 } } },
        ])
      : [];
    const itemCounts = new Map(
      counts.map((entry) => [entry._id.toString(), entry.count]),
    );
    categoriesWithItems = activeCategories
      .map((category) => ({
        ...category.toObject(),
        items: [],
        itemCount: itemCounts.get(category._id.toString()) || 0,
      }))
      .filter((cat) => cat.itemCount > 0);
  } else {
    const results = await Promise.all(
      activeCategories.map(async (category) => {
        const items = await MenuItem.find({
          categoryId: category._id,
          isAvailable: true,
        }).sort("sortOrder");
        return {
          ...category.toObject(),
          items,
          itemCount: items.length,
        };
      }),
    );
    categoriesWithItems = results.filter((cat) => cat.items.length > 0);
  }

  const vendorData = vendor.toObject();
  delete vendorData.bankDetails;
  const storedGallery = vendorData.gallery;
  vendorData.gallery = getCustomerVisibleGallery(storedGallery);
  vendorData.coverImage = getCustomerCoverImage(
    storedGallery,
    vendor.coverImage,
  );
  const tableBooking = vendor.tableBooking;
  const startsAt = tableBooking?.startsAt
    ? new Date(tableBooking.startsAt).getTime()
    : Number.NaN;
  const expiresAt = tableBooking?.expiresAt
    ? new Date(tableBooking.expiresAt).getTime()
    : Number.NaN;
  vendorData.tableBooking = {
    enabled: Boolean(
      tableBooking?.enabled &&
        Number.isFinite(startsAt) &&
        Number.isFinite(expiresAt) &&
        startsAt <= Date.now() &&
        expiresAt > Date.now() &&
        tableBooking.days?.length &&
        tableBooking.slots?.length,
    ),
  };
  vendorData.tableBookingEnabled = vendorData.tableBooking.enabled;
  delete vendorData.tableBooking;
  const eventBooking = vendor.eventBooking;
  const eventStartsAt = eventBooking?.startsAt
    ? new Date(eventBooking.startsAt).getTime()
    : Number.NaN;
  const eventExpiresAt = eventBooking?.expiresAt
    ? new Date(eventBooking.expiresAt).getTime()
    : Number.NaN;
  vendorData.eventBookingEnabled = Boolean(
    eventBooking?.enabled &&
      Number.isFinite(eventStartsAt) &&
      Number.isFinite(eventExpiresAt) &&
      eventStartsAt <= Date.now() &&
      eventExpiresAt > Date.now(),
  );
  delete vendorData.eventBooking;
  vendorData.categories = categoriesWithItems;
  res.status(200).json({ success: true, data: { vendor: vendorData } });
});

/* ============================================================
   VENDOR CATEGORY MANAGEMENT (WITH GLOBAL CATEGORY LINK)
============================================================ */

export const getVendorCategories = asyncHandler(async (req, res) => {
  const vendorId = assertVendorPathOwnership(req.vendor?._id, req.params.vendorId);
  const categories = await Category.find({ vendorId, isActive: true })
    .populate("globalCategoryId")
    .populate("globalCategory")
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  const categoryIds = categories.map((c) => c._id);
  const counts = categoryIds.length
    ? await MenuItem.aggregate([
      { $match: { vendorId, categoryId: { $in: categoryIds } } },
        { $group: { _id: "$categoryId", count: { $sum: 1 } } },
      ])
    : [];
  const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

  const enriched = categories.map((cat) => ({
    ...cat,
    itemCount: countMap.get(cat._id.toString()) || 0,
    globalCategory: cat.globalCategoryId || cat.globalCategory,
  }));

  res.json({
    success: true,
    data: { categories: enriched },
    categories: enriched,
  });
});

export const addVendorCategory = asyncHandler(async (req, res) => {
  const vendorId = assertVendorPathOwnership(req.vendor?._id, req.params.vendorId);
  const { name, description, sortOrder, globalCategory } = req.body;

  if (!name?.trim()) throw new ApiError(400, "Category name is required");
  if (!globalCategory)
    throw new ApiError(400, "Please select a global category");

  const globalCat = await FoodCategory.findById(globalCategory);
  if (!globalCat) throw new ApiError(404, "Selected global category not found");

  const categoryData = {
    vendorId,
    name: name.trim(),
    description: description || "",
    sortOrder: Number(sortOrder) || 0,
    isActive: true,
    globalCategory,
  };
  if (req.file) {
    categoryData.icon = `/uploads/categories/${req.file.filename}`;
  }
  const category = new Category(categoryData);
  await category.save();
  res.status(201).json({ success: true, data: category });
});

export const updateVendorCategory = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;
  const vendorId = assertVendorPathOwnership(req.vendor?._id, req.params.vendorId);
  const { name, description, sortOrder, isActive, globalCategory } = req.body;

  const category = await Category.findOne({ _id: categoryId, vendorId });
  if (!category) throw new ApiError(404, "Category not found");

  if (name !== undefined) category.name = name.trim();
  if (description !== undefined) category.description = description;
  if (sortOrder !== undefined) category.sortOrder = Number(sortOrder);
  if (isActive !== undefined) category.isActive = isActive;
  if (globalCategory !== undefined) {
    if (globalCategory && !(await FoodCategory.findById(globalCategory))) {
      throw new ApiError(404, "Global category not found");
    }
    category.globalCategory = globalCategory || null;
  }
  if (req.file) {
    category.icon = `/uploads/categories/${req.file.filename}`;
  }
  await category.save();
  res.json({ success: true, data: category });
});

export const deleteVendorCategory = asyncHandler(async (req, res) => {
  const { categoryId } = req.params;
  const vendorId = assertVendorPathOwnership(req.vendor?._id, req.params.vendorId);
  const category = await Category.findOneAndDelete({
    _id: categoryId,
    vendorId,
  });
  if (!category) throw new ApiError(404, "Category not found");
  res.json({ success: true, message: "Category deleted" });
});

export const getGlobalCategories = asyncHandler(async (req, res) => {
  const categories = await FoodCategory.find({ isActive: true })
    .sort({ displayOrder: 1, name: 1 })
    .select("name icon image");
  res.json({ success: true, data: categories });
});

/* ============================================================
   VENDOR MENU ITEM MANAGEMENT
============================================================ */

const parseOptionalDietaryValue = (value) => {
  if (value === undefined || value === null || value === "") return null;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  throw new ApiError(400, "Dietary classification must be true or false");
};

const parseJsonField = (value, label) => {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    throw new ApiError(400, `${label} must be valid JSON`);
  }
};

const normalizeMenuAddOns = (value, fallback = []) => {
  const addOns = value === undefined ? fallback : parseJsonField(value, "Add-ons");
  if (!Array.isArray(addOns) || addOns.length > 30) {
    throw new ApiError(400, "A menu item may have up to 30 add-ons");
  }
  const names = new Set();
  return addOns.map((addOn) => {
    const name = String(addOn?.name || "").trim();
    const price = Number(addOn?.price);
    const maxQuantity = Number(addOn?.maxQuantity ?? 1);
    const normalizedName = name.toLocaleLowerCase("en");
    if (
      !name ||
      name.length > 60 ||
      names.has(normalizedName) ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isSafeInteger(Math.round(price * 100)) ||
      Math.abs(price * 100 - Math.round(price * 100)) > 1e-8 ||
      !Number.isInteger(maxQuantity) ||
      maxQuantity < 1 ||
      maxQuantity > 20
    ) {
      throw new ApiError(400, "Each add-on needs a unique name, paise-precision price and valid quantity");
    }
    names.add(normalizedName);
    const required =
      addOn?.required === true || addOn?.required === "true";
    const isAvailable =
      addOn?.isAvailable === undefined
        ? true
        : addOn.isAvailable === true || addOn.isAvailable === "true";
    if (
      (addOn?.required !== undefined &&
        ![true, false, "true", "false"].includes(addOn.required)) ||
      (addOn?.isAvailable !== undefined &&
        ![true, false, "true", "false"].includes(addOn.isAvailable))
    ) {
      throw new ApiError(400, "Add-on required and availability settings must be boolean");
    }
    return {
      ...(addOn?._id && mongoose.isValidObjectId(addOn._id)
        ? { _id: addOn._id }
        : {}),
      name,
      price: Math.round(price * 100) / 100,
      maxQuantity,
      required,
      isAvailable,
    };
  });
};

const normalizeBirthdayPackage = (value, fallback = {}) => {
  const config =
    value === undefined
      ? fallback
      : parseJsonField(value, "Birthday package settings");
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new ApiError(400, "Birthday package settings must be an object");
  }
  const enabled =
    config.enabled === true || config.enabled === "true";
  const allowCustomMessage =
    config.allowCustomMessage === true || config.allowCustomMessage === "true";
  const maxCustomMessageLength = Number(config.maxCustomMessageLength ?? 120);
  if (
    (config.enabled !== undefined &&
      ![true, false, "true", "false"].includes(config.enabled)) ||
    (config.allowCustomMessage !== undefined &&
      ![true, false, "true", "false"].includes(config.allowCustomMessage)) ||
    !Number.isInteger(maxCustomMessageLength) ||
    maxCustomMessageLength < 1 ||
    maxCustomMessageLength > 300 ||
    (allowCustomMessage && !enabled)
  ) {
    throw new ApiError(400, "Birthday package message settings are invalid");
  }
  return { enabled, allowCustomMessage, maxCustomMessageLength };
};

export const getVendorMenuItems = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const filter = {
    $or: [{ vendor: vendorId }, { vendorId: vendorId }],
  };
  if (req.query.categoryId) filter.categoryId = req.query.categoryId;
  if (req.query.isVeg === "true") filter.isVeg = true;
  const search = String(req.query.search || "")
    .trim()
    .slice(0, 80);
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$and = [
      {
        $or: [
          { name: { $regex: escapedSearch, $options: "i" } },
          { description: { $regex: escapedSearch, $options: "i" } },
        ],
      },
    ];
  }

  const query = MenuItem.find(filter)
    .populate("categoryId", "name description icon isActive")
    .populate("category", "name description icon isActive")
    .populate("foodCategory", "name icon image type status isActive")
    .sort({ createdAt: -1 });
  if (req.query.page !== undefined || req.query.limit !== undefined) {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 24, 1),
      50,
    );
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      query.skip(skip).limit(limit),
      MenuItem.countDocuments(filter),
    ]);
    return res.json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  }

  const items = await query;
  res.json({ success: true, data: { items } });
});

export const addVendorMenuItem = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const {
    name,
    description,
    price,
    categoryId,
    preparationTime,
    isAvailable,
    foodCategory,
    isVeg,
    addOns,
    birthdayPackage,
  } = req.body;

  if (!name?.trim()) {
    throw new ApiError(400, "Item name is required");
  }
  if (!price || isNaN(parseFloat(price)) || parseFloat(price) < 0) {
    throw new ApiError(400, "Valid price is required");
  }
  if (!categoryId && !foodCategory) {
    throw new ApiError(400, "Please select a category");
  }

  // Ownership & Active validation
  let vendorCat = null;
  if (categoryId) {
    vendorCat = await Category.findOne({
      _id: categoryId,
      vendorId,
    });
    if (!vendorCat) {
      vendorCat = await Category.findOne({
        vendorId,
        $or: [
          { globalCategoryId: categoryId },
          { globalCategory: categoryId },
        ],
      });
    }
  }

  // If vendor dragged a global category into Add Menu and passed foodCategory:
  if (!vendorCat && foodCategory) {
    const globalCat = await FoodCategory.findById(foodCategory);
    if (
      globalCat &&
      (globalCat.status === "Active" || globalCat.isActive !== false) &&
      globalCat.status !== "Inactive"
    ) {
      vendorCat = await Category.findOne({
        vendorId,
        $or: [
          { globalCategoryId: globalCat._id },
          { globalCategory: globalCat._id },
        ],
      });
      if (!vendorCat) {
        vendorCat = new Category({
          vendorId,
          globalCategoryId: globalCat._id,
          globalCategory: globalCat._id,
          name: globalCat.name,
          description: globalCat.description || "",
          icon: globalCat.image || globalCat.icon || null,
          isActive: true,
          sortOrder: globalCat.displayOrder || 0,
        });
        await vendorCat.save();
      }
    }
  }

  if (!vendorCat) {
    throw new ApiError(400, "Selected category does not belong to your store");
  }
  if (!vendorCat.isActive) {
    throw new ApiError(400, "Cannot add items to an inactive store category");
  }

  const resolvedGlobalCatId =
    vendorCat.globalCategoryId || vendorCat.globalCategory || foodCategory;
  const parsedPreparationTime =
    preparationTime === undefined || preparationTime === null || preparationTime === ""
      ? null
      : Number(preparationTime);
  if (
    parsedPreparationTime !== null &&
    (!Number.isInteger(parsedPreparationTime) ||
      parsedPreparationTime < 1 ||
      parsedPreparationTime > 1440)
  ) {
    throw new ApiError(400, "Preparation time must be between 1 and 1440 minutes.");
  }
  if (resolvedGlobalCatId) {
    const globalCat = await FoodCategory.findById(resolvedGlobalCatId);
    if (
      !globalCat ||
      globalCat.status === "Inactive" ||
      globalCat.isActive === false
    ) {
      throw new ApiError(
        400,
        "Cannot add item: this category is currently deactivated by the platform admin",
      );
    }
  }

  const menuItemData = {
    vendorId,
    name: name.trim(),
    description: description?.trim() || "",
    price: parseFloat(price),
    categoryId: vendorCat._id,
    category: vendorCat._id,
    preparationTime: parsedPreparationTime,
    isAvailable: isAvailable === "true" || isAvailable === true,
    foodCategory: resolvedGlobalCatId || null,
    isVeg: parseOptionalDietaryValue(isVeg),
    addOns: normalizeMenuAddOns(addOns),
    birthdayPackage: normalizeBirthdayPackage(birthdayPackage),
  };

  if (req.file) {
    menuItemData.image = `/uploads/vendors/menu/${req.file.filename}`;
  }

  const item = new MenuItem(menuItemData);
  await item.save();

  res.status(201).json({
    success: true,
    message: "Menu item added successfully",
    data: { item },
  });
});

export const updateVendorMenuItem = asyncHandler(async (req, res) => {
  const { vendorId, itemId } = req.params;
  const {
    name,
    description,
    price,
    categoryId,
    preparationTime,
    isAvailable,
    foodCategory,
    isVeg,
    addOns,
    birthdayPackage,
    removeImage,
  } = req.body;

  const item = await MenuItem.findOne({
    _id: itemId,
    $or: [{ vendor: vendorId }, { vendorId: vendorId }],
  });
  if (!item) throw new ApiError(404, "Item not found");
  if (
    removeImage !== undefined &&
    ![true, false, "true", "false"].includes(removeImage)
  ) {
    throw new ApiError(400, "removeImage must be true or false.");
  }
  const oldImage = item.image;

  if (name !== undefined) item.name = name.trim();
  if (description !== undefined) item.description = description.trim();
  if (price !== undefined) {
    if (isNaN(parseFloat(price)) || parseFloat(price) < 0) {
      throw new ApiError(400, "Valid price is required");
    }
    item.price = parseFloat(price);
  }

  // If category changed, validate ownership & active status
  if (
    (categoryId !== undefined && categoryId !== null && categoryId !== "") ||
    (foodCategory !== undefined && foodCategory !== null && foodCategory !== "")
  ) {
    let vendorCat = null;
    if (categoryId) {
      vendorCat = await Category.findOne({
        _id: categoryId,
        vendorId,
      });
      if (!vendorCat) {
        vendorCat = await Category.findOne({
          vendorId,
          $or: [
            { globalCategoryId: categoryId },
            { globalCategory: categoryId },
          ],
        });
      }
    }

    if (!vendorCat && foodCategory) {
      const globalCat = await FoodCategory.findById(foodCategory);
      if (
        globalCat &&
        (globalCat.status === "Active" || globalCat.isActive !== false) &&
        globalCat.status !== "Inactive"
      ) {
        vendorCat = await Category.findOne({
          vendorId,
          $or: [
            { globalCategoryId: globalCat._id },
            { globalCategory: globalCat._id },
          ],
        });
        if (!vendorCat) {
          vendorCat = new Category({
            vendorId,
            globalCategoryId: globalCat._id,
            globalCategory: globalCat._id,
            name: globalCat.name,
            description: globalCat.description || "",
            icon: globalCat.image || globalCat.icon || null,
            isActive: true,
            sortOrder: globalCat.displayOrder || 0,
          });
          await vendorCat.save();
        }
      }
    }

    if (!vendorCat) {
      throw new ApiError(
        400,
        "Selected category does not belong to your store",
      );
    }
    if (!vendorCat.isActive) {
      throw new ApiError(
        400,
        "Cannot assign item to an inactive store category",
      );
    }

    const resolvedGlobalCatId =
      vendorCat.globalCategoryId || vendorCat.globalCategory || foodCategory;
    if (resolvedGlobalCatId) {
      const globalCat = await FoodCategory.findById(resolvedGlobalCatId);
      if (
        !globalCat ||
        globalCat.status === "Inactive" ||
        globalCat.isActive === false
      ) {
        throw new ApiError(
          400,
          "Cannot assign item: this category is currently deactivated by the platform admin",
        );
      }
      item.foodCategory = resolvedGlobalCatId;
    }
    item.categoryId = vendorCat._id;
    item.category = vendorCat._id;
  }

  if (preparationTime !== undefined) {
    if (preparationTime === null || preparationTime === "") {
      item.preparationTime = null;
    } else {
      const parsedPreparationTime = Number(preparationTime);
      if (
        !Number.isInteger(parsedPreparationTime) ||
        parsedPreparationTime < 1 ||
        parsedPreparationTime > 1440
      ) {
        throw new ApiError(400, "Preparation time must be between 1 and 1440 minutes.");
      }
      item.preparationTime = parsedPreparationTime;
    }
  }
  if (isAvailable !== undefined)
    item.isAvailable = isAvailable === "true" || isAvailable === true;
  if (isVeg !== undefined) item.isVeg = parseOptionalDietaryValue(isVeg);
  if (addOns !== undefined) item.addOns = normalizeMenuAddOns(addOns, item.addOns);
  if (birthdayPackage !== undefined) {
    item.birthdayPackage = normalizeBirthdayPackage(
      birthdayPackage,
      item.birthdayPackage?.toObject?.() || item.birthdayPackage || {},
    );
  }
  if (req.file) {
    item.image = `/uploads/vendors/menu/${req.file.filename}`;
  } else if (removeImage === true || removeImage === "true") {
    item.image = "";
  }

  await item.save();
  if ((req.file || removeImage === true || removeImage === "true") && oldImage) {
    try {
      await removeStoredMenuImage(oldImage);
    } catch (error) {
      console.error("Could not remove replaced vendor menu image:", {
        vendorId: String(req.vendor?._id || vendorId),
        itemId: String(itemId),
        errorName: error.name,
      });
      throw new ApiError(
        500,
        "Menu item was updated, but its previous image could not be removed from storage.",
      );
    }
  }

  res.json({
    success: true,
    message: "Menu item updated successfully",
    data: { item },
  });
});

export const deleteVendorMenuItem = asyncHandler(async (req, res) => {
  const { vendorId, itemId } = req.params;
  const item = await MenuItem.findOneAndDelete({
    _id: itemId,
    $or: [{ vendor: vendorId }, { vendorId: vendorId }],
  });
  if (!item) throw new ApiError(404, "Item not found");
  res.json({ success: true, message: "Item deleted" });
});
// ─── TOGGLE VENDOR TOP STATUS (Admin) ─────────────────────────
export const toggleVendorTop = asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const { isTop } = req.body; // boolean

  if (typeof isTop !== "boolean") {
    throw new ApiError(400, "isTop must be a boolean");
  }

  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");

  vendor.isTop = isTop;
  await vendor.save();

  res.status(200).json({
    success: true,
    message: `Vendor ${isTop ? "marked as top" : "removed from top"}`,
    data: { isTop: vendor.isTop },
  });
});

// ─── GET TOP VENDORS (Public) ──────────────────────────────────
export const getTopVendors = asyncHandler(async (req, res) => {
  const { limit = 10, businessType } = req.query;
  const query = {
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
    isTop: true,
  };
  if (businessType) query.businessType = businessType;

  const vendors = await Vendor.find(query)
    .select(
      "ownerFirstName ownerLastName businessName businessType foodType profileImage coverImage address isOnline rating totalRatings minimumOrderAmount averagePreparationTime",
    )
    .sort({ rating: -1, sortOrder: 1, createdAt: -1 })
    .limit(parseInt(limit));

  res.status(200).json({ success: true, data: { vendors } });
});
