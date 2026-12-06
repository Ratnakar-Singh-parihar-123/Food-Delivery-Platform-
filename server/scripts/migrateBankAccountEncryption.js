import "dotenv/config";
import mongoose from "mongoose";
import { encryptBankAccountNumber } from "../services/bankAccountEncryption.js";
import AuditLog from "../models/auditLog.js";
import Payout from "../models/Payout.js";
import Rider from "../models/rider.js";
import TiffinHouse from "../models/TiffinHouse.js";
import Vendor from "../models/vendor.js";

const applyChanges = process.argv.includes("--apply");
const bankAccountFields = [
  [Vendor, "bankDetails.accountNumber"],
  [TiffinHouse, "bankDetails.accountNumber"],
  [Rider, "bankDetails.accountNumber"],
  [Payout, "bankDetails.accountNumber"],
];

const migrateModelField = async (Model, fieldPath) => {
  const filter = {
    [fieldPath]: {
      $type: "string",
      $ne: "",
      $not: /^enc:v1:/,
    },
  };
  let scanned = 0;
  let migrated = 0;
  const cursor = Model.collection.find(filter, {
    projection: { _id: 1, [fieldPath]: 1 },
  });

  for await (const document of cursor) {
    scanned += 1;
    if (!applyChanges) continue;

    const plaintext = fieldPath
      .split(".")
      .reduce((value, segment) => value?.[segment], document);
    const result = await Model.collection.updateOne(
      { _id: document._id, [fieldPath]: plaintext },
      { $set: { [fieldPath]: encryptBankAccountNumber(plaintext) } },
    );
    migrated += result.modifiedCount;
  }

  console.log(
    `${Model.modelName}.${fieldPath}: ${scanned} plaintext record(s) found; ${migrated} encrypted`,
  );
};

const redactHistoricalBankAccountLogs = async () => {
  const fieldPath = "changes.before.bankDetails.accountNumber";
  const cursor = AuditLog.collection.find(
    { [fieldPath]: { $type: "string", $ne: "" } },
    { projection: { _id: 1, [fieldPath]: 1 } },
  );
  let scanned = 0;
  let redacted = 0;

  for await (const document of cursor) {
    scanned += 1;
    if (!applyChanges) continue;

    const accountNumber = fieldPath
      .split(".")
      .reduce((value, segment) => value?.[segment], document);
    const result = await AuditLog.collection.updateOne(
      { _id: document._id, [fieldPath]: accountNumber },
      {
        $set: {
          "changes.before.bankDetails.accountNumberLast4":
            String(accountNumber).slice(-4),
        },
        $unset: { [fieldPath]: "" },
      },
    );
    redacted += result.modifiedCount;
  }

  console.log(
    `AuditLog.${fieldPath}: ${scanned} historical record(s) found; ${redacted} redacted`,
  );
};

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is required to migrate bank account data.");
}

if (applyChanges && !/^[\da-f]{64}$/i.test(process.env.BANK_DETAILS_ENCRYPTION_KEY || "")) {
  throw new Error(
    "Set BANK_DETAILS_ENCRYPTION_KEY to a stable 64-character hexadecimal secret before applying the migration.",
  );
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const [Model, fieldPath] of bankAccountFields) {
    await migrateModelField(Model, fieldPath);
  }
  await redactHistoricalBankAccountLogs();
  console.log(
    applyChanges
      ? "Bank account encryption migration completed."
      : "Dry run only. Re-run with --apply to encrypt the records listed above.",
  );
} finally {
  await mongoose.disconnect();
}
