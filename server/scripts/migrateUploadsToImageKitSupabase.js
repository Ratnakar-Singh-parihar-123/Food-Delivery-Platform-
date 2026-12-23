import { createHash } from "node:crypto";
import path from "node:path";
import mongoose from "mongoose";
import Customer from "../models/customer.js";
import Rider from "../models/rider.js";
import Admin from "../models/admin.js";
import Vendor from "../models/vendor.js";
import TiffinHouse from "../models/TiffinHouse.js";
import MenuItem from "../models/MenuItem.js";
import RestaurantMenuItem from "../models/RestaurantMenuItem.js";
import BakeryProduct from "../models/BakeryProduct.js";
import Tiffin from "../models/Tiffin.js";
import HotelRoom from "../models/HotelRoom.js";
import ExploreCategory from "../models/ExploreCategory.js";
import FoodCategory from "../models/FoodCategory.js";
import VendorCategory from "../models/VendorCategory.js";
import Icon from "../models/icons.js";
import Banner from "../models/banner.js";
import RegistrationFeeConfiguration from "../models/RegistrationFeeConfiguration.js";
import RiderDocument from "../models/RiderDocument.js";
import VendorMenuImport from "../models/VendorMenuImport.js";
import Order from "../models/order.js";
import { createUploadStorage } from "../services/uploadStorage.js";
import { validateEnvironment } from "../config/environment.js";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const rollback = process.argv.includes("--rollback");
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.slice("--limit=".length)) : Infinity;
if (!Number.isInteger(limit) && limit !== Infinity) {
  throw new Error("--limit must be a positive integer.");
}
if (limit < 1) throw new Error("--limit must be a positive integer.");
if (apply && rollback) throw new Error("Choose either --apply or --rollback.");

const targets = [
  { model: Customer, fields: [["profileImage", false, "customers"]] },
  { model: Rider, fields: [["profileImage", false, "riders/profiles"]] },
  { model: Admin, fields: [["profileImage", false, "admin"]] },
  {
    model: Vendor,
    fields: [
      ["profileImage", false, "vendors/profiles"],
      ["coverImage", false, "vendors/gallery"],
      ["documents.fssaiCertificate", true, "private/vendors/registration-documents"],
      ["documents.ownerIdProof", true, "private/vendors/registration-documents"],
      ["documents.panCard", true, "private/vendors/registration-documents"],
      ["documents.gstCertificate", true, "private/vendors/registration-documents"],
      ["documents.cancelledCheque", true, "private/vendors/registration-documents"],
      ["documents.businessFrontPhoto", false, "vendors/profiles"],
    ],
    arrays: [["gallery", "url", false, "vendors/gallery"]],
  },
  {
    model: TiffinHouse,
    fields: [
      ["profileImage", false, "tiffin-houses/profiles"],
      ["kyc.panImage", true, "private/tiffin-houses/kyc"],
      ["kyc.aadhaarImage", true, "private/tiffin-houses/kyc"],
      ["kyc.businessLicense", true, "private/tiffin-houses/kyc"],
    ],
  },
  { model: MenuItem, fields: [["image", false, "vendors/menu"]] },
  { model: RestaurantMenuItem, fields: [["image", false, "vendors/menu"]] },
  { model: BakeryProduct, fields: [["image", false, "vendors/menu"]] },
  { model: Tiffin, fields: [["image", false, "vendors/menu"]] },
  { model: HotelRoom, arrays: [["images", null, false, "vendors/gallery"]] },
  { model: ExploreCategory, fields: [["icon", false, "categories"]] },
  {
    model: FoodCategory,
    fields: [
      ["icon", false, "categories"],
      ["image", false, "categories"],
    ],
  },
  { model: VendorCategory, fields: [["icon", false, "categories"]] },
  { model: Icon, fields: [["image", false, "icons"]] },
  { model: Banner, fields: [["image", false, "banners"]] },
  {
    model: RegistrationFeeConfiguration,
    fields: [["qrImageUrl", false, "registration-fee"]],
  },
  {
    model: RiderDocument,
    fields: [
      ["fileKey", true, "private/riders/documents"],
      ["fileUrl", true, "private/riders/documents"],
    ],
    select: "+fileKey",
  },
  {
    model: VendorMenuImport,
    arrays: [
      ["documents", "storagePath", true, "private/vendor-menu-imports"],
    ],
    select: "+documents.storagePath",
  },
  {
    model: Order,
    arrays: [["items", "image", false, "vendors/menu"]],
  },
];
const modelsByName = new Map(
  targets.map(({ model }) => [model.collection.name, model]),
);
const migrationCollectionName = "foodmitra_upload_migrations";

const isPrivatePrefix = (value) =>
  value.startsWith("private/") || value.startsWith("/uploads/private/");

