import { createHmac } from "node:crypto";
import { createClient } from "redis";

const KEY_PREFIX = "foodmitra:v1:public:";
const CACHE_OPERATION_TIMEOUT_MS = 100;
const DEFAULT_RECONNECT_DELAY_MS = 250;
const MAX_RECONNECT_DELAY_MS = 5000;

export const CACHE_TTL_SECONDS = Object.freeze({
  customerCategories: 300,
  vendorGlobalCategories: 300,
  vendorMenu: 45,
  customerDishes: 30,
  nearbyVendors: 20,
  filteredVendors: 20,
  fastVendors: 20,
  topVendors: 30,
  serviceAreaCoverage: 60,
});

const defaultLogger = {
  info: (event, details) => console.info(event, details),
  warn: (event, details) => console.warn(event, details),
  error: (event, details) => console.error(event, details),
};

const withTimeout = (promise, timeoutMs) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Redis operation timed out")),
      timeoutMs,
    );
    timer.unref?.();
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

export const createRedisCache = ({
  getClient,
  isEnabled,
  logger = defaultLogger,
  operationTimeoutMs = CACHE_OPERATION_TIMEOUT_MS,
} = {}) => {
  const metrics = {
    reads: 0,
    hits: 0,
    misses: 0,
    bypasses: 0,
    writes: 0,
    invalidatedKeys: 0,
    invalidationBypasses: 0,
    errors: 0,
    invalidJson: 0,
    originResponses: 0,
    originLatencyMs: 0,
  };

  const readyClient = () => {
    if (!isEnabled?.()) return null;
    const client = getClient?.();
    return client?.isReady ? client : null;
  };

  const recordError = (operation, error) => {
    metrics.errors += 1;
    logger.error("redis_cache_operation_failed", {
      operation,
      errorName: error?.name || "Error",
      errorCode: error?.code || "UNKNOWN",
    });
  };

  const get = async (key) => {
    metrics.reads += 1;
    const client = readyClient();
    if (!client) {
      metrics.bypasses += 1;
      return { hit: false, value: undefined };
    }
    try {
      const serialized = await withTimeout(
        client.get(key),
        operationTimeoutMs,
      );
      if (serialized === null || serialized === undefined) {
        metrics.misses += 1;
        return { hit: false, value: undefined };
      }
      try {
        const value = JSON.parse(serialized);
        metrics.hits += 1;
        return { hit: true, value };
      } catch {
        metrics.invalidJson += 1;
        metrics.misses += 1;
        logger.warn("redis_cache_invalid_json", {
          namespace: key.split(":").slice(0, 4).join(":"),
        });
        await withTimeout(client.del(key), operationTimeoutMs);
        return { hit: false, value: undefined };
      }
    } catch (error) {
      recordError("get", error);
      return { hit: false, value: undefined };
    }
  };

  const set = async (key, value, ttlSeconds) => {
    const client = readyClient();
    if (!client) {
      metrics.bypasses += 1;
      return false;
    }
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1) {
      logger.warn("redis_cache_invalid_ttl", {
        namespace: key.split(":").slice(0, 4).join(":"),
      });
      return false;
    }
    try {
      const serialized = JSON.stringify(value);
      if (serialized === undefined) return false;
      await withTimeout(
        client.set(key, serialized, { EX: ttlSeconds }),
        operationTimeoutMs,
      );
      metrics.writes += 1;
      return true;
    } catch (error) {
      recordError("set", error);
      return false;
    }
  };

  const invalidatePrefix = async (prefix) => {
    const client = readyClient();
    if (!client) {
      metrics.invalidationBypasses += 1;
      return 0;
    }
    let deleted = 0;
    let batch = [];
    try {
      for await (const key of client.scanIterator({
        MATCH: `${prefix}*`,
        COUNT: 100,
      })) {
        batch.push(key);
        if (batch.length === 100) {
          deleted += await withTimeout(client.del(batch), operationTimeoutMs);
          batch = [];
        }
      }
      if (batch.length) {
        deleted += await withTimeout(client.del(batch), operationTimeoutMs);
      }
      metrics.invalidatedKeys += deleted;
      logger.info("redis_cache_invalidated", {
        prefix,
        deletedKeys: deleted,
      });
      return deleted;
    } catch (error) {
      recordError("invalidate", error);
      return deleted;
    }
  };

  const invalidatePrefixes = async (prefixes) => {
    let deleted = 0;
    for (const prefix of prefixes) {
      deleted += await invalidatePrefix(prefix);
    }
    return deleted;
  };

  const recordOriginResponse = (durationMs) => {
    metrics.originResponses += 1;
    metrics.originLatencyMs += Math.max(0, durationMs);
  };

  const getMetrics = () => {
    const client = getClient?.();
    return {
      enabled: Boolean(isEnabled?.()),
      connected: Boolean(client?.isReady),
      ...metrics,
      averageOriginLatencyMs: metrics.originResponses
        ? Number((metrics.originLatencyMs / metrics.originResponses).toFixed(2))
        : 0,
    };
  };

  return {
    get,
    set,
    invalidatePrefix,
    invalidatePrefixes,
    recordOriginResponse,
    getMetrics,
  };
};

