import assert from 'node:assert/strict';
import Vendor from '../models/vendor.js';
import ServiceArea from '../models/serviceArea.js';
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
    return [];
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
  assert.equal(capturedPipeline.some(stage => stage.$facet), false);

  console.log('nearby vendor location and filter query checks ok');
} finally {
  Vendor.aggregate = originalAggregate;
}

const originalNearbyAggregate = Vendor.aggregate;
const originalServiceAreaFind = ServiceArea.find;
try {
  const nearbyVendor = {
    _id: 'serviceable-vendor',
    isTop: true,
    address: {
      location: { type: 'Point', coordinates: [-122.2, 37.51] },
    },
  };
  const outsideVendor = {
    _id: 'outside-vendor',
    address: {
      location: { type: 'Point', coordinates: [-122.2, 37.56] },
    },
  };
  Vendor.aggregate = async pipeline => {
    capturedPipeline = pipeline;
    return [outsideVendor, nearbyVendor];
  };
  ServiceArea.find = () => ({ lean: async () => [] });

  const response = await invokeNearbyVendors({
    lat: '37.5',
    lng: '-122.2',
    radius: '10',
    page: '1',
    limit: '1',
  });

  assert.equal(capturedPipeline.some(stage => stage.$facet), false);
  assert.equal(capturedPipeline[0].$geoNear.query.rating, undefined);
  assert.deepEqual(capturedPipeline[2].$sort, {
    isTop: -1,
    distance: 1,
  });
  assert.deepEqual(
    response.body.data.vendors.map(vendor => vendor._id),
    ['serviceable-vendor'],
  );
  assert.equal(response.body.data.vendors[0].isTop, true);
  assert.deepEqual(response.body.data.pagination, {
    page: 1,
    limit: 1,
    total: 1,
    pages: 1,
  });
} finally {
  Vendor.aggregate = originalNearbyAggregate;
  ServiceArea.find = originalServiceAreaFind;
}

const originalVendorFind = Vendor.find;
const originalMenuAggregate = MenuItem.aggregate;
const originalCategoryFind = VendorCategory.find;
const originalSearchServiceAreaFind = ServiceArea.find;
let vendorCandidateLimit;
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
  const nearLocation = {
    type: 'Point',
    coordinates: [77.4126, 23.2599],
  };
  const outsideServiceLocation = {
    type: 'Point',
    coordinates: [77.48, 23.2599],
  };
  Vendor.find = () => {
    vendorCandidateLimit = undefined;
    const query = makeQuery([
      {
        _id: 'distant-vendor',
        address: { location: outsideServiceLocation },
      },
      {
        _id: 'near-vendor',
        address: { location: nearLocation },
      },
    ]);
    query.limit = value => {
      vendorCandidateLimit = value;
      return query;
    };
    return query;
  };
  MenuItem.aggregate = async () => [
    {
      _id: 'distant-item',
      vendor: {
        _id: 'distant-vendor',
        address: { location: outsideServiceLocation },
      },
    },
    {
      _id: 'near-item',
      vendor: { _id: 'near-vendor', address: { location: nearLocation } },
    },
  ];
  VendorCategory.find = () => makeQuery([]);
  ServiceArea.find = () => ({ lean: async () => [] });

  const searchResponse = await new Promise((resolve, reject) => {
    search(
      {
        query: {
          q: 'meal',
          lat: '23.2599',
          lng: '77.4126',
          radius: '10',
          limit: '1',
        },
      },
      { json: resolve },
      reject,
    );
  });

  assert.equal(vendorCandidateLimit, undefined);
  assert.deepEqual(
    searchResponse.data.vendors.map(vendor => vendor._id),
    ['near-vendor'],
  );
  assert.deepEqual(
    searchResponse.data.items.map(item => item._id),
    ['near-item'],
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
  assert.equal(vendorCandidateLimit, 20);
  assert.equal(capturedSearchPipeline[0].$match.isVeg, true);
  assert.equal(capturedSearchPipeline[4].$project.isVeg, 1);
  assert.equal(capturedSearchPipeline.at(-1).$limit, 40);
  console.log('customer search radius filtering checks ok');
} finally {
  Vendor.find = originalVendorFind;
  MenuItem.aggregate = originalMenuAggregate;
  VendorCategory.find = originalCategoryFind;
  ServiceArea.find = originalSearchServiceAreaFind;
}
