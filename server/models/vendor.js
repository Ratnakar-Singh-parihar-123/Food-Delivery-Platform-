import mongoose from "mongoose";
import bcrypt from "bcrypt";
import crypto from "crypto";
import {
  decryptBankAccountNumber,
  encryptBankAccountNumber,
} from "../services/bankAccountEncryption.js";

/* =====================================================
   ADDRESS
===================================================== */

const addressSchema = new mongoose.Schema(
  {
    addressLine: { type: String, trim: true, default: "" },
    landmark: { type: String, trim: true, default: "" },
    formattedAddress: { type: String, trim: true, default: "" },
    locality: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    pincode: { type: String, trim: true, default: "" },
    postalCode: { type: String, trim: true, default: "" },
    country: { type: String, trim: true, default: "India" },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], default: undefined },
    },
  },
  { _id: false },
);

/* =====================================================
   BUSINESS TIMING
===================================================== */

const timingSchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
      ],
      required: true,
    },
    openTime: { type: String, default: "09:00" },
    closeTime: { type: String, default: "22:00" },
    isClosed: { type: Boolean, default: false },
  },
  { _id: false },
);

const tableBookingSlotSchema = new mongoose.Schema({
  label: { type: String, trim: true, required: true, maxlength: 60 },
  startTime: {
    type: String,
    required: true,
    match: /^([01]\d|2[0-3]):[0-5]\d$/,
  },
  endTime: {
    type: String,
    required: true,
    match: /^([01]\d|2[0-3]):[0-5]\d$/,
  },
  capacity: { type: Number, required: true, min: 1, max: 500 },
  tableTypes: {
    type: [{ type: String, trim: true, maxlength: 40 }],
    default: () => [],
  },
});

const restaurantTableSchema = new mongoose.Schema({
  identifier: { type: String, trim: true, required: true, maxlength: 30 },
  capacity: { type: Number, required: true, min: 1, max: 100 },
  type: { type: String, trim: true, required: true, maxlength: 40 },
  section: { type: String, trim: true, default: "", maxlength: 60 },
  bookingDurationMinutes: { type: Number, min: 15, max: 1440, default: 120 },
  minimumGuests: { type: Number, min: 1, max: 100, default: 1 },
  minimumSpendPaise: { type: Number, min: 0, default: 0 },
  isAvailable: { type: Boolean, default: true },
});

const tableBookingSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    cancellationPolicy: {
      customerRefundPercent: { type: Number, min: 0, max: 100, default: 100 },
      minimumNoticeHours: { type: Number, min: 0, max: 8760, default: 24 },
      vendorCancellationRefundPercent: { type: Number, min: 0, max: 100, default: 100 },
    },
    bookingFeePaise: { type: Number, default: 0, min: 0, max: 100000000 },
    maxDaysInAdvance: { type: Number, default: 30, min: 1, max: 365 },
    maxGuests: { type: Number, default: 12, min: 1, max: 100 },
    days: {
      type: [
        {
          type: String,
          enum: [
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
            "saturday",
            "sunday",
          ],
        },
      ],
      default: () => [],
    },
    slots: { type: [tableBookingSlotSchema], default: () => [] },
    tables: { type: [restaurantTableSchema], default: () => [] },
    blockedDates: {
      type: [{ type: String, match: /^\d{4}-\d{2}-\d{2}$/ }],
      default: () => [],
    },
  },
  { _id: false },
);

const vendorEventPackageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  basePricePaise: { type: Number, min: 0, required: true },
  pricePerGuestPaise: { type: Number, min: 0, default: 0 },
  minimumGuests: { type: Number, min: 1, max: 1000, default: 1 },
  maximumGuests: { type: Number, min: 1, max: 1000, required: true },
  durationMinutes: { type: [{ type: Number, min: 15, max: 1440 }], default: () => [] },
  facilities: { type: [{ type: String, trim: true, maxlength: 80 }], default: () => [] },
  isActive: { type: Boolean, default: true },
});

const vendorEventBookingSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    guestCapacity: { type: Number, min: 1, max: 2000, default: 1 },
    supportedEventTypes: {
      type: [
        {
          type: String,
          enum: [
            "birthday_party",
            "anniversary",
            "family_function",
            "corporate_event",
            "private_gathering",
            "other",
          ],
        },
      ],
      default: () => [],
    },
    availableDays: {
      type: [
        {
          type: String,
          enum: [
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
            "saturday",
            "sunday",
          ],
        },
      ],
      default: () => [],
    },
    availableStartTimes: {
      type: [{ type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ }],
      default: () => [],
    },
    blockedDates: {
      type: [{ type: String, match: /^\d{4}-\d{2}-\d{2}$/ }],
      default: () => [],
    },
    facilities: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      default: () => [],
    },
    packages: { type: [vendorEventPackageSchema], default: () => [] },
  },
  { _id: false },
);

