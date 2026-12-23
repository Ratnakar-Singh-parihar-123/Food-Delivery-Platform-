import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createUploadStorage } from "./uploadStorage.js";

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const publicUploadsDirectory = path.resolve(serverDirectory, "uploads");

export const menuImportStorageDirectory = path.resolve(
  process.env.MENU_IMPORT_STORAGE_DIR ||
    path.join(serverDirectory, "private", "vendor-menu-imports"),
);

const relativeToUploads = path.relative(
  publicUploadsDirectory,
  menuImportStorageDirectory,
);
if (
  relativeToUploads === "" ||
  (!relativeToUploads.startsWith(`..${path.sep}`) &&
    relativeToUploads !== ".." &&
    !path.isAbsolute(relativeToUploads))
) {
  throw new Error("Menu import documents must be stored outside public uploads.");
}

export async function ensureMenuImportStorage() {
  await createUploadStorage().initialize();
  if (createUploadStorage().config.privateDriver !== "local") return;
  await fs.mkdir(menuImportStorageDirectory, {
    recursive: true,
    mode: 0o700,
  });
  await fs.chmod(menuImportStorageDirectory, 0o700);
}

export function resolveMenuImportPath(filePath) {
  if (
    typeof filePath === "string" &&
    (filePath.startsWith("private/vendor-menu-imports/") ||
      /^(?:supabase|r2):\/\//.test(filePath))
  ) {
    return filePath;
  }
  const resolvedPath = path.resolve(filePath);
  const relativePath = path.relative(menuImportStorageDirectory, resolvedPath);
  if (
    !relativePath ||
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error("Invalid private menu import file path.");
  }
  return resolvedPath;
}

export async function removeMenuImportFile(filePath) {
  if (
    typeof filePath === "string" &&
    (filePath.startsWith("private/vendor-menu-imports/") ||
      /^(?:supabase|r2):\/\//.test(filePath))
  ) {
    await createUploadStorage().delete(filePath);
    return;
  }
  const resolvedPath = resolveMenuImportPath(filePath);
  try {
    await fs.unlink(resolvedPath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

export async function removeMenuImportFiles(filePaths) {
  await Promise.all(filePaths.map((filePath) => removeMenuImportFile(filePath)));
}

export async function readMenuImportFile(filePath) {
  if (
    typeof filePath === "string" &&
    (filePath.startsWith("private/vendor-menu-imports/") ||
      /^(?:supabase|r2):\/\//.test(filePath))
  ) {
    const storage = createUploadStorage();
    if (storage.config.privateDriver === "local") {
      return storage.read(filePath);
    }
    if (/^(?:supabase|r2):\/\//.test(filePath)) {
      return storage.read(filePath);
    }
    const signedUrl = await storage.signedReadUrl(filePath);
    const response = await fetch(signedUrl);
    if (!response.ok) {
      throw new Error(`Failed to retrieve menu import source: HTTP ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }
  const resolvedPath = resolveMenuImportPath(filePath);
  return fs.readFile(resolvedPath);
}
