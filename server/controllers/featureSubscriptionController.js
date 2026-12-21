import mongoose from "mongoose";
import Razorpay from "razorpay";
import FeatureSubscription from "../models/FeatureSubscription.js";
import Vendor from "../models/vendor.js";
import { verifyPaymentSignature } from "../services/paymentService.js";
import { createAuditLog } from "../services/auditLogService.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

const FEATURE_KEYS = new Set(["table_booking", "event_booking"]);
const PLAN_DAYS = {
  monthly: 30,
  quarterly: 90,
  yearly: 365,
};
const BUSINESS_TYPES = new Set(["restaurant", "dhaba", "cafe"]);

export const getFeatureSubscriptionStatus = (subscription, now = new Date()) => {
  if (subscription.status !== "active") return subscription.status;
  if (subscription.expiresAt && subscription.expiresAt <= now) return "expired";
  if (subscription.startsAt && subscription.startsAt > now) return "scheduled";
  return "active";
};

const assertFeatureReady = (vendor, featureKey) => {
  if (
    vendor.approvalStatus !== "approved" ||
    !vendor.isActive ||
    vendor.isBlocked ||
    !BUSINESS_TYPES.has(vendor.businessType)
  ) {
    throw new ApiError(409, "Only active, approved restaurants can activate this feature");
  }
  if (featureKey === "table_booking") {
    if (!vendor.tableBooking?.days?.length || !vendor.tableBooking?.slots?.length) {
      throw new ApiError(409, "Configure table-booking days and time slots first");
    }
    return;
  }
  if (
    !vendor.eventBooking?.packages?.some((item) => item.isActive) ||
    !vendor.eventBooking?.availableDays?.length ||
    !vendor.eventBooking?.availableStartTimes?.length
  ) {
    throw new ApiError(409, "Configure event packages and availability first");
  }
};

const activateFeature = async (subscription, session) => {
  const vendorQuery = Vendor.findById(subscription.vendor);
  const vendor = session ? await vendorQuery.session(session) : await vendorQuery;
  if (!vendor) throw new ApiError(404, "Vendor not found");
  assertFeatureReady(vendor, subscription.featureKey);
  const field =
    subscription.featureKey === "table_booking" ? "tableBooking" : "eventBooking";
  vendor[field].enabled = true;
  vendor[field].startsAt = subscription.startsAt;
  vendor[field].expiresAt = subscription.expiresAt;
  if (session) await vendor.save({ session });
  else await vendor.save();
};

const applyCapturedFeaturePayment = async (subscription, payment) => {
  if (
    subscription.payment.status === "paid" &&
    subscription.payment.razorpayPaymentId === payment.id
  ) {
    return subscription;
  }
  if (
    subscription.status !== "pending_payment" ||
    subscription.payment.status !== "order_created" ||
    subscription.payment.razorpayOrderId !== payment.order_id ||
    Number(payment.amount) !== subscription.amountPaise ||
    payment.currency !== "INR" ||
    payment.status !== "captured"
  ) {
    throw new ApiError(400, "Provider payment does not match this feature subscription");
  }

  const startsAt = subscription.startsAt || new Date();
  const expiresAt = new Date(
    startsAt.getTime() + subscription.validityDays * 24 * 60 * 60 * 1000,
  );
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await FeatureSubscription.findOneAndUpdate(
        {
          _id: subscription._id,
          vendor: subscription.vendor,
          status: "pending_payment",
          "payment.status": "order_created",
          "payment.razorpayOrderId": payment.order_id,
        },
        {
          $set: {
            status: "active",
            "payment.status": "paid",
            "payment.razorpayPaymentId": payment.id,
            "payment.signatureVerified": true,
            "payment.paidAt": new Date(),
            startsAt,
            expiresAt,
          },
        },
        { returnDocument: "after", runValidators: true, session },
      );
      if (updated) await activateFeature(updated, session);
    });
  } finally {
    await session.endSession();
  }

  if (updated) return updated;

  const current = await FeatureSubscription.findById(subscription._id);
  if (
    current?.payment.status === "paid" &&
    current.payment.razorpayPaymentId === payment.id
  ) {
    return current;
  }
  throw new ApiError(409, "Feature payment was already processed");
};

