import crypto from "node:crypto";
import RegistrationFeeConfiguration from "../models/RegistrationFeeConfiguration.js";
import VendorRegistrationFeeExemption from "../models/VendorRegistrationFeeExemption.js";
import VendorRegistrationPayment from "../models/VendorRegistrationPayment.js";
import Vendor from "../models/vendor.js";
import { ApiError } from "../utils/ApiError.js";
import {
  getRazorpayClient,
  isRazorpayConfigured,
} from "./razorpayClient.js";

export const getEffectiveRegistrationFeeConfiguration = async (
  effectiveAt = new Date(),
) =>
  RegistrationFeeConfiguration.findOne({
    effectiveAt: { $lte: effectiveAt },
  }).sort({ effectiveAt: -1, createdAt: -1 }).lean();

export const getVendorRegistrationFeeStatus = async (vendor) => {
  if (vendor?.approvalStatus === "approved") {
    return {
      required: false,
      amountPaise: 0,
      status: "not_required",
      reason: "Approved vendors are not charged retroactively",
    };
  }
  const exemption = await VendorRegistrationFeeExemption.findOne({
    vendorId: vendor._id,
    exempt: true,
  }).lean();
  if (exemption) {
    return {
      required: false,
      amountPaise: 0,
      status: "exempt",
      exemption,
    };
  }
  const config = await getEffectiveRegistrationFeeConfiguration();
  if (!config?.enabled || !Number.isSafeInteger(config.amountPaise)) {
    return {
      required: false,
      amountPaise: 0,
      status: "not_required",
      configuration: config,
    };
  }
  if (config.amountPaise <= 0) {
    return {
      required: false,
      amountPaise: 0,
      status: "not_required",
      configuration: config,
    };
  }
  return {
    required: true,
    amountPaise: config.amountPaise,
    availablePaymentMethods:
      isRazorpayConfigured() &&
      (config.supportedPaymentMethods || ["razorpay"]).includes("razorpay")
        ? ["razorpay"]
        : [],
    status:
      vendor.registrationFeeStatus === "verified"
        ? "verified"
        : "pending",
    configuration: config,
  };
};

export const createVendorRegistrationFeeOrder = async ({
  vendorId,
  idempotencyKey,
  paymentMethod = "razorpay",
  provider,
}) => {
  if (!["razorpay", "upi"].includes(paymentMethod)) {
    throw new ApiError(400, "Unsupported registration fee payment method");
  }
  if (
    typeof idempotencyKey !== "string" ||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)
  ) {
    throw new ApiError(400, "A valid idempotencyKey is required");
  }
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const feeStatus = await getVendorRegistrationFeeStatus(vendor);
  if (!feeStatus.required) {
    return { vendor, feeStatus, payment: null, alreadySubmitted: false };
  }
  const configuration = feeStatus.configuration;
  const razorpayAllowed =
    (configuration?.supportedPaymentMethods || ["razorpay"]).includes(
      "razorpay",
    ) &&
    (isRazorpayConfigured() || Boolean(provider));
  if (paymentMethod === "upi") {
    throw new ApiError(
      400,
      "UPI payment verification is not supported; select Razorpay",
    );
  }
  if (paymentMethod !== "razorpay" || !razorpayAllowed) {
    throw new ApiError(
      503,
      "No verified registration payment method is currently available",
    );
  }

  const existing = await VendorRegistrationPayment.findOne({
    vendorId,
    idempotencyKey,
  });
  if (existing) {
    if (
      existing.amountPaise !== feeStatus.amountPaise ||
      existing.paymentMethod !== "razorpay"
    ) {
      throw new ApiError(
        409,
        "Registration fee idempotency key was reused with different details",
      );
    }
    if (existing.providerOrderId) {
      return {
        vendor,
        feeStatus,
        payment: existing,
        providerOrderId: existing.providerOrderId,
        alreadySubmitted: true,
      };
    }
  }

  if (!provider && !isRazorpayConfigured()) {
    throw new ApiError(503, "Razorpay is not configured for registration fees");
  }
  const razorpay = provider || getRazorpayClient();
  let payment = existing;
  try {
    if (!payment) {
      payment = await VendorRegistrationPayment.create({
        vendorId,
        amountPaise: feeStatus.amountPaise,
        paymentMethod: "razorpay",
        idempotencyKey,
        status: "pending",
      });
    }
    const order = await razorpay.orders.create({
      amount: feeStatus.amountPaise,
      currency: "INR",
      receipt: `vendor_registration_${String(payment._id).slice(-20)}`,
      notes: {
        purpose: "vendor_registration_fee",
        vendor_id: String(vendorId),
        payment_id: String(payment._id),
      },
    });
    payment.providerOrderId = order.id;
    await payment.save();
    return {
      vendor,
      feeStatus,
      payment,
      providerOrderId: order.id,
      providerOrder: order,
      alreadySubmitted: Boolean(existing),
    };
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await VendorRegistrationPayment.findOne({
        vendorId,
        idempotencyKey,
      });
      if (duplicate) {
        return {
          vendor,
          feeStatus,
          payment: duplicate,
          providerOrderId: duplicate.providerOrderId,
          alreadySubmitted: true,
        };
      }
    }
    throw error;
  }
};

