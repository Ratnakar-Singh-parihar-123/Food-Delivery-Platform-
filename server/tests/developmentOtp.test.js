import assert from "node:assert/strict";
import {
  clearDevelopmentDeliveryOtp,
  getDevelopmentDeliveryOtp,
  isDevelopmentOtpEnabled,
  storeDevelopmentDeliveryOtp,
} from "../utils/developmentOtp.js";

const originalNodeEnv = process.env.NODE_ENV;
const originalTestOtp = process.env.SHOW_TEST_OTP;
const orderId = "development-otp-test-order";

try {
  process.env.NODE_ENV = "development";
  delete process.env.SHOW_TEST_OTP;
  assert.equal(isDevelopmentOtpEnabled(), false);
  storeDevelopmentDeliveryOtp(orderId, "345678", Date.now() + 60_000);
  assert.equal(getDevelopmentDeliveryOtp(orderId), null);

  process.env.SHOW_TEST_OTP = "true";
  assert.equal(isDevelopmentOtpEnabled(), true);
  const expiresAt = new Date(Date.now() + 60_000);
  storeDevelopmentDeliveryOtp(orderId, "345678", expiresAt);
  assert.deepEqual(getDevelopmentDeliveryOtp(orderId), {
    otp: "345678",
    expiresAt: expiresAt.toISOString(),
  });

  process.env.NODE_ENV = "production";
  assert.equal(isDevelopmentOtpEnabled(), false);
  assert.equal(getDevelopmentDeliveryOtp(orderId), null);

  process.env.NODE_ENV = "development";
  process.env.SHOW_TEST_OTP = "true";
  storeDevelopmentDeliveryOtp(orderId, "345678", Date.now() - 1);
  assert.equal(getDevelopmentDeliveryOtp(orderId), null);
} finally {
  clearDevelopmentDeliveryOtp(orderId);
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalTestOtp === undefined) delete process.env.SHOW_TEST_OTP;
  else process.env.SHOW_TEST_OTP = originalTestOtp;
}

console.log("Development OTP gate and expiry tests passed.");
