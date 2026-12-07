import assert from "node:assert/strict";
import {
  cacheResponse,
  createRedisCache,
  createPublicCacheInvalidators,
  createRequestCacheKey,
  invalidateAfterSuccessfulResponse,
  normalizeLocationCacheQuery,
} from "../services/redisCache.js";

let clock = 1_000;
const records = new Map();
const fakeClient = {
  isReady: true,
  async get(key) {
    const record = records.get(key);
    if (!record) return null;
    if (record.expiresAt <= clock) {
      records.delete(key);
      return null;
    }
    return record.value;
  },
  async set(key, value, { EX }) {
    records.set(key, { value, expiresAt: clock + EX * 1000 });
    return "OK";
  },
  async del(keys) {
    const list = Array.isArray(keys) ? keys : [keys];
    let deleted = 0;
    for (const key of list) deleted += Number(records.delete(key));
    return deleted;
  },
  async *scanIterator({ MATCH }) {
    const prefix = MATCH.slice(0, -1);
    for (const key of records.keys()) {
      if (key.startsWith(prefix)) yield key;
    }
  },
};

const cache = createRedisCache({
  getClient: () => fakeClient,
  isEnabled: () => true,
  logger: { info() {}, warn() {}, error() {} },
});

const testCacheHitMissAndTtl = async () => {
  const first = await cache.get("foodmitra:test:one");
  assert.equal(first.hit, false);
  await cache.set("foodmitra:test:one", { value: 7 }, 1);
  const second = await cache.get("foodmitra:test:one");
  assert.deepEqual(second, { hit: true, value: { value: 7 } });
  clock += 1001;
  assert.equal((await cache.get("foodmitra:test:one")).hit, false);
  const metrics = cache.getMetrics();
  assert.equal(metrics.hits, 1);
  assert.equal(metrics.misses, 2);
};

const testInvalidJsonAndPrefixInvalidation = async () => {
  records.set("foodmitra:test:bad", { value: "{invalid", expiresAt: Infinity });
  assert.equal((await cache.get("foodmitra:test:bad")).hit, false);
  assert.equal(records.has("foodmitra:test:bad"), false);
  await cache.set("foodmitra:test:a", { a: 1 }, 10);
  await cache.set("foodmitra:other:b", { b: 2 }, 10);
  assert.equal(await cache.invalidatePrefix("foodmitra:test:"), 1);
  assert.equal(records.has("foodmitra:other:b"), true);
  assert.equal(cache.getMetrics().invalidJson, 1);
};

