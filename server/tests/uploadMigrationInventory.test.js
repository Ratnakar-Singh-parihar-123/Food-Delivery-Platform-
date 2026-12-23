import assert from "node:assert/strict";
import RiderDocument from "../models/RiderDocument.js";
import {
  getCandidates,
  getMetadataPaths,
} from "../scripts/migrateUploadsToImageKitSupabase.js";

const riderDocumentSpec = {
  model: RiderDocument,
  fields: [
    ["fileKey", true, "private/riders/documents"],
    ["fileUrl", true, "private/riders/documents"],
  ],
};

assert.deepEqual(
  getCandidates(riderDocumentSpec, {
    fileKey: "",
    fileUrl: "/uploads/riders/document-legacy.jpg",
  }),
  [
    {
      fieldPath: "fileUrl",
      value: "/uploads/riders/document-legacy.jpg",
      isPrivate: true,
      prefix: "private/riders/documents",
    },
  ],
);

assert.deepEqual(
  getCandidates(riderDocumentSpec, {
    fileKey: "supabase://foodmitra-private/private/riders/documents/current.pdf",
    fileUrl: "/api/2026/rider/documents/current/file",
  }),
  [
    {
      fieldPath: "fileKey",
      value: "supabase://foodmitra-private/private/riders/documents/current.pdf",
      isPrivate: true,
      prefix: "private/riders/documents",
    },
  ],
);

assert.deepEqual(getMetadataPaths(RiderDocument, "fileUrl"), {
  provider: "storageProvider",
  bucket: "storageBucket",
  key: "storageKey",
});

console.log("Legacy Rider document URL migration inventory checks passed.");
