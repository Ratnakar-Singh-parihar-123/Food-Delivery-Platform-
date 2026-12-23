import assert from "node:assert/strict";
import Order from "../models/order.js";
import ParentOrder from "../models/ParentOrder.js";
import Tiffin from "../models/Tiffin.js";
import TiffinHouse from "../models/TiffinHouse.js";
import ServiceArea from "../models/serviceArea.js";
import Vendor from "../models/vendor.js";
import VendorSettlement from "../models/VendorSettlement.js";
import Notification from "../models/notification.js";
import NotificationRead from "../models/notificationRead.js";
import {
  DEFAULT_TIFFIN_DISCOVERY_MAX_RADIUS_KM,
  MAX_TIFFIN_DISCOVERY_RADIUS_KM,
  parseTiffinDiscoveryMaxRadiusKm,
} from "../config/discovery.js";
import {
  requireApprovedTiffinHouse,
  requireTiffinHouse,
} from "../routes/houseTiffinRoutes.js";
import {
  getPendingVendors as getAdminPendingVendors,
  approveVendor as approveAdminVendor,
  rejectVendor as rejectAdminVendor,
  reverseGeocodeTiffinHouseLocation,
  updateTiffinHouseLocation,
} from "../controllers/adminVendorController.js";
import { protectAdmin } from "../middleware/adminAuth.js";
import {
  createSubscriptionPlan,
  createProfile,
  createTiffin,
  getDashboard,
  updateLocation,
  updateAddress,
  getNearbyTiffinHouses,
  getPublicTiffinHouseById,
  getBankDetails,
  getOrderById,
  getTotalEarnings,
  requestPayout,
  updateOnlineStatus,
  updateMealTimings,
  updateWeeklyAvailability,
} from "../controllers/houseTiffinController.js";
import { getCustomerOrders } from "../controllers/orderController.js";
import { getMyNotifications } from "../controllers/notificationController.js";

const responseRecorder = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const invokeHandler = (handler, req, res) =>
  new Promise((resolve, reject) => {
    const json = res.json.bind(res);
    res.json = body => {
      json(body);
      resolve();
      return res;
    };
    handler(req, res, error => {
      if (error) reject(error);
      else resolve();
    });
  });

const testInvalidPlanAndPayoutAmounts = async () => {
  const invalidPlanResponse = responseRecorder();
  await createSubscriptionPlan(
    {
      user: { _id: "tiffin-house-id" },
      body: {
        name: "Weekly",
        price: 600,
        duration: 7,
        mealsPerDay: 0,
      },
    },
    invalidPlanResponse,
  );
  assert.equal(invalidPlanResponse.statusCode, 400);

  const invalidPayoutResponse = responseRecorder();
  await requestPayout(
    { body: { amountPaise: 100.5 }, user: { _id: "tiffin-house-id" } },
    invalidPayoutResponse,
  );
  assert.equal(invalidPayoutResponse.statusCode, 400);
};

const testScheduleInputValidation = async () => {
  const invalidTimings = responseRecorder();
  await updateMealTimings(
    {
      user: { _id: "tiffin-house-id" },
      body: {
        breakfast: { start: "8:00", end: "10:00" },
        lunch: { start: "", end: "" },
        dinner: { start: "", end: "" },
      },
    },
    invalidTimings,
  );
  assert.equal(invalidTimings.statusCode, 400);

  const missingDay = responseRecorder();
  await updateWeeklyAvailability(
    {
      user: { _id: "tiffin-house-id" },
      body: { monday: true, tuesday: true },
    },
    missingDay,
  );
  assert.equal(missingDay.statusCode, 400);
};

