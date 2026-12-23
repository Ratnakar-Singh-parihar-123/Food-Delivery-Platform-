import path from "node:path";
import multer from "multer";
import { ApiError } from "../utils/ApiError.js";
import { createUploadStorage } from "../services/uploadStorage.js";

const allowedTypes = new Map([
  [".pdf", "application/pdf"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
]);

const sharedStorage = createUploadStorage();
const storage = {
  _handleFile: async (req, file, callback) => {
    const chunks = [];
    file.stream.on("data", chunk => chunks.push(chunk));
    file.stream.on("error", callback);
    file.stream.on("end", async () => {
      try {
        const buffer = Buffer.concat(chunks);
        const saved = await sharedStorage.save(
          {
            originalname: file.originalname,
            mimetype: file.mimetype,
            buffer,
          },
          "private/vendor-menu-imports",
        );
        callback(null, {
          filename: path.basename(saved.key),
          path: saved.path,
          url: saved.url,
          key: saved.key,
          storageProvider: saved.storageProvider,
          storageBucket: saved.storageBucket,
          storageKey: saved.storageKey,
          size: buffer.length,
        });
      } catch (error) {
        callback(error);
      }
    });
  },
  _removeFile: async (req, file, callback) => {
    try {
      await sharedStorage.delete(file.url || file.key);
      callback(null);
    } catch (error) {
      callback(error);
    }
  },
};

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
