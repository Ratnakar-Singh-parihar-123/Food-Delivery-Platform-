import path from "path";
import { fileURLToPath } from "url";

const serverDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export const uploadsDirectory = path.join(serverDirectory, "uploads");
export const bannerUploadsDirectory = path.join(uploadsDirectory, "banners");

export const resolveUploadPath = imagePath => {
  if (typeof imagePath !== "string" || !imagePath.trim()) return null;

  const relativePath = imagePath.trim().replace(/^\/?uploads[\\/]/i, "");
  const resolvedPath = path.resolve(uploadsDirectory, relativePath);

  if (!resolvedPath.startsWith(`${uploadsDirectory}${path.sep}`)) return null;
  return resolvedPath;
};
