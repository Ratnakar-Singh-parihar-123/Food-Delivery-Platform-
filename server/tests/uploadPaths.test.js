import assert from "node:assert/strict";
import path from "node:path";

import {
  bannerUploadsDirectory,
  resolveUploadPath,
  uploadsDirectory,
} from "../utils/uploadPaths.js";

assert.equal(
  bannerUploadsDirectory,
  path.join(uploadsDirectory, "banners"),
);
assert.equal(
  resolveUploadPath("/uploads/banners/example.png"),
  path.join(bannerUploadsDirectory, "example.png"),
);
assert.equal(
  resolveUploadPath("uploads/banners/example.png"),
  path.join(bannerUploadsDirectory, "example.png"),
);
assert.equal(resolveUploadPath("/uploads/../../outside.png"), null);
assert.equal(resolveUploadPath(""), null);

console.log("Upload path tests passed");
