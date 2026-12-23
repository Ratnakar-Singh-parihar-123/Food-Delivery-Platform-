// middleware/vendorUpload.js
import multer from "multer";
import path from "path";
import fs from "fs";
import { createUploadStorage } from "../services/uploadStorage.js";

import { ApiError } from "../utils/ApiError.js";

/* =====================================================
   DIRECTORIES
===================================================== */

const profileDirectory = path.resolve("uploads/vendors/profiles");
const galleryDirectory = path.resolve("uploads/vendors/gallery");
const documentDirectory = path.resolve("private/vendors/registration-documents");
const menuDirectory = path.resolve("uploads/vendors/menu");
const categoryDirectory = path.resolve("uploads/categories"); // ✅ new

[profileDirectory, galleryDirectory, documentDirectory, menuDirectory, categoryDirectory].forEach(
  (directory) => {
    if (!fs.existsSync(directory)) {
      fs.mkdirSync(directory, { recursive: true });
    }
  },
);

/* =====================================================
   REGISTRATION STORAGE
===================================================== */

const sharedStorage = createUploadStorage();
const createSharedStorage = prefixResolver => ({
  _handleFile: async (req, file, cb) => {
    const chunks = [];
    file.stream.on("data", chunk => chunks.push(chunk));
    file.stream.on("error", cb);
    file.stream.on("end", async () => {
      try {
        const prefix = prefixResolver(file);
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
});

const registrationStorage = createSharedStorage(file =>
  file.fieldname === "businessFrontPhoto"
    ? "vendors/profiles"
    : "private/vendors/registration-documents",
);

/* =====================================================
   MENU ITEM STORAGE
===================================================== */

const menuStorage = createSharedStorage(() => "vendors/menu");

/* =====================================================
   PROFILE STORAGE
===================================================== */

const profileStorage = createSharedStorage(() => "vendors/profiles");

const galleryStorage = createSharedStorage(() => "vendors/gallery");

/* =====================================================
   CATEGORY ICON STORAGE
===================================================== */

const categoryIconStorage = createSharedStorage(() => "categories");

/* =====================================================
   FILE FILTERS
===================================================== */

const registrationFileFilter = (req, file, cb) => {
  const allowedTypes = file.fieldname === "businessFrontPhoto"
    ? ["image/jpeg", "image/png", "image/webp"]
    : [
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

const imageFileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.mimetype)) {
    return cb(new ApiError(400, "Only JPG, PNG and WEBP images are allowed"));
  }
  cb(null, true);
};

const menuImageFileFilter = (req, file, cb) => {
  const allowedTypes = new Map([
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".png", "image/png"],
    [".webp", "image/webp"],
  ]);
  const extension = path.extname(file.originalname).toLowerCase();
  if (allowedTypes.get(extension) !== file.mimetype) {
    return cb(
      new ApiError(
        400,
        "Menu images must be JPG, PNG, or WEBP with a matching file type.",
      ),
    );
  }
  cb(null, true);
};
/* =====================================================
   UPLOAD MIDDLEWARES
===================================================== */

// ─── Registration (multiple files) ────────────────────────────
export const uploadVendorRegistration = multer({
  storage: registrationStorage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: registrationFileFilter,
}).fields([
  { name: "fssaiCertificate", maxCount: 1 },
  { name: "ownerIdProof", maxCount: 1 },
  { name: "panCard", maxCount: 1 },
  { name: "businessFrontPhoto", maxCount: 1 },
]);

// ─── Profile image (single) ────────────────────────────────────
export const uploadVendorProfile = multer({
  storage: profileStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFileFilter,
}).single("profileImage");

export const uploadVendorGallery = multer({
  storage: galleryStorage,
  limits: { fileSize: 8 * 1024 * 1024, files: 12 },
  fileFilter: imageFileFilter,
}).array("images", 12);

// ─── Menu item image (single) ─────────────────────────────────
export const uploadVendorMenu = multer({
  storage: menuStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: menuImageFileFilter,
}).single("image"); // field name expected: 'image'

// ─── ✅ NEW: Category icon image (single) ────────────────────
export const uploadVendorCategoryIcon = multer({
  storage: categoryIconStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: imageFileFilter,
}).single("iconImage"); // field name expected: 'iconImage'
