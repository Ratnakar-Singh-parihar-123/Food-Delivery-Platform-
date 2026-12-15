import assert from "node:assert/strict";
import mongoose from "mongoose";
import VendorSettlement from "../models/VendorSettlement.js";
import VendorServiceAreaRequest from "../models/VendorServiceAreaRequest.js";
import ServiceArea from "../models/serviceArea.js";
import SupportTicket from "../models/supportTicket.js";
import { normalizeGeoPoint } from "../utils/geoUtils.js";
import { resolveEffectiveCodStatus } from "../services/vendorOperationsService.js";

const normalized = normalizeGeoPoint({
  type: "Point",
  coordinates: [77.209, 28.6139],
});
assert.deepEqual(normalized.coordinates, [77.209, 28.6139]);
assert.equal(normalizeGeoPoint({ coordinates: [0, 0] }), null);

assert.equal(resolveEffectiveCodStatus({ platformEnabled: false, vendorOverride: "enabled" }).enabled, false);
assert.equal(resolveEffectiveCodStatus({ platformEnabled: true, vendorOverride: "inherit" }).enabled, true);
assert.equal(resolveEffectiveCodStatus({ platformEnabled: true, vendorOverride: "disabled" }).enabled, false);

const zone = new ServiceArea({
  name: "Test zone",
  location: { type: "Point", coordinates: [77.209, 28.6139] },
  radius: 50001,
});
await assert.rejects(zone.validate(), /radius/);

const validZone = new ServiceArea({
  name: "Valid zone",
  location: { type: "Point", coordinates: [77.209, 28.6139] },
  radius: 50000,
});
await validZone.validate();

const ticket = new SupportTicket({
  ticketId: "FM-GAP1",
  vendorId: new mongoose.Types.ObjectId(),
  issue: "Settlement question",
  type: "Payment",
});
await ticket.validate();

const settlementIndexes = VendorSettlement.schema.indexes();
assert(settlementIndexes.some(([fields]) => fields.orderId === 1));

console.log("phase 13.1 gap closure model and precedence checks passed");
