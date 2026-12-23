import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Vendor from "../models/vendor.js";
import { updateVendorGallery } from "../controllers/vendorController.js";

const baseVendor = {
  ownerFirstName: "Gallery",
  email: "gallery@example.test",
  phone: "1234567890",
  password: "password123",
  businessName: "Gallery Restaurant",
  businessType: "restaurant",
};
const vendor = new Vendor(baseVendor);
assert.deepEqual(vendor.gallery, []);
assert.equal(vendor.coverImage, "");

const validVendor = new Vendor({
  ...baseVendor,
  gallery: [
    {
      url: "/uploads/vendors/gallery/gallery-image.jpg",
      category: "food",
      altText: "Dining room",
      mimeType: "image/jpeg",
      sizeBytes: 1024,
      sortOrder: 0,
      isCover: true,
    },
  ],
});
await validVendor.validate();

const invalidCategory = new Vendor({
  ...baseVendor,
  gallery: [{ url: "/uploads/vendors/gallery/gallery-image.jpg", category: "unknown" }],
});
const invalidCategoryError = await invalidCategory.validate().catch((error) => error);
assert.ok(invalidCategoryError.errors["gallery.0.category"]);

const oversizedImage = new Vendor({
  ...baseVendor,
  gallery: [
    {
      url: "/uploads/vendors/gallery/gallery-image.jpg",
      category: "additional",
      mimeType: "image/jpeg",
      sizeBytes: 8 * 1024 * 1024 + 1,
    },
  ],
});
const oversizedImageError = await oversizedImage.validate().catch((error) => error);
assert.ok(oversizedImageError.errors["gallery.0.sizeBytes"]);

const originalFindById = Vendor.findById;
const uploadedDirectory = await fs.mkdtemp(
  path.join(os.tmpdir(), "foodmitra-gallery-test-"),
);
const makeImageFile = async (filename, header) => {
  const filePath = path.join(uploadedDirectory, filename);
  await fs.writeFile(filePath, header);
  return {
    path: filePath,
    filename,
    mimetype: "image/jpeg",
    size: header.length,
  };
};

try {
  const galleryVendor = new Vendor(baseVendor);
  galleryVendor.save = async function saveGallery() {
    return this;
  };
  Vendor.findById = async () => galleryVendor;
  const files = await Promise.all([
    makeImageFile("cover.jpg", Buffer.from([0xff, 0xd8, 0xff, 0x00])),
    makeImageFile("food.jpg", Buffer.from([0xff, 0xd8, 0xff, 0x01])),
  ]);
  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await new Promise((resolve, reject) => {
    updateVendorGallery(
      {
        vendor: { _id: galleryVendor._id },
        files,
        body: {
          gallery: JSON.stringify([
            {
              uploadIndex: 0,
              category: "cover",
              altText: "Restaurant exterior",
              isCover: true,
            },
            {
              uploadIndex: 1,
              category: "food",
              altText: "Freshly prepared meal",
              isCover: false,
            },
          ]),
        },
      },
      {
        ...response,
        status: response.status,
        json(body) {
          response.body = body;
          response.statusCode = this.statusCode;
          resolve();
        },
      },
      reject,
    );
  });

  assert.equal(response.statusCode, 200);
  assert.equal(galleryVendor.gallery.length, 2);
  assert.equal(
    galleryVendor.coverImage,
    "",
  );
  assert.equal(galleryVendor.gallery[0].moderationStatus, "pending");
  assert.match(galleryVendor.gallery[0].contentHash, /^[a-f0-9]{64}$/);
  assert.equal(response.body.data.vendor.gallery[1].category, "food");

  const duplicateFile = await makeImageFile(
    "duplicate.jpg",
    Buffer.from([0xff, 0xd8, 0xff, 0x00]),
  );
  await new Promise((resolve, reject) => {
    updateVendorGallery(
      {
        vendor: { _id: galleryVendor._id },
        files: [duplicateFile],
        body: {
          gallery: JSON.stringify([
            {
              uploadIndex: 0,
              category: "cover",
              altText: "Duplicate restaurant exterior",
              isCover: true,
            },
          ]),
        },
      },
      {
        status(code) {
          reject(new Error(`Unexpected status ${code}`));
        },
        json(body) {
          reject(new Error(`Unexpected success: ${JSON.stringify(body)}`));
        },
      },
      (error) => {
        assert.equal(error.statusCode, 409, error.stack);
        resolve();
      },
    );
  });
} finally {
  Vendor.findById = originalFindById;
  await fs.rm(uploadedDirectory, { recursive: true, force: true });
}

console.log("vendor gallery schema and legacy image compatibility checks ok");
