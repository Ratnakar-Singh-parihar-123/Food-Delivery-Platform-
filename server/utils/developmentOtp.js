import { getIndianNationalPhone } from "./indianPhone.js";

export const isDevelopmentOtpEnabled = () =>
  process.env.NODE_ENV === "development" &&
  process.env.SHOW_TEST_OTP === "true";

export const isRiderDevelopmentOtpAllowed = phone => {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.RIDER_DEV_OTP_FALLBACK_ENABLED !== "true"
  ) {
    return false;
  }
  const nationalPhone = getIndianNationalPhone(phone);
  if (!nationalPhone) return false;

  const allowedPhones = (process.env.RIDER_DEV_OTP_PHONES || "")
    .split(",")
    .map(getIndianNationalPhone)
    .filter(Boolean);
  return allowedPhones.includes(nationalPhone);
};

const deliveryOtps = new Map();

const removeExpiredOtps = () => {
  const now = Date.now();
  for (const [orderId, entry] of deliveryOtps) {
    if (entry.expiresAt <= now) deliveryOtps.delete(orderId);
  }
};

export const storeDevelopmentDeliveryOtp = (orderId, otp, expiresAt) => {
  if (!isDevelopmentOtpEnabled()) return;

  removeExpiredOtps();
  const expiration = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiration) || expiration <= Date.now()) return;

  deliveryOtps.set(String(orderId), { otp: String(otp), expiresAt: expiration });
};

export const getDevelopmentDeliveryOtp = orderId => {
  if (!isDevelopmentOtpEnabled()) return null;

  const key = String(orderId);
  const entry = deliveryOtps.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    deliveryOtps.delete(key);
    return null;
  }

  return {
    otp: entry.otp,
    expiresAt: new Date(entry.expiresAt).toISOString(),
  };
};

export const clearDevelopmentDeliveryOtp = orderId => {
  deliveryOtps.delete(String(orderId));
};