const vendorGalleryImageSchema = new mongoose.Schema({
  url: { type: String, required: true, trim: true },
  category: {
    type: String,
    enum: ["cover", "exterior", "interior", "dining", "food", "additional"],
    default: "additional",
  },
  altText: { type: String, trim: true, maxlength: 120, default: "" },
  mimeType: {
    type: String,
    enum: ["image/jpeg", "image/png", "image/webp"],
  },
  sizeBytes: { type: Number, min: 0, max: 8 * 1024 * 1024, default: 0 },
  contentHash: { type: String, trim: true, maxlength: 64, default: "" },
  sortOrder: { type: Number, min: 0, default: 0 },
  isCover: { type: Boolean, default: false },
  moderationStatus: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "approved",
  },
  moderationReason: { type: String, trim: true, maxlength: 500, default: "" },
  reviewedAt: { type: Date, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
  uploadedAt: { type: Date, default: Date.now },
});

const vendorCommissionOverrideRuleSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: null },
    type: { type: String, enum: ["percentage", "fixed"], default: null },
    rateBps: { type: Number, min: 0, max: 10000, default: null },
    fixedPaise: { type: Number, min: 0, default: null },
  },
  { _id: false },
);

const vendorCommissionOverridesSchema = new mongoose.Schema(
  {
    foodOrders: { type: vendorCommissionOverrideRuleSchema, default: undefined },
    tableReservations: {
      type: vendorCommissionOverrideRuleSchema,
      default: undefined,
    },
    eventBookings: {
      type: vendorCommissionOverrideRuleSchema,
      default: undefined,
    },
    roomReservations: {
      type: vendorCommissionOverrideRuleSchema,
      default: undefined,
    },
  },
  { _id: false },
);

/* =====================================================
   DOCUMENT
===================================================== */

const documentSchema = new mongoose.Schema(
  {
    fssaiCertificate: { type: String, default: "" },
    panCard: { type: String, default: "" },
    ownerIdProof: { type: String, default: "" },
    gstCertificate: { type: String, default: "" },
    cancelledCheque: { type: String, default: "" },
    businessFrontPhoto: { type: String, default: "" },
    storage: {
      type: new mongoose.Schema(
        Object.fromEntries(
          [
            "fssaiCertificate",
            "panCard",
            "ownerIdProof",
            "gstCertificate",
            "cancelledCheque",
            "businessFrontPhoto",
          ].map((field) => [
            field,
            {
              provider: { type: String, default: "" },
              bucket: { type: String, default: "" },
              key: { type: String, default: "" },
            },
          ]),
        ),
        { _id: false },
      ),
      default: () => ({}),
    },
  },
  { _id: false },
);

/* =====================================================
   BANK
===================================================== */

const bankSchema = new mongoose.Schema(
  {
    accountHolderName: { type: String, trim: true, default: "" },
    accountNumber: {
      type: String,
      trim: true,
      default: "",
      select: false,
      get: decryptBankAccountNumber,
      set: encryptBankAccountNumber,
    },
    ifscCode: { type: String, uppercase: true, trim: true, default: "" },
    bankName: { type: String, trim: true, default: "" },
    branchName: { type: String, trim: true, default: "" },
    upiId: { type: String, trim: true, default: "" },
    isVerified: { type: Boolean, default: false },
    verificationStatus: {
      type: String,
      enum: ["not_submitted", "pending", "verified", "rejected", "requires_correction"],
      default: "not_submitted",
      index: true,
    },
    submittedAt: { type: Date, default: null },
    verificationRemarks: { type: String, trim: true, maxlength: 1000, default: "" },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    verificationHistory: {
      type: [
        new mongoose.Schema(
          {
            status: {
              type: String,
              enum: ["pending", "verified", "rejected", "requires_correction"],
              required: true,
            },
            remarks: { type: String, trim: true, maxlength: 1000, default: "" },
            actorId: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
            actorName: { type: String, trim: true, default: "" },
            createdAt: { type: Date, default: Date.now },
          },
          { _id: false },
        ),
      ],
      default: () => [],
    },
  },
  { _id: false },
);

/* =====================================================
   VENDOR SCHEMA
===================================================== */