let client = null;
let connectionPromise = null;
const configured = Boolean(process.env.REDIS_URL);
const logger = defaultLogger;

if (configured) {
  try {
    client = createClient({
      url: process.env.REDIS_URL,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 1000,
        reconnectStrategy: (retries) =>
          Math.min(
            DEFAULT_RECONNECT_DELAY_MS * 2 ** Math.min(retries, 5),
            MAX_RECONNECT_DELAY_MS,
          ),
      },
    });
    client.on("ready", () =>
      logger.info("redis_cache_ready", { connected: true }),
    );
    client.on("reconnecting", () =>
      logger.warn("redis_cache_reconnecting", { connected: false }),
    );
    client.on("end", () =>
      logger.warn("redis_cache_disconnected", { connected: false }),
    );
    client.on("error", (error) =>
      logger.error("redis_cache_connection_error", {
        errorName: error?.name || "Error",
        errorCode: error?.code || "UNKNOWN",
      }),
    );
  } catch (error) {
    logger.error("redis_cache_configuration_failed", {
      errorName: error?.name || "Error",
      errorCode: error?.code || "UNKNOWN",
    });
  }
}

export const redisCache = createRedisCache({
  getClient: () => client,
  isEnabled: () => configured,
  logger,
});

export const connectRedis = () => {
  if (!client || client.isOpen || connectionPromise) return;
  try {
    connectionPromise = client
      .connect()
      .catch((error) => {
        logger.error("redis_cache_initial_connection_failed", {
          errorName: error?.name || "Error",
          errorCode: error?.code || "UNKNOWN",
        });
      })
      .finally(() => {
        connectionPromise = null;
      });
  } catch (error) {
    connectionPromise = null;
    logger.error("redis_cache_initial_connection_failed", {
      errorName: error?.name || "Error",
      errorCode: error?.code || "UNKNOWN",
    });
  }
};

export const closeRedis = async () => {
  if (!client?.isOpen) return;
  try {
    await client.close();
  } catch (error) {
    logger.error("redis_cache_shutdown_failed", {
      errorName: error?.name || "Error",
      errorCode: error?.code || "UNKNOWN",
    });
  }
};

const stableStringify = (value) => {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
};

export const createRequestCacheKey = ({
  namespace,
  scope,
  keyData,
  secret = process.env.CACHE_KEY_SECRET || process.env.JWT_CUSTOMER_SECRET || "local-cache-key",
}) => {
  const digest = createHmac("sha256", secret)
    .update(stableStringify(keyData))
    .digest("hex");
  return `${KEY_PREFIX}${namespace}:${scope ? `${scope}:` : ""}${digest}`;
};

