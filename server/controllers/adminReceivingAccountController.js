import mongoose from "mongoose";
import PlatformReceivingAccount, {
  RECEIVING_ACCOUNT_PURPOSES,
} from "../models/PlatformReceivingAccount.js";
import PlatformReceivingAccountAssignment from "../models/PlatformReceivingAccountAssignment.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  encryptBankAccountNumber,
  isBankAccountEncryptionConfigured,
} from "../services/bankAccountEncryption.js";
import { isRazorpayRouteEnabled } from "../services/razorpayClient.js";
import { ApiError } from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

const accountFields = [
  "accountHolderName",
  "bankName",
  "ifscCode",
  "branch",
  "accountType",
  "purposes",
];

const normalizeAccountInput = (body, { requireAccountNumber = false } = {}) => {
  const accountHolderName =
    typeof body?.accountHolderName === "string"
      ? body.accountHolderName.trim()
      : "";
  const bankName = typeof body?.bankName === "string" ? body.bankName.trim() : "";
  const accountNumber =
    typeof body?.accountNumber === "string"
      ? body.accountNumber.replace(/\s/g, "")
      : "";
  const ifscCode =
    typeof body?.ifscCode === "string" ? body.ifscCode.trim().toUpperCase() : "";
  const branch = typeof body?.branch === "string" ? body.branch.trim() : "";
  const accountType = body?.accountType;
  const purposes = Array.isArray(body?.purposes)
    ? [...new Set(body.purposes)]
    : [];

  if (
    !accountHolderName ||
    accountHolderName.length > 120 ||
    !bankName ||
    bankName.length > 120 ||
    (requireAccountNumber && !accountNumber) ||
    (accountNumber && !/^\d{9,18}$/.test(accountNumber)) ||
    !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode) ||
    branch.length > 120 ||
    !["savings", "current"].includes(accountType) ||
    purposes.length === 0 ||
    purposes.some((purpose) => !RECEIVING_ACCOUNT_PURPOSES.includes(purpose))
  ) {
    throw new ApiError(400, "Receiving account details are invalid");
  }

  return {
    accountHolderName,
    bankName,
    accountNumber,
    ifscCode,
    branch,
    accountType,
    purposes,
  };
};

const safeAccount = (account, primaryAssignments) => ({
  _id: account._id,
  accountHolderName: account.accountHolderName,
  bankName: account.bankName,
  accountNumberMasked: account.accountNumberLast4
    ? `****${account.accountNumberLast4}`
    : "",
  accountNumberLast4: account.accountNumberLast4,
  ifscCode: account.ifscCode,
  branch: account.branch,
  accountType: account.accountType,
  purposes: account.purposes,
  primaryFor: primaryAssignments
    .filter((assignment) => String(assignment.accountId) === String(account._id))
    .map((assignment) => assignment.purpose),
  status: account.status,
  createdAt: account.createdAt,
  updatedAt: account.updatedAt,
});

const requireAuditReason = (value) => {
  const reason = typeof value === "string" ? value.trim() : "";
  if (reason.length < 5 || reason.length > 500) {
    throw new ApiError(400, "An audit reason of 5 to 500 characters is required");
  }
  return reason;
};

const adminActor = (admin) => ({
  id: admin._id,
  type: "admin",
  name: `${admin.firstName || ""} ${admin.lastName || ""}`.trim(),
  email: admin.email || "",
});

const assignmentMap = async () =>
  PlatformReceivingAccountAssignment.find({})
    .select("purpose accountId")
    .lean();

export const getReceivingAccounts = asyncHandler(async (_req, res) => {
  const [accounts, assignments] = await Promise.all([
    PlatformReceivingAccount.find({})
      .select("+accountNumberLast4")
      .sort({ status: 1, bankName: 1, createdAt: -1 })
      .lean(),
    assignmentMap(),
  ]);
  res.json({
    success: true,
    data: {
      accounts: accounts.map((account) => safeAccount(account, assignments)),
      primaryAccounts: Object.fromEntries(
        assignments.map((assignment) => [
          assignment.purpose,
          String(assignment.accountId),
        ]),
      ),
      purposes: RECEIVING_ACCOUNT_PURPOSES,
      encryptionConfigured: isBankAccountEncryptionConfigured(),
    },
  });
});

