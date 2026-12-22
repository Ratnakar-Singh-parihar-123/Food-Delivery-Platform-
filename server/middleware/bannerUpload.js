import multer from "multer";
import { ApiError } from "../utils/ApiError.js";
import {
  getBannerImageMimeType,
  isValidBannerImageBuffer,
} from "../utils/bannerImageValidation.js";

const fileFilter = (req, file, callback) => {
  const expectedMime = getBannerImageMimeType(file.originalname);
  if (!expectedMime || expectedMime !== file.mimetype) {
    return callback(
      new ApiError(400, "Only valid JPG, PNG and WEBP images are allowed"),
    );
  }
  callback(null, true);
};

export const uploadBannerImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
  },
  fileFilter,
}).single("image");

export const validateBannerImage = (req, res, next) => {
  if (!req.file) return next();

  if (!isValidBannerImageBuffer(req.file.buffer, req.file.mimetype)) {
    return next(
      new ApiError(400, "The uploaded file content is not a valid image."),
    );
  }

  return next();
};
