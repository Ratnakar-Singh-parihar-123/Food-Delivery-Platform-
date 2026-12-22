import "../config/loadEnvironment.js";
import fs from "node:fs/promises";
import mongoose from "mongoose";
import Banner from "../models/banner.js";
import { bannerStorage } from "../services/bannerStorage.js";
import {
  getBannerImageMimeType,
  isValidBannerImageBuffer,
} from "../utils/bannerImageValidation.js";
import { resolveUploadPath } from "../utils/uploadPaths.js";

const isLegacyBannerPath = /^\/?uploads\/banners\//i;
let migrated = 0;
let failed = 0;

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required to migrate banner image URLs.");
  }
  await mongoose.connect(process.env.MONGODB_URI);

  const cursor = Banner.find({
    image: { $regex: isLegacyBannerPath },
  }).cursor();

  for await (const banner of cursor) {
    let newImageUrl;
    try {
      const sourcePath = resolveUploadPath(banner.image);
      if (!sourcePath) {
        throw new Error("Stored banner image path is invalid.");
      }

      const buffer = await fs.readFile(sourcePath);
      const mimetype = getBannerImageMimeType(sourcePath);
      if (!mimetype || !isValidBannerImageBuffer(buffer, mimetype)) {
        throw new Error("Stored file is missing or is not a supported image.");
      }

      const imageUrl = await bannerStorage.save({ buffer, mimetype });
      newImageUrl = imageUrl;
      const update = await Banner.updateOne(
        { _id: banner._id },
        { $set: { image: imageUrl } },
        { timestamps: false },
      );
      if (update.matchedCount !== 1) {
        throw new Error("Banner record was not found during migration.");
      }
      newImageUrl = null;
      migrated += 1;
      console.log(
        JSON.stringify({
          status: "migrated",
          bannerId: String(banner._id),
          imageUrl,
        }),
      );
    } catch (error) {
      failed += 1;
      if (newImageUrl) {
        try {
          await bannerStorage.delete(newImageUrl);
        } catch (cleanupError) {
          console.error(
            JSON.stringify({
              status: "new_image_cleanup_failed",
              bannerId: String(banner._id),
              message: cleanupError.message,
            }),
          );
        }
      }
      console.error(
        JSON.stringify({
          status: "failed",
          bannerId: String(banner._id),
          message: error.message,
        }),
      );
    }
  }

  console.log(JSON.stringify({ status: "complete", migrated, failed }));
  if (failed) process.exitCode = 1;
};

try {
  await run();
} catch (error) {
  console.error(
    JSON.stringify({
      status: "migration_failed",
      message: error.message,
    }),
  );
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
