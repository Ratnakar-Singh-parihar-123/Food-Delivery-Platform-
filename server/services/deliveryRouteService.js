import { createHash } from "node:crypto";
import { ApiError } from "../utils/ApiError.js";
import { normalizeGeoPoint } from "../utils/geoUtils.js";

const GOOGLE_ROUTES_URL =
  "https://routes.googleapis.com/directions/v2:computeRoutes";
const GOOGLE_ROUTES_FIELD_MASK =
  "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline";
const ROUTE_TIMEOUT_MS = 8000;
const MAX_TRANSIENT_ATTEMPTS = 2;
const RETRY_DELAY_MS = 150;
const ROUTE_CACHE_TTL_MS = 2 * 60 * 1000;
const ROUTE_CACHE_MAX_ENTRIES = 1000;
const MAX_ACTIVE_ROUTING_REQUESTS = 20;
const MAX_QUEUED_ROUTING_REQUESTS = 100;
const routeCache = new Map();
const inFlightRoutes = new Map();
const routingQueue = [];
let activeRoutingRequests = 0;

const getConfiguredProvider = () =>
  process.env.ROUTING_PROVIDER?.trim().toLowerCase() || "google";
const getGoogleApiKey = () => process.env.GOOGLE_MAPS_API_KEY?.trim() || "";
const isPlaceholderGoogleApiKey = apiKey =>
  !apiKey || /^(your_|replace_|<)/i.test(apiKey);

export const getRoutingRuntimeConfig = () => {
  const provider = getConfiguredProvider();
  const apiKey = getGoogleApiKey();
  const apiKeyPresent = Boolean(apiKey);
  return {
    provider,
    apiKeyPresent,
    configurationValid:
      provider === "google" &&
      apiKeyPresent &&
      !isPlaceholderGoogleApiKey(apiKey),
    apiKeyFingerprint: apiKey
      ? createHash("sha256").update(apiKey).digest("hex").slice(0, 12)
      : null,
    apiKeyEnvironmentVariable: "GOOGLE_MAPS_API_KEY",
    method: "POST",
    routePath: "/directions/v2:computeRoutes",
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
    fieldMask: GOOGLE_ROUTES_FIELD_MASK,
  };
};

export const logRoutingStartupDiagnostics = () => {
  const config = getRoutingRuntimeConfig();
  const log = config.configurationValid ? console.info : console.warn;
  log(
    JSON.stringify({
      level: config.configurationValid ? "info" : "warn",
      event: "delivery_routing_configuration",
      provider: config.provider,
      apiKeyPresent: config.apiKeyPresent,
      configurationValid: config.configurationValid,
      apiKeyFingerprint: config.apiKeyFingerprint,
      apiKeyEnvironmentVariable: config.apiKeyEnvironmentVariable,
    }),
  );
  return config;
};

const routingError = (
  statusCode,
  message,
  errorCode,
  providerDiagnostics = null,
) => {
  const error = new ApiError(statusCode, message, [], errorCode);
  if (providerDiagnostics) error.providerDiagnostics = providerDiagnostics;
  return error;
};

const sanitizeProviderMessage = message => {
  const apiKey = getGoogleApiKey();
  let sanitized = String(message || "");
  if (apiKey) sanitized = sanitized.replaceAll(apiKey, "[REDACTED_API_KEY]");
  return sanitized
    .replace(/\bAIza[\w-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/https?:\/\/\S+/gi, "[REDACTED_URL]")
    .replace(
      /-?\d{1,3}(?:\.\d+)?\s*,\s*-?\d{1,3}(?:\.\d+)?/g,
      "[REDACTED_COORDINATES]",
    )
    .slice(0, 2000);
};

const sanitizeProviderError = (value, depth = 0, fieldName = "") => {
  if (/(api.?key|token|secret|authorization|credential)/i.test(fieldName)) {
    return "[REDACTED]";
  }
  if (depth > 8) return "[TRUNCATED]";
  if (typeof value === "string") return sanitizeProviderMessage(value);
  if (Array.isArray(value)) {
    return value
      .slice(0, 32)
      .map(item => sanitizeProviderError(item, depth + 1));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 64)
        .map(([key, item]) => [
          key,
          sanitizeProviderError(item, depth + 1, key),
        ]),
    );
  }
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return value;
  }
  return undefined;
};

const logRoutingFailure = (requestId, errorCode, details = {}) => {
  console.error(
    JSON.stringify({
      level: "error",
      event: "delivery_route_calculation_failed",
      provider: "google",
      requestId: requestId || null,
      errorCode,
      ...details,
    }),
  );
};

const toLatLng = (location, label) => {
  const point = normalizeGeoPoint(location);
  if (!point) {
    throw new ApiError(
      400,
      `${label} coordinates are invalid or unavailable`,
      [],
      "INVALID_COORDINATES",
    );
  }
  return {
    latitude: point.coordinates[1],
    longitude: point.coordinates[0],
  };
};

