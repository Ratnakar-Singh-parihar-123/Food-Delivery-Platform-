import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Rider from "../models/rider.js";
import { errorHandler } from "../middleware/error.js";
import riderRoutes from "../routes/riderRoutes.js";

const originalEnv = {
  nodeEnv: process.env.NODE_ENV,
  showTestOtp: process.env.SHOW_TEST_OTP,
  devOtpFallback: process.env.RIDER_DEV_OTP_FALLBACK_ENABLED,
  devOtpPhones: process.env.RIDER_DEV_OTP_PHONES,
  riderSecret: process.env.JWT_RIDER_SECRET,
};
const originalConsoleInfo = console.info;
let mongo;
let server;

try {
  process.env.NODE_ENV = "development";
  process.env.SHOW_TEST_OTP = "false";
  process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = "true";
  process.env.RIDER_DEV_OTP_PHONES = "9876500199";
  process.env.JWT_RIDER_SECRET = "rider-otp-route-test-secret";
  console.info = () => {};

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Rider.syncIndexes();

  const app = express();
  app.use(express.json());
  app.use("/api/2026/rider", riderRoutes);
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/2026/rider`;
  const sendOtp = await fetch(`${baseUrl}/send/otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "9876500199" }),
  });
  const sendOtpBody = await sendOtp.json();
  assert.equal(sendOtp.status, 200);
  assert.equal(sendOtpBody.success, true);
  assert.ok(sendOtpBody.data.riderId);
  assert.match(sendOtp.headers.get("ratelimit-policy") || "", /30/);

  const protectedProfile = await fetch(`${baseUrl}/profile`);
  const protectedProfileBody = await protectedProfile.json();
  assert.equal(protectedProfile.status, 401);
  assert.equal(protectedProfileBody.message, "Authentication required");

  console.log(
    "Rider OTP route is public and rate-limited; protected rider profile still requires authentication.",
  );
} finally {
  console.info = originalConsoleInfo;
  if (server?.listening) {
    await new Promise(resolve => server.close(resolve));
  }
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (originalEnv.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnv.nodeEnv;
  if (originalEnv.showTestOtp === undefined) delete process.env.SHOW_TEST_OTP;
  else process.env.SHOW_TEST_OTP = originalEnv.showTestOtp;
  if (originalEnv.devOtpFallback === undefined) {
    delete process.env.RIDER_DEV_OTP_FALLBACK_ENABLED;
  } else {
    process.env.RIDER_DEV_OTP_FALLBACK_ENABLED = originalEnv.devOtpFallback;
  }
  if (originalEnv.devOtpPhones === undefined) {
    delete process.env.RIDER_DEV_OTP_PHONES;
  } else {
    process.env.RIDER_DEV_OTP_PHONES = originalEnv.devOtpPhones;
  }
  if (originalEnv.riderSecret === undefined) {
    delete process.env.JWT_RIDER_SECRET;
  } else {
    process.env.JWT_RIDER_SECRET = originalEnv.riderSecret;
  }
}
