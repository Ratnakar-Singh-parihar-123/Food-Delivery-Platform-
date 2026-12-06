// models/TiffinHouse.js
import mongoose from "mongoose";
import {
  decryptBankAccountNumber,
  encryptBankAccountNumber,
} from "../services/bankAccountEncryption.js";

// ─── Location Schema ──────────────────────────────────────────
const locationSchema = new mongoose.Schema({
  type: { type: String, enum: ["Point"], default: "Point" },
  coordinates: { type: [Number], index: "2dsphere" }, // [longitude, latitude]
});

// ─── Address Schema ──────────────────────────────────────────
const addressSchema = new mongoose.Schema({
  addressLine: { type: String, required: true },
  houseNumber: String,
  street: String,
  area: String,
  locality: String,
  fullAddress: String,
  landmark: String,
  city: String,
  state: String,
  pincode: String,
  country: { type: String, default: "India" },
});

// ─── KYC Schema ──────────────────────────────────────────────
const kycSchema = new mongoose.Schema({
  panNumber: String,
  panImage: String,
  aadhaarNumber: String,
  aadhaarImage: String,
  gstNumber: String,
  businessLicense: String,
  status: {
    type: String,
    enum: ["pending", "verified", "rejected"],
    default: "pending",
  },
  rejectionReason: String,
  submittedAt: Date,
  verifiedAt: Date,
});

// ─── Bank Details Schema ─────────────────────────────────────
const bankSchema = new mongoose.Schema({
  accountHolderName: String,
  bankName: String,
  accountNumber: {
    type: String,
    select: false,
    get: decryptBankAccountNumber,
    set: encryptBankAccountNumber,
  },
  ifscCode: String,
  upiId: String,
  isVerified: { type: Boolean, default: false },
});

const commissionOverrideRuleSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: null },
    type: { type: String, enum: ["percentage", "fixed"], default: null },
    rateBps: { type: Number, min: 0, max: 10000, default: null },
    fixedPaise: { type: Number, min: 0, default: null },
  },
  { _id: false },
);

const commissionOverridesSchema = new mongoose.Schema(
  {
    foodOrders: {
      type: commissionOverrideRuleSchema,
      default: undefined,
    },
  },
  { _id: false },
);

// ─── TiffinHouse Main Schema ────────────────────────────────
const tiffinHouseSchema = new mongoose.Schema({
  // Basic info
  ownerFirstName: { type: String, default: "" },
  ownerLastName: { type: String, default: "" },
  email: { type: String, unique: true, sparse: true, trim: true, lowercase: true },
  phone: { type: String, unique: true, sparse: true, trim: true },
  isPhoneVerified: { type: Boolean, default: false },
  password: { type: String, select: false },
  role: { type: String, default: "tiffinHouse" },
  profileImage: String,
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
  isActive: { type: Boolean, default: true },

  // Business
  businessName: { type: String, default: "" },
  businessType: { type: String, default: "tiffin" },
  description: String,
  isOnline: { type: Boolean, default: false },

  // Location & Address
  location: locationSchema,
  address: addressSchema,
  latitude: { type: Number, default: null, index: false },
  longitude: { type: Number, default: null, index: false },
  locationStatus: {
    type: String,
    enum: ["pending", "submitted", "verified", "needs_correction"],
    default: "pending",
    index: true,
  },
  locationUpdatedAt: { type: Date, default: null },
  locationUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
  locationCorrection: {
    reason: { type: String, default: "" },
    updatedAt: { type: Date, default: null },
  },

  // KYC
  kyc: kycSchema,

  // Bank details
  bankDetails: bankSchema,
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

  // Settings
  mealTimings: {
    breakfast: { start: String, end: String },
    lunch: { start: String, end: String },
    dinner: { start: String, end: String },
  },
  weeklyAvailability: {
    monday: { type: Boolean, default: true },
    tuesday: { type: Boolean, default: true },
    wednesday: { type: Boolean, default: true },
    thursday: { type: Boolean, default: true },
    friday: { type: Boolean, default: true },
    saturday: { type: Boolean, default: true },
    sunday: { type: Boolean, default: false },
  },

  // Stats (derived)
  rating: { type: Number, default: 0 },
  totalOrders: { type: Number, default: 0 },
  totalEarnings: { type: Number, default: 0 },
  commissionOverrideBps: { type: Number, min: 0, max: 10000, default: null },
  commissionOverrides: { type: commissionOverridesSchema, default: undefined },

  // Subscription
  subscriptionPlan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "SubscriptionPlan",
  },
  subscriptionStatus: {
    type: String,
    enum: ["active", "paused", "cancelled", "expired"],
    default: "active",
  },
  subscriptionPausedUntil: Date,

  // Timestamps
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Index for location queries
tiffinHouseSchema.index({ location: "2dsphere" });
tiffinHouseSchema.index({ approvalStatus: 1, createdAt: -1 });

// ─── Model ────────────────────────────────────────────────────
const TiffinHouse = mongoose.model("TiffinHouse", tiffinHouseSchema);
export default TiffinHouse;
