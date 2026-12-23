import path from "path";
import { getUploadStorageConfig } from "../services/uploadStorage.js";

export const uploadsDirectory = getUploadStorageConfig().directory;
export const bannerUploadsDirectory = path.join(uploadsDirectory, "banners");

export const resolveUploadPath = imagePath => {
  if (typeof imagePath !== "string" || !imagePath.trim()) return null;

  const relativePath = imagePath.trim().replace(/^\/?uploads[\\/]/i, "");
  const resolvedPath = path.resolve(uploadsDirectory, relativePath);

  if (!resolvedPath.startsWith(`${uploadsDirectory}${path.sep}`)) return null;
  return resolvedPath;
};
