import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  createUploadStorage,
  getUploadStorageConfig,
} from "../services/uploadStorage.js";

const directory = await fs.mkdtemp(path.join(os.tmpdir(), "foodmitra-upload-"));
try {
  const storage = createUploadStorage({
    NODE_ENV: "development",
    UPLOAD_STORAGE_DRIVER: "local",
    UPLOAD_STORAGE_DIR: directory,
  });
  assert.equal(storage.config.driver, "local");
  await storage.initialize();
  assert.equal((await fs.stat(directory)).isDirectory(), true);

  const developmentWithoutPath = getUploadStorageConfig({
    NODE_ENV: "development",
    UPLOAD_STORAGE_DRIVER: "local",
  });
  assert.equal(developmentWithoutPath.driver, "local");
  assert.ok(developmentWithoutPath.directory.endsWith("/uploads"));

  const saved = await storage.save(
    {
      originalname: "aadhaar.png",
      mimetype: "image/png",
      buffer: Buffer.from("test-document"),
    },
    "documents/riders",
  );
  assert.ok(saved.url.startsWith("/uploads/documents/riders/"));
  assert.equal(await fs.readFile(saved.path, "utf8"), "test-document");
  assert.equal(await storage.delete(saved.url), true);
  assert.equal(await storage.delete(saved.url), false);

  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "production",
        UPLOAD_STORAGE_DRIVER: "local",
      }),
    /UPLOAD_STORAGE_DIR/,
  );
  assert.doesNotThrow(() =>
    getUploadStorageConfig({
      NODE_ENV: "production",
      UPLOAD_STORAGE_DRIVER: "local",
      UPLOAD_STORAGE_DIR: directory,
      PUBLIC_UPLOAD_URL_BASE: "https://uploads.example.com",
    }),
  );
  assert.doesNotThrow(() =>
    getUploadStorageConfig({
      NODE_ENV: "production",
      UPLOAD_STORAGE_DRIVER: "s3",
      UPLOAD_S3_BUCKET: "bucket",
      UPLOAD_S3_REGION: "ap-south-1",
      PUBLIC_UPLOAD_URL_BASE: "https://cdn.example.com",
    }),
  );
  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "development",
        UPLOAD_STORAGE_DRIVER: "invalid",
      }),
    /local or s3/,
  );
  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "production",
        UPLOAD_STORAGE_DRIVER: "s3",
        UPLOAD_S3_BUCKET: "bucket",
        UPLOAD_S3_REGION: "ap-south-1",
      }),
    /PUBLIC_UPLOAD_URL_BASE/,
  );

  console.log("Persistent upload storage configuration and local tests passed.");
} finally {
  await fs.rm(directory, { recursive: true, force: true });
}
