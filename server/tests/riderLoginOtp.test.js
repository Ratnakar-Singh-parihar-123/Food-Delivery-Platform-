import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  riderSendOtp,
  riderVerifyOtp,
} from "../controllers/riderController.js";
import Rider from "../models/rider.js";
import {
  hashRiderLoginOtp,
  riderLoginOtpMatches,
} from "../utils/riderLoginOtp.js";

const originalEnv = {
  nodeEnv: process.env.NODE_ENV,
  showTestOtp: process.env.SHOW_TEST_OTP,
  riderDevPhones: process.env.RIDER_DEV_OTP_PHONES,
  riderFallback: process.env.RIDER_DEV_OTP_FALLBACK_ENABLED,
  riderSecret: process.env.JWT_RIDER_SECRET,
  twilioSid: process.env.TWILIO_ACCOUNT_SID,
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN,
  twilioPhone: process.env.TWILIO_PHONE_NUMBER,
};
const originalConsoleInfo = console.info;
const consoleInfoLogs = [];

const callController = (controller, body) =>
  new Promise((resolve, reject) => {
    controller(
      { body, params: {}, query: {}, app: { get: () => null } },
      { json: resolve, status() { return this; } },
      reject,
    );
  });

const expectControllerError = async (controller, body, statusCode) => {
  await assert.rejects(callController(controller, body), error => {
    assert.equal(error.statusCode, statusCode);
    return true;
  });
};

