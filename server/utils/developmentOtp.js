export const isDevelopmentOtpEnabled = () =>
  process.env.NODE_ENV !== "production" &&
  process.env.SHOW_TEST_OTP === "true";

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