export const createReceivingAccount = asyncHandler(async (req, res) => {
  if (!isBankAccountEncryptionConfigured()) {
    throw new ApiError(503, "Bank account encryption is not configured");
  }
  const reason = requireAuditReason(req.body?.reason);
  const input = normalizeAccountInput(req.body, { requireAccountNumber: true });
  const primaryFor = Array.isArray(req.body?.primaryFor)
    ? [...new Set(req.body.primaryFor)]
    : [];
  if (primaryFor.some((purpose) => !input.purposes.includes(purpose))) {
    throw new ApiError(400, "Primary purposes must be selected account purposes");
  }

  const session = await mongoose.startSession();
  let account;
  let assignments;
  try {
    await session.withTransaction(async () => {
      [account] = await PlatformReceivingAccount.create(
        [
          {
            ...input,
            accountNumberEncrypted: encryptBankAccountNumber(input.accountNumber),
            accountNumberLast4: input.accountNumber.slice(-4),
            createdBy: req.admin._id,
            updatedBy: req.admin._id,
          },
        ],
        { session },
      );
      for (const purpose of primaryFor) {
        await PlatformReceivingAccountAssignment.findOneAndUpdate(
          { purpose },
          {
            $set: {
              purpose,
              accountId: account._id,
              updatedBy: req.admin._id,
            },
          },
          { upsert: true, returnDocument: "after", runValidators: true, session },
        );
      }
      assignments = await PlatformReceivingAccountAssignment.find({})
        .select("purpose accountId")
        .session(session)
        .lean();
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(
        409,
        "A primary receiving account changed concurrently. Refresh and retry.",
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actor: adminActor(req.admin),
    action: "create",
    module: "settings",
    target: { id: account._id, type: "receiving_account", name: input.bankName },
    description: reason,
    after: {
      bankName: input.bankName,
      accountNumberLast4: input.accountNumber.slice(-4),
      ifscCode: input.ifscCode,
      purposes: input.purposes,
      primaryFor,
    },
    req,
  });
  res.status(201).json({
    success: true,
    data: { account: safeAccount(account.toObject(), assignments) },
  });
});

export const updateReceivingAccount = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.accountId)) {
    throw new ApiError(400, "Invalid receiving account ID");
  }
  if (!isBankAccountEncryptionConfigured()) {
    throw new ApiError(503, "Bank account encryption is not configured");
  }
  const reason = requireAuditReason(req.body?.reason);
  const input = normalizeAccountInput(req.body);
  const session = await mongoose.startSession();
  let account;
  let assignments;
  let before;
  try {
    await session.withTransaction(async () => {
      account = await PlatformReceivingAccount.findById(req.params.accountId)
        .select("+accountNumberLast4")
        .session(session);
      if (!account) throw new ApiError(404, "Receiving account not found");
      const currentAssignments = await PlatformReceivingAccountAssignment.find({
        accountId: account._id,
      })
        .select("purpose")
        .session(session)
        .lean();
      const assignedPurposes = currentAssignments.map((item) => item.purpose);
      if (assignedPurposes.some((purpose) => !input.purposes.includes(purpose))) {
        throw new ApiError(
          409,
          "Move primary receiving purposes to another account before removing them",
        );
      }
      before = {
        bankName: account.bankName,
        accountNumberLast4: account.accountNumberLast4,
        ifscCode: account.ifscCode,
        purposes: account.purposes,
        status: account.status,
      };
      for (const field of accountFields) account[field] = input[field];
      if (input.accountNumber) {
        account.accountNumberEncrypted = encryptBankAccountNumber(
          input.accountNumber,
        );
        account.accountNumberLast4 = input.accountNumber.slice(-4);
      }
      account.updatedBy = req.admin._id;
      await account.save({ session });
      assignments = await PlatformReceivingAccountAssignment.find({})
        .select("purpose accountId")
        .session(session)
        .lean();
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actor: adminActor(req.admin),
    action: "update",
    module: "settings",
    target: { id: account._id, type: "receiving_account", name: account.bankName },
    description: reason,
    before,
    after: {
      bankName: account.bankName,
      accountNumberLast4: account.accountNumberLast4,
      ifscCode: account.ifscCode,
      purposes: account.purposes,
      status: account.status,
    },
    req,
  });
  res.json({
    success: true,
    data: { account: safeAccount(account.toObject(), assignments) },
  });
});

