import assert from 'node:assert/strict';
import Vendor from '../models/vendor.js';
import ServiceArea from '../models/serviceArea.js';
import MenuItem from '../models/MenuItem.js';
import VendorCategory from '../models/VendorCategory.js';
import { getNearbyVendors } from '../controllers/vendorController.js';
import {
  getAllVendors,
  toggleVendorTop,
} from '../controllers/adminVendorController.js';
import { search } from '../controllers/searchController.js';
import { isVendorServiceable } from '../utils/geoUtils.js';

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
    onlyTop: 'true',
    maxTime: '30',
    minRating: '4',
    isVeg: 'false',
    onlineOnly: 'true',
  });
  const geoNear = capturedPipeline[0].$geoNear;

  assert.equal(response.statusCode, 200);
  assert.deepEqual(geoNear.near.coordinates, [-122.2, 37.5]);
  assert.equal(geoNear.maxDistance, 10000);
  assert.equal(geoNear.query.isTop, true);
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
  ServiceArea.find = () => ({
    lean: async () => [
      {
        name: "Nearby test zone",
        isActive: true,
        vendorId: 'serviceable-vendor',
        location: { type: "Point", coordinates: [-122.2, 37.5] },
        radius: 2000,
        pinCodes: [],
        localities: [],
      },
    ],
  });

  const response = await invokeNearbyVendors({
    lat: '37.5',
    lng: '-122.2',
    radius: '10',
    onlyTop: 'true',
    page: '1',
    limit: '1',
  });

  assert.equal(capturedPipeline.some(stage => stage.$facet), false);
  assert.equal(capturedPipeline[0].$geoNear.query.isTop, true);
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
  ServiceArea.find = () => ({
    lean: async () => [
      {
        name: "Near meal zone",
        isActive: true,
        vendorId: null,
        location: { type: "Point", coordinates: [77.4126, 23.2599] },
        radius: 5000,
        pinCodes: [],
        localities: [],
      },
    ],
  });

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

const invokeAdminController = (controller, req) =>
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
    controller(req, response, reject);
  });

const originalAdminFind = Vendor.find;
const originalCountDocuments = Vendor.countDocuments;
try {
  let capturedAdminQuery;
  const query = {
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve([]).then(resolve, reject);
    },
  };
  Vendor.find = filter => {
    capturedAdminQuery = filter;
    return query;
  };
  Vendor.countDocuments = async filter => {
    assert.deepEqual(filter, capturedAdminQuery);
    return 0;
  };

  const response = await invokeAdminController(getAllVendors, {
    query: {
      page: '1',
      limit: '8',
      approvalStatus: 'approved',
      eligibleForTop: 'true',
      search: 'Demo[',
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(capturedAdminQuery.approvalStatus, 'approved');
  assert.equal(capturedAdminQuery.isActive, true);
  assert.deepEqual(capturedAdminQuery.isBlocked, { $ne: true });
  assert.deepEqual(capturedAdminQuery.isTop, { $ne: true });
  assert.equal(capturedAdminQuery['address.location.type'], 'Point');
  assert.equal(
    capturedAdminQuery['address.location.coordinates.0'].$exists,
    true,
  );
  assert.deepEqual(capturedAdminQuery.$nor, [
    { 'address.location.coordinates': [0, 0] },
  ]);
  assert.equal(capturedAdminQuery.$or[0].businessName.test('Demo['), true);
  assert.equal(capturedAdminQuery.$or[0].businessName.test('DemoX'), false);

  await invokeAdminController(getAllVendors, {
    query: { approvalStatus: 'pending' },
  });
  assert.equal(capturedAdminQuery.approvalStatus, 'pending');
  console.log('admin featured-vendor eligibility query checks ok');
} finally {
  Vendor.find = originalAdminFind;
  Vendor.countDocuments = originalCountDocuments;
}

const originalFindById = Vendor.findById;
try {
  const invalidVendor = {
    approvalStatus: 'pending',
    isActive: true,
    isBlocked: false,
    address: {
      location: { type: 'Point', coordinates: [-122.2, 37.5] },
    },
    async save() {
      throw new Error('ineligible vendor must not be saved');
    },
  };
  Vendor.findById = async () => invalidVendor;
  await assert.rejects(
    invokeAdminController(
      toggleVendorTop,
      {
        params: { vendorId: 'pending-vendor' },
        body: { isTop: true },
      },
    ),
    error => error.statusCode === 400,
  );

  let saved = false;
  const eligibleVendor = {
    approvalStatus: 'approved',
    isActive: true,
    isBlocked: false,
    address: {
      location: { type: 'Point', coordinates: [-122.2, 37.5] },
    },
    async save() {
      saved = true;
    },
  };
  Vendor.findById = async () => eligibleVendor;
  const response = await invokeAdminController(
    toggleVendorTop,
    {
      params: { vendorId: 'eligible-vendor' },
      body: { isTop: true },
    },
  );
  assert.equal(saved, true);
  assert.equal(eligibleVendor.isTop, true);
  assert.equal(response.body.data.isTop, true);
  console.log('admin featured-vendor status validation checks ok');
} finally {
  Vendor.findById = originalFindById;
}
