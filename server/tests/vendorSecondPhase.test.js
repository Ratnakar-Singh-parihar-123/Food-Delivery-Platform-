import assert from "node:assert/strict";
import { assertVendorPathOwnership } from "../utils/vendorRouteAuthorization.js";
import { adminHasPermission } from "../middleware/adminAuth.js";

assert.equal(assertVendorPathOwnership("vendor-a", "vendor-a"), "vendor-a");
assert.throws(
  () => assertVendorPathOwnership("vendor-a", "vendor-b"),
  (error) => error.statusCode === 403,
);

assert.equal(
  adminHasPermission({ role: "super_admin" }, "riders:manage"),
  true,
);
assert.equal(
  adminHasPermission({ role: "operations_admin" }, "riders:manage"),
  true,
);
assert.equal(
  adminHasPermission({ role: "support_admin" }, "riders:manage"),
  false,
);

console.log("Vendor isolation and admin document authorization checks passed.");
