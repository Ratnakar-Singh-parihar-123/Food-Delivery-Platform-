import mongoose from "mongoose";

const vendorCodLedgerSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
      index: true,
    },
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    vendorType: {
      type: String,
      enum: ["vendor", "tiffinHouse"],
      default: "vendor",
      index: true,
    },
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rider",
      required: true,
      index: true,
    },
    collectedAmountPaise: { type: Number, min: 0, required: true },
    remittedAmountPaise: { type: Number, min: 0, default: 0 },
    adminReceivedAmountPaise: { type: Number, min: 0, default: 0 },
    outstandingAmountPaise: { type: Number, min: 0, required: true },
    excessAmountPaise: { type: Number, min: 0, default: 0 },
    shortAmountPaise: { type: Number, min: 0, default: 0 },
    vendorPayablePaise: { type: Number, min: 0, required: true },
    vendorSettledAmountPaise: { type: Number, min: 0, default: 0 },
    settlementStatus: {
      type: String,
      enum: ["not_settled", "pending", "processing", "paid", "held", "reversed"],
      default: "not_settled",
      index: true,
    },
    status: {
      type: String,
      enum: ["collected", "partially_remitted", "admin_received", "remitted"],
      default: "collected",
      index: true,
    },
    collectedAt: { type: Date, required: true },
    lastRemittedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

vendorCodLedgerSchema.index({ vendorId: 1, status: 1, createdAt: -1 });

export default mongoose.models.VendorCodLedger ||
  mongoose.model("VendorCodLedger", vendorCodLedgerSchema);
