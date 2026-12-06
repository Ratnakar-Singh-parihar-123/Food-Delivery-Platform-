import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const menuImageDirectory = path.resolve(
  serverDirectory,
  "uploads",
  "vendors",
  "menu",
);

export async function removeStoredMenuImage(imagePath) {
  const prefix = "/uploads/vendors/menu/";
  if (typeof imagePath !== "string" || !imagePath.startsWith(prefix)) return;
  const filename = path.basename(imagePath);
  if (!filename || filename === "." || filename === "..") return;
  const resolvedPath = path.resolve(menuImageDirectory, filename);
  const relativePath = path.relative(menuImageDirectory, resolvedPath);
  if (
    !relativePath ||
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error("Invalid stored menu image path.");
  }
  try {
    await fs.unlink(resolvedPath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
