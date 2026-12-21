import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import RegistrationFeeConfiguration from "../models/RegistrationFeeConfiguration.js";
import VendorRegistrationFeeExemption from "../models/VendorRegistrationFeeExemption.js";
import VendorRegistrationPayment from "../models/VendorRegistrationPayment.js";
import Vendor from "../models/vendor.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  createVendorRegistrationFeeOrder,
  getEffectiveRegistrationFeeConfiguration,
  getVendorRegistrationFeeStatus as resolveVendorRegistrationFeeStatus,
  verifyVendorRegistrationFeePayment,
} from "../services/registrationFeeService.js";

export const getRegistrationFeeConfiguration = asyncHandler(async (req, res) => {
  const configuration = await getEffectiveRegistrationFeeConfiguration();
  res.json({ success: true, data: { configuration } });
});

export const updateRegistrationFeeConfiguration = asyncHandler(
  async (req, res) => {
    const enabled = req.body?.enabled;
    const amountPaise = Number(req.body?.amountPaise);
    const reason = typeof req.body?.reason === "string"
      ? req.body.reason.trim()
      : "";
    const qrImageUrl =
      typeof req.body?.qrImageUrl === "string"
        ? req.body.qrImageUrl.trim()
        : "";
    const upiId =
      typeof req.body?.upiId === "string"
        ? req.body.upiId.trim()
        : "";
    const supportedPaymentMethods = Array.isArray(
      req.body?.supportedPaymentMethods,
    )
      ? [...new Set(req.body.supportedPaymentMethods)]
      : ["razorpay"];
    if (typeof enabled !== "boolean") {
      throw new ApiError(400, "enabled must be boolean");
    }
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) {
      throw new ApiError(400, "amountPaise must be a non-negative integer");
    }
    if (enabled && amountPaise <= 0) {
      throw new ApiError(400, "An enabled registration fee must be greater than zero");
    }
    if (!reason || reason.length > 500) {
      throw new ApiError(400, "A reason is required");
    }
    if (
      supportedPaymentMethods.some(
        (method) => !["razorpay", "upi"].includes(method),
      )
    ) {
      throw new ApiError(400, "Unsupported registration payment method");
    }
    if (
      enabled &&
      (supportedPaymentMethods.length !== 1 ||
        supportedPaymentMethods[0] !== "razorpay")
    ) {
      throw new ApiError(
        400,
        "Razorpay is the only registration method with automatic payment verification",
      );
    }
    const configuration = await RegistrationFeeConfiguration.create({
      enabled,
      amountPaise,
      qrImageUrl,
      upiId,
      supportedPaymentMethods,
      effectiveAt: new Date(),
      reason,
      updatedBy: req.admin._id,
    });
    await createAuditLog({
      actor: {
        id: req.admin._id,
        type: "admin",
        name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
        email: req.admin.email,
      },
      action: "registration_fee_configuration_updated",
      module: "registration_fee",
      target: { id: configuration._id, type: "configuration", name: String(configuration._id) },
      description: reason,
      req,
    });
    res.status(201).json({ success: true, data: { configuration } });
  },
);

