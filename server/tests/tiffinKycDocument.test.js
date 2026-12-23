import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import TiffinHouse from "../models/TiffinHouse.js";
import { getTiffinHouseKycDocument } from "../controllers/adminVendorController.js";
import { requireAdminPermission } from "../middleware/adminAuth.js";

const storageDirectory = await fs.mkdtemp(
  path.join(os.tmpdir(), "foodmitra-tiffin-kyc-"),
);
const originalEnvironment = {
  NODE_ENV: process.env.NODE_ENV,
  PUBLIC_UPLOAD_STORAGE_DRIVER: process.env.PUBLIC_UPLOAD_STORAGE_DRIVER,
  PRIVATE_UPLOAD_STORAGE_DRIVER: process.env.PRIVATE_UPLOAD_STORAGE_DRIVER,
  UPLOAD_STORAGE_DIR: process.env.UPLOAD_STORAGE_DIR,
};
const documentKey = "private/tiffin-houses/kyc/pan-card.pdf";
const documentContents = Buffer.from("%PDF-1.7\nprivate tiffin document");
const originalFindById = TiffinHouse.findById;

process.env.NODE_ENV = "development";
process.env.PUBLIC_UPLOAD_STORAGE_DRIVER = "local";
process.env.PRIVATE_UPLOAD_STORAGE_DRIVER = "local";
process.env.UPLOAD_STORAGE_DIR = storageDirectory;

try {
  await fs.mkdir(path.join(storageDirectory, "private/tiffin-houses/kyc"), {
    recursive: true,
  });
  await fs.writeFile(path.join(storageDirectory, documentKey), documentContents);
  TiffinHouse.findById = () => ({
    select() {
      return this;
    },
    async lean() {
      return { kyc: { panImage: `/uploads/${documentKey}` } };
    },
  });

  const response = await new Promise((resolve, reject) => {
    const result = { headers: {} };
    const res = {
      set(headers) {
        Object.assign(result.headers, headers);
        return this;
      },
      send(contents) {
        result.contents = contents;
        resolve(result);
        return this;
      },
    };
    getTiffinHouseKycDocument(
      {
        params: {
          tiffinHouseId: "tiffin-house-1",
          field: "panImage",
        },
      },
      res,
      reject,
    );
  });
  assert.deepEqual(response.contents, documentContents);
  assert.equal(response.headers["Cache-Control"], "private, no-store");
  assert.equal(response.headers["Content-Type"], "application/pdf");
  assert.equal(response.headers["X-Content-Type-Options"], "nosniff");

  await assert.rejects(
    new Promise((resolve, reject) => {
      getTiffinHouseKycDocument(
        {
          params: {
            tiffinHouseId: "tiffin-house-1",
            field: "aadhaarNumber",
          },
        },
        { set() {}, send: resolve },
        reject,
      );
    }),
    error => error.statusCode === 404,
  );

  const documentPermission = requireAdminPermission("vendors:documents:read");
  await assert.rejects(
    new Promise((resolve, reject) => {
      documentPermission(
        { admin: { role: "support_admin" } },
        {},
        error => (error ? reject(error) : resolve()),
      );
    }),
    error => error.statusCode === 403,
  );
  await new Promise((resolve, reject) => {
    documentPermission(
      { admin: { role: "operations_admin" } },
      {},
      error => (error ? reject(error) : resolve()),
    );
  });
} finally {
  TiffinHouse.findById = originalFindById;
  for (const [name, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await fs.rm(storageDirectory, { recursive: true, force: true });
}

console.log("Tiffin House KYC document access checks passed.");
