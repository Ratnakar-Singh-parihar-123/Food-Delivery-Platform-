import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { bannerUploadsDirectory } from "../utils/uploadPaths.js";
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

export function getBannerStorageConfig(env = process.env) {
  const storageEnv = { ...env };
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

  if (config.driver !== "local") {
    throw new Error(
      "Banner storage requires configured local or ImageKit upload storage.",
    );
  }

  return {
    async save(file) {
      const extension = IMAGE_EXTENSIONS.get(file.mimetype);
      if (!extension || !Buffer.isBuffer(file.buffer)) {
        throw new Error("Banner image must be validated before storage.");
      }

      const filename = `banner-${cryptoRandomId()}${extension}`;
      await fs.mkdir(config.directory, { recursive: true, mode: 0o755 });
      await fs.writeFile(path.join(config.directory, filename), file.buffer, {
        flag: "wx",
        mode: 0o644,
      });
      return config.publicUrlBase
        ? `${config.publicUrlBase}/uploads/banners/${filename}`
        : `/uploads/banners/${filename}`;
    },

    async delete(imageUrl) {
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
