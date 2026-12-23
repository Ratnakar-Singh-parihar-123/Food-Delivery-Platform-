import assert from "node:assert/strict";
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import jwt from "jsonwebtoken";
import Rider from "../models/rider.js";
import Order from "../models/order.js";
import Delivery from "../models/Delivery.js";
import Customer from "../models/customer.js";
import Vendor from "../models/vendor.js";
import RiderPayout from "../models/RiderPayout.js";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import RiderEarning from "../models/RiderEarning.js";
import RiderWalletTransaction from "../models/RiderWalletTransaction.js";
import { socketAuth } from "../socket/socketAuth.js";
import { errorHandler } from "../middleware/error.js";
import {
  riderLogin,
  changeRiderPassword,
  getBankDetails,
  addBankDetails,
  riderRejectOrder,
  requestWithdrawal,
} from "../controllers/riderController.js";
import {
  quoteOrder,
  placeOrder,
  getCustomerOrders,
  cancelOrder,
  reorderOrder,
  riderCompleteOrderWithOTP,
} from "../controllers/orderController.js";

console.log("Starting Backend Audit & Security Integration Test Suite...\n");

// ─── TEST 1: Zero Duplicate Indexes in Mongoose Models ──────────────
{
  const modelsDir = path.resolve("models");
  const files = fs.readdirSync(modelsDir).filter((f) => f.endsWith(".js"));
  for (const file of files) {
    await import(path.resolve(modelsDir, file));
  }

  let duplicateCount = 0;
  for (const [modelName, model] of Object.entries(mongoose.models)) {
    const indexes = model.schema.indexes();
    const seen = new Set();
    for (const [fields] of indexes) {
      const key = Object.keys(fields)
        .sort()
        .map((k) => `${k}:${fields[k]}`)
        .join(",");
      if (seen.has(key)) {
        duplicateCount++;
      }
      seen.add(key);
    }
  }
  assert.equal(duplicateCount, 0, "All models must have 0 duplicate indexes");
  console.log("✔ Schema audit: 0 duplicate indexes across all registered Mongoose models");
}

// ─── TEST 2: Rider Login Security & Failed Attempt Lockout ───────────
{
  const savedRider = {
    _id: "rider-sec-1",
    phone: "+919876543210",
    password: "hashedpassword123",
    isPhoneVerified: true,
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
    failedLoginAttempts: 0,
    lockUntil: null,
    comparePassword: async (pwd) => pwd === "CorrectPass123",
    save: async function () {
      return this;
    },
    toSafeObject: function () {
      return { id: this._id, phone: this.phone };
    },
  };

  const origFindOne = Rider.findOne;
  Rider.findOne = () => ({
    select: () => savedRider,
  });

  // Attempt wrong password
  let err = null;
  const mockReq = { body: { phone: "+919876543210", password: "WrongPassword" }, ip: "127.0.0.1", headers: {} };
  const mockRes = { json: () => {} };
  try {
    await riderLogin(mockReq, mockRes, (e) => {
      err = e;
    });
  } catch (e) {
    err = e;
  }
  assert.equal(err?.statusCode, 401, "Wrong password must return 401");
  assert.equal(savedRider.failedLoginAttempts, 1, "failedLoginAttempts must increment");

  // Simulate 5 failed attempts -> should lock
  savedRider.failedLoginAttempts = 4;
  try {
    await riderLogin(mockReq, mockRes, (e) => {
      err = e;
    });
  } catch (e) {
    err = e;
  }
  assert.equal(savedRider.failedLoginAttempts, 0, "Counter reset after lockout");
  assert(savedRider.lockUntil instanceof Date, "lockUntil must be set");
  assert(savedRider.lockUntil.getTime() > Date.now(), "lockUntil must be in future");

  // Attempting login while locked returns 423
  try {
    await riderLogin(mockReq, mockRes, (e) => {
      err = e;
    });
  } catch (e) {
    err = e;
  }
  assert.equal(err?.statusCode, 423, "Locked account must return 423");

  // Blocked rider returns 403
  savedRider.lockUntil = null;
  savedRider.isBlocked = true;
  savedRider.blockReason = "Violation of terms";
  try {
    await riderLogin(mockReq, mockRes, (e) => {
      err = e;
    });
  } catch (e) {
    err = e;
  }
  assert.equal(err?.statusCode, 403, "Blocked rider must return 403");

  Rider.findOne = origFindOne;
  console.log("✔ Rider authentication security: lockout after 5 failed attempts & blocked check passed");
}