const isLegacyUploadValue = (value) => {
  if (value.startsWith("/uploads/")) {
    return true;
  }
  if (
    isPrivatePrefix(value) &&
    Boolean(process.env.UPLOAD_STORAGE_DIR)
  ) {
    return true;
  }
  if (!/^https?:\/\//i.test(value) || !process.env.UPLOAD_STORAGE_DIR) {
    return false;
  }
  try {
    return new URL(value).pathname.startsWith("/uploads/");
  } catch {
    return false;
  }
};

export function getCandidates(spec, record) {
  const found = [];
  if (spec.model === RiderDocument) {
    const fieldPath =
      typeof record.fileKey === "string" && record.fileKey.trim()
        ? "fileKey"
        : "fileUrl";
    const value = record[fieldPath];
    if (typeof value === "string" && value.trim()) {
      found.push({
        fieldPath,
        value,
        isPrivate: true,
        prefix: "private/riders/documents",
      });
    }
    return found;
  }

  for (const [fieldPath, isPrivate, prefix] of spec.fields || []) {
    const value = fieldPath
      .split(".")
      .reduce((current, segment) => current?.[segment], record);
    if (typeof value === "string" && value.trim()) {
      found.push({ fieldPath, value, isPrivate, prefix });
    }
  }
  for (const [arrayPath, nestedField, isPrivate, prefix] of spec.arrays || []) {
    const values = arrayPath.split(".").reduce(
      (current, segment) => current?.[segment],
      record,
    );
    if (!Array.isArray(values)) continue;
    values.forEach((value, index) => {
      const fieldPath = nestedField
        ? `${arrayPath}.${index}.${nestedField}`
        : `${arrayPath}.${index}`;
      const storedValue = nestedField ? value?.[nestedField] : value;
      if (typeof storedValue === "string" && storedValue.trim()) {
        found.push({ fieldPath, value: storedValue, isPrivate, prefix });
      }
    });
  }
  return found;
}

export function getMetadataPaths(model, fieldPath) {
  if (
    model === RiderDocument &&
    (fieldPath === "fileKey" || fieldPath === "fileUrl")
  ) {
    return {
      provider: "storageProvider",
      bucket: "storageBucket",
      key: "storageKey",
    };
  }
  const match = /^documents\.(.+)$/.exec(fieldPath);
  if (model === Vendor && match) {
    return {
      provider: "documents.storage." + match[1] + ".provider",
      bucket: "documents.storage." + match[1] + ".bucket",
      key: "documents.storage." + match[1] + ".key",
    };
  }
  if (
    model === VendorMenuImport &&
    /^documents\.\d+\.storagePath$/.test(fieldPath)
  ) {
    return null;
  }
  return null;
}

