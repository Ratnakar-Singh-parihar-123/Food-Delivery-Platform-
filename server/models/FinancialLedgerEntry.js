import mongoose from "mongoose";

const financialLedgerEntrySchema = new mongoose.Schema(
  {
    idempotencyKey: { type: String, required: true, immutable: true },
    entryType: {
      type: String,
      enum: [
        "customer_payment",
        "item_subtotal",
        "delivery_fee",
        "tax",
        "discount",
        "platform_fee",
        "vendor_payable",
        "platform_commission",
        "gateway_fee",
        "gateway_fee_tax",
        "refund",
        "vendor_refund_deduction",
        "platform_commission_reversal",
        "adjustment",
        "vendor_settlement",
        "vendor_settlement_reversal",
        "rider_cod_collection",
        "rider_cash_deposit",
        "vendor_cod_collection",
        "vendor_cod_admin_receipt",
        "room_reservation_payment",
        "room_reservation_commission",
        "room_reservation_commission_reversal",
        "room_reservation_vendor_payable",
        "room_reservation_refund",
        "room_reservation_settlement",
        "room_reservation_settlement_reversal",
      ],
      required: true,
      immutable: true,
    },
    direction: {
      type: String,
      enum: ["debit", "credit"],
      required: true,
      immutable: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
      immutable: true,
    },
    currency: { type: String, default: "INR", enum: ["INR"], immutable: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", immutable: true },
    parentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParentOrder",
      default: null,
      immutable: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
      immutable: true,
    },
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
      immutable: true,
    },
    vendorType: {
      type: String,
      enum: ["vendor", "tiffinHouse"],
      default: "vendor",
      immutable: true,
    },
    refundId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Refund",
      default: null,
      immutable: true,
    },
    settlementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorSettlement",
      default: null,
      immutable: true,
    },
    roomReservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RoomReservation",
      default: null,
      immutable: true,
    },
    roomSettlementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RoomReservationSettlement",
      default: null,
      immutable: true,
    },
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rider",
      default: null,
      immutable: true,
    },
    cashCollectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RiderCashCollection",
      default: null,
      immutable: true,
    },
    cashRemittanceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RiderCashRemittance",
      default: null,
      immutable: true,
    },
    providerReference: { type: String, default: "", immutable: true },
    description: { type: String, default: "", maxlength: 300, immutable: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: undefined, immutable: true },
    recordedAt: { type: Date, default: Date.now, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

financialLedgerEntrySchema.index({ idempotencyKey: 1 }, { unique: true });
financialLedgerEntrySchema.index({ vendorId: 1, recordedAt: -1 });
financialLedgerEntrySchema.index({ orderId: 1, recordedAt: 1 });
financialLedgerEntrySchema.index({ riderId: 1, recordedAt: -1 });

export default mongoose.models.FinancialLedgerEntry ||
  mongoose.model("FinancialLedgerEntry", financialLedgerEntrySchema);
