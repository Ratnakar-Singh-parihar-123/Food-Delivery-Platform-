// controllers/riderController.js

import Rider from "../models/rider.js";
import RiderDocument from "../models/RiderDocument.js";
import RiderEarning from "../models/RiderEarning.js";
import RiderPayout from "../models/RiderPayout.js";
import { getFinancialSettingsAt } from "../services/financialConfigurationService.js";
import {
  recordRiderWalletTransaction,
  releaseReservedCashForOrder,
} from "../services/riderFinancialService.js";
import { fromPaise, toPaise } from "../utils/money.js";
import Order from "../models/order.js";
import Delivery from "../models/Delivery.js";
import { ApiError } from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { generateToken } from "../utils/generateToken.js";
import { calculateDistance } from "../utils/geoUtils.js";
import crypto from "crypto";
import path from "node:path";
import {
  isBankAccountEncryptionConfigured,
  maskBankAccountNumber,
} from "../services/bankAccountEncryption.js";
import {
  getDevelopmentDeliveryOtp,
  isDevelopmentOtpEnabled,
  isRiderDevelopmentOtpAllowed,
} from "../utils/developmentOtp.js";
import { sendSmsOtp } from "../services/twilio.js";
import {
  getIndianNationalPhone,
  normalizeIndianPhone,
} from "../utils/indianPhone.js";
import {
  hashRiderLoginOtp,
  isValidRiderLoginOtp,
  RIDER_LOGIN_OTP_EXPIRY_MS,
  RIDER_LOGIN_OTP_MAX_ATTEMPTS,
  RIDER_LOGIN_OTP_RESEND_COOLDOWN_MS,
  RIDER_LOGIN_OTP_SEND_LIMIT,
  RIDER_LOGIN_OTP_SEND_WINDOW_MS,
  riderLoginOtpMatches,
} from "../utils/riderLoginOtp.js";
import { createUploadStorage } from "../services/uploadStorage.js";

// ─── Helper: Get Socket.IO instance ─────────────────────
const getIO = (req) => {
  return typeof req.app?.get === "function" ? req.app.get("io") : null;
};

const getRiderPhoneVariants = nationalPhone => [
  nationalPhone,
  `+91${nationalPhone}`,
  `91${nationalPhone}`,
  `0${nationalPhone}`,
  `0091${nationalPhone}`,
];

const issueRiderLoginOtp = async (rider, nationalPhone) => {
  if (rider.isNew) await rider.save();

  const now = new Date();
  const cooldownCutoff = new Date(
    now.getTime() - RIDER_LOGIN_OTP_RESEND_COOLDOWN_MS,
  );
  const windowCutoff = new Date(
    now.getTime() - RIDER_LOGIN_OTP_SEND_WINDOW_MS,
  );
  const sendWindowExpired = {
    $or: [
      { $eq: [{ $ifNull: ["$phoneOtpWindowStartedAt", null] }, null] },
      { $lte: ["$phoneOtpWindowStartedAt", windowCutoff] },
    ],
  };
  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(now.getTime() + RIDER_LOGIN_OTP_EXPIRY_MS);
  const otpHash = hashRiderLoginOtp(otp);
  const exposeInDevelopment = isRiderDevelopmentOtpAllowed(nationalPhone);

  const claimedRider = await Rider.findOneAndUpdate(
    {
      _id: rider._id,
      $expr: {
        $and: [
          {
            $or: [
              {
                $eq: [
                  { $ifNull: ["$phoneOtpLastSentAt", null] },
                  null,
                ],
              },
              { $lte: ["$phoneOtpLastSentAt", cooldownCutoff] },
            ],
          },
          {
            $or: [
              sendWindowExpired,
              {
                $lt: [
                  { $ifNull: ["$phoneOtpSendCount", 0] },
                  RIDER_LOGIN_OTP_SEND_LIMIT,
                ],
              },
            ],
          },
        ],
      },
    },
    [
      {
        $set: {
          phoneOtp: otpHash,
          phoneOtpExpires: expiresAt,
          phoneOtpAttempts: 0,
          phoneOtpLastSentAt: now,
          phoneOtpWindowStartedAt: {
            $cond: [
              sendWindowExpired,
              now,
              "$phoneOtpWindowStartedAt",
            ],
          },
          phoneOtpSendCount: {
            $cond: [
              sendWindowExpired,
              1,
              { $add: [{ $ifNull: ["$phoneOtpSendCount", 0] }, 1] },
            ],
          },
        },
      },
    ],
    { returnDocument: "after", updatePipeline: true },
  );
  if (!claimedRider) {
    const currentRider = await Rider.findById(rider._id).select(
      "+phoneOtpLastSentAt",
    );
    if (
      currentRider?.phoneOtpLastSentAt &&
      now.getTime() -
        new Date(currentRider.phoneOtpLastSentAt).getTime() <
        RIDER_LOGIN_OTP_RESEND_COOLDOWN_MS
    ) {
      throw new ApiError(
        429,
        "Please wait before requesting another OTP.",
        [],
        "OTP_RESEND_COOLDOWN",
      );
    }
    throw new ApiError(
      429,
      "Too many OTP requests. Please try again later.",
      [],
      "OTP_SEND_LIMIT",
    );
  }
  rider = claimedRider;

  if (exposeInDevelopment) {
    console.info(
      [
        "[RIDER LOGIN OTP - DEVELOPMENT]",
        `Mobile: ${nationalPhone.slice(0, 2)}XXXXXX${nationalPhone.slice(-2)}`,
        `OTP: ${otp}`,
        `Expires At: ${expiresAt.toISOString()}`,
        "Environment: development",
      ].join("\n"),
    );
  }

  if (!exposeInDevelopment) {
    try {
      await sendSmsOtp(normalizeIndianPhone(nationalPhone), otp);
    } catch (error) {
      try {
        await Rider.updateOne(
          { _id: rider._id, phoneOtp: otpHash },
          {
            $set: {
              phoneOtp: null,
              phoneOtpExpires: null,
              phoneOtpAttempts: 0,
            },
          },
        );
      } catch (cleanupError) {
        console.error(
          JSON.stringify({
            event: "rider_login_otp_invalidation_failed",
            riderId: String(rider._id),
            errorName: cleanupError.name || "Error",
          }),
        );
      }
      console.error(
        JSON.stringify({
          event: "rider_login_otp_delivery_failed",
          riderId: String(rider._id),
          errorName: error.name || "Error",
        }),
      );
      throw new ApiError(
        502,
        "Unable to deliver the OTP. Please try again later.",
        [],
        "OTP_DELIVERY_FAILED",
      );
    }
    console.info(
      JSON.stringify({
        event: "rider_login_otp_issued",
        riderId: String(rider._id),
        delivery: "sms",
      }),
    );
  }

  return {
    riderId: rider._id,
    ...(exposeInDevelopment
      ? { otp, otpExpiresAt: expiresAt.toISOString() }
      : {}),
  };
};