function extensionFor(value) {
  const filename = path.posix.basename(
    value.replace(/^\/uploads\//, "").replace(/^.*:\/\//, ""),
  );
  const extension = path.extname(filename).toLowerCase();
  return /^\.(?:jpg|jpeg|png|webp|pdf)$/.test(extension) ? extension : "";
}

function mimeTypeFor(extension) {
  return {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  }[extension] || "application/octet-stream";
}

function makeMigrationId(collection, recordId, fieldPath) {
  return createHash("sha256")
    .update(`${collection}:${recordId}:${fieldPath}`)
    .digest("hex");
}

function getPathValue(record, fieldPath) {
  return fieldPath.split(".").reduce((value, segment) => value?.[segment], record);
}

async function main() {
  await import("../config/loadEnvironment.js");
  if (apply && process.env.NODE_ENV !== "production") {
    throw new Error("Run --apply with NODE_ENV=production and production storage credentials.");
  }
  if (apply) validateEnvironment();
  await mongoose.connect(process.env.MONGODB_URI);
  const ledger = mongoose.connection.db.collection(migrationCollectionName);
  const storage = apply ? createUploadStorage() : null;
  const summary = { scanned: 0, legacy: 0, migrated: 0, skipped: 0, errors: 0 };

  if (rollback) {
    const completed = await ledger.find({ status: "complete" }).toArray();
    for (const item of completed.slice(0, limit)) {
      const model = modelsByName.get(item.collection);
      if (!model) {
        summary.errors += 1;
        continue;
      }
      const update = { $set: { [item.fieldPath]: item.sourceValue } };
      if (item.metadataPath) {
        if (item.sourceMetadata) {
          Object.assign(update.$set, item.sourceMetadata);
        } else {
          update.$unset = Object.fromEntries(
            Object.values(item.metadataPath).map((field) => [field, ""]),
          );
        }
      }
      const result = await model.updateOne(
        { _id: item.recordId, [item.fieldPath]: item.newValue },
        update,
      );
      if (!result.modifiedCount) {
        await ledger.updateOne(
          { _id: item._id },
          {
            $set: {
              status: "rollback_conflict",
              rollbackConflictAt: new Date(),
            },
          },
        );
        summary.errors += 1;
        continue;
      }
      await ledger.updateOne(
        { _id: item._id },
        { $set: { status: "rolled_back", rolledBackAt: new Date() } },
      );
      summary.migrated += 1;
    }
    console.log(JSON.stringify({ operation: "rollback", ...summary }, null, 2));
    return;
  }

  const inventories = [];
  for (const spec of targets) {
    const count = await spec.model.countDocuments();
    inventories.push({ collection: spec.model.collection.name, documents: count });
    const cursor = spec.model
      .find({})
      .select(spec.select || "")
      .lean()
      .cursor({ batchSize: 100 });
    for await (const record of cursor) {
      summary.scanned += 1;
      for (const candidate of getCandidates(spec, record)) {
        if (
          !isLegacyUploadValue(candidate.value) ||
          /^(?:supabase|imagekit):\/\//.test(candidate.value)
        ) {
          summary.skipped += 1;
          continue;
        }
        summary.legacy += 1;
        if (!apply) continue;
        if (summary.migrated + summary.errors >= limit) break;

        const collection = spec.model.collection.name;
        const migrationId = makeMigrationId(
          collection,
          record._id,
          candidate.fieldPath,
        );
        const currentValue = getPathValue(record, candidate.fieldPath);
        const metadataPath = getMetadataPaths(spec.model, candidate.fieldPath);
        const oldMetadata = metadataPath
          ? {
              [metadataPath.provider]:
                getPathValue(record, metadataPath.provider) || "",
              [metadataPath.bucket]:
                getPathValue(record, metadataPath.bucket) || "",
              [metadataPath.key]: getPathValue(record, metadataPath.key) || "",
            }
          : null;
        const state = await ledger.findOneAndUpdate(
          { _id: migrationId },
          {
            $setOnInsert: {
              collection,
              recordId: record._id,
              fieldPath: candidate.fieldPath,
              sourceValue: currentValue,
              sourceMetadata: oldMetadata,
              metadataPath,
            },
            $set: { status: "in_progress", lastError: "" },
            $inc: { attempts: 1 },
          },
          { upsert: true, returnDocument: "after" },
        );
        if (
          state.status === "complete" &&
          getPathValue(record, candidate.fieldPath) === state.newValue
        ) {
          summary.skipped += 1;
          continue;
        }

        try {
          const sourceBuffer = await storage.read(candidate.value);
          const sourceChecksum = createHash("sha256")
            .update(sourceBuffer)
            .digest("hex");
          const extension = extensionFor(candidate.value);
          const saved = await storage.save(
            {
              originalname: `asset${extension}`,
              mimetype: mimeTypeFor(extension),
              buffer: sourceBuffer,
            },
            candidate.prefix,
            { objectName: `${sourceChecksum}${extension}`, upsert: true },
          );
          const destinationValue = candidate.isPrivate ? saved.key : saved.url;
          const verifiedBuffer = await storage.read(destinationValue);
          const verifiedChecksum = createHash("sha256")
            .update(verifiedBuffer)
            .digest("hex");
          if (
            verifiedBuffer.length !== sourceBuffer.length ||
            verifiedChecksum !== sourceChecksum
          ) {
            throw new Error("Destination size/checksum verification failed.");
          }

          const update = {
            $set: {
              [candidate.fieldPath]: destinationValue,
              ...(metadataPath
                ? {
                    [metadataPath.provider]: saved.storageProvider,
                    [metadataPath.bucket]: saved.storageBucket,
                    [metadataPath.key]: saved.storageKey,
                  }
                : {}),
            },
          };
          const result = await spec.model.updateOne(
            { _id: record._id, [candidate.fieldPath]: currentValue },
            update,
          );
          if (!result.modifiedCount) {
            throw new Error("Record changed during migration; retry after review.");
          }
          await ledger.updateOne(
            { _id: migrationId },
            {
              $set: {
                status: "complete",
                newValue: destinationValue,
                destinationProvider: saved.storageProvider,
                destinationBucket: saved.storageBucket,
                destinationKey: saved.storageKey,
                sourceChecksum,
                sourceSize: sourceBuffer.length,
                completedAt: new Date(),
                lastError: "",
              },
            },
          );
          summary.migrated += 1;
        } catch (error) {
          await ledger.updateOne(
            { _id: migrationId },
            {
              $set: {
                status: "error",
                lastError: error.message,
                updatedAt: new Date(),
              },
            },
          );
          summary.errors += 1;
          console.error("Upload migration item failed:", {
            collection,
            recordId: String(record._id),
            fieldPath: candidate.fieldPath,
            errorName: error.name,
          });
        }
      }
      if (apply && summary.migrated + summary.errors >= limit) break;
    }
    if (apply && summary.migrated + summary.errors >= limit) break;
  }

  console.log(
    JSON.stringify(
      {
        operation: apply ? "apply" : "dry-run",
        inventories,
        summary,
        ...(apply ? {} : { instruction: "Review inventory, then rerun with --apply." }),
      },
      null,
      2,
    ),
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    await main();
  } finally {
    await mongoose.disconnect();
  }
}
