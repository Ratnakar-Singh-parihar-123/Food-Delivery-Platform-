import multer from "multer";
import path from "path";
import fs from "fs";
import { createUploadStorage } from "../services/uploadStorage.js";

import { ApiError } from "../utils/ApiError.js";

const profileDirectory = path.resolve("uploads/riders/profiles");

const documentDirectory = path.resolve("uploads/riders/documents");

[profileDirectory, documentDirectory].forEach((directory) => {
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, {
      recursive: true,
    });
  }
});

const sharedStorage = createUploadStorage();
const storage = {
  _handleFile: async (req, file, cb) => {
    const chunks = [];
    file.stream.on("data", chunk => chunks.push(chunk));
    file.stream.on("error", cb);
    file.stream.on("end", async () => {
      try {
        const prefix =
          file.fieldname === "profileImage"
            ? "riders/profiles"
            : "private/riders/documents";
        const saved = await sharedStorage.save(
          {
            originalname: file.originalname,
            mimetype: file.mimetype,
            buffer: Buffer.concat(chunks),
          },
          prefix,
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
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ];

  if (!allowedTypes.includes(file.mimetype)) {
    return cb(
      new ApiError(400, "Only JPG, PNG, WEBP and PDF files are allowed"),
    );
  }

  cb(null, true);
};

export const uploadRiderRegistration = multer({
  storage,

  limits: {
    fileSize: 8 * 1024 * 1024,
  },

  fileFilter,
}).fields([
  {
    name: "profileImage",
    maxCount: 1,
  },
  {
    name: "aadhaarFront",
    maxCount: 1,
  },
  {
    name: "aadhaarBack",
    maxCount: 1,
  },
  {
    name: "panCard",
    maxCount: 1,
  },
  {
    name: "drivingLicense",
    maxCount: 1,
  },
  {
    name: "vehicleRc",
    maxCount: 1,
  },
  {
    name: "vehicleInsurance",
    maxCount: 1,
  },
]);

export const uploadRiderProfile = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024,
  },

  fileFilter(req, file, cb) {
    const allowed = ["image/jpeg", "image/png", "image/webp"];

    if (!allowed.includes(file.mimetype)) {
      return cb(new ApiError(400, "Only JPG, PNG and WEBP images are allowed"));
    }

    cb(null, true);
  },
}).single("profileImage");
