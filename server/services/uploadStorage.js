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
const MAX_SIGNED_URL_EXPIRY_SECONDS = 900;
const STORAGE_URI = /^(supabase|r2):\/\/([^/]+)\/(.+)$/;

const normalizePrefix = (prefix) => {
  const segments = String(prefix || "uploads")
    .replaceAll("\\", "/")
    .split("/")
    .filter(Boolean);
  if (
    !segments.length ||
    segments.some((segment) => segment === "." || segment === "..")
  ) {
    throw new Error("Invalid upload storage path.");
  }
  return segments.join("/");
};

const legacyR2Config = (env) => {
  const accountId = env.R2_ACCOUNT_ID;
  const publicBucket = env.R2_PUBLIC_BUCKET;
  const privateBucket = env.R2_PRIVATE_BUCKET;
  const region = env.R2_REGION || "auto";
  const endpoint =
    env.R2_ENDPOINT ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");
  const publicUrlBase = (
    env.R2_PUBLIC_BASE_URL ||
    env.PUBLIC_UPLOAD_URL_BASE ||
    ""
  ).replace(/\/+$/, "");
  const accessKeyId = env.R2_ACCESS_KEY_ID || env.UPLOAD_S3_ACCESS_KEY_ID;
  const secretAccessKey =
    env.R2_SECRET_ACCESS_KEY || env.UPLOAD_S3_SECRET_ACCESS_KEY;

  if (
    !accountId ||
    !publicBucket ||
    !privateBucket ||
    !publicUrlBase ||
    !endpoint ||
    !accessKeyId ||
    !secretAccessKey
  ) {
    throw new Error(
      "Legacy R2 storage requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, R2_PUBLIC_BASE_URL, R2_PUBLIC_BUCKET, and R2_PRIVATE_BUCKET.",
    );
  }
  if (!/^https:\/\/[^/]+$/.test(endpoint)) {
    throw new Error("R2_ENDPOINT must be an HTTPS endpoint without a path.");
  }
  return {
    driver: "s3",
    endpoint,
    region,
    publicBucket,
    privateBucket,
    publicUrlBase,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  };
};