// ─── 1. SEND OTP ──────────────────────────────────────────
export const riderSendOtp = asyncHandler(async (req, res) => {
  const { phone } = req.body;
  const nationalPhone = getIndianNationalPhone(phone);
  if (!nationalPhone) {
    throw new ApiError(400, "Enter a valid 10-digit Indian mobile number.");
  }

  const phoneVariants = getRiderPhoneVariants(nationalPhone);
  let rider = await Rider.findOne({ phone: { $in: phoneVariants } }).select(
    "+phoneOtpLastSentAt +phoneOtpSendCount +phoneOtpWindowStartedAt",
  );
  if (!rider) {
    rider = new Rider({ phone: nationalPhone, isPhoneVerified: false });
  }
  const data = await issueRiderLoginOtp(rider, nationalPhone);

  res.json({
    success: true,
    message: "OTP sent successfully",
    data,
  });
});

// ─── 2. VERIFY OTP ────────────────────────────────────────
export const riderVerifyOtp = asyncHandler(async (req, res) => {
  const { riderId, otp } = req.body;

  if (
    !/^[a-f\d]{24}$/i.test(String(riderId || "")) ||
    !isValidRiderLoginOtp(otp)
  ) {
    throw new ApiError(400, "Rider ID and a valid 6-digit OTP are required.");
  }

  let rider = await Rider.findById(riderId).select(
    "+phoneOtp +phoneOtpExpires +phoneOtpAttempts",
  );

  if (!rider) {
    throw new ApiError(404, "Rider not found");
  }

  if (Number(rider.phoneOtpAttempts || 0) >= RIDER_LOGIN_OTP_MAX_ATTEMPTS) {
    throw new ApiError(
      429,
      "Too many incorrect OTP attempts. Request a new code.",
      [],
      "OTP_ATTEMPTS_EXCEEDED",
    );
  }

  if (!rider.phoneOtp || !rider.phoneOtpExpires) {
    throw new ApiError(400, "Invalid or expired OTP");
  }

  const now = new Date();
  if (new Date(rider.phoneOtpExpires) <= now) {
    await Rider.updateOne(
      { _id: rider._id, phoneOtp: rider.phoneOtp },
      {
        $set: {
          phoneOtp: null,
          phoneOtpExpires: null,
          phoneOtpAttempts: 0,
        },
      },
    );
    throw new ApiError(400, "Invalid or expired OTP");
  }

  const attemptsFilter = {
    $or: [
      { phoneOtpAttempts: { $lt: RIDER_LOGIN_OTP_MAX_ATTEMPTS } },
      { phoneOtpAttempts: { $exists: false } },
    ],
  };
  if (!riderLoginOtpMatches(otp, rider.phoneOtp)) {
    const failedAttempt = await Rider.findOneAndUpdate(
      {
        _id: rider._id,
        phoneOtp: rider.phoneOtp,
        phoneOtpExpires: { $gt: now },
        ...attemptsFilter,
      },
      { $inc: { phoneOtpAttempts: 1 } },
      { returnDocument: "after" },
    ).select("+phoneOtpAttempts");

    if (!failedAttempt) {
      throw new ApiError(400, "Invalid or expired OTP");
    }

    if (failedAttempt.phoneOtpAttempts >= RIDER_LOGIN_OTP_MAX_ATTEMPTS) {
      await Rider.updateOne(
        {
          _id: rider._id,
          phoneOtp: rider.phoneOtp,
          phoneOtpAttempts: { $gte: RIDER_LOGIN_OTP_MAX_ATTEMPTS },
        },
        {
          $set: {
            phoneOtp: null,
            phoneOtpExpires: null,
          },
        },
      );
      throw new ApiError(
        429,
        "Too many incorrect OTP attempts. Request a new code.",
        [],
        "OTP_ATTEMPTS_EXCEEDED",
      );
    }
    throw new ApiError(400, "Invalid or expired OTP");
  }

  rider = await Rider.findOneAndUpdate(
    {
      _id: rider._id,
      phoneOtp: rider.phoneOtp,
      phoneOtpExpires: { $gt: now },
      ...attemptsFilter,
    },
    {
      $set: {
        phoneOtp: null,
        phoneOtpExpires: null,
        phoneOtpAttempts: 0,
        isPhoneVerified: true,
        lastLoginAt: now,
      },
    },
    { returnDocument: "after" },
  );
  if (!rider) {
    throw new ApiError(400, "Invalid or expired OTP");
  }

  if (!rider.isActive) {
    throw new ApiError(403, "This rider account is inactive.");
  }

  console.info(
    JSON.stringify({
      event: "rider_login_otp_verified",
      riderId: String(rider._id),
    }),
  );

  // Generate token
  const token = generateToken(rider._id, "rider");

  // Check profile completeness
  const isProfileComplete = rider.firstName && rider.lastName && rider.email;

  // Check documents
  const requiredDocs = [
    "aadhaar_front",
    "aadhaar_back",
    "license",
    "vehicle_rc",
    // "profile_photo",
  ];
  const uploadedDocs = await RiderDocument.find({
    riderId: rider._id,
    status: { $in: ["pending", "verified", "approved"] },
  });
  const uploadedTypes = uploadedDocs.map((d) => d.type);
  const allDocsSubmitted = requiredDocs.every((type) =>
    uploadedTypes.includes(type),
  );

  // ─── Status-based routing ──────────────────────────────
  if (isProfileComplete && allDocsSubmitted) {
    // Profile and documents complete
    if (rider.approvalStatus === "approved") {
      return res.json({
        success: true,
        action: "home",
        data: { token, rider: rider.toSafeObject() },
      });
    } else if (rider.approvalStatus === "pending") {
      return res.json({
        success: true,
        action: "pending",
        message: "Your application is under review",
        estimatedHours: rider.estimatedApprovalTime || 24,
        data: { token, rider: rider.toSafeObject() },
      });
    } else if (rider.approvalStatus === "rejected") {
      return res.json({
        success: false,
        action: "rejected",
        message: "Your application has been rejected",
        rejectionReason: rider.rejectionReason || "Not specified",
        data: { token, rider: rider.toSafeObject() },
      });
    }
  }

  // ─── Profile incomplete ────────────────────────────────
  if (!isProfileComplete) {
    return res.json({
      success: true,
      action: "create_profile",
      data: { token, riderId: rider._id, phone: rider.phone },
    });
  }

  // ─── Profile complete, but documents not submitted ──────
  if (isProfileComplete && !allDocsSubmitted) {
    return res.json({
      success: true,
      action: "upload_documents",
      data: { token, riderId: rider._id },
    });
  }

  throw new ApiError(500, "Unexpected state");
});