let mongo;
try {
  console.info = (...args) => consoleInfoLogs.push(args.join(" "));
  process.env.NODE_ENV = "development";
  process.env.SHOW_TEST_OTP = "true";
  process.env.RIDER_DEV_OTP_PHONES = "9876543210,9123456789";
  process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = "true";
  process.env.JWT_RIDER_SECRET = "test-rider-login-otp-secret";
  delete process.env.TWILIO_ACCOUNT_SID;
  delete process.env.TWILIO_AUTH_TOKEN;
  delete process.env.TWILIO_PHONE_NUMBER;

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Rider.syncIndexes();

  const firstSend = await callController(riderSendOtp, {
    phone: "9876543210",
  });
  await expectControllerError(
    riderVerifyOtp,
    { riderId: "invalid-id", otp: "123456" },
    400,
  );
  const riderId = firstSend.data.riderId.toString();
  const otp = firstSend.data.otp;
  const developmentLog = consoleInfoLogs.find(log =>
    log.includes("[RIDER LOGIN OTP - DEVELOPMENT]"),
  );
  assert.match(otp, /^\d{6}$/);
  assert.equal(firstSend.data.otpExpiresAt.length > 0, true);
  assert.ok(developmentLog);
  assert.ok(developmentLog.includes("Mobile: 98XXXXXX10"));
  assert.ok(developmentLog.includes(`OTP: ${otp}`));
  assert.ok(developmentLog.includes(`Expires At: ${firstSend.data.otpExpiresAt}`));
  assert.ok(developmentLog.includes("Environment: development"));

  let savedRider = await Rider.findById(riderId).select(
    "+phoneOtp +phoneOtpExpires +phoneOtpAttempts +phoneOtpLastSentAt +phoneOtpSendCount",
  );
  assert.ok(savedRider.phoneOtp);
  assert.notEqual(savedRider.phoneOtp, otp);
  assert.equal(savedRider.phoneOtp, hashRiderLoginOtp(otp));
  assert.equal(riderLoginOtpMatches(otp, savedRider.phoneOtp), true);
  assert.equal(riderLoginOtpMatches("000000", savedRider.phoneOtp), false);
  assert.equal(savedRider.phoneOtpAttempts, 0);
  assert.equal(savedRider.phoneOtpSendCount, 1);
  assert.ok(savedRider.phoneOtpExpires > new Date());

  await expectControllerError(
    riderSendOtp,
    { phone: "9876543210" },
    429,
  );
  await Rider.updateOne(
    { _id: riderId },
    {
      $set: {
        phoneOtpLastSentAt: new Date(Date.now() - 31_000),
        phoneOtpWindowStartedAt: new Date(),
        phoneOtpSendCount: 5,
      },
    },
  );
  await expectControllerError(
    riderSendOtp,
    { phone: "9876543210" },
    429,
  );

  const verified = await callController(riderVerifyOtp, {
    riderId,
    otp,
  });
  assert.equal(verified.action, "create_profile");
  savedRider = await Rider.findById(riderId).select("+phoneOtp +phoneOtpExpires");
  assert.equal(savedRider.phoneOtp, null);
  assert.equal(savedRider.phoneOtpExpires, null);
  assert.equal(savedRider.isPhoneVerified, true);
  await expectControllerError(riderVerifyOtp, { riderId, otp }, 400);

  await Rider.updateOne(
    { _id: riderId },
    {
      $set: {
        phoneOtpLastSentAt: new Date(Date.now() - 31_000),
        phoneOtpWindowStartedAt: new Date(Date.now() - 16 * 60_000),
        phoneOtpSendCount: 5,
      },
    },
  );
  const expiringSend = await callController(riderSendOtp, {
    phone: "9876543210",
  });
  await Rider.updateOne(
    { _id: riderId },
    { $set: { phoneOtpExpires: new Date(Date.now() - 1_000) } },
  );
  await expectControllerError(
    riderVerifyOtp,
    { riderId, otp: expiringSend.data.otp },
    400,
  );
  savedRider = await Rider.findById(riderId).select("+phoneOtp +phoneOtpExpires");
  assert.equal(savedRider.phoneOtp, null);
  assert.equal(savedRider.phoneOtpExpires, null);

  const attemptsResponse = await callController(riderSendOtp, {
    phone: "9123456789",
  });
  const attemptsRiderId = attemptsResponse.data.riderId.toString();
  const validOtp = attemptsResponse.data.otp;
  const wrongOtp = validOtp === "000000" ? "000001" : "000000";
  for (let attempt = 1; attempt < 5; attempt += 1) {
    await expectControllerError(
      riderVerifyOtp,
      { riderId: attemptsRiderId, otp: wrongOtp },
      400,
    );
  }
  await expectControllerError(
    riderVerifyOtp,
    { riderId: attemptsRiderId, otp: wrongOtp },
    429,
  );
  savedRider = await Rider.findById(attemptsRiderId).select(
    "+phoneOtp +phoneOtpAttempts",
  );
  assert.equal(savedRider.phoneOtp, null);
  assert.equal(savedRider.phoneOtpAttempts, 5);

  await expectControllerError(
    riderSendOtp,
    { phone: "9876500000" },
    502,
  );
  const failedDeliveryRider = await Rider.findOne({
    phone: "9876500000",
  }).select("+phoneOtp +phoneOtpExpires");
  assert.equal(failedDeliveryRider.phoneOtp, null);
  assert.equal(failedDeliveryRider.phoneOtpExpires, null);

  process.env.NODE_ENV = "production";
  process.env.RIDER_DEV_OTP_PHONES = "9876500001";
  const logsBeforeProductionRequest = consoleInfoLogs.length;
  await expectControllerError(
    riderSendOtp,
    { phone: "9876500001" },
    502,
  );
  assert.equal(consoleInfoLogs.length, logsBeforeProductionRequest);

  console.log("Rider login OTP persistence, limits, and delivery tests passed.");
} finally {
  console.info = originalConsoleInfo;
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (originalEnv.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnv.nodeEnv;
  if (originalEnv.showTestOtp === undefined)
    delete process.env.SHOW_TEST_OTP;
  else process.env.SHOW_TEST_OTP = originalEnv.showTestOtp;
  if (originalEnv.riderDevPhones === undefined)
    delete process.env.RIDER_DEV_OTP_PHONES;
  else process.env.RIDER_DEV_OTP_PHONES = originalEnv.riderDevPhones;
  if (originalEnv.riderFallback === undefined)
    delete process.env.RIDER_DEV_OTP_FALLBACK_ENABLED;
  else
    process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = originalEnv.riderFallback;
  if (originalEnv.riderSecret === undefined)
    delete process.env.JWT_RIDER_SECRET;
  else process.env.JWT_RIDER_SECRET = originalEnv.riderSecret;
  if (originalEnv.twilioSid === undefined)
    delete process.env.TWILIO_ACCOUNT_SID;
  else process.env.TWILIO_ACCOUNT_SID = originalEnv.twilioSid;
  if (originalEnv.twilioAuthToken === undefined)
    delete process.env.TWILIO_AUTH_TOKEN;
  else process.env.TWILIO_AUTH_TOKEN = originalEnv.twilioAuthToken;
  if (originalEnv.twilioPhone === undefined)
    delete process.env.TWILIO_PHONE_NUMBER;
  else process.env.TWILIO_PHONE_NUMBER = originalEnv.twilioPhone;
}