export const normalizeLocationCacheQuery = (query) => {
  const normalized = { ...query };
  for (const coordinate of ["lat", "lng"]) {
    const value = Number(normalized[coordinate]);
    if (Number.isFinite(value)) normalized[coordinate] = value.toFixed(5);
  }
  return normalized;
};

export const cacheResponse = ({
  namespace,
  ttlSeconds,
  scope = () => "",
  keyData = (req) => ({ params: req.params, query: req.query }),
}) => async (req, res, next) => {
  if (
    req.method !== "GET" ||
    /(?:^|,)\s*no-cache\b/i.test(req.headers["cache-control"] || "") ||
    !redisCache.getMetrics().enabled
  ) {
    return next();
  }
  const cacheKey = createRequestCacheKey({
    namespace,
    scope: scope(req),
    keyData: keyData(req),
  });
  const cached = await redisCache.get(cacheKey);
  if (cached.hit) return res.json(cached.value);

  const startedAt = nowForTiming();
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (
      res.statusCode >= 200 &&
      res.statusCode < 300 &&
      body?.success !== false
    ) {
      redisCache.recordOriginResponse(nowForTiming() - startedAt);
      void redisCache.set(cacheKey, body, ttlSeconds);
    }
    return originalJson(body);
  };
  return next();
};

const nowForTiming = () =>
  globalThis.performance?.now?.() ?? Date.now();

export const vendorCachePrefix = (vendorId) =>
  `${KEY_PREFIX}vendor-menu:${vendorId}:`;

export const createPublicCacheInvalidators = (cache) => ({
  invalidateVendorMenuCache: async (vendorId) => {
    if (!vendorId) return 0;
    return cache.invalidatePrefixes([
      vendorCachePrefix(String(vendorId)),
      `${KEY_PREFIX}customer-dishes:`,
    ]);
  },
  invalidateVendorPublicCache: async (vendorId) => {
    if (!vendorId) return 0;
    return cache.invalidatePrefixes([
      vendorCachePrefix(String(vendorId)),
      `${KEY_PREFIX}nearby-vendors:`,
      `${KEY_PREFIX}filtered-vendors:`,
      `${KEY_PREFIX}fast-vendors:`,
      `${KEY_PREFIX}top-vendors:`,
      `${KEY_PREFIX}customer-dishes:`,
    ]);
  },
  invalidateGlobalCategoryCache: async () =>
    cache.invalidatePrefixes([
      `${KEY_PREFIX}customer-categories:`,
      `${KEY_PREFIX}vendor-global-categories:`,
      `${KEY_PREFIX}vendor-menu:`,
      `${KEY_PREFIX}customer-dishes:`,
    ]),
  invalidateServiceabilityCache: async () =>
    cache.invalidatePrefixes([
      `${KEY_PREFIX}nearby-vendors:`,
      `${KEY_PREFIX}filtered-vendors:`,
      `${KEY_PREFIX}fast-vendors:`,
      `${KEY_PREFIX}top-vendors:`,
      `${KEY_PREFIX}service-area-coverage:`,
    ]),
});

export const {
  invalidateVendorMenuCache,
  invalidateVendorPublicCache,
  invalidateGlobalCategoryCache,
  invalidateServiceabilityCache,
} = createPublicCacheInvalidators(redisCache);

export const invalidateAfterSuccessfulResponse = (invalidate) => (
  req,
  res,
  next,
) => {
  if (req.method === "GET" || req.method === "HEAD") return next();
  res.once("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      Promise.resolve()
        .then(() => invalidate(req))
        .catch((error) => {
          logger.error("redis_cache_invalidation_failed", {
            errorName: error?.name || "Error",
            errorCode: error?.code || "UNKNOWN",
          });
        });
    }
  });
  next();
};

export const getRedisCacheStatus = () => redisCache.getMetrics();
