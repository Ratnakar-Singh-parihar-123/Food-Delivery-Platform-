import assert from "node:assert/strict";
import mongoose from "mongoose";

const uri = process.env.MONGODB_REPLICA_URI;
if (!uri) {
  throw new Error(
    "Set MONGODB_REPLICA_URI to an isolated local MongoDB test database",
  );
}
const databaseName = new URL(uri).pathname.slice(1).split("/")[0];
if (!databaseName.startsWith("foodmitra_test")) {
  throw new Error("Vendor detail tests require an isolated foodmitra_test database");
}

const { default: app } = await import("../app.js");
const { default: Vendor } = await import("../models/vendor.js");

await mongoose.connect(uri);
const server = app.listen(0, "127.0.0.1");

try {
  await new Promise(resolve => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/2026/vendors`;
  const vendorId = new mongoose.Types.ObjectId();
  await Vendor.collection.insertOne({
    _id: vendorId,
    businessName: "Isolated Vendor Detail",
    approvalStatus: "approved",
    isActive: true,
    isOnline: true,
    gallery: [],
  });

  const response = await fetch(
    `${baseUrl}/${vendorId}?includeMenuItems=false`,
  );
  const body = await response.json();
  assert.equal(response.status, 200, `Vendor details failed: ${body.message}`);
  assert.equal(body.success, true);
  assert.equal(String(body.data.vendor._id), String(vendorId));
  assert.equal(body.data.vendor.businessName, "Isolated Vendor Detail");
  assert.deepEqual(body.data.vendor.categories, []);

  const missingResponse = await fetch(
    `${baseUrl}/${new mongoose.Types.ObjectId()}?includeMenuItems=false`,
  );
  const missingBody = await missingResponse.json();
  assert.equal(missingResponse.status, 404);
  assert.equal(missingBody.success, false);

  console.log(
    "Vendor detail HTTP integration checks passed: public detail response, ID mapping, empty menu response, and missing vendor 404.",
  );
} finally {
  await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
}
