import assert from "node:assert/strict";
import mongoose from "mongoose";
import VendorServiceAreaRequest from "../models/VendorServiceAreaRequest.js";

const request = new VendorServiceAreaRequest({
  vendorId: new mongoose.Types.ObjectId(),
  name: "Central delivery zone",
  latitude: 28.6139,
  longitude: 77.209,
  radiusMetres: 5000,
  pinCodes: ["110001"],
  localities: ["Central"],
});
await request.validate();
assert.equal(request.status, "pending");
assert.equal(request.radiusMetres, 5000);
assert.equal(request.longitude, 77.209);
assert.equal(request.latitude, 28.6139);

const invalidRadius = new VendorServiceAreaRequest({
  vendorId: new mongoose.Types.ObjectId(),
  name: "Too wide",
  latitude: 28.6139,
  longitude: 77.209,
  radiusMetres: 50001,
  pinCodes: ["110001"],
});
await assert.rejects(
  invalidRadius.validate(),
  /radiusMetres/,
);

console.log("vendor service-area request validation passed");
