import assert from "node:assert/strict";
import Vendor from "../models/vendor.js";
import {
  getCustomerCoverImage,
  getCustomerVisibleGallery,
} from "../services/vendorGalleryService.js";

const vendor = new Vendor({
  businessName: "Gallery moderation test",
  email: "gallery-moderation-test@example.invalid",
  password: "NotUsed123!",
  gallery: [
    { url: "/uploads/vendors/gallery/legacy.jpg", isCover: true },
    {
      url: "/uploads/vendors/gallery/pending.jpg",
      isCover: true,
      moderationStatus: "pending",
    },
    {
      url: "/uploads/vendors/gallery/rejected.jpg",
      moderationStatus: "rejected",
    },
  ],
});

assert.equal(vendor.gallery[0].moderationStatus, "approved");
const visibleGallery = getCustomerVisibleGallery(vendor.gallery);
assert.deepEqual(
  visibleGallery.map((image) => image.url),
  ["/uploads/vendors/gallery/legacy.jpg"],
);
assert.equal(
  getCustomerCoverImage(vendor.gallery, "/uploads/legacy-cover.jpg"),
  "/uploads/vendors/gallery/legacy.jpg",
);
assert.equal(
  getCustomerCoverImage(
    [{ url: "/uploads/vendors/gallery/pending.jpg", moderationStatus: "pending" }],
    "/uploads/vendors/gallery/pending.jpg",
  ),
  "",
);
assert.equal(
  getCustomerCoverImage([], "/uploads/legacy-cover.jpg"),
  "/uploads/legacy-cover.jpg",
);

console.log("vendor gallery moderation and legacy visibility ok");
