import mongoose from "mongoose";

const seasonalRateSchema = new mongoose.Schema(
  {
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    endDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    pricePerNightPaise: { type: Number, min: 0, required: true },
  },
  { _id: false },
);

const hotelRoomSchema = new mongoose.Schema(
  {
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    roomNumber: { type: String, trim: true, required: true, maxlength: 30 },
    roomType: { type: String, trim: true, required: true, maxlength: 80 },
    capacity: { type: Number, min: 1, max: 20, required: true },
    beds: [
      {
        type: { type: String, trim: true, required: true, maxlength: 30 },
        count: { type: Number, min: 1, max: 10, required: true },
      },
    ],
    amenities: { type: [{ type: String, trim: true, maxlength: 80 }], default: () => [] },
    images: { type: [{ type: String, trim: true, maxlength: 500 }], default: () => [] },
    pricePerNightPaise: { type: Number, min: 0, required: true },
    seasonalPricing: { type: [seasonalRateSchema], default: () => [] },
    isAvailable: { type: Boolean, default: true, index: true },
    checkInTime: { type: String, default: "14:00", match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    checkOutTime: { type: String, default: "11:00", match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    allowPayAtVenue: { type: Boolean, default: true },
    advanceBps: { type: Number, min: 0, max: 10000, default: 0 },
    cancellationPolicy: {
      type: String,
      enum: ["full_refund_48h"],
      default: "full_refund_48h",
    },
  },
  { timestamps: true, versionKey: false },
);

hotelRoomSchema.index({ vendorId: 1, roomNumber: 1 }, { unique: true });
hotelRoomSchema.index({ vendorId: 1, roomType: 1, isAvailable: 1 });

export default mongoose.models.HotelRoom ||
  mongoose.model("HotelRoom", hotelRoomSchema);