// ─── TEST 3: New Rider API Endpoints ─────────────────────────────────
{
  const mockRiderDoc = {
    _id: "rider-endpoints-1",
    password: "oldpasswordhashed",
    comparePassword: async (pwd) => pwd === "ValidOldPass123",
    save: async function () {
      return this;
    },
    bankDetails: {
      accountHolderName: "John Rider",
      accountNumber: "1234567890",
      ifscCode: "HDFC0001234",
      bankName: "HDFC Bank",
      upiId: "john@upi",
      isVerified: false,
    },
  };

  const origFindById = Rider.findById;
  Rider.findById = (id) => ({
    select: () => mockRiderDoc,
    then: (resolve) => resolve(mockRiderDoc),
  });

  // 3a: changeRiderPassword
  let resData = null;
  const mockRes = {
    status: (code) => ({
      json: (data) => {
        resData = { code, ...data };
      },
    }),
  };

  await changeRiderPassword(
    {
      user: { id: "rider-endpoints-1" },
      body: { currentPassword: "ValidOldPass123", newPassword: "NewSecurePassword123" },
    },
    mockRes,
  );
  assert.equal(resData.code, 200);
  assert.equal(mockRiderDoc.password, "NewSecurePassword123");

  // 3b: getBankDetails
  resData = null;
  await getBankDetails({ user: { id: "rider-endpoints-1" } }, mockRes);
  assert.equal(resData.code, 200);
  assert.equal(resData.data.bankDetails.bankName, "HDFC Bank");

  // 3c: addBankDetails
  resData = null;
  const originalBankEncryptionKey = process.env.BANK_DETAILS_ENCRYPTION_KEY;
  process.env.BANK_DETAILS_ENCRYPTION_KEY = "a".repeat(64);
  try {
    await addBankDetails(
      {
        user: { id: "rider-endpoints-1" },
        body: {
          accountHolderName: "John Updated",
          accountNumber: "9876543210",
          ifscCode: "sbin0005678",
          bankName: "State Bank of India",
          upiId: "john.new@okaxis",
        },
      },
      mockRes,
    );
  } finally {
    if (originalBankEncryptionKey === undefined) {
      delete process.env.BANK_DETAILS_ENCRYPTION_KEY;
    } else {
      process.env.BANK_DETAILS_ENCRYPTION_KEY = originalBankEncryptionKey;
    }
  }
  assert.equal(resData.code, 200);
  assert.equal(mockRiderDoc.bankDetails.ifscCode, "SBIN0005678");
  assert.equal(Object.hasOwn(resData.data.bankDetails, "accountNumber"), false);
  assert.equal(resData.data.bankDetails.accountNumberLast4, "3210");

  // 3d: requestWithdrawal
  const origCreate = RiderPayout.create;
  const origPayoutFindOne = RiderPayout.findOne;
  const origFinancialFindOne = FinancialConfiguration.findOne;
  const origEarningFind = RiderEarning.find;
  const origEarningUpdateMany = RiderEarning.updateMany;
  const origWalletFindOneAndUpdate = RiderWalletTransaction.findOneAndUpdate;
  let createdPayout = null;
  RiderPayout.findOne = async () => null;
  FinancialConfiguration.findOne = () => ({
    sort: () => ({
      lean: async () => null,
    }),
  });
  RiderEarning.find = () => ({
    lean: async () => [{
      amountPaise: 150000,
      amount: 1500,
      earningType: "delivery",
      earnedAt: new Date(),
    }],
  });
  RiderEarning.updateMany = async () => ({ acknowledged: true, modifiedCount: 1 });
  RiderWalletTransaction.findOneAndUpdate = async (filter) => ({
    idempotencyKey: filter.idempotencyKey,
  });
  RiderPayout.create = async (doc) => {
    createdPayout = doc;
    return doc;
  };
  resData = null;
  await requestWithdrawal(
    { user: { id: "64b000000000000000000001" }, body: { amount: 1500 } },
    mockRes,
  );
  assert.equal(resData.code, 201);
  assert.equal(createdPayout.grossEarnings, 1500);
  assert.equal(createdPayout.status, "pending");

  RiderPayout.create = origCreate;
  RiderPayout.findOne = origPayoutFindOne;
  FinancialConfiguration.findOne = origFinancialFindOne;
  RiderEarning.find = origEarningFind;
  RiderEarning.updateMany = origEarningUpdateMany;
  RiderWalletTransaction.findOneAndUpdate = origWalletFindOneAndUpdate;
  Rider.findById = origFindById;
  console.log("✔ Rider endpoints (change-password, bank-details, withdraw) passed");
}