// ─── 3. COMPLETE PROFILE ──────────────────────────────────
export const riderCompleteProfile = asyncHandler(async (req, res) => {
  const {
    riderId,
    firstName,
    lastName,
    email,
    vehicleType,
    vehicleNumber,
    profileImage,
  } = req.body;
  if (!riderId || !firstName || !lastName || !email) {
    throw new ApiError(
      400,
      "Rider ID, first name, last name and email required",
    );
  }
  if (String(req.user?._id || req.user?.id || "") !== String(riderId)) {
    throw new ApiError(403, "You can only complete your own rider profile");
  }

  const rider = await Rider.findById(riderId);
  if (!rider) throw new ApiError(404, "Rider not found");
  if (!rider.isPhoneVerified) {
    throw new ApiError(403, "Phone not verified. Please verify OTP first.");
  }

  const existingEmail = await Rider.findOne({ email, _id: { $ne: riderId } });
  if (existingEmail) throw new ApiError(409, "Email already registered");

  rider.firstName = firstName.trim();
  rider.lastName = lastName.trim();
  rider.email = email.trim().toLowerCase();
  rider.isEmailVerified = true;

  if (vehicleType) rider.vehicle.type = vehicleType;
  if (vehicleNumber) rider.vehicle.number = vehicleNumber.toUpperCase();

  // ✅ Save profile picture URL if provided
  if (profileImage) {
    rider.profilePicture = profileImage; // Make sure your Rider schema has this field
  }

  // Generate default password (user can change later)
  const defaultPassword = Math.random().toString(36).slice(-8);
  rider.password = defaultPassword;

  await rider.save();

  res.json({
    success: true,
    message: "Profile completed. Please upload your documents.",
    data: { riderId: rider._id },
  });
});

// ─── 4. UPLOAD DOCUMENT (individual) ──────────────────────
// ─── 4. UPLOAD DOCUMENT (individual) ──────────────────────
export const riderUploadDocument = asyncHandler(async (req, res) => {
  const riderId = String(req.user?._id || req.user?.id || req.body.riderId || "");
  if (!riderId) throw new ApiError(400, "Rider ID is required");
  if (String(req.user?._id || "") !== riderId) {
    throw new ApiError(403, "You can only upload documents for your own rider account");
  }

  const { type } = req.body;
  if (!req.file) throw new ApiError(400, "File is required");
  if (!type) throw new ApiError(400, "Document type is required");

  const validTypes = [
    "aadhaar_front",
    "aadhaar_back",
    "pan",
    "license",
    "vehicle_rc",
    "insurance",
    "profile_photo", // ✅ now valid
  ];
  if (!validTypes.includes(type)) {
    throw new ApiError(400, "Invalid document type");
  }

  const fileUrl =
    req.file.url ||
    (req.file.path
      ? `/uploads/${req.file.path.split("/uploads/")[1]?.replace(/\\/g, "/")}`
      : `/uploads/documents/${req.file.filename}`);

  // ... rest of code (find or create RiderDocument, save)
  let doc = await RiderDocument.findOne({ riderId, type });
  const previousFileKey = doc?.fileKey || "";
  const previousFileUrl = doc?.fileUrl || "";
  if (doc) {
    doc.fileUrl = fileUrl;
    doc.fileKey = req.file.key || "";
    doc.storageProvider = req.file.storageProvider || "";
    doc.storageBucket = req.file.storageBucket || "";
    doc.storageKey = req.file.storageKey || req.file.key || "";
    doc.status = "pending";
    doc.rejectionReason = "";
    doc.verifiedBy = null;
    doc.verifiedAt = null;
    doc.verificationHistory.push({
      status: "pending",
      reason: "Document re-uploaded",
    });
  } else {
    doc = new RiderDocument({
      riderId,
      type,
      fileUrl,
      fileKey: req.file.key || "",
      storageProvider: req.file.storageProvider || "",
      storageBucket: req.file.storageBucket || "",
      storageKey: req.file.storageKey || req.file.key || "",
      status: "pending",
    });
  }
  await doc.save();
  doc.fileUrl = `/api/2026/rider/documents/${doc._id}/file`;
  await doc.save();
  if (
    previousFileKey &&
    previousFileKey !== req.file.key &&
    previousFileKey
  ) {
    try {
      await createUploadStorage().delete(previousFileKey);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "rider_document_old_file_cleanup_failed",
          documentId: String(doc._id),
          errorName: error.name || "Error",
        }),
      );
    }
  } else if (
    previousFileUrl &&
    previousFileUrl !== doc.fileUrl &&
    !previousFileUrl.startsWith("/api/")
  ) {
    try {
      await createUploadStorage().delete(previousFileUrl);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "rider_document_old_file_cleanup_failed",
          documentId: String(doc._id),
          errorName: error.name || "Error",
        }),
      );
    }
  }

  res.json({
    success: true,
    message: "Document uploaded successfully",
    data: { document: doc },
  });
});

