import assert from "node:assert/strict";
import {
  clearDevelopmentDeliveryOtp,
  getDevelopmentDeliveryOtp,
  isDevelopmentOtpEnabled,
  isRiderDevelopmentOtpAllowed,
  storeDevelopmentDeliveryOtp,
} from "../utils/developmentOtp.js";

const originalNodeEnv = process.env.NODE_ENV;
const originalTestOtp = process.env.SHOW_TEST_OTP;
const originalRiderDevPhones = process.env.RIDER_DEV_OTP_PHONES;
const originalRiderFallback = process.env.RIDER_DEV_OTP_FALLBACK_ENABLED;
const orderId = "development-otp-test-order";

try {
  process.env.NODE_ENV = "development";
  delete process.env.SHOW_TEST_OTP;
  assert.equal(isDevelopmentOtpEnabled(), false);
  storeDevelopmentDeliveryOtp(orderId, "345678", Date.now() + 60_000);
  assert.equal(getDevelopmentDeliveryOtp(orderId), null);

  process.env.SHOW_TEST_OTP = "true";
  process.env.RIDER_DEV_OTP_PHONES = "9876543210,+919123456789";
  process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = "true";
  assert.equal(isDevelopmentOtpEnabled(), true);
  assert.equal(isRiderDevelopmentOtpAllowed("9876543210"), true);
  assert.equal(isRiderDevelopmentOtpAllowed("+91 91234 56789"), true);
  assert.equal(isRiderDevelopmentOtpAllowed("9876500000"), false);
  const expiresAt = new Date(Date.now() + 60_000);
  storeDevelopmentDeliveryOtp(orderId, "345678", expiresAt);
  assert.deepEqual(getDevelopmentDeliveryOtp(orderId), {
    otp: "345678",
    expiresAt: expiresAt.toISOString(),
  });

  process.env.NODE_ENV = "production";
  process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = "true";
  assert.equal(isDevelopmentOtpEnabled(), false);
  assert.equal(isRiderDevelopmentOtpAllowed("9876543210"), false);
  assert.equal(getDevelopmentDeliveryOtp(orderId), null);

  process.env.NODE_ENV = "development";
  process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = "true";
  process.env.SHOW_TEST_OTP = "true";
  clearDevelopmentDeliveryOtp(orderId);
  storeDevelopmentDeliveryOtp(orderId, "345678", Date.now() - 1);
  assert.equal(getDevelopmentDeliveryOtp(orderId), null);
} finally {
  clearDevelopmentDeliveryOtp(orderId);
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalTestOtp === undefined) delete process.env.SHOW_TEST_OTP;
  else process.env.SHOW_TEST_OTP = originalTestOtp;
  if (originalRiderDevPhones === undefined)
    delete process.env.RIDER_DEV_OTP_PHONES;
  else process.env.RIDER_DEV_OTP_PHONES = originalRiderDevPhones;
  if (originalRiderFallback === undefined)
    delete process.env.RIDER_DEV_OTP_FALLBACK_ENABLED;
  else
    process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = originalRiderFallback;
}

console.log("Development OTP gate and expiry tests passed.");
