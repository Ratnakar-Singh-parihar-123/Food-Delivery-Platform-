import mongoose from "mongoose";

const commissionRuleSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, required: true, default: true },
    type: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true,
      default: "percentage",
    },
    rateBps: { type: Number, min: 0, max: 10000, required: true, default: 0 },
    fixedPaise: { type: Number, min: 0, required: true, default: 0 },
  },
  { _id: false },
);

const financialConfigurationSchema = new mongoose.Schema(
  {
    settings: {
      vendorCommissionBps: { type: Number, min: 0, max: 10000, required: true },
      tiffinCommissionBps: { type: Number, min: 0, max: 10000, required: true },
      foodOrderCommission: {
        type: commissionRuleSchema,
        default: () => ({ enabled: false, type: "percentage", rateBps: 0, fixedPaise: 0 }),
      },
      tableReservationCommission: {
        type: commissionRuleSchema,
        default: () => ({ enabled: false, type: "percentage", rateBps: 0, fixedPaise: 0 }),
      },
      eventBookingCommission: {
        type: commissionRuleSchema,
        default: () => ({ enabled: false, type: "percentage", rateBps: 0, fixedPaise: 0 }),
      },
      roomReservationCommission: {
        type: commissionRuleSchema,
        default: () => ({ enabled: false, type: "percentage", rateBps: 0, fixedPaise: 0 }),
      },
      packagingFeePaise: { type: Number, min: 0, required: true },
      riderBaseDeliveryPaise: { type: Number, min: 0, required: true },
      riderPerKmPaise: { type: Number, min: 0, required: true },
      riderMinimumDeliveryPaise: { type: Number, min: 0, required: true },
      riderIncentivePerDeliveryPaise: { type: Number, min: 0, required: true },
      riderCashLimitPaise: { type: Number, min: 0, required: true },
      riderPayoutMinimumPaise: { type: Number, min: 0, required: true },
      riderPayoutHoldDays: { type: Number, min: 0, max: 90, required: true },
      riderPayoutDayOfWeek: { type: Number, min: 0, max: 6, required: true },
      platformFeePaise: { type: Number, min: 0, required: true },
      deliveryBaseFeePaise: { type: Number, min: 0, required: true },
      deliveryPerKmPaise: { type: Number, min: 0, required: true },
      deliveryMinimumFeePaise: { type: Number, min: 0, required: true },
      minimumOrderPaise: { type: Number, min: 0, required: true },
      vendorAcceptanceTimeoutMinutes: {
        type: Number,
        min: 1,
        max: 1440,
        required: true,
      },
      settlementFrequency: {
        type: String,
        enum: ["daily", "weekly"],
        required: true,
      },
      codEnabled: { type: Boolean, required: true, default: false },
      codMaximumOrderPaise: { type: Number, min: 0, required: true, default: 0 },
      codRequireServiceArea: { type: Boolean, required: true, default: true },
      weeklySettlementEnabled: { type: Boolean, required: true, default: true },
      perOrderSettlementEnabled: { type: Boolean, required: true, default: true },
      defaultSettlementFrequency: {
        type: String,
        enum: ["weekly", "per_order"],
        required: true,
        default: "weekly",
      },
      weeklySettlementDay: { type: Number, min: 0, max: 6, required: true, default: 1 },
      settlementCutoffHour: { type: Number, min: 0, max: 23, required: true, default: 18 },
      settlementCutoffMinute: { type: Number, min: 0, max: 59, required: true, default: 0 },
      settlementTimezone: { type: String, required: true, default: "UTC" },
      minimumVendorPayoutPaise: { type: Number, min: 0, required: true, default: 0 },
      cancellationRefundBeforeAcceptance: {
        type: Boolean,
        required: true,
      },
    },
    effectiveAt: { type: Date, required: true, index: true },
    revision: { type: Number, min: 0, default: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
  },
  { timestamps: true, versionKey: false },
);

financialConfigurationSchema.index({ effectiveAt: -1, createdAt: -1 });

export default mongoose.models.FinancialConfiguration ||
  mongoose.model("FinancialConfiguration", financialConfigurationSchema);