const makeCacheKey = (keyFingerprint, origin, destination) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        provider: "google",
        keyFingerprint,
        origin: [origin.latitude, origin.longitude],
        destination: [destination.latitude, destination.longitude],
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_UNAWARE",
      }),
    )
    .digest("hex");

const cachedRoute = (key, origin, destination) => {
  const cached = routeCache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    routeCache.delete(key);
    return null;
  }
  return {
    distanceMeters: cached.distanceMeters,
    distanceKm: cached.distanceMeters / 1000,
    durationSeconds: cached.durationSeconds,
    encodedPolyline: cached.encodedPolyline,
    providerHttpStatus: cached.providerHttpStatus,
    origin: {
      type: "Point",
      coordinates: [origin.longitude, origin.latitude],
    },
    destination: {
      type: "Point",
      coordinates: [destination.longitude, destination.latitude],
    },
    calculatedAt: cached.calculatedAt,
    provider: "google",
  };
};

const cacheRoute = (key, route) => {
  if (routeCache.size >= ROUTE_CACHE_MAX_ENTRIES) {
    const oldestKey = routeCache.keys().next().value;
    if (oldestKey) routeCache.delete(oldestKey);
  }
  routeCache.set(key, {
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    encodedPolyline: route.encodedPolyline,
    providerHttpStatus: route.providerHttpStatus,
    calculatedAt: route.calculatedAt,
    expiresAt: Date.now() + ROUTE_CACHE_TTL_MS,
  });
};

const delay = milliseconds =>
  new Promise(resolve => setTimeout(resolve, milliseconds));

const withRoutingConcurrencyLimit = async task => {
  if (activeRoutingRequests >= MAX_ACTIVE_ROUTING_REQUESTS) {
    if (routingQueue.length >= MAX_QUEUED_ROUTING_REQUESTS) {
      throw routingError(
        503,
        "Delivery routing is busy; please retry shortly",
        "ROUTING_PROVIDER_UNAVAILABLE",
      );
    }
    await new Promise(resolve => routingQueue.push(resolve));
  }
  activeRoutingRequests += 1;
  try {
    return await task();
  } finally {
    activeRoutingRequests -= 1;
    routingQueue.shift()?.();
  }
};

const isTransientStatus = status =>
  status === 408 || (status >= 500 && status <= 599);

const fetchGoogleRoute = async ({ apiKey, requestBody }) => {
  for (let attempt = 1; attempt <= MAX_TRANSIENT_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(GOOGLE_ROUTES_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": GOOGLE_ROUTES_FIELD_MASK,
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
      });
      if (
        isTransientStatus(response.status) &&
        attempt < MAX_TRANSIENT_ATTEMPTS
      ) {
        await delay(RETRY_DELAY_MS * attempt);
        continue;
      }
      return response;
    } catch (error) {
      if (attempt < MAX_TRANSIENT_ATTEMPTS) {
        await delay(RETRY_DELAY_MS * attempt);
        continue;
      }
      const timedOut =
        error?.name === "TimeoutError" || error?.name === "AbortError";
      throw routingError(
        503,
        timedOut
          ? "Delivery routing timed out"
          : "Delivery routing service is temporarily unavailable",
        timedOut ? "ROUTING_TIMEOUT" : "ROUTING_PROVIDER_UNAVAILABLE",
        {
          providerHttpStatus: null,
          googleErrorCode: timedOut ? "DEADLINE_EXCEEDED" : "NETWORK_ERROR",
          sanitizedProviderMessage: null,
        },
      );
    }
  }
  throw routingError(
    503,
    "Delivery routing service is temporarily unavailable",
    "ROUTING_PROVIDER_UNAVAILABLE",
    {
      providerHttpStatus: null,
      googleErrorCode: "UNAVAILABLE",
      sanitizedProviderMessage: null,
    },
  );
};

const parseProviderResponse = async response => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

const normalizeGoogleCode = value =>
  String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "_")
    .slice(0, 64);

