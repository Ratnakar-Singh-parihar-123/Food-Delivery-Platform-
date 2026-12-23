import assert from "node:assert/strict";
import app from "../app.js";
import { adminHasPermission } from "../middleware/adminAuth.js";
import {
  PRIVATE_UPLOAD_CACHE_CONTROL,
  PRIVATE_UPLOAD_SIGNED_URL_EXPIRY_SECONDS,
} from "../services/uploadStorage.js";
import { getRiderDocumentFile } from "../controllers/riderController.js";

assert.equal(
  adminHasPermission({ role: "super_admin" }, "riders:manage"),
  true,
);
assert.equal(
  adminHasPermission({ role: "operations_admin" }, "riders:manage"),
  true,
);
assert.equal(
  adminHasPermission({ role: "operations_admin" }, "vendors:documents:read"),
  true,
);
assert.equal(
  adminHasPermission({ role: "support_admin" }, "riders:manage"),
  false,
);
assert.equal(
  adminHasPermission({ role: "support_admin" }, "vendors:documents:read"),
  false,
);
assert.equal(
  adminHasPermission({ role: "restricted_admin" }, "riders:read"),
  false,
);

assert.equal(PRIVATE_UPLOAD_CACHE_CONTROL, "private, no-store");
assert.equal(PRIVATE_UPLOAD_SIGNED_URL_EXPIRY_SECONDS, 300);
assert.equal(typeof getRiderDocumentFile, "function");

const server = app.listen(0, "127.0.0.1");
try {
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  for (const url of [
    "/uploads/documents/test.pdf",
    "/uploads/riders/document-123.jpg",
    "/uploads/riders/documents/test.pdf",
    "/uploads/private/rider-documents/test.pdf",
    "/uploads/private/riders/test.pdf",
    "/uploads/vendors/documents/test.pdf",
  ]) {
    const response = await fetch(`${baseUrl}${url}`);
    assert.equal(response.status, 404, `${url} must not be publicly served`);
  }

  const riderFile = await fetch(
    `${baseUrl}/api/2026/rider/documents/507f1f77bcf86cd799439011/file`,
  );
  assert.equal(riderFile.status, 401);

  const adminRiderFile = await fetch(
    `${baseUrl}/api/2026/admin/riders/507f1f77bcf86cd799439011/documents/507f1f77bcf86cd799439012/file`,
  );
  assert.equal(adminRiderFile.status, 401);

  const vendorDocument = await fetch(
    `${baseUrl}/api/2026/admin/vendors/507f1f77bcf86cd799439011/registration-documents/ownerIdProof`,
  );
  assert.equal(vendorDocument.status, 401);

  console.log("Fourth-phase document security HTTP regression tests passed.");
} finally {
  await new Promise((resolve) => server.close(resolve));
}