const testUnavailableRedisFallsBack = async () => {
  const unavailable = createRedisCache({
    getClient: () => fakeClient,
    isEnabled: () => false,
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.equal((await unavailable.get("unused")).hit, false);
  assert.equal(await unavailable.set("unused", { ok: true }, 10), false);
  assert.equal(unavailable.getMetrics().bypasses, 2);
  const disconnected = createRedisCache({
    getClient: () => ({ isReady: false }),
    isEnabled: () => true,
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.equal((await disconnected.get("unavailable")).hit, false);
  assert.equal(disconnected.getMetrics().connected, false);
  const loggedErrors = [];
  const failingClient = createRedisCache({
    getClient: () => ({
      isReady: true,
      async get() {
        throw new Error("Redis unavailable");
      },
      async set() {
        throw new Error("Redis unavailable");
      },
    }),
    isEnabled: () => true,
    logger: {
      info() {},
      warn() {},
      error(event) {
        loggedErrors.push(event);
      },
    },
  });
  assert.equal((await failingClient.get("failed-read")).hit, false);
  assert.equal(await failingClient.set("failed-write", { ok: true }, 10), false);
  assert.equal(failingClient.getMetrics().errors, 2);
  assert.deepEqual(loggedErrors, [
    "redis_cache_operation_failed",
    "redis_cache_operation_failed",
  ]);

  let continued = false;
  await cacheResponse({ namespace: "disabled", ttlSeconds: 10 })(
    { method: "GET", headers: {}, params: {}, query: {} },
    {},
    () => {
      continued = true;
    },
  );
  assert.equal(continued, true);
};

const testCacheKeysSeparateVendorsAndHideLocation = () => {
  const request = normalizeLocationCacheQuery({
    lat: "37.421999",
    lng: "-122.084057",
    page: "1",
    radius: "10",
    pinCode: "94016",
    locality: "Oceanview",
  });
  const first = createRequestCacheKey({
    namespace: "nearby-vendors",
    scope: "serviceability-v2",
    keyData: request,
    secret: "test-secret",
  });
  const second = createRequestCacheKey({
    namespace: "nearby-vendors",
    scope: "serviceability-v2",
    keyData: { ...request, lat: "37.422999" },
    secret: "test-secret",
  });
  const differentPostalCode = createRequestCacheKey({
    namespace: "nearby-vendors",
    scope: "serviceability-v2",
    keyData: { ...request, pinCode: "94017" },
    secret: "test-secret",
  });
  const differentRadius = createRequestCacheKey({
    namespace: "nearby-vendors",
    scope: "serviceability-v2",
    keyData: { ...request, radius: "5" },
    secret: "test-secret",
  });
  const featuredSpots = createRequestCacheKey({
    namespace: "nearby-vendors",
    scope: "serviceability-v2",
    keyData: { ...request, onlyTop: true },
    secret: "test-secret",
  });
  const vendorOne = createRequestCacheKey({
    namespace: "vendor-menu",
    scope: "vendor-one",
    keyData: { page: "1" },
    secret: "test-secret",
  });
  const vendorTwo = createRequestCacheKey({
    namespace: "vendor-menu",
    scope: "vendor-two",
    keyData: { page: "1" },
    secret: "test-secret",
  });
  assert.notEqual(first, second);
  assert.notEqual(first, differentPostalCode);
  assert.notEqual(first, differentRadius);
  assert.notEqual(first, featuredSpots);
  assert.notEqual(vendorOne, vendorTwo);
  assert.equal(first.includes(request.lat), false);
  assert.equal(first.includes(request.lng), false);
  assert.notDeepEqual(
    normalizeLocationCacheQuery({ lat: 37.421991, lng: -122.084051 }),
    normalizeLocationCacheQuery({ lat: 37.421994, lng: -122.084054 }),
  );
  assert.deepEqual(
    normalizeLocationCacheQuery({ lat: "37.421991", lng: "-122.084051" }),
    normalizeLocationCacheQuery({ lat: 37.421991, lng: -122.084051 }),
  );
};

const testVendorMenuInvalidationDoesNotCrossVendors = async () => {
  const vendorOneKey = createRequestCacheKey({
    namespace: "vendor-menu",
    scope: "vendor-one",
    keyData: { page: "1" },
    secret: "test-secret",
  });
  const vendorTwoKey = createRequestCacheKey({
    namespace: "vendor-menu",
    scope: "vendor-two",
    keyData: { page: "1" },
    secret: "test-secret",
  });
  const dishesKey = createRequestCacheKey({
    namespace: "customer-dishes",
    keyData: { category: "cakes" },
    secret: "test-secret",
  });
  await cache.set(vendorOneKey, { menu: "old" }, 10);
  await cache.set(vendorTwoKey, { menu: "private-to-key-two" }, 10);
  await cache.set(dishesKey, { products: ["old"] }, 10);

  await createPublicCacheInvalidators(cache).invalidateVendorMenuCache(
    "vendor-one",
  );
  assert.equal((await cache.get(vendorOneKey)).hit, false);
  assert.equal((await cache.get(vendorTwoKey)).hit, true);
  assert.equal((await cache.get(dishesKey)).hit, false);
};

const testServiceabilityInvalidationClearsVersionedDiscoveryAndCoverage = async () => {
  const nearbyKey = createRequestCacheKey({
    namespace: "nearby-vendors",
    scope: "serviceability-v2",
    keyData: { lat: 37.5, lng: -122.2, pinCode: "94016" },
    secret: "test-secret",
  });
  const coverageKey = createRequestCacheKey({
    namespace: "service-area-coverage",
    scope: "configured-radius-v2",
    keyData: { latitude: 37.5, longitude: -122.2 },
    secret: "test-secret",
  });
  await cache.set(nearbyKey, { vendors: ["old-policy"] }, 10);
  await cache.set(coverageKey, { isCovered: true }, 10);

  await createPublicCacheInvalidators(cache).invalidateServiceabilityCache();

  assert.equal((await cache.get(nearbyKey)).hit, false);
  assert.equal((await cache.get(coverageKey)).hit, false);
};

const testInvalidationRunsOnlyAfterSuccessfulWrites = async () => {
  let complete;
  let invalidationCount = 0;
  const middleware = invalidateAfterSuccessfulResponse(async () => {
    invalidationCount += 1;
  });
  const response = {
    statusCode: 200,
    once(event, callback) {
      assert.equal(event, "finish");
      complete = callback;
    },
  };
  let continued = false;
  middleware({ method: "PATCH" }, response, () => {
    continued = true;
  });
  assert.equal(continued, true);
  complete();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(invalidationCount, 1);

  response.statusCode = 500;
  middleware({ method: "PATCH" }, response, () => {});
  complete();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(invalidationCount, 1);

  middleware({ method: "GET" }, response, () => {});
  assert.equal(invalidationCount, 1);
};

await testCacheHitMissAndTtl();
await testInvalidJsonAndPrefixInvalidation();
await testUnavailableRedisFallsBack();
testCacheKeysSeparateVendorsAndHideLocation();
await testVendorMenuInvalidationDoesNotCrossVendors();
await testServiceabilityInvalidationClearsVersionedDiscoveryAndCoverage();
await testInvalidationRunsOnlyAfterSuccessfulWrites();
console.log("Redis cache hit/miss, TTL, tenant isolation, invalidation and fallback checks passed");
