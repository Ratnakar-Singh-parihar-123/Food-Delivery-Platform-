import mongoose from "mongoose";

const riderCashCollectionSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rider",
      required: true,
      index: true,
    },
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
      index: true,
    },
    vendorType: {
      type: String,
      enum: ["vendor", "tiffinHouse"],
      default: "vendor",
    },
    amountPaise: { type: Number, min: 1, required: true },
    remittedAmountPaise: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: ["reserved", "processing", "collected", "remitted", "released"],
      default: "reserved",
      index: true,
    },
    collectedAt: { type: Date },
    remittedAt: { type: Date },
  },
  { timestamps: true },
);

export default mongoose.models.RiderCashCollection ||
  mongoose.model("RiderCashCollection", riderCashCollectionSchema);
