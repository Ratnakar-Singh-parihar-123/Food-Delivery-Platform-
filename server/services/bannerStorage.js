import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { bannerUploadsDirectory, uploadsDirectory } from "../utils/uploadPaths.js";
import {
  createUploadStorage,
  getUploadStorageConfig,
} from "./uploadStorage.js";

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const IMAGE_EXTENSIONS = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);
const SAFE_BANNER_FILENAME = /^banner-[a-zA-Z0-9-]+\.(?:jpg|jpeg|png|webp)$/;

const normalizeBaseUrl = value => {
  if (!value) return null;
  const parsed = new URL(value);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("BANNER_PUBLIC_URL_BASE must use HTTP or HTTPS.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error(
      "BANNER_PUBLIC_URL_BASE must not contain credentials, query parameters, or a fragment.",
    );
  }
  return value.replace(/\/+$/, "");
};

export function getBannerStorageConfig(env = process.env) {
  const legacyDriver =
    env.BANNER_STORAGE_DRIVER &&
    !env.PUBLIC_UPLOAD_STORAGE_DRIVER &&
    !env.PRIVATE_UPLOAD_STORAGE_DRIVER
      ? env.BANNER_STORAGE_DRIVER
      : undefined;
  const storageEnv = {
    ...env,
    UPLOAD_STORAGE_DIR: env.UPLOAD_STORAGE_DIR || env.BANNER_STORAGE_DIR,
    PUBLIC_UPLOAD_URL_BASE:
      env.PUBLIC_UPLOAD_URL_BASE || env.BANNER_PUBLIC_URL_BASE,
    PUBLIC_UPLOAD_STORAGE_DRIVER:
      env.PUBLIC_UPLOAD_STORAGE_DRIVER || legacyDriver,
    PRIVATE_UPLOAD_STORAGE_DRIVER:
      env.PRIVATE_UPLOAD_STORAGE_DRIVER || legacyDriver,
  };
  const uploadConfig = getUploadStorageConfig(storageEnv);
  return {
    driver: uploadConfig.publicDriver,
    directory: path.join(uploadConfig.directory, "banners"),
    publicUrlBase: uploadConfig.localPublicUrlBase,
    storageEnv,
  };
}

function localBannerFilename(imageUrl, publicUrlBase) {
  if (typeof imageUrl !== "string") return null;
  let pathname = imageUrl;
  const canonicalBase = publicUrlBase
    ? `${publicUrlBase}/uploads/banners/`
    : null;
  if (canonicalBase && imageUrl.startsWith(canonicalBase)) {
    pathname = imageUrl.slice(publicUrlBase.length);
  } else if (/^https?:\/\//i.test(imageUrl)) {
    try {
      pathname = new URL(imageUrl).pathname;
    } catch {
      return null;
    }
  }
  const prefix = "/uploads/banners/";
  if (!pathname.startsWith(prefix)) return null;
  const filename = pathname.slice(prefix.length);
  if (
    filename.includes("/") ||
    filename.includes("\\") ||
    !SAFE_BANNER_FILENAME.test(filename)
  ) {
    return null;
  }
  return filename;
}

export function createBannerStorage(config, options = {}) {
  if (config.storageEnv) {
    const storage = createUploadStorage(config.storageEnv, options);
    return {
      async save(file) {
        const extension = IMAGE_EXTENSIONS.get(file.mimetype);
        if (!extension || !Buffer.isBuffer(file.buffer)) {
          throw new Error("Banner image must be validated before storage.");
        }
        return (await storage.save(file, "banners")).url;
      },
      async delete(imageUrl) {
        return storage.delete(imageUrl);
      },
    };
  }

  const { s3Client } = options;
  const client =
    config.driver === "s3"
      ? s3Client ||
        new S3Client({
          region: config.region,
          endpoint: config.endpoint,
          forcePathStyle: config.forcePathStyle,
          credentials: config.credentials,
        })
      : null;

  return {
    async save(file) {
      const extension = IMAGE_EXTENSIONS.get(file.mimetype);
      if (!extension || !Buffer.isBuffer(file.buffer)) {
        throw new Error("Banner image must be validated before storage.");
      }

      const filename = `banner-${cryptoRandomId()}${extension}`;
      if (config.driver === "local") {
        await fs.mkdir(config.directory, { recursive: true, mode: 0o755 });
        await fs.writeFile(path.join(config.directory, filename), file.buffer, {
          flag: "wx",
          mode: 0o644,
        });
        return config.publicUrlBase
          ? `${config.publicUrlBase}/uploads/banners/${filename}`
          : `/uploads/banners/${filename}`;
      }

      const key = `banners/${filename}`;
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
      return `${config.publicUrlBase}/${key}`;
    },

    async delete(imageUrl) {
      if (config.driver === "local") {
        const filename = localBannerFilename(imageUrl, config.publicUrlBase);
        if (!filename) return false;
        const absolutePath = path.resolve(config.directory, filename);
        const relativePath = path.relative(config.directory, absolutePath);
        if (
          !relativePath ||
          relativePath === ".." ||
          relativePath.startsWith(`..${path.sep}`) ||
          path.isAbsolute(relativePath)
        ) {
          return false;
        }
        try {
          await fs.unlink(absolutePath);
          return true;
        } catch (error) {
          if (error.code === "ENOENT") return false;
          throw error;
        }
      }

      if (typeof imageUrl !== "string") return false;
      const objectPrefix = `${config.publicUrlBase}/banners/`;
      if (!imageUrl.startsWith(objectPrefix)) {
        const legacyFilename = localBannerFilename(imageUrl, null);
        if (!legacyFilename) return false;
        const legacyPath = path.resolve(bannerUploadsDirectory, legacyFilename);
        const relativePath = path.relative(uploadsDirectory, legacyPath);
        if (
          !relativePath.startsWith(`banners${path.sep}`) ||
          path.isAbsolute(relativePath)
        ) {
          return false;
        }
        try {
          await fs.unlink(legacyPath);
          return true;
        } catch (error) {
          if (error.code === "ENOENT") return false;
          throw error;
        }
      }

      const filename = imageUrl.slice(objectPrefix.length);
      if (filename.includes("/") || !SAFE_BANNER_FILENAME.test(filename)) {
        return false;
      }
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: `banners/${filename}`,
        }),
      );
      return true;
    },
  };
}

function cryptoRandomId() {
  return randomUUID();
}

export const bannerStorageConfig = getBannerStorageConfig();
export const bannerStorage = createBannerStorage(bannerStorageConfig);
export const localBannerStorageDirectory =
  bannerStorageConfig.driver === "local"
    ? bannerStorageConfig.directory
    : bannerUploadsDirectory;
export const defaultBannerStorageDirectory = path.join(
  serverDirectory,
  "uploads",
  "banners",
);