export const verifyVendorRegistrationFeePayment = async ({
  vendorId,
  paymentId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  provider,
}) => {
  const payment = await VendorRegistrationPayment.findOne({
    _id: paymentId,
    vendorId,
  });
  if (!payment) throw new ApiError(404, "Registration fee payment not found");
  if (
    !razorpayOrderId ||
    !razorpayPaymentId ||
    payment.providerOrderId !== razorpayOrderId
  ) {
    throw new ApiError(400, "Invalid Razorpay registration fee details");
  }
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) throw new ApiError(503, "Razorpay is not configured");
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
  if (
    typeof razorpaySignature !== "string" ||
    razorpaySignature !== expected
  ) {
    throw new ApiError(400, "Invalid registration fee payment signature");
  }
  if (payment.status === "verified") {
    if (
      payment.providerPaymentId &&
      payment.providerPaymentId !== razorpayPaymentId
    ) {
      throw new ApiError(409, "A different Razorpay payment was already verified");
    }
    if (payment.providerPaymentId === razorpayPaymentId) return payment;
  }
  if (!provider && !isRazorpayConfigured()) {
    throw new ApiError(503, "Razorpay is not configured");
  }
  const razorpay = provider || getRazorpayClient();
  let providerPayment;
  try {
    providerPayment = await razorpay.payments.fetch(razorpayPaymentId);
  } catch (error) {
    throw new ApiError(502, "Could not verify registration fee payment with Razorpay");
  }
  if (
    providerPayment.status !== "captured" ||
    providerPayment.order_id !== razorpayOrderId ||
    Number(providerPayment.amount) !== payment.amountPaise ||
    providerPayment.currency !== "INR"
  ) {
    throw new ApiError(
      400,
      "Razorpay payment does not match the registration fee order",
    );
  }
  payment.providerPaymentId = razorpayPaymentId;
  payment.signatureVerified = true;
  payment.status = "verified";
  payment.verifiedAt = new Date();
  await payment.save();
  await Vendor.updateOne(
    { _id: vendorId },
    {
      $set: {
        registrationFeeStatus: "verified",
        registrationFeeVerifiedAt: payment.verifiedAt,
      },
    },
  );
  return payment;
};

export const captureRegistrationFeePaymentFromProvider = async (
  paymentEntity,
  provider,
) => {
  if (
    !paymentEntity?.order_id ||
    !paymentEntity?.id ||
    paymentEntity.status !== "captured"
  ) {
    return false;
  }
  const payment = await VendorRegistrationPayment.findOne({
    providerOrderId: paymentEntity.order_id,
  });
  if (!payment) return false;
  if (payment.status === "verified") {
    return payment.providerPaymentId === paymentEntity.id;
  }
  if (
    Number(paymentEntity.amount) !== payment.amountPaise ||
    paymentEntity.currency !== "INR"
  ) {
    throw new ApiError(
      400,
      "Captured Razorpay payment does not match the registration fee",
    );
  }
  payment.providerPaymentId = paymentEntity.id;
  payment.signatureVerified = true;
  payment.status = "verified";
  payment.verifiedAt = new Date();
  await payment.save();
  await Vendor.updateOne(
    { _id: payment.vendorId },
    {
      $set: {
        registrationFeeStatus: "verified",
        registrationFeeVerifiedAt: payment.verifiedAt,
      },
    },
  );
  return true;
};

export const failRegistrationFeePaymentFromProvider = async (
  paymentEntity,
) => {
  if (!paymentEntity?.order_id) return false;
  const updated = await VendorRegistrationPayment.updateOne(
    {
      providerOrderId: paymentEntity.order_id,
      status: "pending",
    },
    {
      $set: {
        status: "failed",
        ...(paymentEntity.id
          ? { providerPaymentId: paymentEntity.id }
          : {}),
        failureReason:
          paymentEntity.error_description ||
          paymentEntity.error_reason ||
          "Razorpay registration fee payment failed",
      },
    },
  );
  return updated.modifiedCount === 1;
};
