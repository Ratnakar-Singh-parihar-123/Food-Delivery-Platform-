import multer from "multer";
import fs from "fs";
import path from "path";
import { createUploadStorage } from "../services/uploadStorage.js";

import { ApiError } from "../utils/ApiError.js";

const uploadDirectory = path.resolve("uploads/customers");

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, {
    recursive: true,
  });
}

const sharedStorage = createUploadStorage();
const storage = {
  _handleFile: async (req, file, cb) => {
    const chunks = [];
    file.stream.on("data", chunk => chunks.push(chunk));
    file.stream.on("error", cb);
    file.stream.on("end", async () => {
      try {
        const saved = await sharedStorage.save(
          {
            originalname: file.originalname,
            mimetype: file.mimetype,
            buffer: Buffer.concat(chunks),
          },
          "customers",
        );
        cb(null, {
          filename: path.basename(saved.key),
          path: saved.path,
          url: saved.url,
          key: saved.key,
          size: Buffer.concat(chunks).length,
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