const vendorSchema = new mongoose.Schema(
  {
    // ─── Owner ──────────────────────────────────────────
    ownerFirstName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    ownerLastName: { type: String, trim: true, default: "" },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: { type: String, required: true, trim: true },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    pushTokens: {
      type: [{ type: String, trim: true, maxlength: 512 }],
      default: () => [],
      select: false,
    },
    authVersion: { type: Number, default: 0, select: false },

    // ─── Business ──────────────────────────────────────
    businessName: { type: String, required: true, trim: true, index: true },
    isVeg: {
      type: Boolean,
      default: false, // true if vendor only serves vegetarian
    },
    businessType: {
      type: String,
      enum: [
        "restaurant",
        "dhaba",
        "hotel",
        "bakery",
        "cafe",
        "tiffin_center",
        "sweet_shop",
        "cloud_kitchen",
        "fast_food",
        "other",
      ],
      required: true,
      index: true,
    },
    isTop: {
      type: Boolean,
      default: false,
      index: true,
    },
    foodType: {
      type: String,
      enum: ["pure_veg", "non_veg", "veg_non_veg"],
      default: "veg_non_veg",
    },
    description: { type: String, maxlength: 1000, default: "" },
    fssaiNumber: { type: String, trim: true, default: "" },
    gstNumber: { type: String, uppercase: true, trim: true, default: "" },
    panNumber: { type: String, uppercase: true, trim: true, default: "" },

    // ─── Media ──────────────────────────────────────────
    profileImage: { type: String, default: "" },
    coverImage: { type: String, default: "" },
    gallery: { type: [vendorGalleryImageSchema], default: () => [] },

    // ─── Address ────────────────────────────────────────
    address: { type: addressSchema, default: () => ({}) },

    // ─── Timings ────────────────────────────────────────
    timings: {
      type: [timingSchema],
      default: () => [
        { day: "monday" },
        { day: "tuesday" },
        { day: "wednesday" },
        { day: "thursday" },
        { day: "friday" },
        { day: "saturday" },
        { day: "sunday" },
      ],
    },
    tableBooking: {
      type: tableBookingSchema,
      default: () => ({}),
    },
    eventBooking: {
      type: vendorEventBookingSchema,
      default: () => ({}),
    },

    // ─── Documents ──────────────────────────────────────
    documents: { type: documentSchema, default: () => ({}) },

    // ─── Bank ───────────────────────────────────────────
    bankDetails: { type: bankSchema, default: () => ({}) },

    // ─── Email OTP ──────────────────────────────────────
    isEmailVerified: { type: Boolean, default: false },
    emailOtp: { type: String, select: false },
    emailOtpExpires: { type: Date, select: false },
    otpAttempts: { type: Number, default: 0, select: false },
    lastOtpSentAt: { type: Date, default: null, select: false },

    // ─── Password Reset ─────────────────────────────────
    passwordResetOtp: { type: String, select: false },
    passwordResetOtpExpires: { type: Date, select: false },
    passwordResetVerified: { type: Boolean, default: false, select: false },

    // ─── Admin Approval ─────────────────────────────────
    approvalStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    rejectionReason: { type: String, default: "" },
    approvedAt: { type: Date, default: null },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    registrationFeeStatus: {
      type: String,
      enum: ["not_required", "pending", "verified", "exempt"],
      default: "not_required",
      index: true,
    },
    registrationFeeVerifiedAt: { type: Date, default: null },

    // ─── Account ────────────────────────────────────────
    isActive: { type: Boolean, default: true },
    isBlocked: { type: Boolean, default: false },
    blockReason: { type: String, default: "" },
    blockedAt: { type: Date, default: null },
    blockedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },

    // ─── Business Online Status ────────────────────────
    isOnline: { type: Boolean, default: false, index: true },
    acceptingOrders: { type: Boolean, default: false },
    availabilityRestriction: {
      type: {
        restricted: { type: Boolean, default: false },
        reason: { type: String, trim: true, maxlength: 500, default: "" },
        pausedUntil: { type: Date, default: null },
        restrictedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
        updatedAt: { type: Date, default: null },
      },
      default: () => ({ restricted: false, reason: "", pausedUntil: null, restrictedBy: null, updatedAt: null }),
    },
    availabilityHistory: {
      type: [
        new mongoose.Schema({
          status: { type: String, enum: ["open", "closed", "paused", "admin_restricted"], required: true },
          reason: { type: String, trim: true, maxlength: 500, default: "" },
          changedByType: { type: String, enum: ["vendor", "admin", "system"], required: true },
          changedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
          pausedUntil: { type: Date, default: null },
          createdAt: { type: Date, default: Date.now },
        }, { _id: false }),
      ],
      default: () => [],
    },
    codOverride: {
      type: String,
      enum: ["inherit", "enabled", "disabled"],
      default: "inherit",
      index: true,
    },
    codOverrideReason: { type: String, trim: true, maxlength: 500, default: "" },
    settlementPreference: {
      type: String,
      enum: ["inherit", "weekly", "per_order"],
      default: "inherit",
      index: true,
    },
    settlementPreferenceEffectiveAt: { type: Date, default: null },
    settlementPreferenceStatus: {
      type: String,
      enum: ["active", "pending", "restricted"],
      default: "active",
    },

    // ─── Finance ─────────────────────────────────────────
    commissionPercentage: { type: Number, min: 0, max: 100, default: 15 },
    commissionOverrideBps: { type: Number, min: 0, max: 10000, default: null },
    commissionOverrides: {
      type: vendorCommissionOverridesSchema,
      default: undefined,
    },
    razorpayLinkedAccountId: { type: String, default: "", select: false },
    razorpayLinkedAccountVerified: { type: Boolean, default: false },
    razorpayRouteStatus: {
      type: String,
      enum: ["not_submitted", "pending", "verified", "rejected"],
      default: "not_submitted",
      index: true,
    },
    razorpayRouteStatusReason: { type: String, trim: true, maxlength: 300, default: "" },
    razorpayRouteCheckedAt: { type: Date, default: null },
    razorpayRouteVerifiedAt: { type: Date, default: null },
    razorpayRouteCreatedAt: { type: Date, default: null },
    minimumOrderAmount: { type: Number, min: 0, default: 0 },
    averagePreparationTime: { type: Number, min: 5, default: 30 },

    // ─── Stats ───────────────────────────────────────────
    rating: { type: Number, min: 0, max: 5, default: 0 },
    totalRatings: { type: Number, default: 0 },
    totalOrders: { type: Number, default: 0 },
    completedOrders: { type: Number, default: 0 },
    totalRevenue: { type: Number, default: 0 },

    // ─── Login Security ──────────────────────────────────
    lastLoginAt: { type: Date, default: null },
    lastLoginIp: { type: String, default: "" },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

/* =====================================================
   PRE-SAVE HOOK
===================================================== */

vendorSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
  this.passwordChangedAt = new Date();
});

