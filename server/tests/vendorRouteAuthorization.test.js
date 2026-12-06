import assert from "node:assert/strict";
import { assertVendorPathOwnership } from "../utils/vendorRouteAuthorization.js";

assert.equal(assertVendorPathOwnership("vendor-1", "vendor-1"), "vendor-1");
assert.throws(
  () => assertVendorPathOwnership("vendor-1", "vendor-2"),
  error => error.statusCode === 403,
);
assert.throws(
  () => assertVendorPathOwnership(undefined, "vendor-1"),
  error => error.statusCode === 403,
);

console.log("vendor path ownership checks passed");
