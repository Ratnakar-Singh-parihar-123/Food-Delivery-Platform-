// controllers/houseTiffinController.js

import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import TiffinHouse from "../models/TiffinHouse.js";
import Tiffin from "../models/Tiffin.js";
import Order from "../models/order.js";
import DailyMenu from "../models/DailyMenu.js";
import SubscriptionPlan from "../models/SubscriptionPlan.js";
import Transaction from "../models/Transaction.js";
import Payout from "../models/Payout.js";
import Review from "../models/Review.js";
import Notification from "../models/notification.js";
import NotificationRead from "../models/notificationRead.js";
import VendorSettlement from "../models/VendorSettlement.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { createUploadStorage } from "../services/uploadStorage.js";
import { findServiceAreaForLocation } from "../utils/geoUtils.js";
import Vendor from "../models/vendor.js";
import { getFinancialSettingsAt } from "../services/financialConfigurationService.js";
import {
  calculatePercentagePaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";
import { transitionParentedSubOrder } from "../services/multiVendorOrderService.js";
import { requestRefundForOrder } from "../services/orderFinancialService.js";
import { releaseSettlementForDeliveredOrder } from "../services/paymentService.js";
import { createAdminEventNotification } from "../services/notificationService.js";
import {
  isBankAccountEncryptionConfigured,
  maskBankAccountNumber,
} from "../services/bankAccountEncryption.js";
import { TIFFIN_DISCOVERY_MAX_RADIUS_KM } from "../config/discovery.js";

const isDetailedTiffinDiagnosticsEnabled = () =>
  process.env.NODE_ENV !== "production" ||
  process.env.TIFFIN_DISCOVERY_DIAGNOSTICS === "true";

const logTiffinDiscovery = async ({
  latitude,
  longitude,
  radiusKm,
  page,
  limit,
  serviceAreaCovered,
  returnedCount,
  eligibleTotal,
}) => {
  const summary = {
    radiusKm,
    page,
    limit,
    serviceAreaCovered,
    returnedCount,
    eligibleTotal,
  };
  if (
    eligibleTotal > 0 ||
    !serviceAreaCovered ||
    !isDetailedTiffinDiagnosticsEnabled()
  ) {
    console.info("tiffin_discovery", summary);
    return;
  }

  try {
    const [statusGroups, [radiusEligibility = {}]] = await Promise.all([
      TiffinHouse.aggregate([
        {
          $addFields: {
            _tiffinCoordinates: {
              $cond: [
                { $isArray: "$location.coordinates" },
                "$location.coordinates",
                [],
              ],
            },
          },
        },
        {
          $addFields: {
            _coordinatesValid: {
              $and: [
                { $eq: [{ $size: "$_tiffinCoordinates" }, 2] },
                { $isNumber: { $arrayElemAt: ["$_tiffinCoordinates", 0] } },
                { $isNumber: { $arrayElemAt: ["$_tiffinCoordinates", 1] } },
                { $gte: [{ $arrayElemAt: ["$_tiffinCoordinates", 0] }, -180] },
                { $lte: [{ $arrayElemAt: ["$_tiffinCoordinates", 0] }, 180] },
                { $gte: [{ $arrayElemAt: ["$_tiffinCoordinates", 1] }, -90] },
                { $lte: [{ $arrayElemAt: ["$_tiffinCoordinates", 1] }, 90] },
              ],
            },
          },
        },
        {
          $group: {
            _id: {
              approvalStatus: { $ifNull: ["$approvalStatus", "missing"] },
              isActive: { $ifNull: ["$isActive", "missing"] },
              isOnline: { $ifNull: ["$isOnline", "missing"] },
              locationStatus: { $ifNull: ["$locationStatus", "missing"] },
            },
            count: { $sum: 1 },
            validCoordinates: {
              $sum: { $cond: ["$_coordinatesValid", 1, 0] },
            },
            invalidOrMissingCoordinates: {
              $sum: { $cond: ["$_coordinatesValid", 0, 1] },
            },
          },
        },
        {
          $project: {
            _id: 0,
            approvalStatus: "$_id.approvalStatus",
            isActive: "$_id.isActive",
            isOnline: "$_id.isOnline",
            locationStatus: "$_id.locationStatus",
            count: 1,
            validCoordinates: 1,
            invalidOrMissingCoordinates: 1,
          },
        },
      ]),
      TiffinHouse.aggregate([
        {
          $geoNear: {
            near: {
              type: "Point",
              coordinates: [longitude, latitude],
            },
            key: "location",
            distanceField: "distanceMeters",
            maxDistance: radiusKm * 1000,
            spherical: true,
          },
        },
        {
          $lookup: {
            from: "tiffins",
            let: { houseId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$tiffinHouse", "$$houseId"] },
                  isAvailable: true,
                  price: { $gt: 0 },
                },
              },
              {
                $group: {
                  _id: null,
                  count: { $sum: 1 },
                  startingPrice: { $min: "$price" },
                },
              },
            ],
            as: "availableMealCounts",
          },
        },
        {
          $addFields: {
            _availableMealCount: {
              $ifNull: [
                { $arrayElemAt: ["$availableMealCounts.count", 0] },
                0,
              ],
            },
            _startingPrice: {
              $arrayElemAt: ["$availableMealCounts.startingPrice", 0],
            },
          },
        },
        {
          $group: {
            _id: null,
            withinRadius: { $sum: 1 },
            approved: {
              $sum: {
                $cond: [{ $eq: ["$approvalStatus", "approved"] }, 1, 0],
              },
            },
            approvedAndActive: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$approvalStatus", "approved"] },
                      { $eq: ["$isActive", true] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            approvedActiveAndOnline: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$approvalStatus", "approved"] },
                      { $eq: ["$isActive", true] },
                      { $eq: ["$isOnline", true] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            locationEligible: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$approvalStatus", "approved"] },
                      { $eq: ["$isActive", true] },
                      { $eq: ["$isOnline", true] },
                      {
                        $or: [
                          { $eq: ["$locationStatus", "verified"] },
                          {
                            $eq: [
                              { $type: "$locationStatus" },
                              "missing",
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            eligibleWithAvailableMeals: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$approvalStatus", "approved"] },
                      { $eq: ["$isActive", true] },
                      { $eq: ["$isOnline", true] },
                      {
                        $or: [
                          { $eq: ["$locationStatus", "verified"] },
                          {
                            $eq: [
                              { $type: "$locationStatus" },
                              "missing",
                            ],
                          },
                        ],
                      },
                      { $gt: ["$_availableMealCount", 0] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            lowestEligibleStartingPrice: {
              $min: {
                $cond: [
                  { $gt: ["$_availableMealCount", 0] },
                  "$_startingPrice",
                  null,
                ],
              },
            },
          },
        },
        { $project: { _id: 0 } },
      ]),
    ]);

    console.info("tiffin_discovery", {
      ...summary,
      statusGroups,
      radiusEligibility: radiusEligibility.withinRadius
        ? radiusEligibility
        : {
            withinRadius: 0,
            approved: 0,
            approvedAndActive: 0,
            approvedActiveAndOnline: 0,
            locationEligible: 0,
            eligibleWithAvailableMeals: 0,
            lowestEligibleStartingPrice: null,
          },
    });
  } catch (error) {
    console.error("tiffin_discovery_diagnostics_failed", {
      radiusKm,
      serviceAreaCovered,
      errorName: error?.name || "Error",
      errorCode: error?.code || "UNKNOWN",
    });
    console.info("tiffin_discovery", summary);
  }
};

// ─── Helper: Send OTP (mock) ──────────────────────────────
// In production, integrate with SMS/email gateway.
const sendOtpService = () => {
  // Simulate success
  return true;
};

export const getSettlements = async (req, res) => {
  try {
    const settlements = await VendorSettlement.find({
      vendorId: req.user._id,
      vendorType: "tiffinHouse",
    })
      .select("-attempts.linkedAccountId")
      .populate("orderId", "orderNumber status createdAt")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.status(200).json({
      success: true,
      data: settlements.map((settlement) => ({
        ...settlement,
        grossAmountPaise:
          settlement.grossAmountPaise ?? toPaise(settlement.grossAmount),
        commissionPaise:
          settlement.commissionPaise ?? toPaise(settlement.commission),
        refundAmountPaise:
          settlement.refundAmountPaise ?? toPaise(settlement.refundAmount || 0),
        vendorRefundAmountPaise:
          settlement.vendorRefundAmountPaise ??
          toPaise(settlement.vendorRefundAmount || 0),
        netPayablePaise:
          settlement.netPayablePaise ?? toPaise(settlement.netPayable),
      })),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Temporary OTP store (use Redis in production)
const otpStore = new Map(); // key: phone/email, value: { otp, expires }

const createUserNotification = async (
  req,
  {
    recipientId,
    senderId,
    senderType = "system",
    senderName = "",
    title,
    message,
    type = "order",
    data = {},
  },
) => {
  const notification = await Notification.create({
    sender: {
      id: senderId || req.user._id,
      type: senderType,
      name: senderName,
    },
    title,
    message,
    type,
    audience: { type: "users", userIds: [recipientId] },
    action: { label: "", url: "" },
  });
  req.app
    .get("io")
    ?.to(`user:${recipientId}`)
    .emit("notification:new", {
      ...notification.toObject(),
      data,
    });
  return notification;
};

const transitionHouseOrder = async (order, nextStatus, extraUpdate = {}) => {
  const transitions = {
    placed: ["confirmed", "rejected", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["ready_for_pickup", "cancelled"],
    ready_for_pickup: ["rider_assigned", "cancelled"],
    rider_assigned: ["picked_up", "cancelled"],
    picked_up: ["on_the_way", "delivered"],
    on_the_way: ["delivered"],
  };
  if (!transitions[order.status]?.includes(nextStatus)) {
    return null;
  }
  const timelineField = {
    confirmed: "confirmedAt",
    preparing: "preparationStartedAt",
    ready_for_pickup: "readyAt",
    picked_up: "pickedUpAt",
    on_the_way: "onTheWayAt",
    delivered: "deliveredAt",
  }[nextStatus];
  const update = {
    status: nextStatus,
    ...extraUpdate,
  };
  if (timelineField) update[`timeline.${timelineField}`] = new Date();
  return Order.findOneAndUpdate(
    {
      _id: order._id,
      vendor: order.vendor,
      vendorType: "tiffinHouse",
      status: order.status,
    },
    { $set: update },
    { returnDocument: "after", runValidators: true },
  );
};

// ─── AUTH CONTROLLERS ──────────────────────────────────────

// sendOtp
export const sendOtp = async (req, res) => {
  try {
    const { phone, email } = req.body;
    const identifier = phone || email;
    if (!identifier) {
      return res
        .status(400)
        .json({ success: false, message: "Phone or email required" });
    }

    // Check if user exists (optional – we send OTP for both login and registration)
    // We'll still send OTP regardless

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + 5 * 60 * 1000; // 5 min
    otpStore.set(identifier, { otp, expires });
    // ADD THIS
    if (process.env.NODE_ENV !== "production") {
      console.log("================================");
      console.log("🍱 FOODMITRA TIFFIN HOUSE OTP");
      console.log("Phone/Email:", identifier);
      console.log("Generated OTP:", otp);
      console.log("Expires in: 5 minutes");
      console.log("================================");
    }

    const sent = sendOtpService();
    if (!sent) {
      return res
        .status(500)
        .json({ success: false, message: "Failed to send OTP" });
    }

    res.status(200).json({ success: true, message: "OTP sent successfully" });
  } catch (error) {
    console.error("[tiffin-house:otp-send] Failed", {
      errorName: error.name,
      errorCode: error.code,
    });
    res.status(500).json({ success: false, message: error.message });
  }
};

// verifyOtp
export const verifyOtp = async (req, res) => {
  try {
    const { phone, email, otp } = req.body;
    const identifier = phone || email;
    if (!identifier || !otp) {
      return res
        .status(400)
        .json({ success: false, message: "Identifier and OTP required" });
    }

    const stored = otpStore.get(identifier);
    if (!stored || stored.otp !== otp || Date.now() > stored.expires) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid or expired OTP" });
    }

    // Find or create user
    const identity = phone ? { phone } : { email: String(email).toLowerCase() };
    let tiffinHouse = await TiffinHouse.findOne(identity);
    if (!tiffinHouse) {
      tiffinHouse = new TiffinHouse({
        ...identity,
      });
    }
    if (!tiffinHouse.approvalStatus) {
      tiffinHouse.approvalStatus = "pending";
    }
    if (phone) tiffinHouse.isPhoneVerified = true;
    await tiffinHouse.save();

    // Generate JWT
    const secret = process.env.JWT_HOUSE_TIFFIN_SECRET;
    if (!secret) {
      throw new Error("JWT_HOUSE_TIFFIN_SECRET is not configured");
    }
    const token = jwt.sign(
      { id: tiffinHouse._id, type: "houseTiffin", role: "tiffinHouse" },
      secret,
      { expiresIn: "30d" },
    );

    // Clear OTP
    otpStore.delete(identifier);

    res.status(200).json({
      success: true,
      token,
      user: {
        id: tiffinHouse._id,
        email: tiffinHouse.email,
        phone: tiffinHouse.phone,
        isPhoneVerified: tiffinHouse.isPhoneVerified,
        businessName: tiffinHouse.businessName,
        ownerFirstName: tiffinHouse.ownerFirstName,
        approvalStatus: tiffinHouse.approvalStatus,
        rejectionReason: tiffinHouse.rejectionReason,
        name:
          `${tiffinHouse.ownerFirstName} ${tiffinHouse.ownerLastName}`.trim() ||
          "",
        hasProfile: Boolean(
          tiffinHouse.ownerFirstName && tiffinHouse.businessName,
        ),
      },
      message: "Login successful",
    });
  } catch (error) {
    console.error("[tiffin-house:otp-verify] Failed", {
      errorName: error.name,
      errorCode: error.code,
    });
    res.status(500).json({ success: false, message: error.message });
  }
};

// resendOtp
export const resendOtp = async (req, res) => {
  try {
    const { phone, email } = req.body;
    const identifier = phone || email;
    if (!identifier) {
      return res
        .status(400)
        .json({ success: false, message: "Phone or email required" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + 5 * 60 * 1000;
    otpStore.set(identifier, { otp, expires });
    // ADD THIS
    if (process.env.NODE_ENV !== "production") {
      console.log("🍱 FOODMITRA RESEND OTP:", otp);
      console.log("Phone/Email:", identifier);
    }

    const sent = sendOtpService();
    if (!sent) {
      return res
        .status(500)
        .json({ success: false, message: "Failed to send OTP" });
    }

    res.status(200).json({ success: true, message: "OTP resent successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// logout
export const logout = async (req, res) => {
  // JWT is stateless; client discards token.
  res.status(200).json({ success: true, message: "Logged out successfully" });
};

// ─── PROFILE CONTROLLERS ────────────────────────────────────

// createProfile (complete profile after OTP login)
export const createProfile = async (req, res) => {
  try {
    const userId = req.user._id;
    const {
      ownerFirstName,
      ownerLastName,
      businessName,
      email,
      address,
      location,
    } = req.body;

    const normalizedOwnerFirstName =
      typeof ownerFirstName === "string" ? ownerFirstName.trim() : "";
    const normalizedBusinessName =
      typeof businessName === "string" ? businessName.trim() : "";
    const normalizedAddress =
      typeof address === "string" ? { addressLine: address.trim() } : address;
    const addressLine =
      typeof normalizedAddress?.addressLine === "string"
        ? normalizedAddress.addressLine.trim()
        : "";
    const latitude = Number(location?.lat);
    const longitude = Number(location?.lng);
    if (
      !normalizedOwnerFirstName ||
      !normalizedBusinessName ||
      !addressLine ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Owner name, business name, address, and valid kitchen coordinates are required",
      });
    }

    const tiffinHouse = await TiffinHouse.findById(userId);
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    tiffinHouse.ownerFirstName = normalizedOwnerFirstName;
    tiffinHouse.ownerLastName =
      typeof ownerLastName === "string" ? ownerLastName.trim() : "";
    tiffinHouse.businessName = normalizedBusinessName;
    if (email) tiffinHouse.email = email;
    tiffinHouse.address = { ...normalizedAddress, addressLine };
    if (!tiffinHouse.approvalStatus) {
      tiffinHouse.approvalStatus = "pending";
    }
    tiffinHouse.location = {
      type: "Point",
      coordinates: [longitude, latitude],
    };
    tiffinHouse.latitude = latitude;
    tiffinHouse.longitude = longitude;
    tiffinHouse.locationStatus = "submitted";
    tiffinHouse.locationUpdatedAt = new Date();

    await tiffinHouse.save();
    await createAdminEventNotification({
      dedupeKey: `tiffin-house-registration:${tiffinHouse._id}`,
      senderId: tiffinHouse._id,
      senderType: "vendor",
      senderName: normalizedBusinessName,
      title: "New Tiffin House registration",
      message: `${normalizedBusinessName} is waiting for approval.`,
      type: "vendor",
      relatedEntityId: tiffinHouse._id,
      relatedEntityType: "tiffinHouse",
    });

    res
      .status(201)
      .json({ success: true, message: "Profile created", data: tiffinHouse });
  } catch (error) {
    console.error("[tiffin-house:profile-create] Failed", {
      accountId: req.user?._id?.toString(),
      errorName: error.name,
      errorCode: error.code,
    });
    res.status(500).json({ success: false, message: error.message });
  }
};

// getProfile
export const getProfile = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "-password",
    );
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    res.status(200).json({ success: true, data: tiffinHouse });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// updateProfile
export const updateProfile = async (req, res) => {
  try {
    const allowedFields = [
      "ownerFirstName",
      "ownerLastName",
      "email",
      "businessName",
      "description",
      "address",
      "profileImage",
    ];
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => Object.hasOwn(req.body, field))
        .map((field) => [field, req.body[field]]),
    );
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one bank detail field is required",
      });
    }
    if (typeof updates.address === "string") {
      updates.address = { addressLine: updates.address };
    }

    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      { $set: updates, updatedAt: Date.now() },
      { returnDocument: "after", runValidators: true },
    ).select("-password");

    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    res
      .status(200)
      .json({ success: true, message: "Profile updated", data: tiffinHouse });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// uploadProfileImage (assumes multer has uploaded file to req.file)
export const uploadProfileImage = async (req, res) => {
  try {
    if (!req.file?.url) {
      return res
        .status(400)
        .json({ success: false, message: "Upload a profile image file" });
    }

    const previous = await TiffinHouse.findById(req.user._id).select(
      "profileImage",
    );
    if (previous?.profileImage) {
      await createUploadStorage().delete(previous.profileImage);
    }
    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      { profileImage: req.file.url, updatedAt: Date.now() },
      { returnDocument: "after" },
    );

    res.status(200).json({
      success: true,
      message: "Profile image uploaded",
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// deleteProfileImage
export const deleteProfileImage = async (req, res) => {
  try {
    const previous = await TiffinHouse.findById(req.user._id).select(
      "profileImage",
    );
    if (previous?.profileImage) {
      await createUploadStorage().delete(previous.profileImage);
    }
    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      { $unset: { profileImage: "" }, updatedAt: Date.now() },
      { returnDocument: "after" },
    );
    res.status(200).json({
      success: true,
      message: "Profile image removed",
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── LOCATION & ADDRESS ─────────────────────────────────────

// updateLocation (coordinates)
export const updateLocation = async (req, res) => {
  try {
    const { lat, lng } = req.body;
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid latitude and longitude required",
      });
    }

    const existingHouse = await TiffinHouse.findById(req.user._id);
    if (!existingHouse) {
      return res.status(404).json({ success: false, message: "Tiffin House not found" });
    }
    const currentCoordinates = existingHouse.location?.coordinates;
    const hasCurrentCoordinates =
      Array.isArray(currentCoordinates) &&
      currentCoordinates.length === 2 &&
      typeof currentCoordinates[0] === "number" &&
      Number.isFinite(currentCoordinates[0]) &&
      typeof currentCoordinates[1] === "number" &&
      Number.isFinite(currentCoordinates[1]);
    const locationChanged =
      !hasCurrentCoordinates ||
      currentCoordinates[0] !== longitude ||
      currentCoordinates[1] !== latitude;
    const locationUpdate = {
      location: { type: "Point", coordinates: [longitude, latitude] },
      latitude,
      longitude,
      updatedAt: Date.now(),
    };
    if (locationChanged) {
      locationUpdate.locationStatus = "submitted";
      locationUpdate.locationUpdatedAt = new Date();
    }

    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      { $set: locationUpdate },
      { returnDocument: "after", runValidators: true },
    );
    if (!tiffinHouse) {
      return res.status(404).json({ success: false, message: "Tiffin House not found" });
    }

    res
      .status(200)
      .json({ success: true, message: "Location updated", data: tiffinHouse });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// getLocation
export const getLocation = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "location",
    );
    res.status(200).json({ success: true, data: tiffinHouse.location });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// updateAddress
export const updateAddress = async (req, res) => {
  try {
    const address = req.body?.address || req.body;
    if (!address || typeof address !== "object") {
      return res.status(400).json({
        success: false,
        message: "Valid address data required",
      });
    }
    const addressLine =
      (typeof address.addressLine === "string" && address.addressLine.trim()) ||
      (typeof address.fullAddress === "string" && address.fullAddress.trim()) ||
      "";
    if (!addressLine) {
      return res.status(400).json({
        success: false,
        message: "Full address is required",
      });
    }
    const allowedFields = [
      "addressLine",
      "fullAddress",
      "houseNumber",
      "street",
      "area",
      "locality",
      "landmark",
      "city",
      "state",
      "pincode",
      "country",
    ];
    const normalizedAddress = {};
    for (const field of allowedFields) {
      if (!Object.hasOwn(address, field)) continue;
      if (typeof address[field] !== "string") {
        return res.status(400).json({
          success: false,
          message: `Address field "${field}" must be text`,
        });
      }
      normalizedAddress[field] = address[field].trim();
    }
    normalizedAddress.addressLine = addressLine;
    normalizedAddress.fullAddress =
      normalizedAddress.fullAddress || addressLine;
    const existingHouse = await TiffinHouse.findById(req.user._id);
    if (!existingHouse) {
      return res.status(404).json({ success: false, message: "Tiffin House not found" });
    }
    const addressChanged = Object.entries(normalizedAddress).some(
      ([field, value]) => (existingHouse.address?.[field] || "") !== value,
    );
    const addressUpdate = {
      ...Object.fromEntries(
        Object.entries(normalizedAddress).map(([field, value]) => [
          `address.${field}`,
          value,
        ]),
      ),
      updatedAt: Date.now(),
    };
    if (addressChanged) {
      addressUpdate.locationStatus = "submitted";
      addressUpdate.locationUpdatedAt = new Date();
    }
    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      { $set: addressUpdate },
      { returnDocument: "after", runValidators: true },
    );
    if (!tiffinHouse) {
      return res.status(404).json({ success: false, message: "Tiffin House not found" });
    }
    res
      .status(200)
      .json({ success: true, message: "Address updated", data: tiffinHouse });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// getAddress
export const getAddress = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "address",
    );
    res.status(200).json({ success: true, data: tiffinHouse.address });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── KITCHEN CONTROLLERS ────────────────────────────────────
// (We'll treat kitchen as part of TiffinHouse – simple wrappers)

export const createKitchen = async (req, res) => {
  // Update business details – reuse updateProfile
  res
    .status(200)
    .json({ success: true, message: "Kitchen setup done via profile" });
};

export const updateKitchen = async (req, res) => {
  // Similar to updateProfile – maybe update businessName, description, etc.
  res.status(200).json({ success: true, message: "Kitchen updated" });
};

export const getKitchen = async (req, res) => {
  const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
    "businessName description address",
  );
  res.status(200).json({ success: true, data: tiffinHouse });
};

// ─── TIFFIN (MENU) CONTROLLERS ─────────────────────────────

// createTiffin
export const createTiffin = async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      image,
      category,
      isAvailable,
      mealType,
      isSubscriptionItem,
      calories,
      preparationTime,
    } = req.body;
    const numericPrice = Number(price);
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !Number.isFinite(numericPrice) ||
      numericPrice <= 0
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Name and price are required" });
    }

    const houseExists = await TiffinHouse.exists({
      _id: req.user._id,
      approvalStatus: "approved",
      isActive: true,
    });
    if (!houseExists) {
      return res.status(403).json({
        success: false,
        message: "Only active, approved Tiffin Houses can add meals",
      });
    }

    const tiffin = new Tiffin({
      tiffinHouse: req.user._id,
      name: name.trim(),
      description: typeof description === "string" ? description.trim() : "",
      price: numericPrice,
      image: typeof image === "string" ? image.trim() : "",
      category,
      isAvailable,
      mealType,
      isSubscriptionItem,
      calories,
      preparationTime,
    });

    await tiffin.save();
    res
      .status(201)
      .json({ success: true, message: "Tiffin created", data: tiffin });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// getMyTiffins
export const getMyTiffins = async (req, res) => {
  try {
    const tiffins = await Tiffin.find({ tiffinHouse: req.user._id }).sort({
      createdAt: -1,
    });
    res.status(200).json({ success: true, data: tiffins });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// getTiffinById
export const getTiffinById = async (req, res) => {
  try {
    const { id } = req.params;
    const tiffin = await Tiffin.findOne({ _id: id, tiffinHouse: req.user._id });
    if (!tiffin) {
      return res
        .status(404)
        .json({ success: false, message: "Tiffin not found" });
    }
    res.status(200).json({ success: true, data: tiffin });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// updateTiffin
export const updateTiffin = async (req, res) => {
  try {
    const { id } = req.params;
    const allowedFields = [
      "name",
      "description",
      "price",
      "image",
      "category",
      "isAvailable",
      "mealType",
      "isSubscriptionItem",
      "calories",
      "preparationTime",
    ];
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => Object.hasOwn(req.body, field))
        .map((field) => [field, req.body[field]]),
    );
    if (Object.hasOwn(updates, "name")) {
      if (typeof updates.name !== "string" || !updates.name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Meal name cannot be empty",
        });
      }
      updates.name = updates.name.trim();
    }
    if (Object.hasOwn(updates, "price")) {
      updates.price = Number(updates.price);
      if (!Number.isFinite(updates.price) || updates.price <= 0) {
        return res.status(400).json({
          success: false,
          message: "Price must be greater than zero",
        });
      }
    }
    const tiffin = await Tiffin.findOneAndUpdate(
      { _id: id, tiffinHouse: req.user._id },
      { $set: updates, updatedAt: Date.now() },
      { returnDocument: "after", runValidators: true },
    );
    if (!tiffin) {
      return res
        .status(404)
        .json({ success: false, message: "Tiffin not found" });
    }
    res
      .status(200)
      .json({ success: true, message: "Tiffin updated", data: tiffin });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// deleteTiffin
export const deleteTiffin = async (req, res) => {
  try {
    const { id } = req.params;
    const tiffin = await Tiffin.findOneAndUpdate(
      { _id: id, tiffinHouse: req.user._id },
      { $set: { isAvailable: false, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
    if (!tiffin) {
      return res
        .status(404)
        .json({ success: false, message: "Tiffin not found" });
    }
    res.status(200).json({
      success: true,
      message: "Tiffin deactivated",
      data: tiffin,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// toggleTiffinAvailability
export const toggleTiffinAvailability = async (req, res) => {
  try {
    const { id } = req.params;
    const tiffin = await Tiffin.findOne({ _id: id, tiffinHouse: req.user._id });
    if (!tiffin) {
      return res
        .status(404)
        .json({ success: false, message: "Tiffin not found" });
    }
    tiffin.isAvailable = !tiffin.isAvailable;
    await tiffin.save();
    res.status(200).json({
      success: true,
      message: `Tiffin ${tiffin.isAvailable ? "enabled" : "disabled"}`,
      data: tiffin,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── DAILY MENU ─────────────────────────────────────────────

// setDailyMenu – create or update menu for a specific date
export const setDailyMenu = async (req, res) => {
  try {
    const { date, items } = req.body;
    if (!date) {
      return res
        .status(400)
        .json({ success: false, message: "Date is required" });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: "At least one menu item required" });
    }

    const dateObj = new Date(date);
    dateObj.setHours(0, 0, 0, 0);

    const updatedMenu = await DailyMenu.findOneAndUpdate(
      { vendorId: req.user._id, date: dateObj },
      { items, updatedAt: Date.now() },
      { returnDocument: "after", upsert: true, runValidators: true },
    );

    res
      .status(200)
      .json({ success: true, message: "Daily menu saved", data: updatedMenu });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// getDailyMenu – get menu for a specific date (or today)
export const getDailyMenu = async (req, res) => {
  try {
    const { date } = req.query;
    let targetDate = new Date();
    if (date) {
      targetDate = new Date(date);
    }
    targetDate.setHours(0, 0, 0, 0);

    const menu = await DailyMenu.findOne({
      vendorId: req.user._id,
      date: targetDate,
    });
    if (!menu) {
      return res
        .status(404)
        .json({ success: false, message: "No menu for this date" });
    }
    res.status(200).json({ success: true, data: menu });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── MEAL TIMINGS & WEEKLY AVAILABILITY ────────────────────

export const updateMealTimings = async (req, res) => {
  try {
    const { breakfast, lunch, dinner } = req.body;
    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    const isValidTiming = (timing) =>
      timing &&
      typeof timing.start === "string" &&
      typeof timing.end === "string" &&
      ((timing.start === "" && timing.end === "") ||
        (timePattern.test(timing.start) &&
          timePattern.test(timing.end) &&
          timing.start < timing.end));
    if (![breakfast, lunch, dinner].every(isValidTiming)) {
      return res.status(400).json({
        success: false,
        message: "Meal timings must use valid 24-hour start and end times",
      });
    }
    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      { mealTimings: { breakfast, lunch, dinner }, updatedAt: Date.now() },
      { returnDocument: "after" },
    );
    res.status(200).json({
      success: true,
      message: "Meal timings updated",
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateWeeklyAvailability = async (req, res) => {
  try {
    const dayKeys = [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ];
    if (!dayKeys.every((day) => typeof req.body[day] === "boolean")) {
      return res.status(400).json({
        success: false,
        message: "Weekly availability must provide a boolean for every day",
      });
    }
    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      {
        weeklyAvailability: Object.fromEntries(
          dayKeys.map((day) => [day, req.body[day]]),
        ),
        updatedAt: Date.now(),
      },
      { returnDocument: "after" },
    );
    res.status(200).json({
      success: true,
      message: "Weekly availability updated",
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── KYC ─────────────────────────────────────────────────────

export const uploadKyc = async (req, res) => {
  try {
    const {
      panNumber,
      panImage,
      aadhaarNumber,
      aadhaarImage,
      gstNumber,
      businessLicense,
    } = req.body;
    const tiffinHouse = await TiffinHouse.findById(req.user._id);
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    tiffinHouse.kyc = {
      panNumber,
      panImage,
      aadhaarNumber,
      aadhaarImage,
      gstNumber,
      businessLicense,
      status: "pending",
      submittedAt: new Date(),
    };
    await tiffinHouse.save();

    res.status(200).json({
      success: true,
      message: "KYC submitted for verification",
      data: tiffinHouse.kyc,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getKycStatus = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select("kyc");
    res.status(200).json({ success: true, data: tiffinHouse.kyc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateKyc = async (req, res) => {
  try {
    const updates = req.body;
    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      { $set: { kyc: updates }, updatedAt: Date.now() },
      { returnDocument: "after" },
    );
    res
      .status(200)
      .json({ success: true, message: "KYC updated", data: tiffinHouse.kyc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── BANK DETAILS ──────────────────────────────────────────

const sanitizeBankDetails = (bankDetails) => {
  if (!bankDetails) return null;
  const details = bankDetails.toObject?.() || bankDetails;
  const accountNumber = String(
    bankDetails.accountNumber || details.accountNumber || "",
  ).replace(/\s/g, "");
  const safeDetails = { ...details };
  delete safeDetails.accountNumber;
  return {
    ...safeDetails,
    ...maskBankAccountNumber(accountNumber),
  };
};

const sanitizePayout = (payout) => {
  if (!payout) return null;
  const details = payout.toObject?.() || payout;
  const safeDetails = { ...details };
  delete safeDetails.bankDetails;
  return safeDetails;
};

const isValidBankAccount = (accountNumber) =>
  /^\d{6,18}$/.test(String(accountNumber || "").replace(/\s/g, ""));

const normalizeIfsc = (ifscCode) => String(ifscCode || "").trim().toUpperCase();

const isValidIfsc = (ifscCode) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode);

export const addBankDetails = async (req, res) => {
  try {
    const { accountHolderName, bankName, accountNumber, ifscCode, upiId } =
      req.body;
    const normalizedHolderName =
      typeof accountHolderName === "string" ? accountHolderName.trim() : "";
    const normalizedAccountNumber =
      typeof accountNumber === "string" ? accountNumber.replace(/\s/g, "") : "";
    const normalizedIfsc = normalizeIfsc(ifscCode);
    if (!normalizedHolderName || !normalizedAccountNumber || !normalizedIfsc) {
      return res.status(400).json({
        success: false,
        message: "Account holder, account number and IFSC are required",
      });
    }
    if (!isValidBankAccount(normalizedAccountNumber) || !isValidIfsc(normalizedIfsc)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid account number and IFSC code",
      });
    }
    if (!isBankAccountEncryptionConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Bank account updates are unavailable until encryption is configured",
      });
    }
    const tiffinHouse = await TiffinHouse.findByIdAndUpdate(
      req.user._id,
      {
        bankDetails: {
          accountHolderName: normalizedHolderName,
          bankName: typeof bankName === "string" ? bankName.trim() : "",
          accountNumber: normalizedAccountNumber,
          ifscCode: normalizedIfsc,
          upiId: typeof upiId === "string" ? upiId.trim() : "",
          isVerified: false,
        },
        razorpayLinkedAccountId: "",
        razorpayLinkedAccountVerified: false,
        razorpayRouteStatus: "not_submitted",
        razorpayRouteStatusReason:
          "Bank details changed; associate and verify the updated settlement account.",
        razorpayRouteCheckedAt: null,
        razorpayRouteVerifiedAt: null,
        razorpayRouteCreatedAt: null,
        updatedAt: Date.now(),
      },
      { returnDocument: "after" },
    );
    res.status(200).json({
      success: true,
      message: "Bank details added",
      data: sanitizeBankDetails({
        ...(tiffinHouse.bankDetails?.toObject?.() || tiffinHouse.bankDetails || {}),
        accountNumber: normalizedAccountNumber,
      }),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateBankDetails = async (req, res) => {
  try {
    const allowedFields = [
      "accountHolderName",
      "bankName",
      "accountNumber",
      "ifscCode",
      "upiId",
    ];
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => Object.hasOwn(req.body, field))
        .map((field) => [field, req.body[field]]),
    );
    if (
      Object.entries(updates).some(
        ([field, value]) => field !== "accountNumber" && typeof value !== "string",
      ) ||
      (Object.hasOwn(updates, "accountHolderName") &&
        !updates.accountHolderName.trim()) ||
      (Object.hasOwn(updates, "accountNumber") &&
        typeof updates.accountNumber !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Bank detail fields must be valid text values",
      });
    }
    if (
      (Object.hasOwn(updates, "accountNumber") &&
        !isValidBankAccount(updates.accountNumber)) ||
      (Object.hasOwn(updates, "ifscCode") &&
        !isValidIfsc(normalizeIfsc(updates.ifscCode)))
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid account number and IFSC code",
      });
    }
    if (!isBankAccountEncryptionConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Bank account updates are unavailable until encryption is configured",
      });
    }
    if (Object.hasOwn(updates, "accountNumber")) {
      updates.accountNumber = String(updates.accountNumber).replace(/\s/g, "");
    }
    if (Object.hasOwn(updates, "ifscCode")) {
      updates.ifscCode = normalizeIfsc(updates.ifscCode);
    }
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "+bankDetails.accountNumber",
    );
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    tiffinHouse.bankDetails = {
      ...(tiffinHouse.bankDetails?.toObject?.() || tiffinHouse.bankDetails || {}),
      ...updates,
      isVerified: false,
    };
    tiffinHouse.razorpayLinkedAccountId = "";
    tiffinHouse.razorpayLinkedAccountVerified = false;
    tiffinHouse.razorpayRouteStatus = "not_submitted";
    tiffinHouse.razorpayRouteStatusReason =
      "Bank details changed; associate and verify the updated settlement account.";
    tiffinHouse.razorpayRouteCheckedAt = null;
    tiffinHouse.razorpayRouteVerifiedAt = null;
    tiffinHouse.razorpayRouteCreatedAt = null;
    await tiffinHouse.save();
    res.status(200).json({
      success: true,
      message: "Bank details updated",
      data: sanitizeBankDetails(tiffinHouse.bankDetails),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getBankDetails = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "+bankDetails.accountNumber",
    );
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    res
      .status(200)
      .json({ success: true, data: sanitizeBankDetails(tiffinHouse.bankDetails) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── ONLINE STATUS ─────────────────────────────────────────

export const updateOnlineStatus = async (req, res) => {
  try {
    const { isOnline } = req.body;
    if (typeof isOnline !== "boolean") {
      return res
        .status(400)
        .json({ success: false, message: "isOnline must be a boolean" });
    }
    const filter = { _id: req.user._id };
    if (isOnline) {
      filter.approvalStatus = "approved";
      filter.isActive = true;
    }
    const tiffinHouse = await TiffinHouse.findOneAndUpdate(
      filter,
      { isOnline, updatedAt: Date.now() },
      { returnDocument: "after" },
    );
    if (!tiffinHouse) {
      const existing = await TiffinHouse.findById(req.user._id).select(
        "isActive",
      );
      if (!existing) {
        return res
          .status(404)
          .json({ success: false, message: "User not found" });
      }
      return res.status(403).json({
        success: false,
        message: "Only active, approved Tiffin Houses can go online",
      });
    }
    res.status(200).json({
      success: true,
      message: `Online status set to ${isOnline}`,
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getOnlineStatus = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "isOnline",
    );
    res.status(200).json({ success: true, data: tiffinHouse.isOnline });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── ORDERS ──────────────────────────────────────────────────

// getNewOrders (pending)
export const getNewOrders = async (req, res) => {
  try {
    const orders = await Order.find({
      vendor: req.user._id,
      vendorType: "tiffinHouse",
      status: "placed",
    })
      .populate("customer", "name phone")
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// getMyOrders (all orders)
export const getMyOrders = async (req, res) => {
  try {
    const { status, limit = 50, page = 1 } = req.query;
    const filter = { vendor: req.user._id, vendorType: "tiffinHouse" };
    if (status) filter.status = status;

    const orders = await Order.find(filter)
      .populate("customer", "name phone")
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));
    const total = await Order.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: orders,
      total,
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// getOrderById
export const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    const order = await Order.findOne({
      _id: id,
      vendor: req.user._id,
      vendorType: "tiffinHouse",
    })
      .populate("customer", "name phone email")
      .populate("items.product", "name price image");
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// acceptOrder
export const acceptOrder = async (req, res) => {
  try {
    const { id } = req.params;
    let order = await Order.findOne({
      _id: id,
      vendor: req.user._id,
      vendorType: "tiffinHouse",
      status: "placed",
    });
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found or not pending" });
    }

    if (order.parentOrderId) {
      const transitioned = await transitionParentedSubOrder({
        orderId: order._id,
        parentOrderId: order.parentOrderId,
        vendorId: req.user._id,
        vendorType: "tiffinHouse",
        expectedStatus: "placed",
        status: "confirmed",
        deadlineAfter: new Date(),
        update: { "timeline.confirmedAt": new Date() },
      });
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order is no longer available for acceptance",
        });
      }
      order = transitioned;
    } else {
      if (
        order.vendorAcceptanceDeadlineAt &&
        order.vendorAcceptanceDeadlineAt <= new Date()
      ) {
        return res.status(409).json({
          success: false,
          message: "Order is no longer available for acceptance",
        });
      }
      const transitioned = await transitionHouseOrder(order, "confirmed");
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order is no longer available for acceptance",
        });
      }
      order = transitioned;
    }
    if (order.financialSnapshot?.commissionPaise === undefined) {
      const [tiffinHouse, financialConfig] = await Promise.all([
        TiffinHouse.findById(req.user._id).select("commissionOverrideBps"),
        getFinancialSettingsAt(order.createdAt || new Date()),
      ]);
      const commissionBps =
        tiffinHouse?.commissionOverrideBps ??
        financialConfig.settings.tiffinCommissionBps;
      const commissionBasePaise = toPaise(order.pricing.itemTotal);
      const commissionPaise = calculatePercentagePaise(
        commissionBasePaise,
        commissionBps,
      );
      const vendorPayablePaise = Math.max(
        commissionBasePaise - commissionPaise,
        0,
      );
      order.commission = {
        percentage: commissionBps / 100,
        amount: fromPaise(commissionPaise),
        vendorEarning: fromPaise(vendorPayablePaise),
      };
      order.financialSnapshot = {
        ...order.financialSnapshot?.toObject?.(),
        configurationVersion: financialConfig.version,
        commissionBps,
        commissionBasePaise,
        commissionPaise,
        vendorPayablePaise,
        capturedAt: new Date(),
      };
      await order.save();
    }

    // Create notification for customer
    await createUserNotification(req, {
      recipientId: order.customer,
      senderId: req.user._id,
      senderType: "vendor",
      senderName: req.user.businessName || "",
      title: "Order Accepted",
      message: `Your order #${order.orderNumber} has been accepted and is being prepared.`,
      type: "order",
      data: { orderId: order._id, status: "confirmed" },
    });

    res
      .status(200)
      .json({ success: true, message: "Order accepted", data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// rejectOrder
export const rejectOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    let order = await Order.findOne({
      _id: id,
      vendor: req.user._id,
      vendorType: "tiffinHouse",
      status: "placed",
    });
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found or not pending" });
    }

    const transitions = {
      placed: ["confirmed", "rejected", "cancelled"],
      confirmed: ["preparing", "cancelled"],
      preparing: ["ready_for_pickup", "cancelled"],
      ready_for_pickup: ["rider_assigned", "picked_up", "cancelled"],
      rider_assigned: ["picked_up", "cancelled"],
      picked_up: ["on_the_way", "delivered"],
      on_the_way: ["delivered"],
    };
    if (!transitions[order.status]?.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid transition from ${order.status} to ${status}`,
      });
    }

    const cancellation = {
      cancelledBy: "vendor",
      reason: reason || "Rejected by vendor",
      cancelledAt: new Date(),
    };
    if (order.parentOrderId) {
      const transitioned = await transitionParentedSubOrder({
        orderId: order._id,
        parentOrderId: order.parentOrderId,
        vendorId: req.user._id,
        vendorType: "tiffinHouse",
        expectedStatus: "placed",
        status: "rejected",
        update: { cancellation },
      });
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order is no longer available for rejection",
        });
      }
      order = transitioned;
    } else {
      const transitioned = await transitionHouseOrder(order, "rejected", {
        cancellation,
      });
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order is no longer available for rejection",
        });
      }
      order = transitioned;
    }
    await requestRefundForOrder(order, {
      reason: cancellation.reason,
      initiatedBy: "system",
    });

    // Notify customer
    await createUserNotification(req, {
      recipientId: order.customer,
      senderId: req.user._id,
      senderType: "vendor",
      senderName: req.user.businessName || "",
      title: "Order Rejected",
      message: `Your order #${order.orderNumber} has been rejected. Reason: ${reason || "No reason provided"}`,
      type: "order",
      data: { orderId: order._id, status: "rejected" },
    });

    res
      .status(200)
      .json({ success: true, message: "Order rejected", data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// updateOrderStatus
export const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowed = ["preparing", "ready_for_pickup"];
    if (!allowed.includes(status)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid status" });
    }

    let order = await Order.findOne({
      _id: id,
      vendor: req.user._id,
      vendorType: "tiffinHouse",
    });
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    if (order.parentOrderId) {
      const timelineKey = {
        preparing: "preparationStartedAt",
        ready_for_pickup: "readyAt",
        picked_up: "pickedUpAt",
        on_the_way: "onTheWayAt",
        delivered: "deliveredAt",
      }[status];
      const transitioned = await transitionParentedSubOrder({
        orderId: order._id,
        parentOrderId: order.parentOrderId,
        vendorId: req.user._id,
        vendorType: "tiffinHouse",
        expectedStatus: order.status,
        status,
        update: timelineKey ? { [`timeline.${timelineKey}`]: new Date() } : {},
      });
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order changed; refresh and retry",
        });
      }
      order = transitioned;
    } else {
      const transitioned = await transitionHouseOrder(order, status);
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order changed; refresh and retry",
        });
      }
      order = transitioned;
    }

    // If delivered, create transaction
    if (status === "delivered") {
      await releaseSettlementForDeliveredOrder(order._id);
      const earnedPaise = toPaise(
        order.commission?.vendorEarning ?? order.pricing.itemTotal,
      );
      const existingTransaction = await Transaction.findOne({
        order: order._id,
        type: "credit",
      });
      if (!existingTransaction) {
        const idempotencyKey = `tiffin-order-credit:${String(order._id)}`;
        try {
          await Transaction.findOneAndUpdate(
            { idempotencyKey },
            {
              $setOnInsert: {
                idempotencyKey,
                tiffinHouse: req.user._id,
                order: order._id,
                amount: fromPaise(earnedPaise),
                amountPaise: earnedPaise,
                financialSnapshot: order.financialSnapshot,
                type: "credit",
                description: `Order #${order.orderNumber} delivered`,
                status: "completed",
              },
            },
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
          );
        } catch (error) {
          if (error?.code !== 11000) throw error;
          if (!(await Transaction.exists({ idempotencyKey }))) throw error;
        }
      }

      const [earningStats] = await Transaction.aggregate([
        { $match: { tiffinHouse: req.user._id, status: "completed" } },
        {
          $group: {
            _id: null,
            totalOrders: {
              $sum: { $cond: [{ $eq: ["$type", "credit"] }, 1, 0] },
            },
            credits: {
              $sum: { $cond: [{ $eq: ["$type", "credit"] }, "$amount", 0] },
            },
            debits: {
              $sum: { $cond: [{ $eq: ["$type", "debit"] }, "$amount", 0] },
            },
          },
        },
      ]);
      await TiffinHouse.updateOne(
        { _id: req.user._id },
        {
          $set: {
            totalOrders: earningStats?.totalOrders || 0,
            totalEarnings: Math.max(
              Number(earningStats?.credits || 0) -
                Number(earningStats?.debits || 0),
              0,
            ),
          },
        },
      );
    }

    // Create notification
    await createUserNotification(req, {
      recipientId: order.customer,
      senderId: req.user._id,
      senderType: "vendor",
      senderName: req.user.businessName || "",
      title: `Order ${status.replace(/_/g, " ")}`,
      message: `Your order #${order.orderNumber} is now ${status.replace(/_/g, " ")}.`,
      type: "order",
      data: { orderId: order._id, status },
    });

    res.status(200).json({
      success: true,
      message: `Order status updated to ${status}`,
      data: order,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// cancelOrder (by tiffin house)
export const cancelOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    let order = await Order.findOne({
      _id: id,
      vendor: req.user._id,
      vendorType: "tiffinHouse",
    });
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    if (order.status !== "placed") {
      return res.status(400).json({
        success: false,
        message: "Only unaccepted orders may be cancelled",
      });
    }

    const cancellation = {
      cancelledBy: "vendor",
      reason: reason || "Cancelled by vendor",
      cancelledAt: new Date(),
    };
    if (order.parentOrderId) {
      const transitioned = await transitionParentedSubOrder({
        orderId: order._id,
        parentOrderId: order.parentOrderId,
        vendorId: req.user._id,
        vendorType: "tiffinHouse",
        expectedStatus: "placed",
        status: "cancelled",
        update: { cancellation },
      });
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order is no longer available for cancellation",
        });
      }
      order = transitioned;
    } else {
      const transitioned = await transitionHouseOrder(order, "cancelled", {
        cancellation,
      });
      if (!transitioned) {
        return res.status(409).json({
          success: false,
          message: "Order is no longer available for cancellation",
        });
      }
      order = transitioned;
    }
    await requestRefundForOrder(order, {
      reason: cancellation.reason,
      initiatedBy: "system",
    });

    await createUserNotification(req, {
      recipientId: order.customer,
      senderId: req.user._id,
      senderType: "vendor",
      senderName: req.user.businessName || "",
      title: "Order Cancelled",
      message: `Your order #${order.orderNumber} has been cancelled by the vendor.`,
      type: "order",
      data: { orderId: order._id, status: "cancelled" },
    });

    res
      .status(200)
      .json({ success: true, message: "Order cancelled", data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── SUBSCRIPTION PLANS ────────────────────────────────────

export const createSubscriptionPlan = async (req, res) => {
  try {
    const { name, description, price, duration, mealsPerDay, includes } =
      req.body;
    const numericPrice = Number(price);
    const numericDuration = Number(duration);
    const numericMealsPerDay = Number(mealsPerDay ?? 1);
    const normalizedIncludes = includes ?? [];
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !Number.isFinite(numericPrice) ||
      numericPrice <= 0 ||
      !Number.isInteger(numericDuration) ||
      numericDuration <= 0 ||
      !Number.isInteger(numericMealsPerDay) ||
      numericMealsPerDay <= 0 ||
      !Array.isArray(normalizedIncludes) ||
      !normalizedIncludes.every((item) => typeof item === "string")
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Valid name, price, duration, meals per day and includes required",
      });
    }
    const plan = new SubscriptionPlan({
      tiffinHouse: req.user._id,
      name: name.trim(),
      description: typeof description === "string" ? description.trim() : "",
      price: numericPrice,
      duration: numericDuration,
      mealsPerDay: numericMealsPerDay,
      includes: normalizedIncludes.map((item) => item.trim()).filter(Boolean),
    });
    await plan.save();
    res.status(201).json({
      success: true,
      message: "Subscription plan created",
      data: plan,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getSubscriptionPlans = async (req, res) => {
  try {
    const plans = await SubscriptionPlan.find({
      tiffinHouse: req.user._id,
    }).sort({
      createdAt: -1,
    });
    res.status(200).json({ success: true, data: plans });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateSubscriptionPlan = async (req, res) => {
  try {
    const { id } = req.params;
    const allowedFields = [
      "name",
      "description",
      "price",
      "duration",
      "mealsPerDay",
      "includes",
      "isActive",
    ];
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => Object.hasOwn(req.body, field))
        .map((field) => [field, req.body[field]]),
    );
    if (Object.hasOwn(updates, "price")) {
      updates.price = Number(updates.price);
      if (!Number.isFinite(updates.price) || updates.price <= 0) {
        return res.status(400).json({
          success: false,
          message: "Price must be greater than zero",
        });
      }
    }
    if (Object.hasOwn(updates, "duration")) {
      updates.duration = Number(updates.duration);
      if (!Number.isInteger(updates.duration) || updates.duration <= 0) {
        return res.status(400).json({
          success: false,
          message: "Duration must be a positive number of days",
        });
      }
    }
    if (Object.hasOwn(updates, "mealsPerDay")) {
      updates.mealsPerDay = Number(updates.mealsPerDay);
      if (!Number.isInteger(updates.mealsPerDay) || updates.mealsPerDay <= 0) {
        return res.status(400).json({
          success: false,
          message: "Meals per day must be a positive integer",
        });
      }
    }
    if (Object.hasOwn(updates, "name")) {
      if (typeof updates.name !== "string" || !updates.name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Plan name cannot be empty",
        });
      }
      updates.name = updates.name.trim();
    }
    if (Object.hasOwn(updates, "includes")) {
      if (
        !Array.isArray(updates.includes) ||
        !updates.includes.every((item) => typeof item === "string")
      ) {
        return res.status(400).json({
          success: false,
          message: "Includes must be a list of strings",
        });
      }
      updates.includes = updates.includes
        .map((item) => item.trim())
        .filter(Boolean);
    }
    const plan = await SubscriptionPlan.findOneAndUpdate(
      { _id: id, tiffinHouse: req.user._id },
      { $set: updates, updatedAt: Date.now() },
      { returnDocument: "after", runValidators: true },
    );
    if (!plan) {
      return res
        .status(404)
        .json({ success: false, message: "Plan not found" });
    }
    res
      .status(200)
      .json({ success: true, message: "Plan updated", data: plan });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteSubscriptionPlan = async (req, res) => {
  try {
    const { id } = req.params;
    const plan = await SubscriptionPlan.findOneAndUpdate(
      { _id: id, tiffinHouse: req.user._id },
      { $set: { isActive: false, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
    if (!plan) {
      return res
        .status(404)
        .json({ success: false, message: "Plan not found" });
    }
    res
      .status(200)
      .json({ success: true, message: "Plan deactivated", data: plan });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const pauseSubscription = async (req, res) => {
  try {
    const { pauseUntil } = req.body;
    if (!pauseUntil) {
      return res
        .status(400)
        .json({ success: false, message: "Pause until date required" });
    }
    const tiffinHouse = await TiffinHouse.findById(req.user._id);
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    if (tiffinHouse.subscriptionStatus !== "active") {
      return res
        .status(400)
        .json({ success: false, message: "Subscription is not active" });
    }
    tiffinHouse.subscriptionStatus = "paused";
    tiffinHouse.subscriptionPausedUntil = new Date(pauseUntil);
    tiffinHouse.updatedAt = Date.now();
    await tiffinHouse.save();
    res.status(200).json({
      success: true,
      message: "Subscription paused",
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const resumeSubscription = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id);
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    if (tiffinHouse.subscriptionStatus !== "paused") {
      return res
        .status(400)
        .json({ success: false, message: "Subscription is not paused" });
    }
    tiffinHouse.subscriptionStatus = "active";
    tiffinHouse.subscriptionPausedUntil = undefined;
    tiffinHouse.updatedAt = Date.now();
    await tiffinHouse.save();
    res.status(200).json({
      success: true,
      message: "Subscription resumed",
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const cancelSubscription = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id);
    if (!tiffinHouse) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    tiffinHouse.subscriptionStatus = "cancelled";
    tiffinHouse.updatedAt = Date.now();
    await tiffinHouse.save();
    res.status(200).json({
      success: true,
      message: "Subscription cancelled",
      data: tiffinHouse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── EARNINGS & TRANSACTIONS ──────────────────────────────

const transactionAmountPaise = {
  $cond: [
    { $gt: ["$amountPaise", 0] },
    "$amountPaise",
    { $round: [{ $multiply: ["$amount", 100] }, 0] },
  ],
};

const netTransactionPaise = {
  $cond: [
    { $eq: ["$type", "credit"] },
    transactionAmountPaise,
    { $multiply: [-1, transactionAmountPaise] },
  ],
};

const aggregateTiffinEarnings = async ({
  tiffinHouseId,
  start,
  end,
  breakdown = false,
}) => {
  const pipeline = [
    {
      $match: {
        vendorId: tiffinHouseId,
        vendorType: "tiffinHouse",
      },
    },
    {
      $lookup: {
        from: Order.collection.name,
        localField: "orderId",
        foreignField: "_id",
        as: "order",
      },
    },
    { $unwind: "$order" },
    { $match: { "order.status": "delivered" } },
    {
      $addFields: {
        earnedAt: {
          $ifNull: ["$order.timeline.deliveredAt", "$order.createdAt"],
        },
      },
    },
  ];
  const earnedAtFilter = {};
  if (start) earnedAtFilter.$gte = start;
  if (end) earnedAtFilter.$lte = end;
  if (Object.keys(earnedAtFilter).length) {
    pipeline.push({ $match: { earnedAt: earnedAtFilter } });
  }
  pipeline.push(
    {
      $group: {
        _id: breakdown ? { $dayOfWeek: "$earnedAt" } : null,
        totalPaise: {
          $sum: { $round: [{ $multiply: ["$netPayable", 100] }, 0] },
        },
      },
    },
    { $sort: { _id: 1 } },
  );
  return VendorSettlement.aggregate(pipeline);
};

export const getTodayEarnings = async (req, res) => {
  try {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);

    const result = await aggregateTiffinEarnings({
      tiffinHouseId: req.user._id,
      start,
      end,
    });
    const todayEarnings = fromPaise(Number(result[0]?.totalPaise || 0));
    res.status(200).json({ success: true, data: { todayEarnings } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getWeeklyEarnings = async (req, res) => {
  try {
    const start = new Date();
    start.setDate(start.getDate() - 7);
    const result = await aggregateTiffinEarnings({
      tiffinHouseId: req.user._id,
      start,
      breakdown: true,
    });
    const weeklyEarnings = fromPaise(
      result.reduce((total, item) => total + Number(item.totalPaise || 0), 0),
    );
    const breakdown = result.map(({ _id, totalPaise }) => ({
      _id,
      total: fromPaise(Number(totalPaise || 0)),
    }));
    res
      .status(200)
      .json({ success: true, data: { weeklyEarnings, breakdown } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMonthlyEarnings = async (req, res) => {
  try {
    const start = new Date();
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    const result = await aggregateTiffinEarnings({
      tiffinHouseId: req.user._id,
      start,
    });
    const monthlyEarnings = fromPaise(Number(result[0]?.totalPaise || 0));
    res.status(200).json({ success: true, data: { monthlyEarnings } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTotalEarnings = async (req, res) => {
  try {
    const result = await aggregateTiffinEarnings({
      tiffinHouseId: req.user._id,
    });
    const totalEarnings = fromPaise(Number(result[0]?.totalPaise || 0));
    res.status(200).json({ success: true, data: { totalEarnings } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTransactions = async (req, res) => {
  try {
    const { limit = 50, page = 1 } = req.query;
    const transactions = await Transaction.find({ tiffinHouse: req.user._id })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));
    const total = await Transaction.countDocuments({
      tiffinHouse: req.user._id,
    });
    res.status(200).json({
      success: true,
      data: transactions,
      total,
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── PAYOUTS ─────────────────────────────────────────────────

export const getPayoutHistory = async (req, res) => {
  try {
    const payouts = await Payout.find({ tiffinHouse: req.user._id }).sort({
      requestDate: -1,
    });
    res.status(200).json({ success: true, data: payouts.map(sanitizePayout) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getPendingPayout = async (req, res) => {
  try {
    const payout = await Payout.findOne({
      tiffinHouse: req.user._id,
      status: "pending",
    });
    res.status(200).json({ success: true, data: sanitizePayout(payout) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const requestPayout = async (req, res) => {
  try {
    const amountPaise = Number(req.body.amountPaise);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid amount in paise required" });
    }
    if (!isBankAccountEncryptionConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Payout requests are unavailable until bank encryption is configured",
      });
    }

    // Check if pending payout exists
    const existing = await Payout.findOne({
      tiffinHouse: req.user._id,
      status: "pending",
    });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: "You already have a pending payout request",
      });
    }

    const [earnings, processedPayouts, pendingPayouts] = await Promise.all([
      Transaction.aggregate([
        {
          $match: {
            tiffinHouse: req.user._id,
            type: { $in: ["credit", "debit"] },
            status: "completed",
          },
        },
        { $group: { _id: null, amountPaise: { $sum: netTransactionPaise } } },
      ]),
      Payout.aggregate([
        { $match: { tiffinHouse: req.user._id, status: "processed" } },
        {
          $group: {
            _id: null,
            amountPaise: {
              $sum: {
                $cond: [
                  { $gt: ["$amountPaise", 0] },
                  "$amountPaise",
                  { $round: [{ $multiply: ["$amount", 100] }, 0] },
                ],
              },
            },
          },
        },
      ]),
      Payout.aggregate([
        { $match: { tiffinHouse: req.user._id, status: "pending" } },
        {
          $group: {
            _id: null,
            amountPaise: {
              $sum: {
                $cond: [
                  { $gt: ["$amountPaise", 0] },
                  "$amountPaise",
                  { $round: [{ $multiply: ["$amount", 100] }, 0] },
                ],
              },
            },
          },
        },
      ]),
    ]);
    const availablePaise =
      Number(earnings[0]?.amountPaise || 0) -
      Number(processedPayouts[0]?.amountPaise || 0) -
      Number(pendingPayouts[0]?.amountPaise || 0);
    if (amountPaise > availablePaise) {
      return res.status(400).json({
        success: false,
        message: "Payout amount exceeds available tiffin earnings",
      });
    }

    // Check bank details
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "+bankDetails.accountNumber",
    );
    if (!tiffinHouse.bankDetails || !tiffinHouse.bankDetails.accountNumber) {
      return res
        .status(400)
        .json({ success: false, message: "Please add bank details first" });
    }

    const payout = new Payout({
      tiffinHouse: req.user._id,
      amount: fromPaise(amountPaise),
      amountPaise,
      bankDetails: tiffinHouse.bankDetails,
      status: "pending",
      requestDate: new Date(),
    });
    await payout.save();

    res
      .status(201)
      .json({ success: true, message: "Payout requested", data: sanitizePayout(payout) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── REVIEWS & RATINGS ──────────────────────────────────────

export const getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ tiffinHouse: req.user._id })
      .populate("customer", "name")
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: reviews });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMyRating = async (req, res) => {
  try {
    const result = await Review.aggregate([
      { $match: { tiffinHouse: req.user._id } },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          total: { $sum: 1 },
        },
      },
    ]);
    const rating = result.length
      ? { average: result[0].averageRating, total: result[0].total }
      : { average: 0, total: 0 };
    res.status(200).json({ success: true, data: rating });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── NOTIFICATIONS ──────────────────────────────────────────

export const getNotifications = async (req, res) => {
  try {
    const now = new Date();
    const notifications = await Notification.find({
      isActive: true,
      $and: [
        {
          $or: [
            { "audience.type": "all" },
            {
              "audience.type": "role",
              "audience.roles": "houseTiffin",
            },
            {
              "audience.type": "users",
              "audience.userIds": req.user._id,
            },
          ],
        },
        { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const reads = await NotificationRead.find({
      userId: req.user._id,
      userType: "houseTiffin",
      notification: { $in: notifications.map(({ _id }) => _id) },
    }).select("notification");
    const readIds = new Set(
      reads.map(({ notification }) => String(notification)),
    );
    res.status(200).json({
      success: true,
      data: notifications.map((notification) => ({
        ...notification,
        isRead: readIds.has(String(notification._id)),
      })),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const markNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;
    const notification = await Notification.findOne({
      _id: id,
      isActive: true,
      $or: [
        { "audience.type": "all" },
        { "audience.type": "role", "audience.roles": "houseTiffin" },
        {
          "audience.type": "users",
          "audience.userIds": req.user._id,
        },
      ],
    });
    if (!notification) {
      return res
        .status(404)
        .json({ success: false, message: "Notification not found" });
    }
    await NotificationRead.findOneAndUpdate(
      { notification: id, userId: req.user._id, userType: "houseTiffin" },
      { $setOnInsert: { readAt: new Date() } },
      { upsert: true, returnDocument: "after" },
    );
    res.status(200).json({ success: true, data: notification });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const markAllNotificationsRead = async (req, res) => {
  try {
    const notifications = await Notification.find({
      isActive: true,
      $or: [
        { "audience.type": "all" },
        { "audience.type": "role", "audience.roles": "houseTiffin" },
        {
          "audience.type": "users",
          "audience.userIds": req.user._id,
        },
      ],
    }).select("_id");
    if (notifications.length) {
      await NotificationRead.bulkWrite(
        notifications.map(({ _id }) => ({
          updateOne: {
            filter: {
              notification: _id,
              userId: req.user._id,
              userType: "houseTiffin",
            },
            update: { $setOnInsert: { readAt: new Date() } },
            upsert: true,
          },
        })),
      );
    }
    res
      .status(200)
      .json({ success: true, message: "All notifications marked as read" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── DASHBOARD ──────────────────────────────────────────────

export const getDashboard = async (req, res) => {
  try {
    const tiffinHouse = await TiffinHouse.findById(req.user._id).select(
      "totalOrders totalEarnings rating approvalStatus isActive isOnline location locationStatus locationCorrection",
    );

    // Today's orders
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const todayOrders = await Order.countDocuments({
      vendor: req.user._id,
      vendorType: "tiffinHouse",
      createdAt: { $gte: start, $lte: end },
    });
    const pendingOrders = await Order.countDocuments({
      vendor: req.user._id,
      vendorType: "tiffinHouse",
      status: "placed",
    });
    const [totalTiffins, availableMeals] = await Promise.all([
      Tiffin.countDocuments({ tiffinHouse: req.user._id }),
      Tiffin.countDocuments({
        tiffinHouse: req.user._id,
        isAvailable: true,
        price: { $gt: 0 },
      }),
    ]);

    const coordinates = tiffinHouse.location?.coordinates;
    const hasValidLocation =
      tiffinHouse.location?.type === "Point" &&
      Array.isArray(coordinates) &&
      coordinates.length === 2 &&
      typeof coordinates[0] === "number" &&
      Number.isFinite(coordinates[0]) &&
      coordinates[0] >= -180 &&
      coordinates[0] <= 180 &&
      typeof coordinates[1] === "number" &&
      Number.isFinite(coordinates[1]) &&
      coordinates[1] >= -90 &&
      coordinates[1] <= 90;
    const discoveryBlockers = [];
    if (tiffinHouse.approvalStatus !== "approved") {
      discoveryBlockers.push("approval_required");
    }
    if (tiffinHouse.isActive !== true) {
      discoveryBlockers.push("house_inactive");
    }
    if (!hasValidLocation) {
      discoveryBlockers.push("location_missing");
    }
    if (
      tiffinHouse.locationStatus !== "verified" &&
      tiffinHouse.locationStatus !== undefined
    ) {
      discoveryBlockers.push("location_not_verified");
    }
    if (availableMeals === 0) {
      discoveryBlockers.push("no_available_meals");
    }
    if (tiffinHouse.isOnline !== true) {
      discoveryBlockers.push("offline");
    }

    // Recent orders
    const recentOrders = await Order.find({
      vendor: req.user._id,
      vendorType: "tiffinHouse",
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("customer", "name");

    res.status(200).json({
      success: true,
      data: {
        stats: {
          totalOrders: tiffinHouse.totalOrders || 0,
          totalEarnings: tiffinHouse.totalEarnings || 0,
          rating: tiffinHouse.rating || 0,
          isOnline: tiffinHouse.isOnline || false,
          availableMeals,
          todayOrders,
          pendingOrders,
          totalTiffins,
        },
        discoveryReadiness: {
          eligibleForNearbyDiscovery: discoveryBlockers.length === 0,
          blockers: discoveryBlockers,
          locationStatus: tiffinHouse.locationStatus || "missing",
          locationCorrectionReason:
            tiffinHouse.locationStatus === "needs_correction"
              ? tiffinHouse.locationCorrection?.reason || ""
              : "",
          availableMeals,
        },
        recentOrders,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET NEARBY TIFFIN HOUSES (Public) ──────────────────────

export const getNearbyTiffinHouses = asyncHandler(async (req, res) => {
  const {
    lat,
    lng,
    radius = TIFFIN_DISCOVERY_MAX_RADIUS_KM,
    page = 1,
    limit = 20,
    sortBy = "distance",
    q = "",
  } = req.query;

  // ─── Validate coordinates ──────────────────────────────────
  if (lat === undefined || lng === undefined) {
    throw new ApiError(400, "Latitude and longitude are required");
  }

  const latitude = Number(lat);
  const longitude = Number(lng);
  const requestedRadiusKm = Number(radius);
  const parsedRadiusKm = Math.min(
    requestedRadiusKm,
    TIFFIN_DISCOVERY_MAX_RADIUS_KM,
  );
  const parsedPage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const parsedLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 20, 1),
    50,
  );
  const skip = (parsedPage - 1) * parsedLimit;
  const searchTerm = String(q).trim();
  const escapedSearchTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new ApiError(400, "Invalid latitude or longitude");
  }

  if (!Number.isFinite(requestedRadiusKm) || requestedRadiusKm <= 0) {
    throw new ApiError(400, "Invalid radius");
  }

  const serviceArea = await findServiceAreaForLocation({
    type: "Point",
    coordinates: [longitude, latitude],
  });
  if (!serviceArea) {
    await logTiffinDiscovery({
      latitude,
      longitude,
      radiusKm: parsedRadiusKm,
      page: parsedPage,
      limit: parsedLimit,
      serviceAreaCovered: false,
      returnedCount: 0,
      eligibleTotal: 0,
    });
    return res.status(200).json({
      success: true,
      data: {
        vendors: [],
        pagination: {
          page: parsedPage,
          limit: parsedLimit,
          total: 0,
          hasMore: false,
          radius: parsedRadiusKm,
        },
      },
    });
  }

  // ─── Aggregation Pipeline ──────────────────────────────────
  const pipeline = [
    {
      $geoNear: {
        near: {
          type: "Point",
          coordinates: [longitude, latitude],
        },
        key: "location",
        distanceField: "distance",
        distanceMultiplier: 0.001,
        maxDistance: parsedRadiusKm * 1000,
        spherical: true,
        query: {
          $and: [
            {
              approvalStatus: "approved",
              isActive: true,
              isOnline: true,
            },
            {
              $or: [
                { locationStatus: "verified" },
                { locationStatus: { $exists: false } },
              ],
            },
            ...(escapedSearchTerm
              ? [
                  {
                    $or: [
                      {
                        businessName: {
                          $regex: escapedSearchTerm,
                          $options: "i",
                        },
                      },
                      {
                        businessType: {
                          $regex: escapedSearchTerm,
                          $options: "i",
                        },
                      },
                      {
                        description: {
                          $regex: escapedSearchTerm,
                          $options: "i",
                        },
                      },
                    ],
                  },
                ]
              : []),
          ],
        },
      },
    },
    {
      $lookup: {
        from: "tiffins",
        let: { houseId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: { $eq: ["$tiffinHouse", "$$houseId"] },
              isAvailable: true,
              price: { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              startingPrice: { $min: "$price" },
            },
          },
        ],
        as: "availableMealCounts",
      },
    },
    {
      $addFields: {
        availableMeals: {
          $ifNull: [{ $arrayElemAt: ["$availableMealCounts.count", 0] }, 0],
        },
        startingPrice: {
          $ifNull: [
            { $arrayElemAt: ["$availableMealCounts.startingPrice", 0] },
            null,
          ],
        },
      },
    },
    { $match: { availableMeals: { $gt: 0 } } },
    {
      $project: {
        businessName: 1,
        businessType: 1,
        description: 1,
        profileImage: 1,
        rating: 1,
        address: 1,
        location: 1,
        isOnline: 1,
        mealTimings: 1,
        weeklyAvailability: 1,
        distance: 1,
        availableMeals: 1,
        startingPrice: 1,
      },
    },
    {
      $facet: {
        vendors: [
          {
            $sort:
              sortBy === "rating"
                ? { rating: -1, distance: 1 }
                : { distance: 1 },
          },
          { $skip: skip },
          { $limit: parsedLimit },
        ],
        pagination: [{ $count: "total" }],
      },
    },
  ];

  const [result = { vendors: [], pagination: [] }] =
    await TiffinHouse.aggregate(pipeline);
  const vendors = result.vendors || [];
  const total = result.pagination?.[0]?.total || 0;

  await logTiffinDiscovery({
    latitude,
    longitude,
    radiusKm: parsedRadiusKm,
    page: parsedPage,
    limit: parsedLimit,
    serviceAreaCovered: Boolean(serviceArea),
    returnedCount: vendors.length,
    eligibleTotal: total,
  });

  res.status(200).json({
    success: true,
    data: {
      vendors,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total,
        hasMore: parsedPage * parsedLimit < total,
        radius: parsedRadiusKm,
      },
    },
  });
});

export const getPublicTiffinHouseById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(400, "Invalid Tiffin House ID");
  }

  const house = await TiffinHouse.findOne({
    _id: req.params.id,
    approvalStatus: "approved",
    isActive: true,
    isOnline: true,
  })
    .select(
      "businessName businessType description profileImage rating address location latitude longitude locationStatus mealTimings weeklyAvailability",
    )
    .lean();

  if (!house) {
    throw new ApiError(404, "Tiffin House not found");
  }

  const meals = await Tiffin.find({
    tiffinHouse: house._id,
    isAvailable: true,
  })
    .select(
      "name description price image category mealType calories preparationTime",
    )
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: { house, meals },
  });
});
