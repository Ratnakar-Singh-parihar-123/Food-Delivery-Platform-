import fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
export const PRIVATE_UPLOAD_CACHE_CONTROL = "private, no-store";
export const PRIVATE_UPLOAD_SIGNED_URL_EXPIRY_SECONDS = 300;

export const getUploadStorageConfig = (env = process.env) => {
  const normalizedEnvironment =
    typeof env.NODE_ENV === "string" ? env.NODE_ENV.trim().toLowerCase() : "";
  const production = normalizedEnvironment === "production";
  const driver = env.UPLOAD_STORAGE_DRIVER || (production ? "" : "local");
  if (!["local", "s3"].includes(driver)) {
    throw new Error(
      "Set UPLOAD_STORAGE_DRIVER to local or s3. Production requires persistent storage.",
    );
  }

  if (driver === "local") {
    const directory = env.UPLOAD_STORAGE_DIR
      ? path.resolve(serverDirectory, env.UPLOAD_STORAGE_DIR)
      : path.join(serverDirectory, "uploads");
    if (production && !env.UPLOAD_STORAGE_DIR) {
      throw new Error(
        "Production local upload storage requires UPLOAD_STORAGE_DIR on a persistent disk.",
      );
    }
    if (
      production &&
      env.PUBLIC_UPLOAD_URL_BASE &&
      !env.PUBLIC_UPLOAD_URL_BASE.startsWith("https://")
    ) {
      throw new Error(
        "Production PUBLIC_UPLOAD_URL_BASE must use HTTPS.",
      );
    }
    return {
      driver,
      directory,
      publicUrlBase: env.PUBLIC_UPLOAD_URL_BASE
        ? env.PUBLIC_UPLOAD_URL_BASE.replace(/\/+$/, "")
        : null,
    };
  }

  const bucket = env.UPLOAD_S3_BUCKET;
  const region = env.UPLOAD_S3_REGION || env.AWS_REGION;
  const publicUrlBase = env.PUBLIC_UPLOAD_URL_BASE?.replace(/\/+$/, "");
  if (!bucket || !region || !publicUrlBase) {
    throw new Error(
      "S3 upload storage requires UPLOAD_S3_BUCKET, UPLOAD_S3_REGION (or AWS_REGION), and PUBLIC_UPLOAD_URL_BASE.",
    );
  }
  if (production && !publicUrlBase.startsWith("https://")) {
    throw new Error(
      "Production PUBLIC_UPLOAD_URL_BASE must use HTTPS.",
    );
  }
  const accessKeyId = env.UPLOAD_S3_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID;
  const secretAccessKey =
    env.UPLOAD_S3_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY;
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
    throw new Error(
      "Configure both S3 access key credentials or neither to use the AWS credential provider chain.",
    );
  }
  return {
    driver,
    bucket,
    region,
    publicUrlBase,
    endpoint: env.UPLOAD_S3_ENDPOINT || undefined,
    forcePathStyle: env.UPLOAD_S3_FORCE_PATH_STYLE === "true",
    credentials:
      accessKeyId && secretAccessKey
        ? { accessKeyId, secretAccessKey }
        : undefined,
  };
};

export const createUploadStorage = (env = process.env) => {
  const config = getUploadStorageConfig(env);
  const client =
    config.driver === "s3"
      ? new S3Client({
          region: config.region,
          endpoint: config.endpoint,
          forcePathStyle: config.forcePathStyle,
          credentials: config.credentials,
        })
      : null;

  return {
    config,
    async initialize() {
      if (config.driver === "local") {
        await fs.mkdir(config.directory, { recursive: true, mode: 0o755 });
        await fs.access(config.directory, fsConstants.R_OK | fsConstants.W_OK);
      }
    },
    async signedReadUrl(
      urlOrKey,
      expiresInSeconds = PRIVATE_UPLOAD_SIGNED_URL_EXPIRY_SECONDS,
    ) {
      if (config.driver !== "s3") {
        throw new Error("Signed read URLs require S3 storage.");
      }
      const key = urlOrKey?.startsWith(config.publicUrlBase)
        ? urlOrKey.slice(config.publicUrlBase.length + 1)
        : urlOrKey;
      if (!key) throw new Error("Upload key is required.");
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: config.bucket,
          Key: key,
          ResponseCacheControl: "private, no-store",
        }),
        { expiresIn: expiresInSeconds },
      );
    },
    async save(file, prefix = "uploads") {
      const extension = path
        .extname(file.originalname || "")
        .toLowerCase()
        .replace(/[^.a-z0-9]/g, "");
      const key = `${prefix.replace(/^\/+|\/+$/g, "")}/${randomUUID()}${extension}`;
      if (config.driver === "local") {
        const absolutePath = path.resolve(config.directory, key);
        const relativePath = path.relative(config.directory, absolutePath);
        if (
          !relativePath ||
          relativePath === ".." ||
          relativePath.startsWith(`..${path.sep}`) ||
          path.isAbsolute(relativePath)
        ) {
          throw new Error("Invalid upload storage path.");
        }
        await fs.mkdir(path.dirname(absolutePath), { recursive: true, mode: 0o755 });
        await fs.writeFile(absolutePath, file.buffer, { flag: "wx", mode: 0o644 });
        const relativeUrl = `/uploads/${key}`;
        return {
          key,
          url: config.publicUrlBase
            ? `${config.publicUrlBase}${relativeUrl}`
            : relativeUrl,
          path: absolutePath,
        };
      }

      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          CacheControl: key.startsWith("private/")
            ? "private, no-store"
            : "public, max-age=31536000, immutable",
        }),
      );
      return {
        key,
        url: `${config.publicUrlBase}/${key}`,
        path: null,
      };
    },
    async delete(urlOrKey) {
      if (typeof urlOrKey !== "string" || !urlOrKey) return false;
      if (config.driver === "local") {
        let relativePath = urlOrKey;
        if (urlOrKey.startsWith("http")) {
          try {
            relativePath = new URL(urlOrKey).pathname;
          } catch {
            return false;
          }
        }
        const prefix = "/uploads/";
        if (!relativePath.startsWith(prefix)) return false;
        const absolutePath = path.resolve(
          config.directory,
          relativePath.slice(prefix.length),
        );
        const relativeToRoot = path.relative(config.directory, absolutePath);
        if (
          !relativeToRoot ||
          relativeToRoot === ".." ||
          relativeToRoot.startsWith(`..${path.sep}`) ||
          path.isAbsolute(relativeToRoot)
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
      const key = urlOrKey.startsWith(config.publicUrlBase)
        ? urlOrKey.slice(config.publicUrlBase.length + 1)
        : urlOrKey;
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: key,
        }),
      );
      return true;
    },
  };
};
