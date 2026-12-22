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
  const production = env.NODE_ENV === "production";
  const driver = env.BANNER_STORAGE_DRIVER || (production ? "" : "local");
  if (!["local", "s3"].includes(driver)) {
    throw new Error(
      "Set BANNER_STORAGE_DRIVER to local or s3. Production has no temporary-storage fallback.",
    );
  }

  const publicUrlBase = normalizeBaseUrl(env.BANNER_PUBLIC_URL_BASE);
  if (
    production &&
    publicUrlBase &&
    new URL(publicUrlBase).protocol !== "https:"
  ) {
    throw new Error("Production BANNER_PUBLIC_URL_BASE must use HTTPS.");
  }
  if (driver === "local") {
    const directory = env.BANNER_STORAGE_DIR
      ? path.resolve(env.BANNER_STORAGE_DIR)
      : production
        ? ""
        : bannerUploadsDirectory;
    if (production && (!directory || !publicUrlBase)) {
      throw new Error(
        "Production local banner storage requires BANNER_STORAGE_DIR on a persistent disk and BANNER_PUBLIC_URL_BASE.",
      );
    }
    if (publicUrlBase && new URL(publicUrlBase).pathname !== "/") {
      throw new Error(
        "Local BANNER_PUBLIC_URL_BASE must be the public backend origin without a path.",
      );
    }
    return { driver, directory, publicUrlBase };
  }

  const bucket = env.BANNER_S3_BUCKET;
  const region = env.BANNER_S3_REGION || env.AWS_REGION;
  const endpoint = env.BANNER_S3_ENDPOINT
    ? new URL(env.BANNER_S3_ENDPOINT).toString()
    : undefined;
  if (endpoint) {
    const parsedEndpoint = new URL(endpoint);
    if (
      !["http:", "https:"].includes(parsedEndpoint.protocol) ||
      parsedEndpoint.username ||
      parsedEndpoint.password
    ) {
      throw new Error(
        "BANNER_S3_ENDPOINT must use HTTP or HTTPS and must not contain credentials.",
      );
    }
  }
  const accessKeyId = env.BANNER_S3_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID;
  const secretAccessKey =
    env.BANNER_S3_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY;
  if (!bucket || !region || !publicUrlBase) {
    throw new Error(
      "S3 banner storage requires BANNER_S3_BUCKET, BANNER_S3_REGION (or AWS_REGION), and BANNER_PUBLIC_URL_BASE.",
    );
  }
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
    throw new Error(
      "Configure both BANNER_S3_ACCESS_KEY_ID and BANNER_S3_SECRET_ACCESS_KEY, or neither to use the AWS credential provider chain.",
    );
  }

  return {
    driver,
    bucket,
    region,
    endpoint,
    publicUrlBase,
    forcePathStyle: env.BANNER_S3_FORCE_PATH_STYLE === "true",
    credentials:
      accessKeyId && secretAccessKey
        ? { accessKeyId, secretAccessKey }
        : undefined,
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

export function createBannerStorage(config, { s3Client } = {}) {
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