export const riderSubmitDocuments = asyncHandler(async (req, res) => {
  const riderId = String(req.user?._id || req.user?.id || "");
  if (!riderId) throw new ApiError(401, "Authentication required");
  if (req.body.riderId && String(req.body.riderId) !== riderId) {
    throw new ApiError(403, "You can only submit documents for your own rider account");
  }
  if (!riderId) {
    throw new ApiError(400, "Rider ID is required");
  }

  const rider = await Rider.findById(riderId);
  if (!rider) throw new ApiError(404, "Rider not found");

  const requiredDocs = [
    "aadhaar_front",
    "aadhaar_back",
    "license",
    "vehicle_rc",
  ];
  const uploadedDocs = await RiderDocument.find({
    riderId,
    status: { $in: ["pending", "verified", "approved"] },
  });
  const uploadedTypes = uploadedDocs.map((d) => d.type);
  const allSubmitted = requiredDocs.every((type) =>
    uploadedTypes.includes(type),
  );

  if (!allSubmitted) {
    throw new ApiError(400, "Please upload all required documents");
  }

  rider.documentsSubmitted = true;
  rider.approvalStatus = "pending";
  rider.estimatedApprovalTime = 24;
  await rider.save();

  res.json({
    success: true,
    message: "Documents submitted for verification",
    data: { riderId: rider._id, status: "pending" },
  });
});

// ─── 6. ADMIN: APPROVE / REJECT RIDER ─────────────────────
export const adminUpdateRiderStatus = asyncHandler(async (req, res) => {
  const { riderId, status, rejectionReason } = req.body;
  if (!riderId || !status)
    throw new ApiError(400, "Rider ID and status required");
  if (!["approved", "rejected"].includes(status)) {
    throw new ApiError(400, "Invalid status");
  }

  const rider = await Rider.findById(riderId);
  if (!rider) throw new ApiError(404, "Rider not found");

  rider.approvalStatus = status;
  if (status === "rejected") {
    rider.rejectionReason = rejectionReason || "No reason provided";
  } else {
    rider.rejectionReason = null;
    rider.approvedAt = new Date();
  }
  await rider.save();

  // Update RiderDocument statuses
  await RiderDocument.updateMany(
    { riderId },
    {
      status: status === "approved" ? "verified" : "rejected",
      rejectionReason: status === "approved" ? "" : rider.rejectionReason,
      verifiedBy: req.admin?._id || null,
      verifiedAt: new Date(),
    },
  );

  res.json({
    success: true,
    message: `Rider ${status}`,
    data: { rider: rider.toSafeObject() },
  });
});

// ─── 7. RIDER LOGIN (with status check) ────────────────────
export const riderLogin = asyncHandler(async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) {
    throw new ApiError(400, "Phone and password are required");
  }

  const rider = await Rider.findOne({ phone: phone.trim() }).select("+password");
  if (!rider) throw new ApiError(401, "Invalid credentials");

  if (rider.isBlocked) {
    throw new ApiError(403, rider.blockReason || "Rider account is blocked");
  }

  if (!rider.isActive) {
    throw new ApiError(403, "Rider account is inactive");
  }

  if (!rider.isPhoneVerified) throw new ApiError(403, "Phone not verified");

  if (rider.approvalStatus !== "approved") {
    throw new ApiError(403, `Your account is ${rider.approvalStatus}`);
  }

  if (rider.lockUntil && rider.lockUntil > Date.now()) {
    throw new ApiError(423, "Account temporarily locked. Try again later.");
  }

  const isMatch = await rider.comparePassword(password);
  if (!isMatch) {
    rider.failedLoginAttempts = (rider.failedLoginAttempts || 0) + 1;
    if (rider.failedLoginAttempts >= 5) {
      rider.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      rider.failedLoginAttempts = 0;
    }
    await rider.save({ validateBeforeSave: false });
    throw new ApiError(401, "Invalid credentials");
  }

  rider.failedLoginAttempts = 0;
  rider.lockUntil = null;
  rider.lastLoginAt = new Date();
  rider.lastLoginIp = req.ip || req.headers["x-forwarded-for"] || "";
  await rider.save({ validateBeforeSave: false });

  const token = generateToken(rider._id, "rider");

  res.json({
    success: true,
    data: { token, rider: rider.toSafeObject() },
  });
});

// ─── 8. GET RIDER PROFILE ──────────────────────────────────
export const getRiderProfile = asyncHandler(async (req, res) => {
  const rider = await Rider.findById(req.user.id);
  if (!rider) throw new ApiError(404, "Rider not found");
  res.json({ success: true, data: { rider: rider.toSafeObject() } });
});