const getGoogleErrorDetails = (payload, httpStatus) => {
  const googleError = payload?.error || {};
  const details = Array.isArray(googleError.details) ? googleError.details : [];
  const reasons = details
    .map(detail => detail?.reason || detail?.metadata?.reason)
    .filter(Boolean)
    .map(normalizeGoogleCode);
  const googleStatus = normalizeGoogleCode(googleError.status);
  const rawMessage = sanitizeProviderMessage(googleError.message);
  const lowerMessage = rawMessage.toLowerCase();
  const hasReason = (...expected) =>
    reasons.some(reason => expected.includes(reason));
  const applicationRestrictionReasons = [
    "API_KEY_IP_ADDRESS_BLOCKED",
    "API_KEY_HTTP_REFERRER_BLOCKED",
    "API_KEY_ANDROID_APP_BLOCKED",
    "API_KEY_IOS_APP_BLOCKED",
  ];
  const apiRestrictionReasons = [
    "API_KEY_SERVICE_BLOCKED",
    "API_KEY_API_TARGET_BLOCKED",
  ];
  const describesApplicationRestriction =
    /application restriction|ip address (restriction|blocked)|http referrer restriction|android app restriction|ios app restriction/i.test(
      rawMessage,
    );
  const describesApiRestriction =
    /api restriction|service restriction|not permitted for this api/i.test(
      rawMessage,
    );

  let errorCode = "ROUTING_PROVIDER_UNAVAILABLE";
  let diagnosticClassification = null;
  let statusCode = 503;
  let message = "Delivery routing service is temporarily unavailable";

  if (
    httpStatus === 408 ||
    googleStatus === "DEADLINE_EXCEEDED" ||
    lowerMessage.includes("timed out")
  ) {
    errorCode = "ROUTING_TIMEOUT";
    message = "Delivery routing timed out";
  } else if (
    httpStatus === 429 ||
    googleStatus === "RESOURCE_EXHAUSTED" ||
    hasReason("QUOTA_EXCEEDED", "RATE_LIMIT_EXCEEDED")
  ) {
    errorCode = "QUOTA_EXCEEDED";
    message = "Google Routes API quota is exceeded";
  } else if (
    hasReason("SERVICE_DISABLED") ||
    /routes api.{0,80}(not enabled|has not been used|disabled)/i.test(
      rawMessage,
    )
  ) {
    errorCode = "API_NOT_ENABLED";
    message = "Google Routes API is not enabled for this project";
  } else if (
    hasReason("BILLING_DISABLED", "BILLING_NOT_ACTIVE") ||
    /billing.{0,80}(disabled|not active|not enabled|inactive)/i.test(
      rawMessage,
    )
  ) {
    errorCode = "BILLING_NOT_ACTIVE";
    message = "Google Cloud billing is not active for this project";
  } else if (
    hasReason("API_KEY_INVALID", "INVALID_API_KEY") ||
    /api key not valid|invalid api key/i.test(rawMessage)
  ) {
    errorCode = "API_KEY_INVALID";
    message = "The Google Maps API key is invalid";
  } else if (
    hasReason(...applicationRestrictionReasons) ||
    describesApplicationRestriction
  ) {
    errorCode = "API_KEY_RESTRICTED";
    diagnosticClassification = "APPLICATION_RESTRICTION";
    message = "Google API key application restrictions prevent route calculation";
  } else if (
    hasReason(...apiRestrictionReasons) ||
    describesApiRestriction
  ) {
    errorCode = "API_KEY_RESTRICTED";
    diagnosticClassification = "API_RESTRICTION";
    message = "Google Maps API key restrictions prevent route calculation";
  } else if (googleStatus === "PERMISSION_DENIED" || httpStatus === 403) {
    errorCode = "PERMISSION_DENIED";
    if (hasReason("ACCESS_DENIED")) {
      diagnosticClassification = "ACCESS_DENIED_UNCLASSIFIED";
    }
    message = "Google Routes API permission was denied";
  } else if (googleStatus === "INVALID_ARGUMENT" || httpStatus === 400) {
    errorCode = "ROUTING_PROVIDER_UNAVAILABLE";
    message = "Google Routes API rejected the routing request";
  }

  const googleErrorCode =
    reasons[0] || googleStatus || (httpStatus ? `HTTP_${httpStatus}` : "UNKNOWN");
  return {
    errorCode,
    statusCode,
    message,
    diagnostics: {
      providerHttpStatus: Number.isInteger(httpStatus) ? httpStatus : null,
      googleErrorCode,
      sanitizedProviderMessage: rawMessage || null,
      diagnosticClassification,
      sanitizedGoogleError: sanitizeProviderError(googleError),
    },
  };
};

const throwGoogleProviderError = ({
  payload,
  httpStatus,
  requestId,
  forcedErrorCode,
}) => {
  const mapped = getGoogleErrorDetails(payload, httpStatus);
  if (forcedErrorCode) {
    mapped.errorCode = forcedErrorCode;
    if (forcedErrorCode === "NO_ROUTE_FOUND") {
      mapped.diagnostics.googleErrorCode = forcedErrorCode;
    }
    mapped.message =
      forcedErrorCode === "NO_ROUTE_FOUND"
        ? "No driving route is available for this delivery address"
        : "Google Routes API returned an invalid route response";
    mapped.statusCode = forcedErrorCode === "NO_ROUTE_FOUND" ? 422 : 503;
  }
  logRoutingFailure(requestId, mapped.errorCode, mapped.diagnostics);
  throw routingError(
    mapped.statusCode,
    mapped.message,
    mapped.errorCode,
    mapped.diagnostics,
  );
};