export const setReceivingAccountPrimary = asyncHandler(async (req, res) => {
  const { accountId, purpose } = req.params;
  if (!mongoose.isValidObjectId(accountId)) {
    throw new ApiError(400, "Invalid receiving account ID");
  }
  if (!RECEIVING_ACCOUNT_PURPOSES.includes(purpose)) {
    throw new ApiError(400, "Invalid receiving account purpose");
  }
  const reason = requireAuditReason(req.body?.reason);
  const session = await mongoose.startSession();
  let account;
  try {
    await session.withTransaction(async () => {
      account = await PlatformReceivingAccount.findOne({
        _id: accountId,
        status: "active",
        purposes: purpose,
      }).session(session);
      if (!account) {
        throw new ApiError(
          409,
          "Choose an active account configured for this purpose",
        );
      }
      account.updatedBy = req.admin._id;
      await account.save({ session });
      await PlatformReceivingAccountAssignment.findOneAndUpdate(
        { purpose },
        {
          $set: {
            purpose,
            accountId: account._id,
            updatedBy: req.admin._id,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true, session },
      );
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(
        409,
        "A primary receiving account changed concurrently. Refresh and retry.",
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actor: adminActor(req.admin),
    action: "update",
    module: "settings",
    target: { id: account._id, type: "receiving_account", name: account.bankName },
    description: reason,
    after: { primaryPurpose: purpose },
    req,
  });
  res.json({ success: true, message: "Primary receiving account updated" });
});

export const setReceivingAccountStatus = asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const { status } = req.body || {};
  if (!mongoose.isValidObjectId(accountId)) {
    throw new ApiError(400, "Invalid receiving account ID");
  }
  if (!["active", "inactive"].includes(status)) {
    throw new ApiError(400, "Status must be active or inactive");
  }
  const reason = requireAuditReason(req.body?.reason);
  const session = await mongoose.startSession();
  let account;
  let beforeStatus;
  try {
    await session.withTransaction(async () => {
      account = await PlatformReceivingAccount.findById(accountId).session(session);
      if (!account) throw new ApiError(404, "Receiving account not found");
      beforeStatus = account.status;
      if (status === "inactive") {
        const isPrimary = await PlatformReceivingAccountAssignment.exists({
          accountId: account._id,
        }).session(session);
        if (isPrimary) {
          throw new ApiError(
            409,
            "Assign each primary purpose to another active account before deactivation",
          );
        }
      }
      account.status = status;
      account.updatedBy = req.admin._id;
      await account.save({ session });
    });
  } finally {
    await session.endSession();
  }

  await createAuditLog({
    actor: adminActor(req.admin),
    action: status === "active" ? "activate" : "deactivate",
    module: "settings",
    target: { id: account._id, type: "receiving_account", name: account.bankName },
    description: reason,
    before: { status: beforeStatus },
    after: { status },
    req,
  });
  res.json({ success: true, data: { accountId: account._id, status } });
});

export const getRazorpayProviderStatus = asyncHandler(async (_req, res) => {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const gatewayStatus = {
    provider: "Razorpay",
    credentialsConfigured: Boolean(keyId && process.env.RAZORPAY_KEY_SECRET),
    keyIdMasked: keyId
      ? `${keyId.slice(0, 9)}…${keyId.slice(-4)}`
      : "",
    environment: keyId.startsWith("key_test_")
      ? "test"
      : keyId.startsWith("key_live_")
        ? "live"
        : "unknown",
    webhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
    routeTransfersEnabled: isRazorpayRouteEnabled(),
    methodConfigurationManagedByProvider: true,
    settlementAccountStatus: "not_queried",
    verificationNote:
      "Provider dashboard status is not queried by this server. Confirm merchant settlement bank and enabled payment methods directly in Razorpay.",
  };
  res.json({ success: true, data: gatewayStatus });
});
