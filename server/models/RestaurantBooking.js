import mongoose from "mongoose";

const restaurantBookingSchema = new mongoose.Schema(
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
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    day: {
      type: String,
      required: true,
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
    slotId: { type: mongoose.Schema.Types.ObjectId, required: true },
    slotLabel: { type: String, required: true, trim: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    guests: { type: Number, required: true, min: 1, max: 100 },
    tableType: { type: String, trim: true, default: "" },
    specialRequests: { type: String, trim: true, maxlength: 500, default: "" },
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "rejected",
        "cancelled",
        "completed",
      ],
      default: "pending",
      index: true,
    },
    payment: {
      status: {
        type: String,
        enum: ["not_required"],
        default: "not_required",
      },
      bookingFeePaise: { type: Number, required: true, min: 0 },
      currency: { type: String, enum: ["INR"], default: "INR" },
    },
    decidedAt: { type: Date, default: null },
    decisionNote: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true, versionKey: false },
);

restaurantBookingSchema.index({ vendor: 1, dateKey: 1, slotId: 1, status: 1 });
restaurantBookingSchema.index({ customer: 1, createdAt: -1 });
restaurantBookingSchema.index(
  { vendor: 1, customer: 1, dateKey: 1, slotId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["pending", "confirmed"] },
    },
  },
);

const RestaurantBookingSlot = mongoose.models.RestaurantBookingSlot ||
  mongoose.model(
    "RestaurantBookingSlot",
    new mongoose.Schema(
      {
        vendor: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Vendor",
          required: true,
        },
        dateKey: { type: String, required: true },
        slotId: { type: mongoose.Schema.Types.ObjectId, required: true },
        capacity: { type: Number, required: true, min: 1 },
        reservedCount: { type: Number, required: true, default: 0, min: 0 },
      },
      { timestamps: true, versionKey: false },
    ).index({ vendor: 1, dateKey: 1, slotId: 1 }, { unique: true }),
  );

const RestaurantBooking = mongoose.models.RestaurantBooking ||
  mongoose.model("RestaurantBooking", restaurantBookingSchema);

export { RestaurantBookingSlot };
export default RestaurantBooking;
