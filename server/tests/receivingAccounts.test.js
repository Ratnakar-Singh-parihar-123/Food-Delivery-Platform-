import assert from "node:assert/strict";
import mongoose from "mongoose";
import PlatformReceivingAccount from "../models/PlatformReceivingAccount.js";
import {
  encryptBankAccountNumber,
  decryptBankAccountNumber,
} from "../services/bankAccountEncryption.js";
import { getRazorpayProviderStatus } from "../controllers/adminReceivingAccountController.js";

const originalKey = process.env.BANK_DETAILS_ENCRYPTION_KEY;
const priorRazorpayValues = {
  keyId: process.env.RAZORPAY_KEY_ID,
  keySecret: process.env.RAZORPAY_KEY_SECRET,
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
};

try {
  process.env.BANK_DETAILS_ENCRYPTION_KEY = "b".repeat(64);
  const rawAccountNumber = "12345678901234";
  const encrypted = encryptBankAccountNumber(rawAccountNumber);
  assert.notEqual(encrypted, rawAccountNumber);
  assert.equal(decryptBankAccountNumber(encrypted), rawAccountNumber);
  assert.equal(
    PlatformReceivingAccount.schema.path("accountNumberEncrypted").options
      .select,
    false,
  );
  assert.equal(
    PlatformReceivingAccount.schema.path("accountNumberLast4").options.select,
    false,
  );
  assert.equal(PlatformReceivingAccount.schema.path("accountNumber"), undefined);

  const account = new PlatformReceivingAccount({
    accountHolderName: "FoodMitra",
    bankName: "Example Bank",
    accountNumberEncrypted: encrypted,
    accountNumberLast4: rawAccountNumber.slice(-4),
    ifscCode: "EXAM0001234",
    branch: "Central",
    accountType: "current",
    purposes: ["rider_cod"],
    createdBy: new mongoose.Types.ObjectId(),
    updatedBy: new mongoose.Types.ObjectId(),
  });
  await account.validate();

  const invalidAccount = new PlatformReceivingAccount({
    ...account.toObject(),
    ifscCode: "invalid",
  });
  await assert.rejects(invalidAccount.validate());

  process.env.RAZORPAY_KEY_ID = "key_test_public-id";
  process.env.RAZORPAY_KEY_SECRET = "test-secret-value";
  process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-value";
  let responseBody;
  await getRazorpayProviderStatus({}, {
    json: (body) => {
      responseBody = body;
    },
  });
  assert.equal(responseBody.data.credentialsConfigured, true);
  assert.equal(responseBody.data.environment, "test");
  assert.equal(responseBody.data.webhookConfigured, true);
  const serializedStatus = JSON.stringify(responseBody);
  assert.equal(serializedStatus.includes("test-secret-value"), false);
  assert.equal(serializedStatus.includes("test-webhook-value"), false);
} finally {
  if (originalKey === undefined) delete process.env.BANK_DETAILS_ENCRYPTION_KEY;
  else process.env.BANK_DETAILS_ENCRYPTION_KEY = originalKey;
  for (const [key, value] of Object.entries(priorRazorpayValues)) {
    const envKey = {
      keyId: "RAZORPAY_KEY_ID",
      keySecret: "RAZORPAY_KEY_SECRET",
      webhookSecret: "RAZORPAY_WEBHOOK_SECRET",
    }[key];
    if (value === undefined) delete process.env[envKey];
    else process.env[envKey] = value;
  }
}

console.log("Platform receiving account tests passed");