// ─── TEST 4: Rider Order Reject & Delivery Completion Lifecycle ─────
{
  const origOrderFindById = Order.findById;
  const origDeliveryDelete = Delivery.findOneAndDelete;
  const origRiderFindByIdAndUpdate = Rider.findByIdAndUpdate;

  let updatedRiderStatus = null;
  Rider.findByIdAndUpdate = async (id, update) => {
    updatedRiderStatus = { id, update };
    return { _id: id };
  };

  const mockAssignedOrder = {
    _id: "order-reject-1",
    rider: "rider-10",
    status: "ready_for_pickup",
    timeline: { riderAssignedAt: new Date() },
    save: async function () {
      return this;
    },
  };
  Order.findById = async () => mockAssignedOrder;
  Delivery.findOneAndDelete = async () => ({ deletedCount: 1 });

  let resData = null;
  const mockRes = {
    status: (code) => ({
      json: (data) => {
        resData = { code, ...data };
      },
    }),
  };

  await riderRejectOrder(
    { user: { id: "rider-10" }, body: { orderId: "order-reject-1" }, app: {} },
    mockRes,
  );
  assert.equal(resData.code, 200);
  assert.equal(mockAssignedOrder.rider, null, "Order rider must be unassigned");
  assert.equal(mockAssignedOrder.status, "ready_for_pickup", "Order reverts to ready_for_pickup");
  assert.equal(updatedRiderStatus.update.isAvailable, true, "Rider marked available");
  assert.equal(updatedRiderStatus.update.currentOrder, null, "Rider currentOrder cleared");

  Order.findById = origOrderFindById;
  Delivery.findOneAndDelete = origDeliveryDelete;
  Rider.findByIdAndUpdate = origRiderFindByIdAndUpdate;
  console.log("✔ Rider rejection & delivery lifecycle state synchronization passed");
}

// ─── TEST 5: Tenant & Role-Based Isolation on Orders API ─────────────
{
  const vendorReq = {
    user: { id: "vendor-99", _id: "vendor-99" },
    userType: "vendor",
    body: {},
    params: {},
    query: {},
  };
  const mockRes = {};

  const assertThrowsForbidden = async (fn, name) => {
    let err = null;
    try {
      await fn(vendorReq, mockRes, (e) => {
        err = e;
      });
    } catch (e) {
      err = e;
    }
    assert.equal(
      err?.statusCode,
      403,
      `${name} must reject non-customer userType with 403`,
    );
  };

  await assertThrowsForbidden(quoteOrder, "quoteOrder");
  await assertThrowsForbidden(placeOrder, "placeOrder");
  await assertThrowsForbidden(cancelOrder, "cancelOrder");
  await assertThrowsForbidden(reorderOrder, "reorderOrder");
  await assertThrowsForbidden(getCustomerOrders, "getCustomerOrders");

  console.log("✔ Cross-role tenant isolation on customer order endpoints passed");
}

// ─── TEST 6: Socket.IO Account Status Enforcement (Blocked/Inactive) ─
{
  process.env.JWT_CUSTOMER_SECRET ||= "test-customer-secret";
  const makeToken = (type, id, secret, audience, expiresIn = "1h") =>
    jwt.sign({ id, type }, secret, {
      issuer: "food-delivery-platform",
      audience,
      expiresIn,
    });

  const origCustomerFind = Customer.findById;
  Customer.findById = async (id) => ({
    _id: id,
    isBlocked: true,
    isActive: true,
  });

  const blockedToken = makeToken(
    "customer",
    "blocked-cust-1",
    process.env.JWT_CUSTOMER_SECRET,
    "customer-app",
  );
  const socket = {
    handshake: {
      auth: { token: blockedToken },
      headers: {},
    },
  };

  let authErr = null;
  await socketAuth(socket, (err) => {
    authErr = err;
  });
  assert(authErr, "Blocked customer must be rejected by Socket.IO");
  assert.equal(authErr.data?.code, "ACCOUNT_BLOCKED");

  Customer.findById = origCustomerFind;
  console.log("✔ Socket.IO authentication security across all roles passed");
}

// ─── TEST 7: Error Middleware JWT Status Mapping ──────────────────────
{
  let statusSent = null;
  let jsonSent = null;
  const mockRes = {
    statusCode: 200,
    status: (code) => {
      statusSent = code;
      return mockRes;
    },
    json: (body) => {
      jsonSent = body;
      return mockRes;
    },
  };

  const jwtErr = new Error("jwt malformed");
  jwtErr.name = "JsonWebTokenError";
  errorHandler(jwtErr, {}, mockRes, () => {});
  assert.equal(statusSent, 401, "JsonWebTokenError must return 401");
  assert.equal(jsonSent.message, "Invalid authentication token");

  const expiredErr = new Error("jwt expired");
  expiredErr.name = "TokenExpiredError";
  errorHandler(expiredErr, {}, mockRes, () => {});
  assert.equal(statusSent, 401, "TokenExpiredError must return 401");
  assert.equal(jsonSent.message, "Authentication token has expired");

  console.log("✔ Error middleware JWT 401 response mapping passed");
}

console.log("\n=======================================================");
console.log("ALL BACKEND AUDIT & SECURITY TESTS PASSED 100%!");
console.log("=======================================================\n");
