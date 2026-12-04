import assert from 'node:assert/strict';
import Vendor from '../models/vendor.js';
import MenuItem from '../models/MenuItem.js';
import VendorCategory from '../models/VendorCategory.js';
import { getNearbyVendors } from '../controllers/vendorController.js';
import { search } from '../controllers/searchController.js';

const originalAggregate = Vendor.aggregate;
let capturedPipeline;

const invokeNearbyVendors = query =>
  new Promise((resolve, reject) => {
    const response = {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        resolve(this);
        return this;
      },
    };

    getNearbyVendors({ query }, response, reject);
  });

try {
  Vendor.aggregate = async pipeline => {
    capturedPipeline = pipeline;
    return [{ data: [], metadata: [{ total: 0 }] }];
  };

  const response = await invokeNearbyVendors({
    lat: '37.5',
    lng: '-122.2',
    radius: '10',
    maxTime: '30',
    minRating: '4',
    isVeg: 'false',
    onlineOnly: 'true',
  });
  const geoNear = capturedPipeline[0].$geoNear;

  assert.equal(response.statusCode, 200);
  assert.deepEqual(geoNear.near.coordinates, [-122.2, 37.5]);
  assert.equal(geoNear.maxDistance, 10000);
  assert.deepEqual(geoNear.query.averagePreparationTime, { $lte: 30 });
  assert.deepEqual(geoNear.query.rating, { $gte: 4 });
  assert.equal(geoNear.query.isVeg, false);
  assert.equal(geoNear.query.isOnline, true);

  console.log('nearby vendor location and filter query checks ok');
} finally {
  Vendor.aggregate = originalAggregate;
}

const originalVendorFind = Vendor.find;
const originalMenuAggregate = MenuItem.aggregate;
const originalCategoryFind = VendorCategory.find;
const makeQuery = rows => ({
  limit() {
    return this;
  },
  select() {
    return this;
  },
  lean: async () => rows,
});

try {
  Vendor.find = () =>
    makeQuery([
      {
        _id: 'near-vendor',
        address: { location: { coordinates: [0, 0] } },
      },
      {
        _id: 'distant-vendor',
        address: { location: { coordinates: [0.2, 0.2] } },
      },
    ]);
  MenuItem.aggregate = async () => [];
  VendorCategory.find = () => makeQuery([]);

  const searchResponse = await new Promise((resolve, reject) => {
    search(
      { query: { q: 'meal', lat: '0', lng: '0', radius: '10' } },
      { json: resolve },
      reject,
    );
  });

  assert.deepEqual(
    searchResponse.data.vendors.map(vendor => vendor._id),
    ['near-vendor'],
  );

  let capturedSearchPipeline;
  MenuItem.aggregate = async pipeline => {
    capturedSearchPipeline = pipeline;
    return [];
  };
  await new Promise((resolve, reject) => {
    search(
      { query: { q: 'paneer', foodType: 'veg' } },
      { json: resolve },
      reject,
    );
  });
  assert.equal(capturedSearchPipeline[0].$match.isVeg, true);
  assert.equal(capturedSearchPipeline[4].$project.isVeg, 1);
  console.log('customer search radius filtering checks ok');
} finally {
  Vendor.find = originalVendorFind;
  MenuItem.aggregate = originalMenuAggregate;
  VendorCategory.find = originalCategoryFind;
}