export const getUploadStorageConfig = (env = process.env) => {
  const environment = String(env.NODE_ENV || "").trim().toLowerCase();
  const production = environment === "production";
  const legacyDriver = env.UPLOAD_STORAGE_DRIVER;
  const hasLegacyR2Settings = [
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_ENDPOINT",
    "R2_PUBLIC_BASE_URL",
    "R2_PUBLIC_BUCKET",
    "R2_PRIVATE_BUCKET",
  ].some((name) => env[name]);
  const legacyR2 =
    legacyDriver === "s3" || hasLegacyR2Settings
      ? legacyR2Config(env)
      : null;
  const publicDriver =
    env.PUBLIC_UPLOAD_STORAGE_DRIVER ||
    (legacyDriver === "local"
      ? "local"
      : legacyDriver === "s3"
        ? "s3"
        : production
          ? ""
          : "local");
  const privateDriver =
    env.PRIVATE_UPLOAD_STORAGE_DRIVER ||
    (legacyDriver === "local"
      ? "local"
      : legacyDriver === "s3"
        ? "s3"
        : production
          ? ""
          : "local");
  const supportedPublicDrivers = ["local", "imagekit", "s3"];
  const supportedPrivateDrivers = ["local", "supabase", "s3"];

  if (!supportedPublicDrivers.includes(publicDriver)) {
    throw new Error(
      "PUBLIC_UPLOAD_STORAGE_DRIVER must be local, imagekit, or the legacy s3 driver.",
    );
  }
  if (!supportedPrivateDrivers.includes(privateDriver)) {
    throw new Error(
      "PRIVATE_UPLOAD_STORAGE_DRIVER must be local, supabase, or the legacy s3 driver.",
    );
  }
  if (
    (publicDriver === "s3" || privateDriver === "s3") &&
    (!legacyR2 || publicDriver !== "s3" || privateDriver !== "s3")
  ) {
    throw new Error(
      "Legacy R2 compatibility requires both public and private storage drivers to be s3.",
    );
  }
  if (
    production &&
    publicDriver === "imagekit" &&
    privateDriver !== "supabase"
  ) {
    throw new Error(
      "Production ImageKit storage requires PRIVATE_UPLOAD_STORAGE_DRIVER=supabase.",
    );
  }

  const directory = env.UPLOAD_STORAGE_DIR
    ? path.resolve(
        env.UPLOAD_STORAGE_DIR.startsWith(".")
          ? serverDirectory
          : process.cwd(),
        env.UPLOAD_STORAGE_DIR,
      )
    : path.join(serverDirectory, "uploads");

  if (
    (publicDriver === "local" || privateDriver === "local") &&
    production &&
    !env.UPLOAD_STORAGE_DIR
  ) {
    throw new Error(
      "Production local upload storage requires UPLOAD_STORAGE_DIR on a persistent disk.",
    );
  }
  if (
    production &&
    (publicDriver === "local" || privateDriver === "local")
  ) {
    throw new Error(
      "Production uploads must use ImageKit/Supabase or explicitly configured legacy R2, not local storage.",
    );
  }

  let imagekit = null;
  if (publicDriver === "imagekit") {
    const urlEndpoint = String(env.IMAGEKIT_URL_ENDPOINT || "").replace(
      /\/+$/,
      "",
    );
    if (
      !env.IMAGEKIT_PUBLIC_KEY ||
      !env.IMAGEKIT_PRIVATE_KEY ||
      !/^https:\/\/[^/]+/.test(urlEndpoint)
    ) {
      throw new Error(
        "ImageKit storage requires IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and an HTTPS IMAGEKIT_URL_ENDPOINT.",
      );
    }
    imagekit = {
      publicKey: env.IMAGEKIT_PUBLIC_KEY,
      privateKey: env.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint,
    };
  }

  let supabase = null;
  if (privateDriver === "supabase") {
    const url = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
    if (
      !/^https:\/\/[^/]+/.test(url) ||
      !env.SUPABASE_SERVICE_ROLE_KEY ||
      !env.SUPABASE_PRIVATE_BUCKET
    ) {
      throw new Error(
        "Supabase private storage requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_PRIVATE_BUCKET.",
      );
    }
    supabase = {
      url,
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
      bucket: env.SUPABASE_PRIVATE_BUCKET,
    };
  }

  if (
    production &&
    publicDriver === "s3" &&
    privateDriver === "s3" &&
    !legacyR2
  ) {
    throw new Error("Legacy R2 storage configuration is incomplete.");
  }

  return {
    driver:
      publicDriver === privateDriver ? publicDriver : "separate",
    publicDriver,
    privateDriver,
    directory,
    localPublicUrlBase: env.PUBLIC_UPLOAD_URL_BASE
      ? env.PUBLIC_UPLOAD_URL_BASE.replace(/\/+$/, "")
      : null,
    imagekit,
    supabase,
    legacyR2,
  };
};

const storageUri = (provider, bucket, key) =>
  `${provider}://${bucket}/${key}`;

const readStorageUri = (value) => {
  const match = STORAGE_URI.exec(value);
  return match
    ? { provider: match[1], bucket: match[2], key: match[3] }
    : null;
};

const imagekitAuthHeaders = (privateKey) => ({
  Authorization: `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`,
});

const uploadSignatures = {
  "image/jpeg": (buffer) =>
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff,
  "image/jpg": (buffer) =>
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff,
  "image/png": (buffer) =>
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/webp": (buffer) =>
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP",
  "application/pdf": (buffer) =>
    buffer.length >= 5 && buffer.toString("ascii", 0, 5) === "%PDF-",
};

const uploadValidationError = (message) => {
  const error = new Error(message);
  error.name = "UploadValidationError";
  error.statusCode = 400;
  return error;
};

const validateUploadContent = (file) => {
  const signature = uploadSignatures[file.mimetype];
  if (!signature || !signature(file.buffer)) {
    throw uploadValidationError(
      "Uploaded file content does not match its declared MIME type.",
    );
  }
  const extension = path.extname(file.originalname || "").toLowerCase();
  const validExtensions = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/jpg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
    "application/pdf": [".pdf"],
  }[file.mimetype];
  if (extension && !validExtensions.includes(extension)) {
    throw uploadValidationError(
      "Uploaded file extension does not match its declared MIME type.",
    );
  }
};

