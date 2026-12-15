import mongoose from "mongoose";

const eventBookingSchema = new mongoose.Schema(
  {
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    customerSnapshot: {
      name: { type: String, trim: true, default: "" },
      phone: { type: String, trim: true, default: "" },
      email: { type: String, trim: true, lowercase: true, default: "" },
    },
    eventType: {
      type: String,
      enum: [
        "birthday_party",
        "anniversary",
        "family_function",
        "corporate_event",
        "private_gathering",
        "other",
      ],
      required: true,
    },
    customEventType: { type: String, trim: true, maxlength: 80, default: "" },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    durationMinutes: { type: Number, required: true, min: 15, max: 1440 },
    guestCount: { type: Number, required: true, min: 1, max: 2000 },
    packageSnapshot: {
      packageId: { type: mongoose.Schema.Types.ObjectId, default: null },
      name: { type: String, trim: true, required: true },
      description: { type: String, trim: true, default: "" },
    },
    requestedFacilities: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      default: () => [],
    },
    specialNotes: { type: String, trim: true, maxlength: 1500, default: "" },
    status: {
      type: String,
      enum: [
        "pending",
        "quoted",
        "awaiting_payment",
        "confirmed",
        "rejected",
        "cancelled",
        "completed",
        "expired",
      ],
      default: "pending",
      index: true,
    },
    quote: {
      totalPaise: { type: Number, min: 0, default: null },
      advancePaise: { type: Number, min: 1, default: null },
      note: { type: String, trim: true, maxlength: 1000, default: "" },
      sentAt: { type: Date, default: null },
      validUntil: { type: Date, default: null },
      approvedAt: { type: Date, default: null },
    },
    payment: {
      status: {
        type: String,
        enum: ["not_required", "pending", "order_created", "paid", "failed", "refunded"],
        default: "not_required",
      },
      amountPaise: { type: Number, min: 0, default: 0 },
      currency: { type: String, enum: ["INR"], default: "INR" },
      razorpayOrderId: { type: String, default: "" },
      razorpayPaymentId: { type: String, default: "" },
      signatureVerified: { type: Boolean, default: false },
      paidAt: { type: Date, default: null },
    },
    financialSnapshot: {
      grossAmountPaise: { type: Number, min: 0, default: 0 },
      commissionType: { type: String, enum: ["percentage", "fixed"], default: "percentage" },
      commissionRateBps: { type: Number, min: 0, max: 10000, default: 0 },
      commissionFixedPaise: { type: Number, min: 0, default: 0 },
      commissionPaise: { type: Number, min: 0, default: 0 },
      taxPaise: { type: Number, min: 0, default: 0 },
      additionalChargesPaise: { type: Number, min: 0, default: 0 },
      vendorPayablePaise: { type: Number, min: 0, default: 0 },
      refundAmountPaise: { type: Number, min: 0, default: 0 },
      paymentStatus: {
        type: String,
        enum: ["pending", "paid", "partially_refunded", "refunded", "failed"],
        default: "pending",
      },
      refundStatus: {
        type: String,
        enum: ["not_refunded", "pending", "partially_refunded", "refunded", "failed"],
        default: "not_refunded",
      },
      settlementStatus: {
        type: String,
        enum: [
          "pending",
          "approved",
          "eligible",
          "processing",
          "paid",
          "completed",
          "failed",
          "held",
          "cancelled",
        ],
        default: "pending",
      },
      configurationVersion: { type: mongoose.Schema.Types.ObjectId, default: null },
      capturedAt: { type: Date, default: null },
    },
    capacityHoldExpiresAt: { type: Date, default: null, index: true },
    decisionNote: { type: String, trim: true, maxlength: 1000, default: "" },
    decidedAt: { type: Date, default: null },
    cancellation: {
      requestedBy: {
        type: String,
        enum: ["customer", "vendor", "admin", null],
        default: null,
      },
      reason: { type: String, trim: true, maxlength: 1000, default: "" },
      policyPercent: { type: Number, min: 0, max: 100, default: 100 },
      eligibleRefundPaise: { type: Number, min: 0, default: 0 },
      refundStatus: {
        type: String,
        enum: ["not_requested", "pending", "processing", "completed", "failed", "not_eligible"],
        default: "not_requested",
      },
      refundId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Refund",
        default: null,
      },
      providerRefundId: { type: String, trim: true, default: "" },
      requestedAt: { type: Date, default: null },
      decidedAt: { type: Date, default: null },
      decisionNote: { type: String, trim: true, maxlength: 1000, default: "" },
    },
  },
  { timestamps: true, versionKey: false },
);

eventBookingSchema.index({ vendor: 1, dateKey: 1, status: 1 });
eventBookingSchema.index({ customer: 1, createdAt: -1 });
eventBookingSchema.index({ status: 1, createdAt: -1 });

const eventBookingDayLockSchema = new mongoose.Schema(
  {
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    revision: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);
eventBookingDayLockSchema.index({ vendor: 1, dateKey: 1 }, { unique: true });

const EventBooking =
  mongoose.models.EventBooking ||
  mongoose.model("EventBooking", eventBookingSchema);
const EventBookingDayLock =
  mongoose.models.EventBookingDayLock ||
  mongoose.model("EventBookingDayLock", eventBookingDayLockSchema);

export { EventBookingDayLock };
export default EventBooking;
