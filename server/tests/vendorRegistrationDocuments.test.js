import assert from "node:assert/strict";
import path from "node:path";
import {
  buildVendorRegistrationDocuments,
  resolveVendorRegistrationDocumentPath,
} from "../utils/vendorRegistrationDocuments.js";

const documents = buildVendorRegistrationDocuments({
  fssaiCertificate: [{ filename: "fssai-123.pdf" }],
  ownerIdProof: [{ filename: "owner-123.jpg" }],
  panCard: [{ filename: "pan-123.png" }],
  businessFrontPhoto: [{ filename: "front-123.webp" }],
});

assert.deepEqual(documents, {
  fssaiCertificate: "fssai-123.pdf",
  ownerIdProof: "owner-123.jpg",
  panCard: "pan-123.png",
  businessFrontPhoto: "/uploads/vendors/profiles/front-123.webp",
});
assert.deepEqual(buildVendorRegistrationDocuments(), {
  fssaiCertificate: "",
  ownerIdProof: "",
  panCard: "",
  businessFrontPhoto: "",
});

assert.equal(
  resolveVendorRegistrationDocumentPath("owner-123.jpg"),
  path.resolve("private/vendors/registration-documents/owner-123.jpg"),
);
assert.equal(
  resolveVendorRegistrationDocumentPath(
    "/uploads/vendors/documents/owner-123.jpg",
  ),
  path.resolve("uploads/vendors/documents/owner-123.jpg"),
);
assert.equal(
  resolveVendorRegistrationDocumentPath("../owner-123.jpg"),
  null,
);

console.log("vendor registration documents are privately stored and safely resolved");