export const createUploadStorage = (
  env = process.env,
  { s3Client, fetchImpl = globalThis.fetch } = {},
) => {
  const config = getUploadStorageConfig(env);
  const client =
    config.legacyR2
      ? s3Client ||
        new S3Client({
          region: config.legacyR2.region,
          endpoint: config.legacyR2.endpoint,
          forcePathStyle: config.legacyR2.forcePathStyle,
          credentials: config.legacyR2.credentials,
        })
      : null;

  const isPrivateKey = (key) => key.startsWith("private/");
  const getLegacyBucket = (key) =>
    isPrivateKey(key)
      ? config.legacyR2.privateBucket
      : config.legacyR2.publicBucket;

  async function imagekitRequest(url, options = {}) {
    const response = await fetchImpl(url, {
      ...options,
      headers: {
        ...imagekitAuthHeaders(config.imagekit.privateKey),
        ...options.headers,
      },
    });
    if (!response.ok) {
      throw new Error(`ImageKit request failed with HTTP ${response.status}.`);
    }
    return response;
  }

  async function supabaseRequest(pathname, options = {}) {
    const response = await fetchImpl(
      `${config.supabase.url}/storage/v1${pathname}`,
      {
        ...options,
        headers: {
          apikey: config.supabase.serviceRoleKey,
          Authorization: `Bearer ${config.supabase.serviceRoleKey}`,
          ...options.headers,
        },
      },
    );
    if (!response.ok) {
      throw new Error(`Supabase Storage request failed with HTTP ${response.status}.`);
    }
    return response;
  }

  async function signedSupabaseRead(bucket, key, expiresInSeconds) {
    if (
      !Number.isInteger(expiresInSeconds) ||
      expiresInSeconds < 1 ||
      expiresInSeconds > MAX_SIGNED_URL_EXPIRY_SECONDS
    ) {
      throw new Error(
        `Private upload URL expiry must be between 1 and ${MAX_SIGNED_URL_EXPIRY_SECONDS} seconds.`,
      );
    }
    const response = await supabaseRequest(
      `/object/sign/${encodeURIComponent(bucket)}/${key
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn: expiresInSeconds }),
      },
    );
    const result = await response.json();
    const signedPath = result.signedURL || result.signedUrl;
    if (!signedPath) {
      throw new Error("Supabase did not return a signed private object URL.");
    }
    return new URL(signedPath, config.supabase.url).toString();
  }

  return {
    config,
    async initialize() {
      if (config.publicDriver === "local" || config.privateDriver === "local") {
        await fs.mkdir(config.directory, { recursive: true, mode: 0o700 });
        await fs.chmod(config.directory, 0o700);
        await fs.access(config.directory, fsConstants.R_OK | fsConstants.W_OK);
      }
      if (config.privateDriver === "supabase") {
        const response = await supabaseRequest(
          `/bucket/${encodeURIComponent(config.supabase.bucket)}`,
        );
        const bucket = await response.json();
        if (bucket.public !== false) {
          throw new Error(
            "The configured Supabase private storage bucket is public or could not be verified as private.",
          );
        }
      }
    },
    async signedReadUrl(
      urlOrKey,
      expiresInSeconds = PRIVATE_UPLOAD_SIGNED_URL_EXPIRY_SECONDS,
    ) {
      if (typeof urlOrKey !== "string" || !urlOrKey) {
        throw new Error("Upload key is required.");
      }
      const location = readStorageUri(urlOrKey);
      if (location?.provider === "supabase") {
        return signedSupabaseRead(
          location.bucket,
          location.key,
          expiresInSeconds,
        );
      }
      if (location?.provider === "r2") {
        if (!client || !config.legacyR2) {
          throw new Error("Legacy R2 credentials are not configured.");
        }
        return getSignedUrl(
          client,
          new GetObjectCommand({
            Bucket: location.bucket,
            Key: location.key,
            ResponseCacheControl: PRIVATE_UPLOAD_CACHE_CONTROL,
          }),
          { expiresIn: expiresInSeconds },
        );
      }

      if (/^https?:\/\//i.test(urlOrKey)) {
        throw new Error(
          "Private signed read URLs require a storage key, not a public URL.",
        );
      }
      const key = urlOrKey.startsWith(config.legacyR2?.publicUrlBase || "\0")
        ? urlOrKey.slice(config.legacyR2.publicUrlBase.length + 1)
        : urlOrKey;
      if (
        config.privateDriver === "s3" &&
        config.legacyR2 &&
        isPrivateKey(key)
      ) {
        return getSignedUrl(
          client,
          new GetObjectCommand({
            Bucket: config.legacyR2.privateBucket,
            Key: key,
            ResponseCacheControl: PRIVATE_UPLOAD_CACHE_CONTROL,
          }),
          { expiresIn: Math.min(expiresInSeconds, MAX_SIGNED_URL_EXPIRY_SECONDS) },
        );
      }
      if (config.privateDriver === "supabase") {
        if (config.legacyR2 && isPrivateKey(key)) {
          return getSignedUrl(
            client,
            new GetObjectCommand({
              Bucket: config.legacyR2.privateBucket,
              Key: key,
              ResponseCacheControl: PRIVATE_UPLOAD_CACHE_CONTROL,
            }),
            { expiresIn: Math.min(expiresInSeconds, MAX_SIGNED_URL_EXPIRY_SECONDS) },
          );
        }
        return signedSupabaseRead(
          config.supabase.bucket,
          key,
          expiresInSeconds,
        );
      }
      throw new Error("Signed read URLs require private remote storage.");
    },
    async read(urlOrKey) {
      if (typeof urlOrKey !== "string" || !urlOrKey) {
        throw new Error("Upload key is required.");
      }
      const location = readStorageUri(urlOrKey);
      if (
        config.legacyR2 &&
        urlOrKey.startsWith(config.legacyR2.publicUrlBase)
      ) {
        const key = decodeURIComponent(
          new URL(urlOrKey).pathname.replace(/^\/+/, ""),
        );
        if (!key || key.split("/").includes("..")) {
          throw new Error("Invalid legacy public upload URL.");
        }
        const response = await client.send(
          new GetObjectCommand({
            Bucket: config.legacyR2.publicBucket,
            Key: key,
          }),
        );
        return Buffer.from(await response.Body.transformToByteArray());
      }
      if (
        config.publicDriver === "imagekit" &&
        /^https:\/\/[^/]+/.test(urlOrKey) &&
        new URL(urlOrKey).origin === new URL(config.imagekit.urlEndpoint).origin
      ) {
        const response = await fetchImpl(urlOrKey);
        if (!response.ok) {
          throw new Error(`ImageKit asset read failed with HTTP ${response.status}.`);
        }
        return Buffer.from(await response.arrayBuffer());
      }
      if (location?.provider === "supabase") {
        const response = await supabaseRequest(
          `/object/${encodeURIComponent(location.bucket)}/${location.key
            .split("/")
            .map(encodeURIComponent)
            .join("/")}`,
        );
        return Buffer.from(await response.arrayBuffer());
      }
      if (location?.provider === "r2") {
        if (!client) {
          throw new Error("Legacy R2 credentials are not configured.");
        }
        const response = await client.send(
          new GetObjectCommand({ Bucket: location.bucket, Key: location.key }),
        );
        return Buffer.from(await response.Body.transformToByteArray());
      }
      if (config.legacyR2 && isPrivateKey(urlOrKey)) {
        const response = await client.send(
          new GetObjectCommand({
            Bucket: config.legacyR2.privateBucket,
            Key: urlOrKey,
          }),
        );
        return Buffer.from(await response.Body.transformToByteArray());
      }

      let localKey = null;
      if (urlOrKey.startsWith("/uploads/")) {
        localKey = urlOrKey.slice("/uploads/".length);
      } else if (/^https?:\/\//i.test(urlOrKey)) {
        const pathname = new URL(urlOrKey).pathname;
        if (pathname.startsWith("/uploads/")) {
          localKey = pathname.slice("/uploads/".length);
        }
      } else if (!urlOrKey.startsWith("/") && !location) {
        localKey = urlOrKey;
      }

      if (
        localKey &&
        (config.privateDriver === "local" ||
          config.publicDriver === "local" ||
          env.UPLOAD_STORAGE_DIR)
      ) {
        const key = decodeURIComponent(localKey);
        if (key.split(/[\\/]+/).some((segment) => segment === "." || segment === "..")) {
          throw new Error("Invalid upload storage path.");
        }
        const absolutePath = path.resolve(config.directory, key);
        const relative = path.relative(config.directory, absolutePath);
        if (
          !relative ||
          relative === ".." ||
          relative.startsWith(`..${path.sep}`) ||
          path.isAbsolute(relative)
        ) {
          throw new Error("Invalid upload storage path.");
        }
        return fs.readFile(absolutePath);
      }
      throw new Error("Storage read is not available for this upload key.");
    },
    async save(file, prefix = "uploads", { objectName, upsert = false } = {}) {
      if (!Buffer.isBuffer(file?.buffer)) {
        throw new Error("Upload content must be a validated buffer.");
      }
      validateUploadContent(file);
      const normalizedPrefix = normalizePrefix(prefix);
      const extension = path
        .extname(file.originalname || "")
        .toLowerCase()
        .replace(/[^.a-z0-9]/g, "");
      const safeObjectName =
        typeof objectName === "string" &&
        /^[A-Za-z0-9][A-Za-z0-9._-]{0,180}$/.test(objectName)
          ? objectName
          : null;
      if (objectName && !safeObjectName) {
        throw new Error("Invalid upload object name.");
      }
      const key = `${normalizedPrefix}/${safeObjectName || randomUUID()}${safeObjectName?.endsWith(extension) ? "" : extension}`;
      const isPrivate = isPrivateKey(key);
      const driver = isPrivate ? config.privateDriver : config.publicDriver;

      if (driver === "local") {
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
        await fs.mkdir(path.dirname(absolutePath), {
          recursive: true,
          mode: isPrivate ? 0o700 : 0o755,
        });
        await fs.writeFile(absolutePath, file.buffer, {
          flag: "wx",
          mode: isPrivate ? 0o600 : 0o644,
        });
        const relativeUrl = `/uploads/${key}`;
        return {
          key,
          url: config.localPublicUrlBase
            ? `${config.localPublicUrlBase}${relativeUrl}`
            : relativeUrl,
          path: absolutePath,
          storageProvider: "local",
          storageBucket: "",
          storageKey: key,
        };
      }

      if (driver === "imagekit") {
        const formData = new FormData();
        formData.set("file", new Blob([file.buffer]), file.originalname || path.basename(key));
        formData.set("fileName", path.basename(key));
        formData.set("folder", `/${normalizedPrefix}`);
        formData.set("useUniqueFileName", "false");
        formData.set("isPrivateFile", "false");
        formData.set("overwriteFile", String(upsert));
        const response = await imagekitRequest(
          "https://upload.imagekit.io/api/v1/files/upload",
          { method: "POST", body: formData },
        );
        const result = await response.json();
        if (!result.url || !result.fileId) {
          throw new Error("ImageKit did not return an asset URL and file ID.");
        }
        return {
          key: `imagekit://${result.fileId}`,
          url: result.url,
          path: null,
          storageProvider: "imagekit",
          storageBucket: "",
          storageKey: result.fileId,
        };
      }

      if (driver === "supabase") {
        const bucket = config.supabase.bucket;
        const response = await supabaseRequest(
          `/object/${encodeURIComponent(bucket)}/${key
            .split("/")
            .map(encodeURIComponent)
            .join("/")}`,
          {
            method: "POST",
            headers: {
              "Content-Type": file.mimetype || "application/octet-stream",
              "x-upsert": String(upsert),
              "Cache-Control": PRIVATE_UPLOAD_CACHE_CONTROL,
            },
            body: file.buffer,
          },
        );
        await response.arrayBuffer();
        const locator = storageUri("supabase", bucket, key);
        return {
          key: locator,
          url: locator,
          path: null,
          storageProvider: "supabase",
          storageBucket: bucket,
          storageKey: key,
        };
      }

      if (driver === "s3" && config.legacyR2) {
        await client.send(
          new PutObjectCommand({
            Bucket: getLegacyBucket(key),
            Key: key,
            Body: file.buffer,
            ContentType: file.mimetype,
            CacheControl: isPrivate
              ? PRIVATE_UPLOAD_CACHE_CONTROL
              : "public, max-age=31536000, immutable",
          }),
        );
        return {
          key: storageUri("r2", getLegacyBucket(key), key),
          url: isPrivate
            ? storageUri("r2", getLegacyBucket(key), key)
            : `${config.legacyR2.publicUrlBase}/${key}`,
          path: null,
          storageProvider: "r2",
          storageBucket: getLegacyBucket(key),
          storageKey: key,
        };
      }

      throw new Error(`Unsupported upload storage driver: ${driver}`);
    },
    async delete(urlOrKey) {
      if (typeof urlOrKey !== "string" || !urlOrKey) return false;
      const location = readStorageUri(urlOrKey);
      if (location?.provider === "supabase") {
        await supabaseRequest(`/object/${encodeURIComponent(location.bucket)}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prefixes: [location.key] }),
        });
        return true;
      }
      if (location?.provider === "r2") {
        if (!client) return false;
        await client.send(
          new DeleteObjectCommand({
            Bucket: location.bucket,
            Key: location.key,
          }),
        );
        return true;
      }
      if (urlOrKey.startsWith("imagekit://")) {
        const fileId = urlOrKey.slice("imagekit://".length);
        if (!/^[A-Za-z0-9_-]+$/.test(fileId)) return false;
        await imagekitRequest(
          `https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}`,
          { method: "DELETE" },
        );
        return true;
      }

      if (config.legacyR2 && urlOrKey.startsWith(config.legacyR2.publicUrlBase)) {
        const key = urlOrKey.slice(config.legacyR2.publicUrlBase.length + 1);
        if (!key || key.startsWith("/") || key.split("/").includes("..")) {
          return false;
        }
        await client.send(
          new DeleteObjectCommand({
            Bucket: getLegacyBucket(key),
            Key: key,
          }),
        );
        return true;
      }

      if (config.privateDriver === "s3" && config.legacyR2 && isPrivateKey(urlOrKey)) {
        await client.send(
          new DeleteObjectCommand({
            Bucket: config.legacyR2.privateBucket,
            Key: urlOrKey,
          }),
        );
        return true;
      }

      if (
        config.publicDriver === "imagekit" &&
        /^https:\/\/[^/]+/.test(urlOrKey)
      ) {
        const parsed = new URL(urlOrKey);
        if (parsed.origin !== new URL(config.imagekit.urlEndpoint).origin) {
          return false;
        }
        const endpointPath = new URL(config.imagekit.urlEndpoint).pathname
          .replace(/\/+$/, "");
        const fullPath = decodeURIComponent(parsed.pathname);
        if (
          endpointPath &&
          fullPath !== endpointPath &&
          !fullPath.startsWith(`${endpointPath}/`)
        ) {
          return false;
        }
        const pathname =
          fullPath.slice(endpointPath.length) || "/";
        const name = path.posix.basename(pathname);
        const folder = path.posix.dirname(pathname);
        const search = new URLSearchParams({
          path: folder === "/" ? "/" : `${folder}/`,
          name,
          limit: "100",
        });
        const response = await imagekitRequest(
          `https://api.imagekit.io/v1/files?${search}`,
        );
        const files = await response.json();
        const target = Array.isArray(files)
          ? files.find((item) => item.url === urlOrKey)
          : null;
        if (!target?.fileId) return false;
        await imagekitRequest(
          `https://api.imagekit.io/v1/files/${encodeURIComponent(target.fileId)}`,
          { method: "DELETE" },
        );
        return true;
      }

      let relativePath = urlOrKey;
      if (urlOrKey.startsWith("http")) {
        try {
          relativePath = new URL(urlOrKey).pathname;
        } catch {
          return false;
        }
      }
      const prefix = "/uploads/";
      if (relativePath.startsWith(prefix)) {
        relativePath = relativePath.slice(prefix.length);
      } else if (urlOrKey.startsWith("http") || relativePath.startsWith("/")) {
        return false;
      }
      const absolutePath = path.resolve(
        config.directory,
        relativePath,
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
    },
  };
};
