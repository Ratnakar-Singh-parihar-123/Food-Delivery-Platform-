import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { ApiError } from "../utils/ApiError.js";
import { menuImportStorageDirectory } from "../services/menuImportStorage.js";

const allowedTypes = new Map([
  [".pdf", "application/pdf"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
]);

const storage = multer.diskStorage({
  destination(req, file, callback) {
    fs.mkdir(
      menuImportStorageDirectory,
      { recursive: true, mode: 0o700 },
      (error) => {
        if (error) {
          callback(error);
          return;
        }
        fs.chmod(menuImportStorageDirectory, 0o700, (chmodError) =>
          callback(chmodError, menuImportStorageDirectory),
        );
      },
    );
  },
  filename(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${crypto.randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 8,
  },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.get(extension) !== file.mimetype) {
      callback(
        new ApiError(
          400,
          "Upload only PDF, JPG/JPEG, or PNG menu files with a matching file type.",
        ),
      );
      return;
    }
    callback(null, true);
  },
}).array("documents", 8);

export function uploadVendorMenuImportDocuments(req, res, next) {
  upload(req, res, (error) => {
    if (error) {
      next(error);
      return;
    }
    next();
  });
}
