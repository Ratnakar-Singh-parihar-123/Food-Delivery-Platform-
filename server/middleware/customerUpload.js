import multer from "multer";
import path from "path";
import { createUploadStorage } from "../services/uploadStorage.js";

import { ApiError } from "../utils/ApiError.js";

const sharedStorage = createUploadStorage();
const storage = {
  _handleFile: async (req, file, cb) => {
    const chunks = [];
    file.stream.on("data", chunk => chunks.push(chunk));
    file.stream.on("error", cb);
    file.stream.on("end", async () => {
      try {
        const buffer = Buffer.concat(chunks);
        const saved = await sharedStorage.save(
          {
            originalname: file.originalname,
            mimetype: file.mimetype,
            buffer,
          },
          "customers",
        );
        cb(null, {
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
        cb(error);
      }
    });
  },
  _removeFile: async (req, file, cb) => {
    try {
      await sharedStorage.delete(file.url || file.key);
      cb(null);
    } catch (error) {
      cb(error);
    }
  },
};

const fileFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/webp"];

  if (!allowed.includes(file.mimetype)) {
    return cb(new ApiError(400, "Only JPG, PNG and WEBP images are allowed"));
  }

  cb(null, true);
};

export const uploadCustomerProfile = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024,
  },

  fileFilter,
}).single("profileImage");
