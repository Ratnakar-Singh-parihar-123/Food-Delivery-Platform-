import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  DeleteObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { validateBannerImage } from "../middleware/bannerUpload.js";
import {
  createBannerStorage,
  getBannerStorageConfig,
} from "../services/bannerStorage.js";

const image = {
  buffer: Buffer.from("RIFF0000WEBP", "ascii"),
  mimetype: "image/webp",
  originalname: "banner.webp",
};
const temporaryDirectory = await fs.mkdtemp(
  path.join(os.tmpdir(), "foodmitra-banner-storage-"),
);

try {
  const validationError = await new Promise(resolve => {
    validateBannerImage({ file: image }, {}, resolve);
  });
  assert.equal(validationError, undefined);
  const spoofedImageError = await new Promise(resolve => {
    validateBannerImage(
      { file: { ...image, buffer: Buffer.from("not an image") } },
      {},
      resolve,
    );
  });
  assert.equal(spoofedImageError.statusCode, 400);

  const localConfig = {
    driver: "local",
    directory: temporaryDirectory,
    publicUrlBase: "https://api.example.com",
  };
  const localStorage = createBannerStorage(localConfig);
  const imageUrl = await localStorage.save(image);
  const filename = path.basename(imageUrl);
  const imagePath = path.join(temporaryDirectory, filename);

  assert.match(
    imageUrl,
    /^https:\/\/api\.example\.com\/uploads\/banners\/banner-[a-f0-9-]+\.webp$/,
  );
  assert.deepEqual(await fs.readFile(imagePath), image.buffer);
  assert.deepEqual(
    await fs.readFile(path.join(temporaryDirectory, filename)),
    image.buffer,
    "saved image remains available to a new storage instance after restart",
  );
  assert.equal(await localStorage.delete(imageUrl), true);
  assert.equal(await localStorage.delete(imageUrl), false);
  assert.equal(
    await localStorage.delete(
      "https://api.example.com/uploads/banners/../../outside.webp",
    ),
    false,
  );

  const commands = [];
  const s3Storage = createBannerStorage(
    {
      driver: "s3",
      bucket: "foodmitra-banners",
      region: "ap-south-1",
      publicUrlBase: "https://cdn.example.com",
    },
    {
      s3Client: {
        async send(command) {
          commands.push(command);
        },
      },
    },
  );
  const objectUrl = await s3Storage.save(image);
  assert.match(
    objectUrl,
    /^https:\/\/cdn\.example\.com\/banners\/banner-[a-f0-9-]+\.webp$/,
  );
  assert.ok(commands[0] instanceof PutObjectCommand);
  assert.equal(commands[0].input.Bucket, "foodmitra-banners");
  assert.deepEqual(commands[0].input.Body, image.buffer);
  assert.equal(await s3Storage.delete(objectUrl), true);
  assert.ok(commands[1] instanceof DeleteObjectCommand);
  assert.equal(commands[1].input.Key, `banners/${path.basename(objectUrl)}`);

  const failedS3Storage = createBannerStorage(
    {
      driver: "s3",
      bucket: "foodmitra-banners",
      region: "ap-south-1",
      publicUrlBase: "https://cdn.example.com",
    },
    {
      s3Client: {
        async send() {
          throw new Error("simulated object storage failure");
        },
      },
    },
  );
  await assert.rejects(
    failedS3Storage.save(image),
    /simulated object storage failure/,
  );

  assert.throws(
    () => getBannerStorageConfig({ NODE_ENV: "production" }),
    /PUBLIC_UPLOAD_STORAGE_DRIVER/,
  );
  assert.throws(
    () =>
      getBannerStorageConfig({
        NODE_ENV: "production",
        UPLOAD_STORAGE_DRIVER: "local",
        UPLOAD_STORAGE_DIR: "/var/data/uploads",
      }),
    /must use ImageKit\/Supabase/,
  );
  assert.throws(
    () =>
      getBannerStorageConfig({
        NODE_ENV: "production",
        UPLOAD_STORAGE_DRIVER: "s3",
        R2_ACCOUNT_ID: "account",
      }),
    /Legacy R2 storage requires/,
  );

  const imageKitEnv = {
    NODE_ENV: "production",
    PUBLIC_UPLOAD_STORAGE_DRIVER: "imagekit",
    PRIVATE_UPLOAD_STORAGE_DRIVER: "supabase",
    IMAGEKIT_PUBLIC_KEY: "public-test",
    IMAGEKIT_PRIVATE_KEY: "private-test",
    IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/test-id",
    SUPABASE_URL: "https://project.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-test",
    SUPABASE_PRIVATE_BUCKET: "foodmitra-private",
  };
  const imageKitCalls = [];
  const imageKitBannerStorage = createBannerStorage(
    getBannerStorageConfig(imageKitEnv),
    {
      fetchImpl: async (url, options = {}) => {
        imageKitCalls.push({ url: String(url), options });
        return Response.json({
          fileId: "banner-id",
          url: "https://ik.imagekit.io/test-id/banners/banner.webp",
        });
      },
    },
  );
  assert.equal(
    await imageKitBannerStorage.save(image),
    "https://ik.imagekit.io/test-id/banners/banner.webp",
  );
  assert.equal(imageKitCalls[0].options.method, "POST");
} finally {
  await fs.rm(temporaryDirectory, { recursive: true, force: true });
}

console.log("Banner storage tests passed.");
