import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import {
  createUploadStorage,
  getUploadStorageConfig,
  PRIVATE_UPLOAD_SIGNED_URL_EXPIRY_SECONDS,
} from "../services/uploadStorage.js";

const directory = await fs.mkdtemp(path.join(os.tmpdir(), "foodmitra-upload-"));
const pngBuffer = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  Buffer.from("public"),
]);
const pdfBuffer = Buffer.from("%PDF-1.7\nprivate");
const jpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]);
const developmentEnv = {
  NODE_ENV: "development",
  PUBLIC_UPLOAD_STORAGE_DRIVER: "local",
  PRIVATE_UPLOAD_STORAGE_DRIVER: "local",
  UPLOAD_STORAGE_DIR: directory,
};
const productionEnv = {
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

try {
  const localStorage = createUploadStorage(developmentEnv);
  assert.equal(localStorage.config.publicDriver, "local");
  assert.equal(localStorage.config.privateDriver, "local");
  await localStorage.initialize();
  assert.equal((await fs.stat(directory)).isDirectory(), true);
  assert.equal((await fs.stat(directory)).mode & 0o777, 0o700);

  const developmentWithoutPath = getUploadStorageConfig({
    NODE_ENV: "development",
  });
  assert.equal(developmentWithoutPath.publicDriver, "local");
  assert.equal(developmentWithoutPath.privateDriver, "local");

  const publicLocal = await localStorage.save(
    {
      originalname: "menu.png",
      mimetype: "image/png",
      buffer: pngBuffer,
    },
    "vendors/menu",
  );
  assert.ok(publicLocal.url.startsWith("/uploads/vendors/menu/"));
  assert.deepEqual(await fs.readFile(publicLocal.path), pngBuffer);

  const privateLocal = await localStorage.save(
    {
      originalname: "identity.pdf",
      mimetype: "application/pdf",
      buffer: pdfBuffer,
    },
    "private/riders/documents",
  );
  assert.ok(privateLocal.url.startsWith("/uploads/private/riders/documents/"));
  assert.deepEqual(await fs.readFile(privateLocal.path), pdfBuffer);
  assert.equal((await fs.stat(privateLocal.path)).mode & 0o777, 0o600);
  await assert.rejects(
    localStorage.signedReadUrl(privateLocal.key),
    /private remote storage/,
  );
  assert.equal(await localStorage.delete(publicLocal.url), true);
  assert.equal(await localStorage.delete(privateLocal.key), true);
  assert.equal(await localStorage.delete(privateLocal.key), false);

  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "production",
        PUBLIC_UPLOAD_STORAGE_DRIVER: "local",
        PRIVATE_UPLOAD_STORAGE_DRIVER: "local",
      }),
    /UPLOAD_STORAGE_DIR/,
  );
  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "production",
        PUBLIC_UPLOAD_STORAGE_DRIVER: "local",
        PRIVATE_UPLOAD_STORAGE_DRIVER: "local",
        UPLOAD_STORAGE_DIR: directory,
      }),
    /must use ImageKit\/Supabase/,
  );
  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "production",
        PUBLIC_UPLOAD_STORAGE_DRIVER: "invalid",
      }),
    /PUBLIC_UPLOAD_STORAGE_DRIVER/,
  );
  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "production",
        PUBLIC_UPLOAD_STORAGE_DRIVER: "imagekit",
        PRIVATE_UPLOAD_STORAGE_DRIVER: "supabase",
      }),
    /ImageKit storage requires/,
  );
  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "production",
        PUBLIC_UPLOAD_STORAGE_DRIVER: "imagekit",
        PRIVATE_UPLOAD_STORAGE_DRIVER: "local",
        IMAGEKIT_PUBLIC_KEY: "public",
        IMAGEKIT_PRIVATE_KEY: "private",
        IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/test",
      }),
    /requires PRIVATE_UPLOAD_STORAGE_DRIVER=supabase/,
  );
  assert.throws(
    () =>
      getUploadStorageConfig({
        NODE_ENV: "development",
        PUBLIC_UPLOAD_STORAGE_DRIVER: "unknown",
        PRIVATE_UPLOAD_STORAGE_DRIVER: "local",
      }),
    /PUBLIC_UPLOAD_STORAGE_DRIVER/,
  );

  const config = getUploadStorageConfig(productionEnv);
  assert.equal(config.publicDriver, "imagekit");
  assert.equal(config.privateDriver, "supabase");

  const imageKitCalls = [];
  const imageKitStorage = createUploadStorage(productionEnv, {
    fetchImpl: async (url, options = {}) => {
      imageKitCalls.push({ url: String(url), options });
      if (String(url).includes("/files/upload")) {
        return Response.json({
          fileId: "imagekit-file-123",
          url: "https://ik.imagekit.io/test-id/vendors/menu/image.png",
        });
      }
      if (options.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json([
        {
          fileId: "imagekit-file-123",
          url: "https://ik.imagekit.io/test-id/vendors/menu/image.png",
        },
      ]);
    },
  });
  const imageKitSaved = await imageKitStorage.save(
    {
      originalname: "image.png",
      mimetype: "image/png",
      buffer: pngBuffer,
    },
    "vendors/menu",
  );
  assert.equal(imageKitSaved.storageProvider, "imagekit");
  assert.match(imageKitSaved.url, /^https:\/\/ik\.imagekit\.io\//);
  assert.equal(imageKitCalls[0].options.method, "POST");
  assert.match(imageKitCalls[0].options.headers.Authorization, /^Basic /);
  assert.equal(await imageKitStorage.delete(imageKitSaved.url), true);
  assert.equal(imageKitCalls[1].options.method, undefined);
  assert.equal(imageKitCalls[2].options.method, "DELETE");

  const supabaseCalls = [];
  const supabaseStorage = createUploadStorage(productionEnv, {
    fetchImpl: async (url, options = {}) => {
      supabaseCalls.push({ url: String(url), options });
      if (String(url).endsWith("/bucket/foodmitra-private")) {
        return Response.json({ id: "foodmitra-private", public: false });
      }
      if (String(url).includes("/object/sign/")) {
        return Response.json({
          signedURL: "/storage/v1/object/sign/foodmitra-private/private/riders/identity.pdf?token=short",
        });
      }
      if (options.method === "POST") {
        return Response.json({ Key: "private/riders/documents/identity.pdf" });
      }
      if (options.method === "DELETE") return Response.json({});
      return new Response(pdfBuffer);
    },
  });
  await supabaseStorage.initialize();
  const supabaseSaved = await supabaseStorage.save(
    {
      originalname: "identity.pdf",
      mimetype: "application/pdf",
      buffer: pdfBuffer,
    },
    "private/riders/documents",
  );
  assert.equal(supabaseSaved.storageProvider, "supabase");
  assert.equal(supabaseSaved.storageBucket, "foodmitra-private");
  assert.match(supabaseSaved.key, /^supabase:\/\/foodmitra-private\/private\//);
  const supabaseUploadRequest = supabaseCalls.find(
    (call) => call.options.method === "POST",
  );
  assert.equal(supabaseUploadRequest.options.headers["x-upsert"], "false");
  assert.equal(
    supabaseUploadRequest.options.headers["Cache-Control"],
    "private, no-store",
  );
  assert.equal(
    supabaseUploadRequest.options.headers.Authorization,
    "Bearer service-role-test",
  );
  const signedUrl = await supabaseStorage.signedReadUrl(supabaseSaved.key);
  assert.match(signedUrl, /^https:\/\/project\.supabase\.co\/storage\/v1\/object\/sign\//);
  assert.equal(
    JSON.parse(supabaseCalls.at(-1).options.body).expiresIn,
    PRIVATE_UPLOAD_SIGNED_URL_EXPIRY_SECONDS,
  );
  await assert.rejects(
    supabaseStorage.signedReadUrl(supabaseSaved.key, 901),
    /between 1 and 900 seconds/,
  );
  assert.deepEqual(
    await supabaseStorage.read(supabaseSaved.key),
    pdfBuffer,
  );
  assert.equal(await supabaseStorage.delete(supabaseSaved.key), true);

  const publicSupabaseBucket = createUploadStorage(productionEnv, {
    fetchImpl: async () =>
      Response.json({ id: "foodmitra-private", public: true }),
  });
  await assert.rejects(
    publicSupabaseBucket.initialize(),
    /public or could not be verified as private/,
  );

  const legacyLocalDirectory = path.join(directory, "legacy-uploads");
  await fs.mkdir(path.join(legacyLocalDirectory, "private", "riders"), {
    recursive: true,
  });
  const legacyLocalFile = path.join(
    legacyLocalDirectory,
    "private",
    "riders",
    "legacy.pdf",
  );
  await fs.writeFile(legacyLocalFile, pdfBuffer);
  const cloudStorageReadingLocalFiles = createUploadStorage(
    { ...productionEnv, UPLOAD_STORAGE_DIR: legacyLocalDirectory },
    { fetchImpl: async () => Response.json({ public: false }) },
  );
  assert.deepEqual(
    await cloudStorageReadingLocalFiles.read(
      "/uploads/private/riders/legacy.pdf",
    ),
    pdfBuffer,
  );
  assert.deepEqual(
    await cloudStorageReadingLocalFiles.read(
      "https://api.example.test/uploads/private/riders/legacy.pdf",
    ),
    pdfBuffer,
  );
  await assert.rejects(
    cloudStorageReadingLocalFiles.read("/uploads/../../outside.pdf"),
    /Invalid upload storage path/,
  );

  const publicBucket = "foodmitra-public";
  const privateBucket = "foodmitra-private";
  const r2Env = {
    NODE_ENV: "production",
    UPLOAD_STORAGE_DRIVER: "s3",
    R2_ACCOUNT_ID: "account",
    R2_ACCESS_KEY_ID: "access",
    R2_SECRET_ACCESS_KEY: "secret",
    R2_ENDPOINT: "https://custom-r2.example.test",
    R2_REGION: "auto",
    R2_PUBLIC_BUCKET: publicBucket,
    R2_PRIVATE_BUCKET: privateBucket,
    R2_PUBLIC_BASE_URL: "https://assets.example.com",
  };
  assert.equal(getUploadStorageConfig(r2Env).legacyR2.endpoint, r2Env.R2_ENDPOINT);
  const s3Commands = [];
  const r2Storage = createUploadStorage(r2Env, {
    s3Client: {
      async send(command) {
        s3Commands.push(command);
        if (command instanceof GetObjectCommand) {
          return {
            Body: {
              async transformToByteArray() {
                return pdfBuffer;
              },
            },
          };
        }
      },
    },
  });
  const r2Public = await r2Storage.save(
    {
      originalname: "menu.jpg",
      mimetype: "image/jpeg",
      buffer: jpegBuffer,
    },
    "vendors/menu",
  );
  assert.ok(s3Commands[0] instanceof PutObjectCommand);
  assert.equal(s3Commands[0].input.Bucket, publicBucket);
  assert.equal(r2Public.storageProvider, "r2");
  const r2Private = await r2Storage.save(
    {
      originalname: "aadhaar.pdf",
      mimetype: "application/pdf",
      buffer: pdfBuffer,
    },
    "private/riders/documents",
  );
  assert.ok(s3Commands[1] instanceof PutObjectCommand);
  assert.equal(s3Commands[1].input.Bucket, privateBucket);
  assert.equal(r2Private.storageProvider, "r2");
  assert.deepEqual(await r2Storage.read("private/riders/legacy.pdf"), pdfBuffer);
  assert.ok(s3Commands[2] instanceof GetObjectCommand);
  assert.equal(s3Commands[2].input.Bucket, privateBucket);
  await r2Storage.delete(r2Private.key);
  assert.ok(s3Commands[3] instanceof DeleteObjectCommand);
  assert.equal(s3Commands[3].input.Bucket, privateBucket);

  const publicEndpointRejected = createUploadStorage(productionEnv, {
    fetchImpl: async () => Response.json({}),
  });
  await assert.rejects(
    publicEndpointRejected.signedReadUrl("https://ik.imagekit.io/file"),
    /storage key, not a public URL/,
  );

  console.log("Upload storage providers, local permissions, and private access tests passed.");
} finally {
  await fs.rm(directory, { recursive: true, force: true });
}
