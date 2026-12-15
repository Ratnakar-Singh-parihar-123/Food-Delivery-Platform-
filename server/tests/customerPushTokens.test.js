import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Customer from "../models/customer.js";
import {
  registerCustomerPushToken,
  removeCustomerPushToken,
} from "../controllers/notificationController.js";

const DATABASE_NAME = "foodmitra_test_customer_push_tokens";
let mongo;

const invoke = async (controller, req) => {
  const res = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextError;
  await controller(req, res, (error) => {
    nextError = error;
  });
  if (nextError) throw nextError;
  return res;
};

const createCustomer = () =>
  Customer.create({
    firstName: "Push",
    email: `push-test-${new mongoose.Types.ObjectId()}@example.test`,
    password: "isolated-test-password",
  });

before(async () => {
  mongo = await MongoMemoryServer.create({
    instance: { dbName: DATABASE_NAME },
  });
  await mongoose.connect(mongo.getUri(DATABASE_NAME));
  await Customer.syncIndexes();
});

beforeEach(async () => {
  await Customer.deleteMany({});
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test("customer push tokens persist privately and duplicate registration is idempotent", async () => {
  const customer = await createCustomer();
  const tokenA = "test-fcm-registration-token-device-a";
  const tokenB = "test-fcm-registration-token-device-b";

  for (const token of [tokenA, tokenA, tokenB]) {
    const response = await invoke(registerCustomerPushToken, {
      body: { token },
      customer: { _id: customer._id },
    });
    assert.equal(response.statusCode, 200);
    assert.equal("token" in response.body, false);
  }

  const saved = await Customer.findById(customer._id).select("+pushTokens");
  assert.deepEqual(saved.pushTokens, [tokenA, tokenB]);
  assert.equal((await Customer.findById(customer._id)).pushTokens, undefined);
});

test("removing one device token leaves other customer devices registered", async () => {
  const customer = await createCustomer();
  const tokenA = "test-fcm-registration-token-device-a";
  const tokenB = "test-fcm-registration-token-device-b";
  await Customer.updateOne(
    { _id: customer._id },
    { $addToSet: { pushTokens: { $each: [tokenA, tokenB] } } },
  );

  const response = await invoke(removeCustomerPushToken, {
    body: { token: tokenA },
    customer: { _id: customer._id },
  });
  assert.equal(response.statusCode, 200);
  const saved = await Customer.findById(customer._id).select("+pushTokens");
  assert.deepEqual(saved.pushTokens, [tokenB]);
});

test("push token handlers reject malformed tokens and missing customer identity", async () => {
  await assert.rejects(
    invoke(registerCustomerPushToken, {
      body: { token: "short" },
      customer: { _id: new mongoose.Types.ObjectId() },
    }),
    { statusCode: 400 },
  );
  await assert.rejects(
    invoke(removeCustomerPushToken, {
      body: { token: "test-fcm-registration-token-device-a" },
    }),
    { statusCode: 401 },
  );
});
