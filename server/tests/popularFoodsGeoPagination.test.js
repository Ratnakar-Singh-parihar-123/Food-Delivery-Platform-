import assert from "node:assert/strict";

import PopularFood from "../models/PopularFood.js";
import Vendor from "../models/vendor.js";
import ServiceArea from "../models/serviceArea.js";
import { getNearbyPopularFoods } from "../controllers/popularFoodController.js";

const originalAggregate = Vendor.aggregate;
const originalFind = Vendor.find;
const originalPopularFoodFind = PopularFood.find;
const originalServiceAreaFind = ServiceArea.find;
let capturedPipeline;
let capturedFilter;
let capturedLimit;

const invoke = query =>
  new Promise((resolve, reject) => {
    getNearbyPopularFoods(
      { query },
      { json: resolve },
      reject,
    );
  });

try {
  const serviceableLocation = {
    type: "Point",
    coordinates: [-122.2, 37.5],
  };
  const outsideServiceLocation = {
    type: "Point",
    coordinates: [-122.3, 37.5],
  };
  Vendor.aggregate = async pipeline => {
    capturedPipeline = pipeline;
    return [
      {
        _id: "vendor-1",
        distanceMeters: 2500,
        address: { location: serviceableLocation },
      },
      {
        _id: "vendor-2",
        distanceMeters: 9000,
        address: { location: outsideServiceLocation },
      },
    ];
  };
  Vendor.find = () => {
    throw new Error("Nearby search must use the geospatial index");
  };
  ServiceArea.find = () => ({
    lean: async () => [
      {
        name: "Popular foods test zone",
        isActive: true,
        vendorId: "vendor-1",
        location: { type: "Point", coordinates: [-122.2, 37.5] },
        radius: 10000,
        pinCodes: [],
        localities: [],
      },
    ],
  });
  PopularFood.find = filter => {
    capturedFilter = filter;
    const query = {
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      limit(value) {
        capturedLimit = value;
        return Promise.resolve([
          {
            vendor: { _id: "vendor-1" },
            priority: 2,
            toObject() {
              return { vendor: this.vendor, priority: this.priority };
            },
          },
        ]);
      },
    };
    return query;
  };

  const response = await invoke({
    lat: "37.5",
    lng: "-122.2",
    radius: "10",
    limit: "12",
  });
  const geoNear = capturedPipeline[0].$geoNear;
  assert.deepEqual(geoNear.near.coordinates, [-122.2, 37.5]);
  assert.equal(geoNear.maxDistance, 10000);
  assert.deepEqual(geoNear.query, {
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
  });
  assert.deepEqual(capturedPipeline[1].$project["address.location"], 1);
  assert.deepEqual(capturedFilter.vendor.$in, ["vendor-1"]);
  assert.equal(capturedLimit, 12);
  assert.equal(response.data.popularFoods[0].distance, 2.5);

  await invoke({ lat: "37.5", lng: "-122.2", radius: "100", limit: "500" });
  assert.equal(capturedPipeline[0].$geoNear.maxDistance, 50000);
  assert.equal(capturedLimit, 50);
  console.log("popular food geospatial pagination checks ok");
} finally {
  Vendor.aggregate = originalAggregate;
  Vendor.find = originalFind;
  PopularFood.find = originalPopularFoodFind;
  ServiceArea.find = originalServiceAreaFind;
}
