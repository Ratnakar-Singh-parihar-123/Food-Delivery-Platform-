import assert from "node:assert/strict";
import Vendor from "../models/vendor.js";
import Customer from "../models/customer.js";
import ServiceArea from "../models/serviceArea.js";
import {
  isVendorServiceable,
  normalizeGeoPoint,
  validateCoordinates,
} from "../utils/geoUtils.js";

console.log("Starting Location and Serviceability Test Suite...");

{
  assert.deepEqual(validateCoordinates(23.2599, 77.4126), {
    latitude: 23.2599,
    longitude: 77.4126,
  });
  assert.equal(validateCoordinates(95, 77), null);
  assert.equal(validateCoordinates(0, 0), null);
  assert.equal(normalizeGeoPoint({ coordinates: [77.4126, 23.2599] })?.coordinates[0], 77.4126);
  assert.equal(normalizeGeoPoint({ coordinates: [77.4126, 23.2599] })?.coordinates[1], 23.2599);
  console.log("✔ GeoJSON coordinates and validation passed");
}

{
  const vendorAddress = Vendor.schema.path("address").schema.path("formattedAddress");
  const vendorLocality = Vendor.schema.path("address").schema.path("locality");
  const vendorPostalCode = Vendor.schema.path("address").schema.path("postalCode");
  const customerAddress = Customer.schema.path("addresses").schema?.path("formattedAddress");

  assert(vendorAddress, "Vendor formattedAddress field is required");
  assert(vendorLocality, "Vendor locality field is required");
  assert(vendorPostalCode, "Vendor postalCode field is required");
  assert(customerAddress, "Customer formattedAddress field is required");
  console.log("✔ Address schema contracts passed");
}

{
  const originalFind = ServiceArea.find;
  ServiceArea.find = () => ({
    lean: async () => [
      {
        vendorId: "vendor-1",
        location: { type: "Point", coordinates: [77.4126, 23.2599] },
        radius: 5000,
        pinCodes: ["462001"],
        localities: [],
      },
    ],
  });

  try {
    const inside = await isVendorServiceable({
      vendorId: "vendor-1",
      vendorLocation: { type: "Point", coordinates: [77.4126, 23.2599] },
      deliveryLocation: { type: "Point", coordinates: [77.413, 23.260] },
      pinCode: "462001",
    });
    assert.equal(inside.serviceable, true);

    const outside = await isVendorServiceable({
      vendorId: "vendor-2",
      vendorLocation: { type: "Point", coordinates: [77.4126, 23.2599] },
      deliveryLocation: { type: "Point", coordinates: [80.9462, 26.8467] },
      pinCode: "226001",
    });
    assert.equal(outcomeAvailable(outside), false);
  } finally {
    ServiceArea.find = originalFind;
  }

  console.log("✔ Vendor-specific serviceability checks passed");
}

function outcomeAvailable(result) {
  return result.serviceable;
}