const parseDurationSeconds = duration => {
  if (typeof duration !== "string") return null;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(duration.trim());
  if (!match) return null;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
};

const fetchAndValidateRoute = async ({
  apiKey,
  requestBody,
  origin,
  destination,
  requestId,
}) => {
  let response;
  try {
    response = await fetchGoogleRoute({ apiKey, requestBody });
  } catch (error) {
    logRoutingFailure(
      requestId,
      error.errorCode || "ROUTING_PROVIDER_UNAVAILABLE",
      error.providerDiagnostics || {},
    );
    throw error;
  }

  const payload = await parseProviderResponse(response);
  if (!response.ok || payload?.error) {
    throwGoogleProviderError({
      payload,
      httpStatus: response.status,
      requestId,
    });
  }

  if (Array.isArray(payload?.routes) && payload.routes.length === 0) {
    throwGoogleProviderError({
      payload,
      httpStatus: response.status,
      requestId,
      forcedErrorCode: "NO_ROUTE_FOUND",
    });
  }

  const route = Array.isArray(payload?.routes) ? payload.routes[0] : null;
  const durationSeconds = parseDurationSeconds(route?.duration);
  if (
    !route ||
    !Number.isFinite(route.distanceMeters) ||
    route.distanceMeters < 0 ||
    durationSeconds === null ||
    (route.polyline?.encodedPolyline !== undefined &&
      typeof route.polyline.encodedPolyline !== "string")
  ) {
    throwGoogleProviderError({
      payload: {
        error: {
          status: "INVALID_RESPONSE",
          message: "Google Routes API returned an invalid route response",
        },
      },
      httpStatus: response.status,
      requestId,
      forcedErrorCode: "ROUTING_PROVIDER_UNAVAILABLE",
    });
  }

  return {
    distanceMeters: route.distanceMeters,
    durationSeconds,
    encodedPolyline: route.polyline?.encodedPolyline || null,
    providerHttpStatus: response.status,
    origin: {
      type: "Point",
      coordinates: [origin.longitude, origin.latitude],
    },
    destination: {
      type: "Point",
      coordinates: [destination.longitude, destination.latitude],
    },
    calculatedAt: new Date(),
    provider: "google",
  };
};

export const calculateRoadRoute = async ({
  origin: rawOrigin,
  destination: rawDestination,
  requestId,
}) => {
  const origin = toLatLng(rawOrigin, "Vendor pickup");
  const destination = toLatLng(rawDestination, "Delivery address");
  const config = getRoutingRuntimeConfig();
  if (config.provider !== "google") {
    throw routingError(
      503,
      "The configured delivery routing provider is unsupported",
      "ROUTING_PROVIDER_UNSUPPORTED",
    );
  }

  const apiKey = getGoogleApiKey();
  if (isPlaceholderGoogleApiKey(apiKey)) {
    throw routingError(
      503,
      "Delivery routing is not configured",
      "ROUTING_NOT_CONFIGURED",
      {
        providerHttpStatus: null,
        googleErrorCode: apiKey
          ? "PLACEHOLDER_API_KEY"
          : "MISSING_API_KEY",
        sanitizedProviderMessage: null,
      },
    );
  }

  const keyFingerprint = createHash("sha256").update(apiKey).digest("hex");
  const cacheKey = makeCacheKey(keyFingerprint, origin, destination);
  const cached = cachedRoute(cacheKey, origin, destination);
  if (cached) return cached;

  const requestBody = {
    origin: {
      location: {
        latLng: {
          latitude: origin.latitude,
          longitude: origin.longitude,
        },
      },
    },
    destination: {
      location: {
        latLng: {
          latitude: destination.latitude,
          longitude: destination.longitude,
        },
      },
    },
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
    units: "METRIC",
  };

  let pending = inFlightRoutes.get(cacheKey);
  if (!pending) {
    pending = withRoutingConcurrencyLimit(() =>
      fetchAndValidateRoute({
        apiKey,
        requestBody,
        origin,
        destination,
        requestId,
      }),
    )
      .then(route => {
        cacheRoute(cacheKey, route);
        return route;
      })
      .finally(() => inFlightRoutes.delete(cacheKey));
    inFlightRoutes.set(cacheKey, pending);
  }

  const route = await pending;
  return {
    distanceMeters: route.distanceMeters,
    distanceKm: route.distanceMeters / 1000,
    durationSeconds: route.durationSeconds,
    encodedPolyline: route.encodedPolyline,
    providerHttpStatus: route.providerHttpStatus,
    origin: {
      type: "Point",
      coordinates: [origin.longitude, origin.latitude],
    },
    destination: {
      type: "Point",
      coordinates: [destination.longitude, destination.latitude],
    },
    calculatedAt: route.calculatedAt,
    provider: "google",
  };
};