export const setVendorRegistrationFeeExemption = asyncHandler(
  async (req, res) => {
    const vendor = await Vendor.findById(req.params.vendorId);
    if (!vendor) throw new ApiError(404, "Vendor not found");
    const exempt = req.body?.exempt;
    const reason =
      typeof req.body?.reason === "string"
        ? req.body.reason.trim()
        : "";
    if (typeof exempt !== "boolean") {
      throw new ApiError(400, "exempt must be boolean");
    }
    if (!reason) throw new ApiError(400, "A reason is required");
    let exemption;
    if (exempt) {
      exemption = await VendorRegistrationFeeExemption.findOneAndUpdate(
        { vendorId: vendor._id },
        {
          $set: {
            exempt: true,
            reason,
            effectiveAt: new Date(),
            grantedBy: req.admin._id,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true },
      );
      vendor.registrationFeeStatus = "exempt";
      await vendor.save();
    } else {
      exemption = await VendorRegistrationFeeExemption.findOneAndDelete({
        vendorId: vendor._id,
      });
      vendor.registrationFeeStatus =
        vendor.approvalStatus === "approved"
          ? "not_required"
          : "pending";
      await vendor.save();
    }
    await createAuditLog({
      actor: {
        id: req.admin._id,
        type: "admin",
        name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
        email: req.admin.email,
      },
      action: exempt
        ? "registration_fee_exemption_granted"
        : "registration_fee_exemption_removed",
      module: "registration_fee",
      target: { id: vendor._id, type: "vendor", name: vendor.businessName },
      description: reason,
      req,
    });
    res.json({ success: true, data: { vendor, exemption } });
  },
);

export const getVendorRegistrationFeePayments = asyncHandler(
  async (req, res) => {
    const filter = {};
    if (req.params.vendorId) filter.vendorId = req.params.vendorId;
    if (req.query.status) {
      if (!["pending", "verified", "failed", "refunded"].includes(req.query.status)) {
        throw new ApiError(400, "Invalid registration fee payment status");
      }
      filter.status = req.query.status;
    }
    const payments = await VendorRegistrationPayment.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: { payments } });
  },
);

export const getVendorRegistrationFeeStatus = asyncHandler(
  async (req, res) => {
    const vendor = await Vendor.findById(req.params.vendorId);
    if (!vendor) throw new ApiError(404, "Vendor not found");
    const status = await resolveVendorRegistrationFeeStatus(vendor);
    res.json({ success: true, data: status });
  },
);

export const getMyRegistrationFeeStatus = asyncHandler(async (req, res) => {
  const status = await resolveVendorRegistrationFeeStatus(req.vendor);
  res.json({ success: true, data: status });
});

export const createMyRegistrationFeeOrder = asyncHandler(async (req, res) => {
  const idempotencyKey =
    typeof req.body?.idempotencyKey === "string"
      ? req.body.idempotencyKey.trim()
      : req.get("Idempotency-Key")?.trim();
  const result = await createVendorRegistrationFeeOrder({
    vendorId: req.vendor._id,
    idempotencyKey,
    paymentMethod: req.body?.paymentMethod || "razorpay",
  });
  if (result.payment) {
    await createAuditLog({
      actor: {
        id: req.vendor._id,
        type: "vendor",
        name: req.vendor.businessName,
        email: req.vendor.email,
      },
      action: "registration_fee_payment_order_created",
      module: "registration_fee",
      target: { id: result.payment._id, type: "registration_payment", name: String(result.payment._id) },
      description: `Created registration fee payment order for ${result.feeStatus.amountPaise} paise`,
      req,
    });
  }
  res.status(result.alreadySubmitted ? 200 : 201).json({
    success: true,
    data: {
      feeStatus: result.feeStatus,
      payment: result.payment,
      providerOrderId: result.providerOrderId,
      keyId: process.env.RAZORPAY_KEY_ID,
      providerOrder: result.providerOrder,
    },
  });
});

export const verifyMyRegistrationFeePayment = asyncHandler(
  async (req, res) => {
    const payment = await verifyVendorRegistrationFeePayment({
      vendorId: req.vendor._id,
      paymentId: req.params.paymentId,
      razorpayOrderId: req.body?.razorpayOrderId,
      razorpayPaymentId: req.body?.razorpayPaymentId,
      razorpaySignature: req.body?.razorpaySignature,
    });
    await createAuditLog({
      actor: {
        id: req.vendor._id,
        type: "vendor",
        name: req.vendor.businessName,
        email: req.vendor.email,
      },
      action: "registration_fee_payment_verified",
      module: "registration_fee",
      target: { id: payment._id, type: "registration_payment", name: String(payment._id) },
      description: "Razorpay registration fee signature verified",
      req,
    });
    res.json({ success: true, data: { payment } });
  },
);
