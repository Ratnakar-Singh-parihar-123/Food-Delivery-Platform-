// middleware/upload.js
import multer from "multer";
import path from "path";
import { ApiError } from "../utils/ApiError.js";
import { createUploadStorage } from "../services/uploadStorage.js";

const uploadStorage = createUploadStorage();
const createSharedStorage = prefixResolver => ({
  _handleFile: async (req, file, cb) => {
    const chunks = [];
    file.stream.on("data", chunk => chunks.push(chunk));
    file.stream.on("error", cb);
    file.stream.on("end", async () => {
      try {
        const buffer = Buffer.concat(chunks);
        const saved = await uploadStorage.save(
          {
            originalname: file.originalname,
            mimetype: file.mimetype,
            buffer,
          },
          prefixResolver(file),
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
      await uploadStorage.delete(file.url || file.key);
      cb(null);
    } catch (error) {
      cb(error);
    }
  },
});

// ─── Admin profile upload ──────────────────────────────
const adminStorage = createSharedStorage(() => "admin");

// ─── Menu item upload ──────────────────────────────────
const menuStorage = createSharedStorage(() => "vendors/menu");

// ─── Predefined icons (admin managed) ──────────────────
const iconStorage = createSharedStorage(() => "icons");

// ─── Category icons (vendor uploaded) ──────────────────
const categoryIconStorage = createSharedStorage(() => "categories");

const genericStorage = {
  _handleFile: async (req, file, cb) => {
    const chunks = [];
    file.stream.on("data", (chunk) => chunks.push(chunk));
    file.stream.on("error", cb);
    file.stream.on("end", async () => {
      try {
        const buffer = Buffer.concat(chunks);
        const typePrefix =
          file.fieldname === "document"
            ? "private/rider-documents"
            : req.user?.type === "rider"
              ? "private/riders"
              : req.user?.type === "vendor"
                ? "vendors"
                : req.user?.type === "admin"
                  ? "admin"
                  : "users";
        const saved = await uploadStorage.save(
          {
            originalname: file.originalname,
            mimetype: file.mimetype,
            buffer,
          },
          typePrefix,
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
      await uploadStorage.delete(file.url || file.key);
      cb(null);
    } catch (error) {
      cb(error);
    }
  },
};

// ─── File filter ──────────────────────────────────────
const fileFilter = (req, file, cb) => {
  const allowedTypes =
    file.fieldname === "document"
      ? [
          "image/jpeg",
          "image/jpg",
          "image/png",
          "image/webp",
          "application/pdf",
        ]
      : ["image/jpeg", "image/jpg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.mimetype)) {
    return cb(
      new ApiError(
        400,
        file.fieldname === "document"
          ? "Only JPG, JPEG, PNG, WEBP and PDF files are allowed"
          : "Only JPG, JPEG, PNG and WEBP images are allowed",
      ),
      false,
    );
  }
  cb(null, true);
};

const limits = {
  fileSize: Number(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024,
};

// ─── Exports ──────────────────────────────────────────────
export const uploadAdminProfile = multer({
  storage: adminStorage,
  limits,
  fileFilter,
}).single("profileImage");

export const uploadVendorMenu = multer({
  storage: menuStorage,
  limits,
  fileFilter,
}).single("image");

export const uploadIconImage = multer({
  storage: iconStorage,
  limits,
  fileFilter,
}).single("image");

export const uploadCategoryIcon = multer({
  storage: categoryIconStorage,
  limits,
  fileFilter,
}).single("image");

// ✅ Alias for admin category upload (matches your route import)
export const uploadCategoryImage = uploadCategoryIcon;

// ─── Generic upload middleware ──────────────────────────
export const upload = multer({
  storage: genericStorage,
  limits,
  fileFilter,
});
