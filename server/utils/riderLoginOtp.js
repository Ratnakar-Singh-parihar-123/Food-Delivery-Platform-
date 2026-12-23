import { createHmac, timingSafeEqual } from "node:crypto";

export const RIDER_LOGIN_OTP_EXPIRY_MS = 10 * 60 * 1000;
export const RIDER_LOGIN_OTP_RESEND_COOLDOWN_MS = 30 * 1000;
export const RIDER_LOGIN_OTP_SEND_WINDOW_MS = 15 * 60 * 1000;
export const RIDER_LOGIN_OTP_SEND_LIMIT = 5;
export const RIDER_LOGIN_OTP_MAX_ATTEMPTS = 5;

export const hashRiderLoginOtp = otp => {
  const secret = process.env.JWT_RIDER_SECRET;
  if (!secret) throw new Error("JWT_RIDER_SECRET is required to hash rider OTPs.");
  return createHmac("sha256", secret).update(String(otp)).digest("hex");
};

export const isValidRiderLoginOtp = otp => /^\d{6}$/.test(String(otp || ""));

export const riderLoginOtpMatches = (otp, storedHash) => {
  if (!/^[a-f\d]{64}$/i.test(String(storedHash || ""))) return false;
  const providedHash = Buffer.from(hashRiderLoginOtp(otp), "hex");
  const expectedHash = Buffer.from(storedHash, "hex");
  return timingSafeEqual(providedHash, expectedHash);
};