/* =====================================================
   INSTANCE METHODS
===================================================== */

vendorSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

vendorSchema.methods.createEmailOtp = function () {
  const otp = crypto.randomInt(100000, 1000000).toString();
  this.emailOtp = crypto.createHash("sha256").update(otp).digest("hex");
  this.emailOtpExpires = Date.now() + 10 * 60 * 1000;
  this.otpAttempts = 0;
  this.lastOtpSentAt = new Date();
  return otp;
};

vendorSchema.methods.verifyEmailOtp = function (otp) {
  const hash = crypto.createHash("sha256").update(String(otp)).digest("hex");
  return (
    this.emailOtp === hash &&
    this.emailOtpExpires &&
    this.emailOtpExpires > Date.now()
  );
};

vendorSchema.methods.createPasswordResetOtp = function () {
  const otp = crypto.randomInt(100000, 1000000).toString();
  this.passwordResetOtp = crypto.createHash("sha256").update(otp).digest("hex");
  this.passwordResetOtpExpires = Date.now() + 10 * 60 * 1000;
  this.passwordResetVerified = false;
  return otp;
};

vendorSchema.methods.verifyPasswordResetOtp = function (otp) {
  const hash = crypto.createHash("sha256").update(String(otp)).digest("hex");
  return (
    this.passwordResetOtp === hash &&
    this.passwordResetOtpExpires &&
    this.passwordResetOtpExpires > Date.now()
  );
};

/* =====================================================
   INDEXES
===================================================== */

vendorSchema.index({ approvalStatus: 1, createdAt: -1 });
vendorSchema.index({ businessType: 1, approvalStatus: 1 });
vendorSchema.index({ isOnline: 1, approvalStatus: 1 });
vendorSchema.index({ "address.city": 1, approvalStatus: 1 });
vendorSchema.index({ "address.location": "2dsphere" });

/* =====================================================
   ✅ SAFE MODEL CREATION
===================================================== */

// Prevent OverwriteModelError by checking if model already exists
const Vendor = mongoose.models.Vendor || mongoose.model("Vendor", vendorSchema);
export default Vendor;