export const captureFeatureSubscriptionPaymentFromProvider = async (
  paymentEntity,
  razorpay,
) => {
  if (!paymentEntity?.order_id) return false;
  const subscription = await FeatureSubscription.findOne({
    "payment.razorpayOrderId": paymentEntity.order_id,
  });
  if (!subscription) return false;
  if (!paymentEntity.id) {
    throw new ApiError(400, "Captured feature payment has no payment ID");
  }

  if (
    subscription.payment.status === "paid" &&
    subscription.payment.razorpayPaymentId === paymentEntity.id
  ) {
    return true;
  }

  const provider = razorpay || getRazorpayClient();
  const payment = await provider.payments.fetch(paymentEntity.id);
  await applyCapturedFeaturePayment(subscription, payment);
  return true;
};

const getRazorpayClient = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new ApiError(503, "Razorpay is not configured for feature payments");
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

export const createFeatureSubscription = asyncHandler(async (req, res) => {
  const vendorId = req.params.vendorId;
  const {
    featureKey,
    planType,
    amountPaise,
    validityDays,
    activationMode,
    startsAt,
  } = req.body;
  if (!mongoose.isValidObjectId(vendorId)) {
    throw new ApiError(400, "A valid vendor is required");
  }
  if (!FEATURE_KEYS.has(featureKey)) {
    throw new ApiError(400, "Select a supported feature");
  }
  if (!["one_time", "monthly", "quarterly", "yearly", "custom"].includes(planType)) {
    throw new ApiError(400, "Select a supported subscription plan");
  }
  if (
    planType !== "custom" &&
    PLAN_DAYS[planType] &&
    Number(validityDays) !== PLAN_DAYS[planType]
  ) {
    throw new ApiError(400, `${planType} plans must use ${PLAN_DAYS[planType]} days`);
  }
  const days = Number(validityDays);
  const amount = Number(amountPaise);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new ApiError(400, "Validity must be between 1 and 3650 days");
  }
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new ApiError(400, "Amount must be a non-negative integer in paise");
  }
  if (!["manual", "payment"].includes(activationMode)) {
    throw new ApiError(400, "Choose manual or payment-based activation");
  }
  if (activationMode === "payment" && amount < 1) {
    throw new ApiError(400, "Payment-based activation requires a positive amount");
  }
  const requestedStart = startsAt ? new Date(startsAt) : null;
  if (
    requestedStart &&
    (!Number.isFinite(requestedStart.getTime()) ||
      requestedStart.getTime() < Date.now())
  ) {
    throw new ApiError(400, "Start date must be now or in the future");
  }
  const start =
    activationMode === "manual" ? requestedStart || new Date() : requestedStart;
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  assertFeatureReady(vendor, featureKey);

  const session = await mongoose.startSession();
  let subscription;
  try {
    await session.withTransaction(async () => {
      [subscription] = await FeatureSubscription.create(
        [
          {
            vendor: vendor._id,
            featureKey,
            planType,
            amountPaise: amount,
            validityDays: days,
            activationMode,
            status: activationMode === "manual" ? "active" : "pending_payment",
            startsAt: start,
            expiresAt: start
              ? new Date(start.getTime() + days * 24 * 60 * 60 * 1000)
              : null,
            payment: {
              status: activationMode === "manual" ? "not_required" : "pending",
            },
            createdBy: req.admin._id,
            renewedFrom: req.body.renewedFrom || null,
          },
        ],
        { session },
      );
      if (activationMode === "manual") await activateFeature(subscription, session);
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: activationMode === "manual" ? "activate" : "configure",
    module: "feature_subscriptions",
    target: {
      id: subscription._id,
      type: "subscription",
      name: `${featureKey} subscription for ${vendor.businessName}`,
    },
    description: `${activationMode === "manual" ? "Manually activated" : "Configured"} ${featureKey}`,
    after: subscription.toObject(),
    req,
  });
  res.status(201).json({ success: true, data: { subscription } });
});