// ─── 9. UPDATE LOCATION (with Socket.IO) ──────────────────
export const updateRiderLocation = asyncHandler(async (req, res) => {
  const { latitude, longitude } = req.body;
  if (!latitude || !longitude) {
    throw new ApiError(400, "Latitude and longitude required");
  }

  const rider = await Rider.findById(req.user.id);
  if (!rider) throw new ApiError(404, "Rider not found");

  rider.currentLocation = {
    type: "Point",
    coordinates: [longitude, latitude],
  };
  rider.currentLocation.updatedAt = new Date();
  await rider.save();

  const activeDelivery = await Delivery.findOne({
    riderId: rider._id,
    status: { $in: ["assigned", "picked_up", "in_transit"] },
  }).populate("orderId");

  if (activeDelivery) {
    activeDelivery.currentLocation = {
      type: "Point",
      coordinates: [longitude, latitude],
    };
    await activeDelivery.save();

    const io = getIO(req);
    if (io) {
      const orderId = activeDelivery.orderId?._id || activeDelivery.orderId;
      if (orderId) {
        io.to(`order:${orderId}`).emit("rider:location", {
          orderId: String(orderId),
          latitude,
          longitude,
          riderId: rider._id,
          riderName: `${rider.firstName} ${rider.lastName}`,
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  res.json({ success: true, message: "Location updated" });
});

// ─── 10. TOGGLE ONLINE/OFFLINE ──────────────────────────────
export const toggleRiderOnline = asyncHandler(async (req, res) => {
  const { isOnline } = req.body;
  const rider = await Rider.findById(req.user.id);
  if (!rider) throw new ApiError(404, "Rider not found");
  const nextOnline = Boolean(isOnline);
  rider.isOnline = nextOnline;
  rider.isAvailable = nextOnline && !rider.currentOrder;
  await rider.save();

  const io = getIO(req);
  if (io) {
    io.to(`rider:${rider._id}`).emit("rider:status", {
      riderId: String(rider._id),
      isOnline: rider.isOnline,
      isAvailable: rider.isAvailable,
      timestamp: new Date().toISOString(),
    });
    io.to("role:admin").emit("rider:status", {
      riderId: String(rider._id),
      isOnline: rider.isOnline,
      isAvailable: rider.isAvailable,
      timestamp: new Date().toISOString(),
    });
  }

  res.json({
    success: true,
    message: `Rider is now ${nextOnline ? "online" : "offline"}`,
    data: { isOnline: rider.isOnline, isAvailable: rider.isAvailable },
  });
});

// ─── 11. GET RIDER ORDERS ──────────────────────────────────
export const getRiderOrders = asyncHandler(async (req, res) => {
  const riderId = req.user.id;
  const { status } = req.query;

  const filter = { rider: riderId };
  if (status) filter.status = status;

  const orders = await Order.find(filter)
    .sort({ createdAt: -1 })
    .populate("vendor", "businessName address logo") // ← `logo` add किया
    .populate("customer", "firstName lastName phone");

  res.json({ success: true, data: { orders } });
});

// ─── 12. GET NEARBY ORDERS ──────────────────────────────────

export const getNearbyOrders = asyncHandler(async (req, res) => {
  const riderId = req.user.id;
  const rider = await Rider.findById(riderId);
  if (!rider || !rider.currentLocation?.coordinates) {
    throw new ApiError(400, "Rider location not available");
  }

  const [lng, lat] = rider.currentLocation.coordinates;
  console.log(`🗺️ Rider location: [${lng}, ${lat}]`);

  const radius = 10;

  const orders = await Order.find({
    status: "ready_for_pickup",
    rider: null,
    "rejectedRiders.rider": { $ne: riderId },
  }).populate("vendor", "businessName address location");

  console.log(`📦 Total ready orders: ${orders.length}`);
  if (orders.length > 0) {
    console.log("Order IDs:", orders.map((o) => o._id.toString()).join(", "));
  } else {
    console.log(
      "⚠️ No orders found with status ready_for_pickup and no rider.",
    );
  }
  const nearbyOrders = orders.filter((order) => {
    const vendorLoc = order.vendor?.address?.location?.coordinates;
    if (!vendorLoc) {
      console.log(`❌ Order ${order._id} has no vendor location`);
      return false;
    }
    const [vLng, vLat] = vendorLoc;
    const dist = calculateDistance(lat, lng, vLat, vLng);
    console.log(`📏 Order ${order._id} distance: ${dist.toFixed(2)} km`);
    return dist <= radius;
  });

  console.log(`✅ Nearby orders: ${nearbyOrders.length}`);

  res.json({
    success: true,
    data: { orders: nearbyOrders },
  });
});
// ─── 13. GET RIDER DOCUMENTS ──────────────────────────────
export const getRiderDocuments = asyncHandler(async (req, res) => {
  const riderId = req.user.id;
  const docs = await RiderDocument.find({ riderId }).select("+fileKey");
  const documents = docs.map((doc) => {
    const object = doc.toObject();
    object.fileUrl = `/api/2026/rider/documents/${doc._id}/file`;
    delete object.fileKey;
    delete object.storageProvider;
    delete object.storageBucket;
    delete object.storageKey;
    return object;
  });
  res.json({ success: true, data: { documents } });
});

export const getRiderDocumentFile = asyncHandler(async (req, res) => {
  const doc = await RiderDocument.findOne({
    _id: req.params.documentId,
    riderId: req.user._id,
  }).select("+fileKey");
  if (!doc) throw new ApiError(404, "Rider document not found");

  const storage = createUploadStorage();
  const storedFile = doc.fileKey || doc.fileUrl;
  const remoteStorage =
    /^(?:supabase|r2):\/\//.test(storedFile) ||
    storage.config.privateDriver !== "local";
  if (remoteStorage) {
    if (!storedFile) throw new ApiError(404, "Document file not found");
    const signedUrl = await storage.signedReadUrl(storedFile);
    res.set("Cache-Control", "private, no-store");
    return res.redirect(302, signedUrl);
  }

  let contents;
  try {
    contents = await storage.read(storedFile);
  } catch (error) {
    if (error.code === "ENOENT") throw new ApiError(404, "Document file not found");
    throw error;
  }
  const filename = path.basename(
    storedFile.replace(/^\/uploads\//, "").replace(/^.*\/(private\/)/, "$1"),
  );
  const contentType =
    {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
      ".pdf": "application/pdf",
    }[path.extname(filename).toLowerCase()] || "application/octet-stream";
  res.set({
    "Cache-Control": "private, no-store",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Content-Type": contentType,
  });
  res.send(contents);
});

// ─── 14. LEGACY: RIDER REGISTER (keep for backward compatibility) ──
export const riderRegister = asyncHandler(async (req, res) => {
  const { phone, firstName, lastName } = req.body;

  const nationalPhone = getIndianNationalPhone(phone);
  if (!nationalPhone) {
    throw new ApiError(400, "Enter a valid 10-digit Indian mobile number.");
  }

  const existing = await Rider.findOne({
    phone: { $in: getRiderPhoneVariants(nationalPhone) },
  });
  if (existing) {
    throw new ApiError(400, "Rider already registered");
  }

  const rider = new Rider({
    firstName,
    lastName,
    phone: nationalPhone,
    isPhoneVerified: false,
  });
  const data = await issueRiderLoginOtp(rider, nationalPhone);

  res.json({
    success: true,
    message: "OTP sent to your phone",
    data,
  });
});

// ─── GET SINGLE ORDER DETAILS FOR RIDER ────────────────
export const getRiderOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const riderId = req.user.id; // comes from protectUser middleware

  if (!orderId) {
    throw new ApiError(400, "Order ID is required");
  }

  // Find the order – you can decide whether to restrict to orders assigned to this rider
  const order = await Order.findOne({ _id: orderId, rider: riderId })
    .populate("vendor", "businessName address location")
    .populate("customer", "firstName lastName phone");

  if (!order) {
    throw new ApiError(404, "Order not found or you are not assigned to it");
  }

  const data = { order };
  if (
    isDevelopmentOtpEnabled() &&
    ["ready_for_pickup", "rider_assigned", "picked_up", "on_the_way"].includes(
      order.status,
    )
  ) {
    const developmentDeliveryOtp = getDevelopmentDeliveryOtp(order._id);
    if (developmentDeliveryOtp) {
      data.developmentDeliveryOtp = developmentDeliveryOtp;
    }
  }

  res.json({
    success: true,
    data,
  });
});
// ─── 15. GET RIDER EARNINGS ─────────────────────────────────
// ─── 15. GET RIDER EARNINGS (LIVE) ─────────────────────────
export const getRiderEarnings = asyncHandler(async (req, res) => {
  const riderId = req.user.id;

  // ─── सभी completed deliveries ──────────────────────
  const deliveries = await Delivery.find({
    riderId,
    status: "delivered",
  });

  // ─── Total earnings ────────────────────────────────
  const totalEarnings = deliveries.reduce(
    (sum, d) => sum + (d.deliveryFee || 0) + (d.tip || 0),
    0,
  );

  // ─── Today's earnings ──────────────────────────────
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayDeliveries = deliveries.filter(
    (d) => new Date(d.updatedAt) >= todayStart,
  );
  const todayEarnings = todayDeliveries.reduce(
    (sum, d) => sum + (d.deliveryFee || 0) + (d.tip || 0),
    0,
  );

  // ─── This week's earnings ──────────────────────────
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const weekDeliveries = deliveries.filter(
    (d) => new Date(d.updatedAt) >= weekStart,
  );
  const weekEarnings = weekDeliveries.reduce(
    (sum, d) => sum + (d.deliveryFee || 0) + (d.tip || 0),
    0,
  );

  // ─── Total orders count ─────────────────────────────
  const totalOrders = await Order.countDocuments({ rider: riderId });

  // ─── Average rating ─────────────────────────────────
  const ratings = deliveries.map((d) => d.riderRating || 0);
  const avgRating =
    ratings.length > 0
      ? ratings.reduce((a, b) => a + b, 0) / ratings.length
      : 0;

  res.json({
    success: true,
    data: {
      total: Math.round(totalEarnings * 100) / 100,
      today: Math.round(todayEarnings * 100) / 100,
      week: Math.round(weekEarnings * 100) / 100,
      orders: totalOrders,
      deliveries: deliveries.length,
      rating: Math.round(avgRating * 10) / 10,
    },
  });
});
// ─── UPDATE RIDER PROFILE ──────────────────────────────
export const updateRiderProfile = asyncHandler(async (req, res) => {
  const riderId = req.user.id;
  const { firstName, lastName, phone, email, profileImage } = req.body;

  const rider = await Rider.findById(riderId);
  if (!rider) throw new ApiError(404, "Rider not found");

  if (firstName) rider.firstName = firstName.trim();
  if (lastName) rider.lastName = lastName.trim();
  if (phone) rider.phone = phone.trim();
  if (email) rider.email = email.trim().toLowerCase();
  if (profileImage) rider.profileImage = profileImage; // ✅ important

  await rider.save();

  res.json({
    success: true,
    message: "Profile updated successfully",
    data: { rider: rider.toSafeObject() },
  });
});

// ─── 17. CHANGE RIDER PASSWORD ──────────────────────────────
export const changeRiderPassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const riderId = req.user.id || req.user._id;

  if (!currentPassword || !newPassword) {
    throw new ApiError(400, "Current and new password are required");
  }
  if (newPassword.length < 8) {
    throw new ApiError(400, "New password must be at least 8 characters");
  }

  const rider = await Rider.findById(riderId).select("+password");
  if (!rider) throw new ApiError(404, "Rider not found");

  const isMatch = await rider.comparePassword(currentPassword);
  if (!isMatch) throw new ApiError(401, "Current password is incorrect");

  rider.password = newPassword;
  rider.passwordChangedAt = new Date();
  await rider.save();

  res.status(200).json({
    success: true,
    message: "Password changed successfully",
  });
});

// ─── 18. GET BANK DETAILS ───────────────────────────────────
export const getBankDetails = asyncHandler(async (req, res) => {
  const riderId = req.user.id || req.user._id;
  const rider = await Rider.findById(riderId).select("+bankDetails.accountNumber");
  if (!rider) throw new ApiError(404, "Rider not found");
  const bankDetails = rider.bankDetails?.toObject?.() || rider.bankDetails || {};
  const accountNumber = String(rider.bankDetails?.accountNumber || "");
  delete bankDetails.accountNumber;

  res.status(200).json({
    success: true,
    data: {
      bankDetails: {
        ...bankDetails,
        ...maskBankAccountNumber(accountNumber),
      },
    },
  });
});

// ─── 19. ADD / UPDATE BANK DETAILS ──────────────────────────
export const addBankDetails = asyncHandler(async (req, res) => {
  const riderId = req.user.id || req.user._id;
  const { accountHolderName, accountNumber, ifscCode, bankName, upiId } = req.body;

  if (!isBankAccountEncryptionConfigured()) {
    throw new ApiError(
      503,
      "Bank account updates are unavailable until encryption is configured",
    );
  }
  const rider = await Rider.findById(riderId).select("+bankDetails.accountNumber");
  if (!rider) throw new ApiError(404, "Rider not found");

  rider.bankDetails = {
    accountHolderName: accountHolderName ? accountHolderName.trim() : rider.bankDetails?.accountHolderName || "",
    accountNumber: accountNumber ? accountNumber.trim() : rider.bankDetails?.accountNumber || "",
    ifscCode: ifscCode ? ifscCode.trim().toUpperCase() : rider.bankDetails?.ifscCode || "",
    bankName: bankName ? bankName.trim() : rider.bankDetails?.bankName || "",
    upiId: upiId ? upiId.trim().toLowerCase() : rider.bankDetails?.upiId || "",
    isVerified: false,
  };

  await rider.save();

  const bankDetails = rider.bankDetails?.toObject?.() || rider.bankDetails || {};
  const savedAccountNumber = String(rider.bankDetails?.accountNumber || "");
  delete bankDetails.accountNumber;
  res.status(200).json({
    success: true,
    message: "Bank details saved successfully",
    data: {
      bankDetails: {
        ...bankDetails,
        ...maskBankAccountNumber(savedAccountNumber),
      },
    },
  });
});

// ─── 20. RIDER REJECT ORDER ─────────────────────────────────
export const riderRejectOrder = asyncHandler(async (req, res) => {
  const riderId = req.user.id || req.user._id;
  const { orderId, reason = "" } = req.body;

  if (!orderId) {
    throw new ApiError(400, "Order ID is required");
  }

  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, "Order not found");

  const previousStatus = order.status;
  const isAssignedToMe =
    order.rider && String(order.rider) === String(riderId);
  const now = new Date();
  const cleanReason = String(reason || "").trim().slice(0, 200);

  if (isAssignedToMe) {
    if (["picked_up", "on_the_way", "delivered"].includes(order.status)) {
      throw new ApiError(
        400,
        "Cannot reject order that has already been picked up. Please contact support.",
      );
    }
    order.rider = null;
    order.status = "ready_for_pickup";
    if (order.timeline) order.timeline.riderAssignedAt = null;
    order.rejectedRiders = order.rejectedRiders || [];
    if (!order.rejectedRiders.some((r) => String(r.rider) === String(riderId))) {
      order.rejectedRiders.push({
        rider: riderId,
        reason: cleanReason,
        rejectedAt: now,
      });
    }
    order.assignmentHistory = order.assignmentHistory || [];
    order.assignmentHistory.push({
      rider: riderId,
      action: "rejected",
      reason: cleanReason,
      previousStatus,
      timestamp: now,
    });
    await order.save();

    await releaseReservedCashForOrder(order._id, riderId).catch(() => {});
    await Delivery.findOneAndDelete({ orderId: order._id, riderId });
    await Rider.findByIdAndUpdate(riderId, {
      isAvailable: true,
      currentOrder: null,
    });
  } else {
    // Rejecting an unassigned incoming offer: never cancel the customer order.
    await Order.updateOne(
      { _id: order._id, "rejectedRiders.rider": { $ne: riderId } },
      {
        $push: {
          rejectedRiders: {
            rider: riderId,
            reason: cleanReason,
            rejectedAt: now,
          },
          assignmentHistory: {
            rider: riderId,
            action: "rejected",
            reason: cleanReason,
            previousStatus,
            timestamp: now,
          },
        },
      },
    );
  }

  const io = getIO(req);
  if (io && isAssignedToMe) {
    io.to(`order:${order._id}`).emit("order:updated", order);
    io.to("role:rider").emit("order:available", {
      orderId: String(order._id),
      excludedRiderId: String(riderId),
    });
    io.to("role:admin").emit("order:rider_rejected", {
      orderId: String(order._id),
      riderId: String(riderId),
      reason: cleanReason,
    });
  }

  res.status(200).json({
    success: true,
    message: isAssignedToMe
      ? "Order rejected and released for other riders"
      : "Order declined",
  });
});

// ─── 20B. RIDER CANCEL ACCEPTED ORDER ───────────────────────
export const riderCancelOrder = asyncHandler(async (req, res) => {
  const riderId = req.user.id || req.user._id;
  const orderId = req.params.orderId || req.body?.orderId;
  const reason = String(req.body?.reason || "").trim().slice(0, 200);
  const note = String(req.body?.note || "").trim().slice(0, 500);

  if (!orderId) throw new ApiError(400, "Order ID is required");
  if (!reason) throw new ApiError(400, "Please select a cancellation reason");
  if (reason.toLowerCase() === "other" && note.length < 3) {
    throw new ApiError(400, "Please add a short note explaining the reason");
  }

  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, "Order not found");

  if (!order.rider || String(order.rider) !== String(riderId)) {
    throw new ApiError(403, "You can only cancel an order assigned to you");
  }

  if (["delivered", "cancelled", "rejected"].includes(order.status)) {
    throw new ApiError(
      400,
      `Order cannot be cancelled while in "${order.status}" status`,
    );
  }

  const now = new Date();
  const previousStatus = order.status;
  const canReassign = previousStatus === "rider_assigned";

  if (!canReassign) {
    // Already picked up — flag for admin/support resolution instead of silently dropping food.
    order.deliveryFailure = {
      reason,
      notes: note,
      reportedAt: now,
      reportedBy: riderId,
    };
    order.assignmentHistory = order.assignmentHistory || [];
    order.assignmentHistory.push({
      rider: riderId,
      action: "cancelled",
      reason,
      note,
      previousStatus,
      timestamp: now,
    });
    await order.save();

    const io = getIO(req);
    if (io) {
      io.to("role:admin").emit("order:rider_cancelled", {
        orderId: String(order._id),
        riderId: String(riderId),
        reason,
        note,
        requiresAdminResolution: true,
      });
    }

    return res.status(409).json({
      success: false,
      code: "POST_PICKUP_CANCELLATION_REVIEW",
      message:
        "This order has already been picked up. Your cancellation request has been escalated to Admin Support.",
    });
  }

  // Atomic release prevents duplicate cancellation races.
  const releasedOrder = await Order.findOneAndUpdate(
    { _id: order._id, rider: riderId, status: "rider_assigned" },
    {
      $set: {
        rider: null,
        status: "ready_for_pickup",
        "timeline.riderAssignedAt": null,
      },
      $push: {
        rejectedRiders: {
          rider: riderId,
          reason,
          rejectedAt: now,
        },
        assignmentHistory: {
          rider: riderId,
          action: "cancelled",
          reason,
          note,
          previousStatus,
          timestamp: now,
        },
      },
    },
    { returnDocument: "after" },
  );

  if (!releasedOrder) {
    throw new ApiError(409, "Order assignment already changed. Please refresh.");
  }

  await releaseReservedCashForOrder(order._id, riderId).catch(() => {});
  await Delivery.findOneAndDelete({ orderId: order._id, riderId });
  await Rider.findByIdAndUpdate(riderId, {
    $set: { isAvailable: true, currentOrder: null },
  });

  const io = getIO(req);
  if (io) {
    io.to(`order:${releasedOrder._id}`).emit("order:updated", releasedOrder);
    io.to(`vendor:${releasedOrder.vendor}`).emit("order:updated", releasedOrder);
    io.to(`customer:${releasedOrder.customer}`).emit("order:updated", releasedOrder);
    io.to("role:rider").emit("order:available", {
      orderId: String(releasedOrder._id),
      orderNumber: releasedOrder.orderNumber,
      excludedRiderId: String(riderId),
    });
    io.to("role:admin").emit("order:rider_cancelled", {
      orderId: String(releasedOrder._id),
      riderId: String(riderId),
      reason,
      note,
      reassignedToPool: true,
    });
  }

  res.status(200).json({
    success: true,
    message: "Order cancelled and returned to available riders",
    data: { order: releasedOrder, reassignedToPool: true },
  });
});

