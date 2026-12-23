import crypto from "node:crypto";
import Customer from "../models/customer.js";
import Order from "../models/order.js";
import { sendDeliveryOtpSms } from "./twilio.js";
import { normalizeIndianPhone } from "../utils/indianPhone.js";
import {
  isDevelopmentOtpEnabled,
  storeDevelopmentDeliveryOtp,
} from "../utils/developmentOtp.js";

export const DELIVERY_OTP_EXPIRY_MS = 15 * 60 * 1000;
export const DELIVERY_OTP_RESEND_COOLDOWN_MS = 30 * 1000;
export const DELIVERY_OTP_MAX_ATTEMPTS = 5;

export const hashDeliveryOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

export const deliveryOtpMatches = (otp, storedHash) => {
  if (!/^[a-f\d]{64}$/i.test(String(storedHash || ""))) return false;
  const provided = Buffer.from(hashDeliveryOtp(otp), "hex");
  const expected = Buffer.from(String(storedHash), "hex");
  return crypto.timingSafeEqual(provided, expected);
};

export const isValidDeliveryOtp = (otp) => /^\d{6}$/.test(String(otp || ""));

const resolveCustomerPhone = async (order) => {
  const addressPhone = normalizeIndianPhone(order.deliveryAddress?.phone || "");
  if (addressPhone) return addressPhone;

  if (!order.customer) return "";
  const customer = await Customer.findById(order.customer)
    .select("phone")
    .lean();
  return normalizeIndianPhone(customer?.phone || "");
};

/**
 * Generates, hashes, persists, and delivers a customer delivery verification OTP.
 * Never logs or returns the plaintext OTP in production.
 * In development (NODE_ENV=development && SHOW_TEST_OTP=true), stores it in the
 * ephemeral dev-only map and prints a clearly marked dev notice if SMS fails.
 */
export const issueCustomerDeliveryOtp = async (
  order,
  { resend = false } = {},
) => {
  const now = new Date();
  if (resend && order.deliveryOTPLastSentAt) {
    const elapsed = now.getTime() - new Date(order.deliveryOTPLastSentAt).getTime();
    if (elapsed < DELIVERY_OTP_RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil(
        (DELIVERY_OTP_RESEND_COOLDOWN_MS - elapsed) / 1000,
      );
      const err = new Error(
        `Please wait ${waitSeconds}s before requesting a new delivery OTP.`,
      );
      err.statusCode = 429;
      err.code = "DELIVERY_OTP_RESEND_COOLDOWN";
      throw err;
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const hashedOtp = hashDeliveryOtp(otp);
  const otpExpiresAt = new Date(now.getTime() + DELIVERY_OTP_EXPIRY_MS);

  order.deliveryOTP = hashedOtp;
  order.deliveryOTPExpires = otpExpiresAt;
  order.deliveryOTPAttempts = 0;
  order.deliveryOTPLastSentAt = now;
  order.deliveryOTPDeliveryStatus = "pending";
  order.deliveryOTPDeliveryError = "";
  order.deliveryOTPDeliveredAt = null;
  order.otpVerified = false;

  // Persist hash & metadata immediately so failed SMS never leaves stale OTPs.
  await Order.updateOne(
    { _id: order._id },
    {
      $set: {
        deliveryOTP: hashedOtp,
        deliveryOTPExpires: otpExpiresAt,
        deliveryOTPAttempts: 0,
        deliveryOTPLastSentAt: now,
        deliveryOTPDeliveryStatus: "pending",
        deliveryOTPDeliveryError: "",
        deliveryOTPDeliveredAt: null,
        otpVerified: false,
      },
    },
  );

  const customerPhone = await resolveCustomerPhone(order);
  const devEnabled = isDevelopmentOtpEnabled();
  let deliveryStatus = "failed";
  let deliveryError = "";
  let deliveredAt = null;

  if (!customerPhone) {
    deliveryStatus = "failed";
    deliveryError = "MISSING_CUSTOMER_PHONE";
  } else {
    try {
      await sendDeliveryOtpSms(
        customerPhone,
        otp,
        order.orderNumber || String(order._id).slice(-6),
      );
      deliveryStatus = "sent";
      deliveredAt = new Date();
    } catch (smsError) {
      deliveryStatus = devEnabled ? "development_only" : "failed";
      deliveryError =
        smsError?.cause?.code
          ? `TWILIO_${smsError.cause.code}`
          : "SMS_DELIVERY_FAILED";
    }
  }

  if (devEnabled) {
    storeDevelopmentDeliveryOtp(order._id, otp, otpExpiresAt);
    const masked = customerPhone
      ? `${customerPhone.slice(0, 5)}XXXXXX${customerPhone.slice(-2)}`
      : "unavailable";
    console.info(
      [
        "[CUSTOMER DELIVERY OTP - DEVELOPMENT]",
        `Order: ${order.orderNumber || order._id}`,
        `Customer: ${masked}`,
        `SMS Status: ${deliveryStatus}${deliveryError ? ` (${deliveryError})` : ""}`,
        `OTP: ${otp}`,
        `Expires At: ${otpExpiresAt.toISOString()}`,
        "Environment: development",
      ].join("\n"),
    );
  }

  order.deliveryOTPDeliveryStatus = deliveryStatus;
  order.deliveryOTPDeliveryError = deliveryError;
  order.deliveryOTPDeliveredAt = deliveredAt;

  await Order.updateOne(
    { _id: order._id },
    {
      $set: {
        deliveryOTPDeliveryStatus: deliveryStatus,
        deliveryOTPDeliveryError: deliveryError,
        deliveryOTPDeliveredAt: deliveredAt,
      },
    },
  );

  return {
    deliveryStatus,
    deliveryError,
    expiresAt: otpExpiresAt.toISOString(),
  };
};
