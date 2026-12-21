import mongoose from "mongoose";

const addressSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    addressLine: { type: String, required: true, trim: true },
    landmark: { type: String, default: "", trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], default: undefined },
    },
  },
  { _id: false },
);

const allocationSchema = new mongoose.Schema(
  {
    subOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    vendorId: { type: mongoose.Schema.Types.ObjectId, required: true },
    vendorType: {
      type: String,
      enum: ["vendor", "tiffinHouse"],
      required: true,
    },
    itemTotalPaise: { type: Number, min: 0, required: true },
    discountPaise: { type: Number, min: 0, required: true },
    taxPaise: { type: Number, min: 0, required: true },
    deliveryChargePaise: { type: Number, min: 0, required: true },
    platformFeePaise: { type: Number, min: 0, required: true },
    commissionEnabled: { type: Boolean, required: true, default: true },
    commissionType: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true,
      default: "percentage",
    },
    commissionBps: { type: Number, min: 0, max: 10000, required: true },
    commissionFixedPaise: { type: Number, min: 0, required: true, default: 0 },
    commissionPaise: { type: Number, min: 0, required: true },
    vendorPayablePaise: { type: Number, min: 0, required: true },
    riderDeliveryFeePaise: { type: Number, min: 0, required: true },
    refundablePaise: { type: Number, min: 0, required: true },
  },
  { _id: false, immutable: true },
);

const parentOrderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    subOrders: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Order" }],
      required: true,
      validate: (ids) => Array.isArray(ids) && ids.length > 0,
    },
    vendors: [
      {
        vendorId: { type: mongoose.Schema.Types.ObjectId, required: true },
        vendorType: {
          type: String,
          enum: ["vendor", "tiffinHouse"],
          required: true,
        },
        businessName: { type: String, required: true },
      },
    ],
    status: {
      type: String,
      enum: [
        "placed",
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "rider_assigned",
        "picked_up",
        "on_the_way",
        "delivered",
        "partially_cancelled",
        "cancelled",
      ],
      default: "placed",
      index: true,
    },
    payment: {
      method: {
        type: String,
        enum: ["cash", "upi", "card", "netbanking", "wallet"],
        required: true,
      },
      status: {
        type: String,
        enum: [
          "pending",
          "processing",
          "paid",
          "failed",
          "refunded",
          "partially_refunded",
        ],
        default: "pending",
      },
      transactionId: { type: String, default: "" },
      paymentGateway: { type: String, default: "" },
      paidAt: { type: Date, default: null },
    },
    pricing: {
      itemTotal: { type: Number, required: true, min: 0 },
      packagingCharge: { type: Number, default: 0, min: 0 },
      deliveryCharge: { type: Number, default: 0, min: 0 },
      platformFee: { type: Number, default: 0, min: 0 },
      tax: { type: Number, default: 0, min: 0 },
      discount: { type: Number, default: 0, min: 0 },
      tip: { type: Number, default: 0, min: 0 },
      grandTotal: { type: Number, required: true, min: 0 },
      delivery: { type: mongoose.Schema.Types.Mixed, default: null },
      breakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    deliveryAddress: { type: addressSchema, required: true },
    customerNote: { type: String, maxlength: 500, default: "", trim: true },
    coupon: {
      code: { type: String, uppercase: true, trim: true, default: "" },
      discountType: {
        type: String,
        enum: ["percentage", "flat", "none"],
        default: "none",
      },
      discountValue: { type: Number, min: 0, default: 0 },
    },
    financialSnapshot: {
      configurationVersion: { type: String, default: null },
      capturedAt: { type: Date, required: true },
      allocations: { type: [allocationSchema], required: true },
    },
    razorpayOrderId: { type: String, default: "", index: true },
    paymentOrderCreationAt: { type: Date, default: null },
    razorpayPaymentId: { type: String, default: "" },
    idempotencyKey: { type: String, default: undefined },
    cancellation: {
      cancelledBy: {
        type: String,
        enum: ["customer", "admin", "system", null],
        default: null,
      },
      reason: { type: String, default: "" },
      cancelledAt: { type: Date, default: null },
    },
    statusRevision: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

parentOrderSchema.index(
  { customer: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);
parentOrderSchema.index({ customer: 1, createdAt: -1 });

export default mongoose.models.ParentOrder ||
  mongoose.model("ParentOrder", parentOrderSchema);