// ─── 21. REQUEST WITHDRAWAL ─────────────────────────────────
export const requestWithdrawal = asyncHandler(async (req, res) => {
  const riderId = req.user.id || req.user._id;
  const rider = await Rider.findById(riderId).select("+bankDetails.accountNumber");
  if (!rider) throw new ApiError(404, "Rider not found");

  if (!rider.bankDetails?.accountNumber && !rider.bankDetails?.upiId) {
    throw new ApiError(
      400,
      "Please add your bank account or UPI details before requesting a payout.",
    );
  }

  const existingOpen = await RiderPayout.findOne({
    riderId,
    status: { $in: ["pending", "approved", "processing"] },
  });
  if (existingOpen) {
    throw new ApiError(
      409,
      "You already have a payout request awaiting settlement.",
      [],
      "PAYOUT_ALREADY_PENDING",
    );
  }

  const now = new Date();
  const { settings } = await getFinancialSettingsAt(now);
  const unassignedFilter = {
    riderId,
    status: "eligible",
    $or: [{ payoutId: { $exists: false } }, { payoutId: null }],
  };
  const eligibleEarnings = await RiderEarning.find(unassignedFilter).lean();
  const eligiblePaise = eligibleEarnings.reduce(
    (sum, item) =>
      sum + (Number.isSafeInteger(item.amountPaise) ? item.amountPaise : toPaise(item.amount || 0)),
    0,
  );
  const minPaise = Number(settings.riderPayoutMinimumPaise || 0);
  if (eligiblePaise <= 0) {
    throw new ApiError(400, "No eligible earnings available for withdrawal yet.");
  }
  if (eligiblePaise < minPaise) {
    throw new ApiError(
      400,
      `Minimum withdrawal amount is ₹${fromPaise(minPaise)}. Available balance is ₹${fromPaise(eligiblePaise)}.`,
    );
  }

  const periodStart = new Date(eligibleEarnings[eligibleEarnings.length - 1]?.earnedAt || now);
  const periodEnd = new Date(now);
  const deliveryPaise = eligibleEarnings
    .filter((e) => e.earningType === "delivery")
    .reduce((sum, item) => sum + (item.amountPaise || toPaise(item.amount || 0)), 0);
  const adjustmentPaise = eligiblePaise - deliveryPaise;
  const referenceId = `RPAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

  const payout = await RiderPayout.create({
    riderId,
    referenceId,
    periodStart,
    periodEnd,
    grossEarnings: fromPaise(deliveryPaise),
    adjustments: fromPaise(adjustmentPaise),
    netPayable: fromPaise(eligiblePaise),
    earningsCount: eligibleEarnings.length,
    status: "pending",
  });

  await RiderEarning.updateMany(
    { _id: { $in: eligibleEarnings.map((e) => e._id) }, status: "eligible" },
    { $set: { status: "pending", payoutId: payout._id, updatedAt: now } },
  );

  await recordRiderWalletTransaction({
    riderId,
    payoutId: payout._id,
    type: "payout_reserve",
    direction: "debit",
    amountPaise: eligiblePaise,
    paymentMethod: "bank_transfer",
    referenceId,
    idempotencyKey: `payout_reserve:${payout._id}`,
    description: `Withdrawal request submitted for ₹${fromPaise(eligiblePaise)}`,
  });

  res.status(201).json({
    success: true,
    message: "Withdrawal request submitted successfully",
    data: { payout },
  });
});

// ─── 22. REGISTER / REMOVE FCM PUSH TOKEN ──────────────────
export const registerRiderPushToken = asyncHandler(async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const platform = ["android", "ios", "web"].includes(req.body?.platform)
    ? req.body.platform
    : "android";
  const deviceId = String(req.body?.deviceId || "").trim().slice(0, 120);

  if (!token || token.length < 20) {
    throw new ApiError(400, "A valid FCM push token is required");
  }

  await Rider.updateOne(
    { _id: req.user.id },
    { $pull: { pushTokens: { token } } },
  );
  await Rider.updateOne(
    { _id: req.user.id },
    {
      $push: {
        pushTokens: {
          $each: [{ token, platform, deviceId, updatedAt: new Date() }],
          $slice: -10,
        },
      },
    },
  );

  res.json({ success: true, message: "Push token registered" });
});

export const removeRiderPushToken = asyncHandler(async (req, res) => {
  const token = String(req.body?.token || "").trim();
  if (!token) throw new ApiError(400, "Push token is required");

  await Rider.updateOne(
    { _id: req.user.id },
    { $pull: { pushTokens: { token } } },
  );

  res.json({ success: true, message: "Push token removed" });
});
