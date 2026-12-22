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
    /BANNER_STORAGE_DRIVER/,
  );
  assert.throws(
    () =>
      getBannerStorageConfig({
        NODE_ENV: "production",
        BANNER_STORAGE_DRIVER: "local",
      }),
    /BANNER_STORAGE_DIR.*persistent disk.*BANNER_PUBLIC_URL_BASE/,
  );
  assert.throws(
    () =>
      getBannerStorageConfig({
        NODE_ENV: "production",
        BANNER_STORAGE_DRIVER: "s3",
        BANNER_S3_BUCKET: "foodmitra-banners",
        BANNER_S3_REGION: "ap-south-1",
      }),
    /BANNER_PUBLIC_URL_BASE/,
  );
} finally {
  await fs.rm(temporaryDirectory, { recursive: true, force: true });
}

console.log("Banner storage tests passed.");