export const getAdminFeatureSubscriptions = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.vendorId) {
    if (!mongoose.isValidObjectId(req.query.vendorId)) {
      throw new ApiError(400, "A valid vendor is required");
    }
    filter.vendor = req.query.vendorId;
  }
  if (req.query.featureKey) {
    if (!FEATURE_KEYS.has(req.query.featureKey)) {
      throw new ApiError(400, "Invalid feature key");
    }
    filter.featureKey = req.query.featureKey;
  }
  const subscriptions = await FeatureSubscription.find(filter)
    .populate("vendor", "businessName businessType")
    .populate("createdBy", "firstName lastName email")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
  res.json({ success: true, data: { subscriptions } });
});

export const getVendorFeatureSubscriptions = asyncHandler(async (req, res) => {
  const subscriptions = await FeatureSubscription.find({ vendor: req.vendor._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({
    success: true,
    data: {
      subscriptions: subscriptions.map((item) => ({
        ...item,
        status: getFeatureSubscriptionStatus(item),
      })),
    },
  });
});

export const createVendorFeaturePaymentOrder = asyncHandler(async (req, res) => {
  const subscription = await FeatureSubscription.findOne({
    _id: req.params.subscriptionId,
    vendor: req.vendor._id,
  });
  if (!subscription) throw new ApiError(404, "Feature subscription not found");
  if (
    subscription.status !== "pending_payment" ||
    subscription.payment.status === "paid" ||
    (subscription.expiresAt && subscription.expiresAt <= new Date())
  ) {
    throw new ApiError(409, "This feature subscription is not payable");
  }
  const razorpay = getRazorpayClient();
  if (subscription.payment.razorpayOrderId) {
    const existing = await razorpay.orders.fetch(
      subscription.payment.razorpayOrderId,
    );
    if (Number(existing.amount) !== subscription.amountPaise || existing.currency !== "INR") {
      throw new ApiError(409, "Existing payment order does not match the subscription");
    }
    return res.json({
      success: true,
      data: {
        keyId: process.env.RAZORPAY_KEY_ID,
        razorpayOrderId: existing.id,
        amount: existing.amount,
        currency: existing.currency,
      },
    });
  }
  const order = await razorpay.orders.create({
    amount: subscription.amountPaise,
    currency: "INR",
    receipt: `feature_${subscription._id}`,
    notes: {
      featureSubscriptionId: String(subscription._id),
      vendorId: String(req.vendor._id),
      featureKey: subscription.featureKey,
    },
  });
  const result = await FeatureSubscription.updateOne(
    {
      _id: subscription._id,
      vendor: req.vendor._id,
      status: "pending_payment",
      "payment.status": "pending",
      "payment.razorpayOrderId": { $in: ["", null] },
    },
    {
      $set: {
        "payment.razorpayOrderId": order.id,
        "payment.status": "order_created",
      },
    },
  );
  if (result.modifiedCount !== 1) {
    throw new ApiError(409, "Payment order could not be linked; retry before paying");
  }
  res.json({
    success: true,
    data: {
      keyId: process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
    },
  });
});

export const verifyVendorFeaturePayment = asyncHandler(async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
  if (
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)
  ) {
    throw new ApiError(400, "Invalid feature payment signature");
  }
  const subscription = await FeatureSubscription.findOne({
    _id: req.params.subscriptionId,
    vendor: req.vendor._id,
    "payment.razorpayOrderId": razorpayOrderId,
  });
  if (!subscription) throw new ApiError(404, "Feature payment not found");
  if (
    subscription.payment.status === "paid" &&
    subscription.payment.razorpayPaymentId === razorpayPaymentId
  ) {
    return res.json({ success: true, message: "Feature payment already verified" });
  }
  if (
    subscription.status !== "pending_payment" ||
    subscription.payment.status !== "order_created"
  ) {
    throw new ApiError(409, "This feature subscription is no longer awaiting payment");
  }
  const payment = await getRazorpayClient().payments.fetch(razorpayPaymentId);
  const updated = await applyCapturedFeaturePayment(subscription, payment);
  res.json({
    success: true,
    message: "Feature payment verified and feature activated",
    data: { subscription: updated },
  });
});
