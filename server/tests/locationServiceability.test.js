import assert from "node:assert/strict";
import Vendor from "../models/vendor.js";
import Customer from "../models/customer.js";
import ServiceArea from "../models/serviceArea.js";
import {
  calculateDistance,
  findServiceAreaForLocation,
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

{
  const originalFind = ServiceArea.find;
  const center = { type: "Point", coordinates: [77.4126, 23.2599] };
  const deliveryLocation = {
    type: "Point",
    coordinates: [77.4576, 23.2599],
  };
  const boundaryDistanceMeters =
    calculateDistance(
      center.coordinates[1],
      center.coordinates[0],
      deliveryLocation.coordinates[1],
      deliveryLocation.coordinates[0],
    ) * 1000;
  const zone = {
    _id: "service-area-boundary",
    name: "Configured service zone",
    location: center,
    radius: boundaryDistanceMeters,
    isActive: true,
  };
  ServiceArea.find = () => ({ lean: async () => [zone] });

  try {
    assert.equal(
      (await findServiceAreaForLocation(deliveryLocation))._id,
      zone._id,
    );
    zone.radius = boundaryDistanceMeters - 0.1;
    assert.equal(await findServiceAreaForLocation(deliveryLocation), null);
    zone.radius = boundaryDistanceMeters + 0.1;
    assert.equal(
      (await findServiceAreaForLocation(deliveryLocation))._id,
      zone._id,
    );
    ServiceArea.find = () => ({ lean: async () => [] });
    assert.equal(await findServiceAreaForLocation(deliveryLocation), null);
  } finally {
    ServiceArea.find = originalFind;
  }

  console.log("✔ Configured service-area radius boundaries passed");
}

{
  const originalFind = ServiceArea.find;
  const vendorLocation = {
    type: "Point",
    coordinates: [77.4126, 23.2599],
  };
  const outsideRadiusWithMatchingPin = {
    vendorId: "vendor-1",
    location: vendorLocation,
    radius: 5000,
    isActive: true,
    pinCodes: ["462001"],
    localities: [],
  };
  ServiceArea.find = () => ({
    lean: async () => [outsideRadiusWithMatchingPin],
  });
  try {
    const outside = await isVendorServiceable({
      vendorId: "vendor-1",
      vendorLocation,
      deliveryLocation: {
        type: "Point",
        coordinates: [77.5, 23.2599],
      },
      pinCode: "462001",
    });
    assert.equal(outside.serviceable, false);

    const offsetServiceAreaCenter = await isVendorServiceable({
      vendorId: "vendor-1",
      vendorLocation: {
        type: "Point",
        coordinates: [77.413, 23.2599],
      },
      deliveryLocation: {
        type: "Point",
        coordinates: [77.4127, 23.2599],
      },
      pinCode: "462001",
    });
    assert.equal(
      offsetServiceAreaCenter.serviceable,
      true,
      "Configured vendor coverage may be centered near, not exactly at, pickup coordinates",
    );
  } finally {
    ServiceArea.find = originalFind;
  }
  console.log("✔ Service radius gates PIN matches; nearby zone centers remain valid");
}

function outcomeAvailable(result) {
  return result.serviceable;
}