const testHouseRoutesRejectOtherRoles = () => {
  const response = responseRecorder();
  let nextCalled = false;
  requireTiffinHouse({ userType: "vendor" }, response, () => {
    nextCalled = true;
  });
  assert.equal(response.statusCode, 403);
  assert.equal(nextCalled, false);

  requireTiffinHouse({ userType: "houseTiffin" }, responseRecorder(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
};

const testTiffinHouseApprovalGuard = () => {
  for (const approvalStatus of ["pending", "rejected", undefined]) {
    const response = responseRecorder();
    let nextCalled = false;
    requireApprovedTiffinHouse(
      { user: { approvalStatus }, userType: "houseTiffin" },
      response,
      () => {
        nextCalled = true;
      },
    );
    assert.equal(response.statusCode, 403);
    assert.equal(nextCalled, false);
  }

  let nextCalled = false;
  requireApprovedTiffinHouse(
    { user: { approvalStatus: "approved" }, userType: "houseTiffin" },
    responseRecorder(),
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, true);
};

const testAdminApprovalRequiresAuthentication = async () => {
  const error = await new Promise(resolve => {
    protectAdmin(
      { headers: {}, cookies: {} },
      responseRecorder(),
      resolve,
    );
  });
  assert.equal(error.statusCode, 401);
};

const testTiffinHouseRegistrationProfileSave = async () => {
  const house = {
    _id: "house-account-id",
    phone: "verified-phone",
    approvalStatus: undefined,
    save: async function () {
      this.saved = true;
    },
  };
  const originalFindById = TiffinHouse.findById;
  const originalNotificationUpdateOne = Notification.updateOne;
  const originalNotificationFindOne = Notification.findOne;
  let lookupId;
  TiffinHouse.findById = async id => {
    lookupId = id;
    return house;
  };
  Notification.updateOne = async () => ({ upsertedCount: 1 });
  Notification.findOne = async () => ({
    _id: "registration-notification",
    title: "New registration",
    message: "Tiffin House is waiting for approval",
    type: "vendor",
    audience: { type: "role", roles: ["admin"] },
  });

  try {
    const response = responseRecorder();
    await createProfile(
      {
        user: { _id: house._id },
        body: {
          ownerFirstName: "  Mira ",
          ownerLastName: " Singh ",
          businessName: " Home Kitchen ",
          address: { addressLine: "  5 Main Road ", city: "Pune" },
          location: { lat: 18.5204, lng: 73.8567 },
          phone: "unverified-replacement",
        },
      },
      response,
    );
    assert.equal(lookupId, house._id);
    assert.equal(house.ownerFirstName, "Mira");
    assert.equal(house.ownerLastName, "Singh");
    assert.equal(house.businessName, "Home Kitchen");
    assert.equal(house.address.addressLine, "5 Main Road");
    assert.deepEqual(house.location, {
      type: "Point",
      coordinates: [73.8567, 18.5204],
    });
    assert.equal(house.latitude, 18.5204);
    assert.equal(house.longitude, 73.8567);
    assert.equal(house.phone, "verified-phone");
    assert.equal(house.approvalStatus, "pending");
    assert.equal(house.saved, true);
    assert.equal(response.statusCode, 201);

    const invalidResponse = responseRecorder();
    await createProfile(
      {
        user: { _id: house._id },
        body: { ownerFirstName: "Mira", businessName: "Kitchen", address: {} },
      },
      invalidResponse,
    );
    assert.equal(invalidResponse.statusCode, 400);
  } finally {
    TiffinHouse.findById = originalFindById;
    Notification.updateOne = originalNotificationUpdateOne;
    Notification.findOne = originalNotificationFindOne;
  }

  const modelDefaults = new TiffinHouse();
  assert.equal(modelDefaults.approvalStatus, "pending");
  assert.equal(TiffinHouse.collection.name, "tiffinhouses");
};

const testVendorLocationAndAddressPersistencePayloads = async () => {
  const originalFindById = TiffinHouse.findById;
  const originalFindByIdAndUpdate = TiffinHouse.findByIdAndUpdate;
  const existingAddress = {
    addressLine: "Old Road",
    city: "Pune",
    state: "Maharashtra",
  };
  let persisted = {
    address: { ...existingAddress },
    location: { type: "Point", coordinates: [73.8, 18.5] },
  };
  const updates = [];
  TiffinHouse.findById = async id => {
    assert.equal(id, "tiffin-vendor-id");
    return persisted;
  };
  TiffinHouse.findByIdAndUpdate = async (id, update, options) => {
    assert.equal(id, "tiffin-vendor-id");
    updates.push({ update, options });
    for (const [field, value] of Object.entries(update.$set)) {
      if (field.startsWith("address.")) {
        persisted.address[field.slice("address.".length)] = value;
      } else {
        persisted[field] = value;
      }
    }
    return persisted;
  };
  try {
    const locationResponse = responseRecorder();
    await updateLocation(
      {
        user: { _id: "tiffin-vendor-id" },
        body: { lat: 12.9716, lng: 77.5946 },
      },
      locationResponse,
    );
    assert.deepEqual(persisted.location, {
      type: "Point",
      coordinates: [77.5946, 12.9716],
    });
    assert.equal(persisted.latitude, 12.9716);
    assert.equal(persisted.longitude, 77.5946);
    assert.equal(persisted.locationStatus, "submitted");
    assert.equal(updates[0].options.runValidators, true);

    const addressResponse = responseRecorder();
    await updateAddress(
      {
        user: { _id: "tiffin-vendor-id" },
        body: {
          address: {
            addressLine: "  22 Updated Street ",
            fullAddress: "22 Updated Street, Bengaluru",
            locality: "Central",
            city: "Bengaluru",
          },
        },
      },
      addressResponse,
    );
    assert.equal(persisted.address.addressLine, "22 Updated Street");
    assert.equal(persisted.address.fullAddress, "22 Updated Street, Bengaluru");
    assert.equal(persisted.address.locality, "Central");
    assert.equal(persisted.address.city, "Bengaluru");
    assert.equal(persisted.address.state, "Maharashtra");
    assert.equal(updates[1].update.$set["address.city"], "Bengaluru");
    assert.equal(updates[1].update.$set.address, undefined);
    assert.equal(addressResponse.body.data.address.city, "Bengaluru");

    persisted.locationStatus = "verified";
    const unchangedLocationResponse = responseRecorder();
    await updateLocation(
      {
        user: { _id: "tiffin-vendor-id" },
        body: { lat: 12.9716, lng: 77.5946 },
      },
      unchangedLocationResponse,
    );
    assert.equal(updates[2].update.$set.locationStatus, undefined);
    assert.equal(persisted.locationStatus, "verified");

    const unchangedAddressResponse = responseRecorder();
    await updateAddress(
      {
        user: { _id: "tiffin-vendor-id" },
        body: {
          address: {
            addressLine: "22 Updated Street",
            fullAddress: "22 Updated Street, Bengaluru",
            locality: "Central",
            city: "Bengaluru",
          },
        },
      },
      unchangedAddressResponse,
    );
    assert.equal(updates[3].update.$set.locationStatus, undefined);
    assert.equal(persisted.locationStatus, "verified");
  } finally {
    TiffinHouse.findById = originalFindById;
    TiffinHouse.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
};

const testNearbyTiffinHouseEligibilityAndLocationQuery = async () => {
  const originalAggregate = TiffinHouse.aggregate;
  const originalServiceAreaFind = ServiceArea.find;
  let pipeline;
  TiffinHouse.aggregate = async value => {
    pipeline = value;
    return [
      {
        vendors: [
          {
            _id: "available-house",
            availableMeals: 2,
            startingPrice: 75,
          },
        ],
        pagination: [{ total: 2 }],
      },
    ];
  };
  ServiceArea.find = () => ({
    lean: async () => [
      {
        isActive: true,
        vendorId: null,
        location: { type: "Point", coordinates: [73.8, 18.5] },
        radius: 10000,
      },
    ],
  });
  try {
    const response = responseRecorder();
    await invokeHandler(
      getNearbyTiffinHouses,
      {
        query: {
          lat: "18.5",
          lng: "73.8",
          radius: "50",
          page: "1",
          limit: "1",
        },
      },
      response,
    );
    assert.deepEqual(pipeline[0].$geoNear.query.$and[0], {
      approvalStatus: "approved",
      isActive: true,
      isOnline: true,
    });
    assert.ok(
      pipeline[0].$geoNear.query.$and.some(
        condition =>
          condition.$or?.some(
            locationCondition => locationCondition.locationStatus === "verified",
          ),
      ),
    );
    assert.deepEqual(pipeline[1].$lookup.pipeline.at(-1).$group, {
      _id: null,
      count: { $sum: 1 },
      startingPrice: { $min: "$price" },
    });
    assert.equal(pipeline[1].$lookup.pipeline[0].$match.price.$gt, 0);
    assert.equal(pipeline.some(stage => stage.$match?.availableMeals?.$gt === 0), true);
    assert.equal(pipeline[0].$geoNear.maxDistance, 10000);
    assert.equal(pipeline[4].$project.ownerFirstName, undefined);
    assert.equal(pipeline[4].$project.ownerLastName, undefined);
    assert.equal(pipeline[4].$project.startingPrice, 1);
    assert.deepEqual(pipeline.at(-1).$facet.vendors.slice(1), [
      { $skip: 0 },
      { $limit: 1 },
    ]);
    assert.deepEqual(response.body.data.vendors, [
      {
        _id: "available-house",
        availableMeals: 2,
        startingPrice: 75,
      },
    ]);
    assert.deepEqual(response.body.data.pagination, {
      page: 1,
      limit: 1,
      total: 2,
      hasMore: true,
      radius: 10,
    });

    const overBoundaryResponse = responseRecorder();
    await invokeHandler(
      getNearbyTiffinHouses,
      {
        query: {
          lat: "18.5",
          lng: "73.8",
          radius: "10.01",
          page: "1",
          limit: "1",
        },
      },
      overBoundaryResponse,
    );
    assert.equal(pipeline[0].$geoNear.maxDistance, 10000);
    assert.equal(overBoundaryResponse.body.data.pagination.radius, 10);

    const belowBoundaryResponse = responseRecorder();
    await invokeHandler(
      getNearbyTiffinHouses,
      {
        query: {
          lat: "18.5",
          lng: "73.8",
          radius: "9.99",
          page: "1",
          limit: "1",
        },
      },
      belowBoundaryResponse,
    );
    assert.equal(pipeline[0].$geoNear.maxDistance, 9990);
    assert.equal(belowBoundaryResponse.body.data.pagination.radius, 9.99);

    const secondPageResponse = responseRecorder();
    await invokeHandler(
      getNearbyTiffinHouses,
      {
        query: {
          lat: "18.5",
          lng: "73.8",
          page: "2",
          limit: "1",
        },
      },
      secondPageResponse,
    );
    assert.deepEqual(pipeline.at(-1).$facet.vendors.slice(1), [
      { $skip: 1 },
      { $limit: 1 },
    ]);
    assert.equal(secondPageResponse.body.data.pagination.hasMore, false);

    ServiceArea.find = () => ({
      lean: async () => [
        {
          location: { type: "Point", coordinates: [73.8, 18.5] },
          radius: 100,
          isActive: true,
        },
      ],
    });
    TiffinHouse.aggregate = async () => {
      throw new Error("Unserviceable locations should skip the Tiffin query");
    };
    const outsideCoverageResponse = responseRecorder();
    await invokeHandler(
      getNearbyTiffinHouses,
      {
        query: {
          lat: "18.6",
          lng: "73.8",
          radius: "10",
        },
      },
      outsideCoverageResponse,
    );
    assert.deepEqual(outsideCoverageResponse.body.data.vendors, []);
    assert.equal(outsideCoverageResponse.body.data.pagination.total, 0);
  } finally {
    TiffinHouse.aggregate = originalAggregate;
    ServiceArea.find = originalServiceAreaFind;
  }
};

const testTiffinDiscoveryRadiusConfigurationAndDiagnostics = async () => {
  assert.equal(DEFAULT_TIFFIN_DISCOVERY_MAX_RADIUS_KM, 10);
  assert.equal(MAX_TIFFIN_DISCOVERY_RADIUS_KM, 10);
  assert.equal(parseTiffinDiscoveryMaxRadiusKm(undefined), 10);
  assert.equal(parseTiffinDiscoveryMaxRadiusKm("5"), 5);
  assert.equal(parseTiffinDiscoveryMaxRadiusKm("12.5"), 10);
  assert.equal(parseTiffinDiscoveryMaxRadiusKm("50"), 10);
  assert.throws(() => parseTiffinDiscoveryMaxRadiusKm("0"), /positive number/);
  assert.throws(
    () => parseTiffinDiscoveryMaxRadiusKm("invalid"),
    /positive number/,
  );

  const originalAggregate = TiffinHouse.aggregate;
  const originalServiceAreaFind = ServiceArea.find;
  const originalConsoleInfo = console.info;
  let discoveryLog;
  TiffinHouse.aggregate = async pipeline => {
    if (pipeline[0]?.$geoNear?.query) {
      return [{ vendors: [], pagination: [] }];
    }
    if (pipeline[0]?.$geoNear) {
      return [
        {
          withinRadius: 2,
          approved: 2,
          approvedAndActive: 2,
          approvedActiveAndOnline: 0,
          locationEligible: 0,
          eligibleWithAvailableMeals: 0,
          lowestEligibleStartingPrice: null,
        },
      ];
    }
    return [
      {
        approvalStatus: "approved",
        isActive: true,
        isOnline: false,
        locationStatus: "verified",
        count: 2,
        validCoordinates: 2,
        invalidOrMissingCoordinates: 0,
      },
    ];
  };

  const testTiffinDashboardReadinessAndMealCreationGuard = async () => {
    const originals = {
      houseFindById: TiffinHouse.findById,
      houseExists: TiffinHouse.exists,
      orderCount: Order.countDocuments,
      orderFind: Order.find,
      tiffinCount: Tiffin.countDocuments,
    };
    let house = {
      _id: "dashboard-house",
      approvalStatus: "approved",
      isActive: true,
      isOnline: true,
      locationStatus: "verified",
      location: { type: "Point", coordinates: [77.6, 12.9] },
    };
    let availableMeals = 2;
    let availabilityFilter;
    TiffinHouse.findById = id => {
      assert.equal(id, "dashboard-house");
      return {
        select: async fields => {
          assert.ok(fields.includes("locationStatus"));
          return house;
        },
      };
    };
    Order.countDocuments = async () => 0;
    Order.find = () => ({
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      populate: async () => [],
    });
    Tiffin.countDocuments = async filter => {
      if (filter.isAvailable) {
        availabilityFilter = filter;
        return availableMeals;
      }
      return 3;
    };

    try {
      const readyResponse = responseRecorder();
      await invokeHandler(
        getDashboard,
        { user: { _id: "dashboard-house" } },
        readyResponse,
      );
      assert.deepEqual(availabilityFilter, {
        tiffinHouse: "dashboard-house",
        isAvailable: true,
        price: { $gt: 0 },
      });
      assert.equal(
        readyResponse.body.data.discoveryReadiness.eligibleForNearbyDiscovery,
        true,
      );
      assert.equal(readyResponse.body.data.stats.availableMeals, 2);

      house = {
        ...house,
        isOnline: false,
        locationStatus: "submitted",
      };
      availableMeals = 0;
      const blockedResponse = responseRecorder();
      await invokeHandler(
        getDashboard,
        { user: { _id: "dashboard-house" } },
        blockedResponse,
      );
      assert.deepEqual(
        blockedResponse.body.data.discoveryReadiness.blockers,
        ["location_not_verified", "no_available_meals", "offline"],
      );

      TiffinHouse.exists = async filter => {
        assert.deepEqual(filter, {
          _id: "dashboard-house",
          approvalStatus: "approved",
          isActive: true,
        });
        return null;
      };
      const createResponse = responseRecorder();
      await invokeHandler(
        createTiffin,
        {
          user: { _id: "dashboard-house" },
          body: { name: "Lunch", price: 123 },
        },
        createResponse,
      );
      assert.equal(createResponse.statusCode, 403);
      assert.match(createResponse.body.message, /active, approved/);
    } finally {
      TiffinHouse.findById = originals.houseFindById;
      TiffinHouse.exists = originals.houseExists;
      Order.countDocuments = originals.orderCount;
      Order.find = originals.orderFind;
      Tiffin.countDocuments = originals.tiffinCount;
    }
  };

  const testTiffinOnlineStatusTransitionsKeepApprovalGate = async () => {
    const originalFindOneAndUpdate = TiffinHouse.findOneAndUpdate;
    const originalFindById = TiffinHouse.findById;
    const filters = [];
    TiffinHouse.findOneAndUpdate = async (filter, update) => {
      filters.push(filter);
      return { ...filter, isOnline: update.isOnline };
    };

    try {
      const onlineResponse = responseRecorder();
      await invokeHandler(
        updateOnlineStatus,
        { user: { _id: "status-house" }, body: { isOnline: true } },
        onlineResponse,
      );
      assert.deepEqual(filters[0], {
        _id: "status-house",
        approvalStatus: "approved",
        isActive: true,
      });
      assert.equal(onlineResponse.body.data.isOnline, true);

      const offlineResponse = responseRecorder();
      await invokeHandler(
        updateOnlineStatus,
        { user: { _id: "status-house" }, body: { isOnline: false } },
        offlineResponse,
      );
      assert.deepEqual(filters[1], { _id: "status-house" });
      assert.equal(offlineResponse.body.data.isOnline, false);

      TiffinHouse.findOneAndUpdate = async () => null;
      TiffinHouse.findById = () => ({
        select: async () => ({ _id: "status-house", isActive: true }),
      });
      const rejectedResponse = responseRecorder();
      await invokeHandler(
        updateOnlineStatus,
        { user: { _id: "status-house" }, body: { isOnline: true } },
        rejectedResponse,
      );
      assert.equal(rejectedResponse.statusCode, 403);
    } finally {
      TiffinHouse.findOneAndUpdate = originalFindOneAndUpdate;
      TiffinHouse.findById = originalFindById;
    }
  };
  ServiceArea.find = () => ({
    lean: async () => [
      {
        isActive: true,
        vendorId: null,
        location: { type: "Point", coordinates: [73.8, 18.5] },
        radius: 10000,
      },
    ],
  });
  console.info = (event, details) => {
    if (event === "tiffin_discovery") discoveryLog = details;
  };

  try {
    const response = responseRecorder();
    await invokeHandler(
      getNearbyTiffinHouses,
      {
        query: {
          lat: "18.5",
          lng: "73.8",
          radius: "10",
          page: "1",
          limit: "6",
        },
      },
      response,
    );

    assert.deepEqual(response.body.data.vendors, []);
    assert.equal(discoveryLog.returnedCount, 0);
    assert.equal(discoveryLog.eligibleTotal, 0);
    assert.equal(
      discoveryLog.radiusEligibility.approvedActiveAndOnline,
      0,
    );
    assert.deepEqual(discoveryLog.statusGroups[0], {
      approvalStatus: "approved",
      isActive: true,
      isOnline: false,
      locationStatus: "verified",
      count: 2,
      validCoordinates: 2,
      invalidOrMissingCoordinates: 0,
    });
    assert.equal(Object.hasOwn(discoveryLog, "latitude"), false);
    assert.equal(Object.hasOwn(discoveryLog, "longitude"), false);
  } finally {
    TiffinHouse.aggregate = originalAggregate;
    ServiceArea.find = originalServiceAreaFind;
    console.info = originalConsoleInfo;
  }
  await testTiffinDashboardReadinessAndMealCreationGuard();
  await testTiffinOnlineStatusTransitionsKeepApprovalGate();
};

const testPublicTiffinHouseDetailsAreEligibleAndReturnAvailableMeals = async () => {
  const originalHouseFindOne = TiffinHouse.findOne;
  const originalTiffinFind = Tiffin.find;
  const houseId = "507f1f77bcf86cd799439011";
  const house = {
    _id: houseId,
    businessName: "Home Kitchen",
    address: { addressLine: "22 Updated Street", city: "Bengaluru" },
    location: { type: "Point", coordinates: [77.5946, 12.9716] },
    latitude: 12.9716,
    longitude: 77.5946,
    locationStatus: "verified",
  };
  const meals = [{ _id: "meal-id", name: "Lunch Thali", isAvailable: true }];
  let houseFilter;
  let houseProjection;
  let mealFilter;

  TiffinHouse.findOne = filter => {
    houseFilter = filter;
    return {
      select(projection) {
        houseProjection = projection;
        return this;
      },
      lean: async () => house,
    };
  };
  Tiffin.find = filter => {
    mealFilter = filter;
    return {
      select() {
        return this;
      },
      sort() {
        return this;
      },
      lean: async () => meals,
    };
  };

  try {
    const response = responseRecorder();
    await invokeHandler(
      getPublicTiffinHouseById,
      { params: { id: houseId } },
      response,
    );
    assert.deepEqual(houseFilter, {
      _id: houseId,
      approvalStatus: "approved",
      isActive: true,
      isOnline: true,
    });
    assert.equal(houseProjection.includes("businessName"), true);
    assert.equal(houseProjection.includes("latitude"), true);
    assert.equal(houseProjection.includes("longitude"), true);
    assert.equal(houseProjection.includes("locationStatus"), true);
    assert.equal(response.body.data.house.address.city, "Bengaluru");
    assert.deepEqual(response.body.data.house.location.coordinates, [
      77.5946,
      12.9716,
    ]);
    assert.equal(houseProjection.includes("bankDetails"), false);
    assert.equal(houseProjection.includes("ownerFirstName"), false);
    assert.deepEqual(mealFilter, {
      tiffinHouse: houseId,
      isAvailable: true,
    });
    assert.deepEqual(response.body.data, { house, meals });
  } finally {
    TiffinHouse.findOne = originalHouseFindOne;
    Tiffin.find = originalTiffinFind;
  }
};

const testCustomerOrderPagesAreSeparatedByLifecycleType = async () => {
  const originals = {
    orderFind: Order.find,
    orderCount: Order.countDocuments,
    parentFind: ParentOrder.find,
    parentCount: ParentOrder.countDocuments,
  };
  let legacyFilter;
  let parentFilter;
  const legacyOrders = [
    { _id: "current-1", status: "preparing", createdAt: new Date("2026-01-03") },
  ];
  const parentOrders = [
    { _id: "current-2", status: "confirmed", createdAt: new Date("2026-01-02") },
  ];
  const query = items => ({
    sort() {
      return this;
    },
    limit() {
      return this;
    },
    populate() {
      return Promise.resolve(items);
    },
    lean() {
      return Promise.resolve(items);
    },
  });
  Order.find = filter => {
    legacyFilter = filter;
    return query(legacyOrders);
  };
  ParentOrder.find = filter => {
    parentFilter = filter;
    return query(parentOrders);
  };
  Order.countDocuments = async () => legacyOrders.length;
  ParentOrder.countDocuments = async () => parentOrders.length;

  try {
    const response = responseRecorder();
    await invokeHandler(
      getCustomerOrders,
      {
        user: { id: "customer-id" },
        query: { type: "current", page: "1", limit: "1" },
      },
      response,
    );
    assert.deepEqual(legacyFilter.status, {
      $nin: ["delivered", "cancelled", "rejected"],
    });
    assert.deepEqual(parentFilter.status, legacyFilter.status);
    assert.deepEqual(
      response.body.data.orders.map(order => order._id),
      ["current-1"],
    );
    assert.deepEqual(response.body.data.pagination, {
      page: 1,
      limit: 1,
      total: 2,
      pages: 2,
    });
  } finally {
    Order.find = originals.orderFind;
    Order.countDocuments = originals.orderCount;
    ParentOrder.find = originals.parentFind;
    ParentOrder.countDocuments = originals.parentCount;
  }
};

const testCustomerNotificationsArePaginated = async () => {
  const originals = {
    notificationFind: Notification.find,
    notificationCount: Notification.countDocuments,
    notificationReadFind: NotificationRead.find,
    orderDistinct: Order.distinct,
  };
  let skipValue;
  let limitValue;
  const notifications = [{ _id: "notification-21", title: "Update" }];
  Notification.find = () => ({
    sort() {
      return this;
    },
    skip(value) {
      skipValue = value;
      return this;
    },
    limit(value) {
      limitValue = value;
      return this;
    },
    lean: async () => notifications,
  });
  Notification.countDocuments = async () => 45;
  NotificationRead.find = () => ({
    select: async () => [],
  });
  Order.distinct = async () => [];

  try {
    const response = responseRecorder();
    await invokeHandler(
      getMyNotifications,
      {
        user: { id: "customer-id", type: "customer" },
        query: { page: "2", limit: "20" },
      },
      response,
    );
    assert.equal(skipValue, 20);
    assert.equal(limitValue, 20);
    assert.deepEqual(response.body.data.notifications, [
      { _id: "notification-21", title: "Update", isRead: false },
    ]);
    assert.deepEqual(response.body.data.pagination, {
      page: 2,
      limit: 20,
      total: 45,
      pages: 3,
    });
  } finally {
    Notification.find = originals.notificationFind;
    Notification.countDocuments = originals.notificationCount;
    NotificationRead.find = originals.notificationReadFind;
    Order.distinct = originals.orderDistinct;
  }
};

const testAdminListsBothTiffinAndVendorApprovals = async () => {
  const originalHouseFind = TiffinHouse.find;
  const originalVendorFind = Vendor.find;
  const pendingHouse = {
    _id: "pending-house",
    approvalStatus: "pending",
    kyc: {
      panImage: "supabase://private/private/tiffin-house/pan.pdf",
      aadhaarImage: "/uploads/private/tiffin-house/aadhaar.pdf",
      businessLicense: "",
    },
  };
  const legacyHouse = { _id: "legacy-house" };
  let houseFilter;
  let vendorFilter;

  TiffinHouse.find = filter => {
    houseFilter = filter;
    return {
      select() {
        return this;
      },
      sort() {
        return this;
      },
      lean: async () => [pendingHouse, legacyHouse],
    };
  };
  Vendor.find = filter => {
    vendorFilter = filter;
    return {
      sort: async () => [{ _id: "pending-vendor", approvalStatus: "pending" }],
    };
  };

  try {
    const tiffinResponse = responseRecorder();
    await invokeHandler(
      getAdminPendingVendors,
      { query: { entityType: "tiffinHouse" }, params: {} },
      tiffinResponse,
    );
    assert.deepEqual(tiffinResponse.body.data.vendors, [
      pendingHouse,
      legacyHouse,
    ]);
    assert.deepEqual(pendingHouse.kyc.documentAvailability, {
      panImage: true,
      aadhaarImage: true,
      businessLicense: false,
    });
    assert.equal(pendingHouse.kyc.panImage, undefined);
    assert.equal(pendingHouse.kyc.aadhaarImage, undefined);
    assert.deepEqual(houseFilter, {
      $or: [
        { approvalStatus: "pending" },
        { approvalStatus: { $exists: false } },
      ],
    });

    const vendorResponse = responseRecorder();
    await invokeHandler(
      getAdminPendingVendors,
      { query: {}, params: {} },
      vendorResponse,
    );
    assert.deepEqual(vendorFilter, { approvalStatus: "pending" });
    assert.equal(vendorResponse.body.data.vendors[0]._id, "pending-vendor");
  } finally {
    TiffinHouse.find = originalHouseFind;
    Vendor.find = originalVendorFind;
  }
};

const testTiffinHouseAdminApprovalAndRejection = async () => {
  const originalHouseFindById = TiffinHouse.findById;
  const originalHouseFindOneAndUpdate = TiffinHouse.findOneAndUpdate;
  const originalNotificationCreate = Notification.create;
  const originalNotificationFindOne = Notification.findOne;
  let observedApprovalFilter;
  let house = {
    _id: "tiffin-house-id",
    approvalStatus: "pending",
    isOnline: true,
  };
  TiffinHouse.findById = async id => {
    assert.equal(id, house._id);
    return house;
  };
  Notification.create = async data => ({ _id: "decision-notification", ...data });
  Notification.findOne = () => ({
    select: async () => null,
  });
  TiffinHouse.findOneAndUpdate = async (filter, update) => {
    observedApprovalFilter = filter;
    if (
      house.approvalStatus &&
      house.approvalStatus !== "pending"
    ) {
      return null;
    }
    Object.assign(house, update.$set);
    return house;
  };

  try {
    const approvedResponse = responseRecorder();
    await invokeHandler(
      approveAdminVendor,
      {
        params: { vendorId: house._id },
        query: { entityType: "tiffinHouse" },
        admin: { _id: "admin-id" },
      },
      approvedResponse,
    );
    assert.equal(house.approvalStatus, "approved");
    assert.equal(house.approvedBy, "admin-id");
    assert.equal(house.isActive, true);
    assert.equal(house.isOnline, false);
    assert.deepEqual(observedApprovalFilter, {
      _id: "tiffin-house-id",
      $or: [
        { approvalStatus: "pending" },
        { approvalStatus: { $exists: false } },
      ],
    });

    const duplicateError = await new Promise(resolve => {
      approveAdminVendor(
        {
          params: { vendorId: house._id },
          query: { entityType: "tiffinHouse" },
          admin: { _id: "admin-id" },
        },
        responseRecorder(),
        resolve,
      );
    });
    assert.equal(duplicateError.statusCode, 409);

    house = {
      _id: "tiffin-house-id",
      approvalStatus: "pending",
      isOnline: true,
    };
    const rejectedResponse = responseRecorder();
    await invokeHandler(
      rejectAdminVendor,
      {
        params: { vendorId: house._id },
        query: { entityType: "tiffinHouse" },
        body: { reason: "  Missing documents  " },
        admin: { _id: "admin-id" },
      },
      rejectedResponse,
    );
    assert.equal(house.approvalStatus, "rejected");
    assert.equal(house.rejectionReason, "Missing documents");
    assert.equal(house.isOnline, false);

    const missingReasonError = await new Promise(resolve => {
      rejectAdminVendor(
        {
          params: { vendorId: house._id },
          query: { entityType: "tiffinHouse" },
          body: { reason: " " },
          admin: { _id: "admin-id" },
        },
        responseRecorder(),
        resolve,
      );
    });
    assert.equal(missingReasonError.statusCode, 400);
  } finally {
    TiffinHouse.findById = originalHouseFindById;
    TiffinHouse.findOneAndUpdate = originalHouseFindOneAndUpdate;
    Notification.create = originalNotificationCreate;
    Notification.findOne = originalNotificationFindOne;
  }
};

const testAdminLocationSavePreservesVerificationAndAttribution = async () => {
  const originalFindById = TiffinHouse.findById;
  const originalFindByIdAndUpdate = TiffinHouse.findByIdAndUpdate;
  const house = {
    _id: "tiffin-house-location-id",
    locationStatus: "verified",
    latitude: 12.9,
    longitude: 77.5,
  };
  let observedUpdate;

  TiffinHouse.findById = async id => {
    assert.equal(id, house._id);
    return house;
  };
  TiffinHouse.findByIdAndUpdate = (id, update) => {
    observedUpdate = update;
    const updatedHouse = { ...house, address: { ...house.address } };
    for (const [field, value] of Object.entries(update.$set)) {
      if (field.startsWith("address.")) {
        updatedHouse.address[field.slice("address.".length)] = value;
      } else {
        updatedHouse[field] = value;
      }
    }
    Object.assign(house, updatedHouse);
    return {
      select: async () => updatedHouse,
    };
  };

  try {
    const response = responseRecorder();
    await invokeHandler(
      updateTiffinHouseLocation,
      {
        params: { tiffinHouseId: house._id },
        body: {
          lat: 12.9716,
          lng: 77.5946,
          address: {
            addressLine: "12 New Main Road",
            fullAddress: "12 New Main Road, Bengaluru",
            houseNumber: "12",
            street: "New Main Road",
            city: "Bengaluru",
            state: "Karnataka",
            pincode: "560001",
          },
        },
        admin: { _id: "admin-location-id" },
      },
      response,
    );

    assert.deepEqual(observedUpdate.$set.location, {
      type: "Point",
      coordinates: [77.5946, 12.9716],
    });
    assert.equal(observedUpdate.$set.locationStatus, "submitted");
    assert.equal(observedUpdate.$set.latitude, 12.9716);
    assert.equal(observedUpdate.$set.longitude, 77.5946);
    assert.equal(observedUpdate.$set.locationUpdatedBy, "admin-location-id");
    assert.equal(observedUpdate.$set["address.addressLine"], "12 New Main Road");
    assert.equal(observedUpdate.$set["address.fullAddress"], "12 New Main Road, Bengaluru");
    assert.equal(observedUpdate.$set["address.city"], "Bengaluru");
    assert.equal(Object.hasOwn(observedUpdate.$set, "address"), false);
    assert.equal(response.body.data.tiffinHouse.address.city, "Bengaluru");
    assert.equal(response.body.data.tiffinHouse.locationStatus, "submitted");
    assert.equal(response.body.message, "Tiffin House location saved");

    const verifyResponse = responseRecorder();
    await invokeHandler(
      updateTiffinHouseLocation,
      {
        params: { tiffinHouseId: house._id },
        body: { lat: 12.9716, lng: 77.5946, status: "verified" },
        admin: { _id: "admin-location-id" },
      },
      verifyResponse,
    );
    assert.equal(observedUpdate.$set.locationStatus, "verified");
    assert.equal(verifyResponse.body.message, "Tiffin House location verified");

    const invalidGeocodeError = await new Promise(resolve => {
      reverseGeocodeTiffinHouseLocation(
        { body: { lat: 91, lng: 77 } },
        responseRecorder(),
        resolve,
      );
    });
    assert.equal(invalidGeocodeError.statusCode, 400);
  } finally {
    TiffinHouse.findById = originalFindById;
    TiffinHouse.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
};

const testVendorApprovalStillUsesVendorCollection = async () => {
  const originalFindById = Vendor.findById;
  const originalNotificationFindOne = Notification.findOne;
  const originalNotificationCreate = Notification.create;
  const vendor = {
    _id: "507f1f77bcf86cd799439011",
    approvalStatus: "pending",
    save: async function () {
      this.saved = true;
    },
  };
  let sentNotification;
  let lookupId;
  Vendor.findById = async id => {
    lookupId = id;
    return vendor;
  };
  Notification.create = async data => {
    sentNotification = data;
    return { _id: "507f1f77bcf86cd799439013", ...data };
  };
  Notification.findOne = () => ({
    select: async () => null,
  });

  try {
    const response = responseRecorder();
    await invokeHandler(
      approveAdminVendor,
      {
        params: { vendorId: vendor._id },
        query: {},
        admin: { _id: "507f1f77bcf86cd799439012" },
      },
      response,
    );
    assert.equal(lookupId, vendor._id);
    assert.equal(vendor.approvalStatus, "approved");
    assert.equal(vendor.isEmailVerified, true);
    assert.equal(vendor.isActive, true);
    assert.equal(vendor.saved, true);
    assert.equal(sentNotification.audience.userIds[0], vendor._id);
    assert.equal(sentNotification.relatedEntityType, "vendor");

    const rejectionResponse = responseRecorder();
    await invokeHandler(
      rejectAdminVendor,
      {
        params: { vendorId: vendor._id },
        query: {},
        body: { reason: "Incomplete documents" },
        admin: { _id: "507f1f77bcf86cd799439012" },
      },
      rejectionResponse,
    );
    assert.equal(vendor.approvalStatus, "rejected");
    assert.match(sentNotification.message, /Incomplete documents/);
  } finally {
    Vendor.findById = originalFindById;
    Notification.findOne = originalNotificationFindOne;
    Notification.create = originalNotificationCreate;
  }
};

const testOrderLookupIsTenantScoped = async () => {
  const originalFindOne = Order.findOne;
  const orderId = "order-id";
  const vendorId = "tiffin-house-a";
  let observedFilter;
  Order.findOne = filter => {
    observedFilter = filter;
    return {
      populate() {
        return this;
      },
      then(resolve, reject) {
        return Promise.resolve(null).then(resolve, reject);
      },
    };
  };

  try {
    const response = responseRecorder();
    await getOrderById(
      { params: { id: orderId }, user: { _id: vendorId } },
      response,
    );
    assert.deepEqual(observedFilter, {
      _id: orderId,
      vendor: vendorId,
      vendorType: "tiffinHouse",
    });
    assert.equal(response.statusCode, 404);
  } finally {
    Order.findOne = originalFindOne;
  }
};

const testEarningsUseTiffinSettlementsInPaise = async () => {
  const originalAggregate = VendorSettlement.aggregate;
  const vendorId = "tiffin-house-a";
  let pipeline;
  VendorSettlement.aggregate = async value => {
    pipeline = value;
    return [{ _id: null, totalPaise: 12345 }];
  };
  try {
    const response = responseRecorder();
    await getTotalEarnings({ user: { _id: vendorId } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.totalEarnings, 123.45);
    assert.deepEqual(pipeline[0].$match, {
      vendorId,
      vendorType: "tiffinHouse",
    });
    assert.equal(pipeline.some(stage => stage.$match?.["order.status"] === "delivered"), true);
  } finally {
    VendorSettlement.aggregate = originalAggregate;
  }
};

const testTiffinBankDetailsAreMasked = async () => {
  const originalFindById = TiffinHouse.findById;
  let selectedFields;
  TiffinHouse.findById = id => ({
    select: async fields => {
      assert.equal(id, "tiffin-house-bank-id");
      selectedFields = fields;
      return {
        bankDetails: {
          accountHolderName: "House Owner",
          accountNumber: "123456789876",
          ifscCode: "ABCD0123456",
        },
      };
    },
  });

  try {
    const response = responseRecorder();
    await getBankDetails(
      { user: { _id: "tiffin-house-bank-id" } },
      response,
    );
    assert.equal(selectedFields, "+bankDetails.accountNumber");
    assert.equal(response.body.data.hasAccountNumber, true);
    assert.equal(response.body.data.accountNumberLast4, "9876");
    assert.equal(response.body.data.accountNumberMasked, "****9876");
    assert.equal(Object.hasOwn(response.body.data, "accountNumber"), false);
    assert.equal(
      TiffinHouse.schema.path("bankDetails.accountNumber").options.select,
      false,
    );
  } finally {
    TiffinHouse.findById = originalFindById;
  }
};

await testInvalidPlanAndPayoutAmounts();
await testScheduleInputValidation();
testHouseRoutesRejectOtherRoles();
testTiffinHouseApprovalGuard();
await testAdminApprovalRequiresAuthentication();
await testTiffinHouseRegistrationProfileSave();
await testVendorLocationAndAddressPersistencePayloads();
await testNearbyTiffinHouseEligibilityAndLocationQuery();
await testTiffinDiscoveryRadiusConfigurationAndDiagnostics();
await testPublicTiffinHouseDetailsAreEligibleAndReturnAvailableMeals();
await testCustomerOrderPagesAreSeparatedByLifecycleType();
await testCustomerNotificationsArePaginated();
await testAdminListsBothTiffinAndVendorApprovals();
await testTiffinHouseAdminApprovalAndRejection();
await testAdminLocationSavePreservesVerificationAndAttribution();
await testVendorApprovalStillUsesVendorCollection();
await testOrderLookupIsTenantScoped();
await testEarningsUseTiffinSettlementsInPaise();
await testTiffinBankDetailsAreMasked();
console.log("Tiffin House API contract and tenant scoping checks ok");
