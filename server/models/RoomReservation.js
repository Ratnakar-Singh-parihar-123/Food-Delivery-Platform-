import mongoose from "mongoose";

const roomSnapshotSchema = new mongoose.Schema(
  {
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: "HotelRoom", required: true },
    roomNumber: { type: String, required: true },
    roomType: { type: String, required: true },
    capacity: { type: Number, required: true },
    checkInTime: { type: String, required: true },
    checkOutTime: { type: String, required: true },
    nightlyRatesPaise: { type: [Number], required: true },
  },
  { _id: false },
);

const roomReservationSchema = new mongoose.Schema(
  {
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "Vendor", required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    idempotencyKey: { type: String, trim: true, maxlength: 128, default: undefined },
    checkInDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    checkOutDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    roomType: { type: String, required: true, trim: true, maxlength: 80 },
    numberOfRooms: { type: Number, required: true, min: 1, max: 10 },
    guestCount: { type: Number, required: true, min: 1, max: 100 },
    rooms: { type: [roomSnapshotSchema], required: true },
    nights: { type: Number, required: true, min: 1 },
    grossAmountPaise: { type: Number, required: true, min: 0 },
    advanceAmountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ["INR"], default: "INR" },
    status: {
      type: String,
      enum: [
        "pending",
        "awaiting_payment",
        "confirmed",
        "rejected",
        "cancelled",
        "checked_in",
        "completed",
        "no_show",
        "expired",
      ],
      default: "pending",
      index: true,
    },
    paymentOption: { type: String, enum: ["venue", "advance"], required: true },
    payment: {
      status: {
        type: String,
        enum: [
          "not_required",
          "pending",
          "order_created",
          "paid",
          "failed",
          "refund_processing",
          "refunded",
          "refund_failed",
        ],
        default: "not_required",
      },
      amountPaise: { type: Number, min: 0, default: 0 },
      razorpayOrderId: { type: String, default: "" },
      razorpayPaymentId: { type: String, default: "" },
      signatureVerified: { type: Boolean, default: false },
      paidAt: { type: Date, default: null },
      refundId: { type: String, default: "" },
      refundAmountPaise: { type: Number, min: 0, default: 0 },
      refundStatus: {
        type: String,
        enum: ["none", "eligible", "processing", "completed", "failed", "not_eligible"],
        default: "none",
      },
      refundAt: { type: Date, default: null },
    },
    financialSnapshot: {
      commissionType: { type: String, enum: ["percentage", "fixed"], default: "percentage" },
      commissionRateBps: { type: Number, min: 0, max: 10000, default: 0 },
      commissionFixedPaise: { type: Number, min: 0, default: 0 },
      commissionPaise: { type: Number, min: 0, default: 0 },
      vendorPayablePaise: { type: Number, min: 0, default: 0 },
      refundAmountPaise: { type: Number, min: 0, default: 0 },
      configurationVersion: { type: mongoose.Schema.Types.ObjectId, default: null },
      capturedAt: { type: Date, default: null },
    },
    capacityHoldExpiresAt: { type: Date, default: null, index: true },
    cancellationReason: { type: String, trim: true, maxlength: 500, default: "" },
    decisionNote: { type: String, trim: true, maxlength: 500, default: "" },
    decidedAt: { type: Date, default: null },
    statusHistory: {
      type: [
        {
          status: { type: String, required: true },
          actorType: { type: String, enum: ["customer", "vendor", "admin", "system"], required: true },
          actorId: { type: mongoose.Schema.Types.ObjectId, default: null },
          note: { type: String, trim: true, maxlength: 500, default: "" },
          changedAt: { type: Date, required: true },
        },
      ],
      default: () => [],
    },
  },
  { timestamps: true, versionKey: false },
);

roomReservationSchema.index({ customerId: 1, idempotencyKey: 1 }, {
  unique: true,
  partialFilterExpression: { idempotencyKey: { $type: "string" } },
});
roomReservationSchema.index({ customerId: 1, createdAt: -1 });
roomReservationSchema.index({ vendorId: 1, checkInDate: 1, status: 1 });
roomReservationSchema.index({ "payment.razorpayOrderId": 1 }, { sparse: true });

const roomReservationNightSchema = new mongoose.Schema(
  {
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: "HotelRoom", required: true },
    reservationId: { type: mongoose.Schema.Types.ObjectId, ref: "RoomReservation", required: true },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: { type: String, enum: ["reserved", "released"], default: "reserved", index: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
roomReservationNightSchema.index(
  { roomId: 1, dateKey: 1 },
  { unique: true, partialFilterExpression: { status: "reserved" } },
);
roomReservationNightSchema.index({ reservationId: 1, status: 1 });

export const RoomReservationNight =
  mongoose.models.RoomReservationNight ||
  mongoose.model("RoomReservationNight", roomReservationNightSchema);

export default mongoose.models.RoomReservation ||
  mongoose.model("RoomReservation", roomReservationSchema);
