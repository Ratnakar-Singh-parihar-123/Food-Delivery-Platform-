import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
  calculateRoadRoute,
  getRoutingRuntimeConfig,
  logRoutingStartupDiagnostics,
} from "../services/deliveryRouteService.js";

const originalFetch = globalThis.fetch;
const originalProvider = process.env.ROUTING_PROVIDER;
const originalApiKey = process.env.GOOGLE_MAPS_API_KEY;
const originalConsoleError = console.error;
const originalConsoleInfo = console.info;
const originalConsoleWarn = console.warn;
const diagnosticLogs = [];
const startupLogs = [];
const testApiKey = "test-google-routes-key";
const point = (longitude, latitude) => ({
  type: "Point",
  coordinates: [longitude, latitude],
});
const googleRouteResponse = (
  distanceMeters = 2750.25,
  duration = "420.5s",
) => ({
  routes: [
    {
      distanceMeters,
      duration,
      polyline: { encodedPolyline: "encoded-route" },
    },
  ],
});
const response = (status = 200, payload = googleRouteResponse()) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => payload,
});
const calculate = (
  longitude = 77.4126,
  latitude = 23.2599,
  destination = point(77.438, 23.28),
) =>
  calculateRoadRoute({
    origin: point(longitude, latitude),
    destination,
    requestId: "google-route-unit-test",
  });
const errorPayload = (status, reason, message) => ({
  error: {
    code: status === "RESOURCE_EXHAUSTED" ? 429 : 403,
    status,
    message,
    details: reason
      ? [
          {
            "@type": "type.googleapis.com/google.rpc.ErrorInfo",
            reason,
            domain: "googleapis.com",
          },
        ]
      : [],
  },
});

try {
  process.env.ROUTING_PROVIDER = "google";
  process.env.GOOGLE_MAPS_API_KEY = testApiKey;
  console.error = (...args) => diagnosticLogs.push(args.join(" "));
  console.info = (...args) => startupLogs.push(args.join(" "));
  console.warn = (...args) => startupLogs.push(args.join(" "));

  const validConfig = getRoutingRuntimeConfig();
  assert.equal(validConfig.provider, "google");
  assert.equal(validConfig.apiKeyPresent, true);
  assert.equal(validConfig.configurationValid, true);
  assert.match(validConfig.apiKeyFingerprint, /^[a-f0-9]{12}$/);
  assert.notEqual(validConfig.apiKeyFingerprint, testApiKey);
  assert.equal(validConfig.method, "POST");
  assert.equal(validConfig.travelMode, "DRIVE");
  assert.equal(validConfig.routingPreference, "TRAFFIC_UNAWARE");
  logRoutingStartupDiagnostics();
  assert.equal(startupLogs.length, 1);
  assert.equal(startupLogs[0].includes(testApiKey), false);

  let fetchCalls = 0;
  let request;
  globalThis.fetch = async (url, options) => {
    fetchCalls += 1;
    request = { url: new URL(url), options };
    return response();
  };

  const route = await calculate();
  assert.equal(route.distanceMeters, 2750.25);
  assert.equal(route.distanceKm, 2.75025);
  assert.equal(route.durationSeconds, 420.5);
  assert.equal(route.encodedPolyline, "encoded-route");
  assert.equal(route.providerHttpStatus, 200);
  assert.equal(route.provider, "google");
  assert.deepEqual(route.origin.coordinates, [77.4126, 23.2599]);
  assert.equal(
    request.url.href,
    "https://routes.googleapis.com/directions/v2:computeRoutes",
  );
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers["Content-Type"], "application/json");
  assert.equal(request.options.headers["X-Goog-Api-Key"], testApiKey);
  assert.equal(
    request.options.headers["X-Goog-FieldMask"],
    "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
  );
  const requestBody = JSON.parse(request.options.body);
  assert.deepEqual(requestBody.origin.location.latLng, {
    latitude: 23.2599,
    longitude: 77.4126,
  });
  assert.deepEqual(requestBody.destination.location.latLng, {
    latitude: 23.28,
    longitude: 77.438,
  });
  assert.equal(requestBody.travelMode, "DRIVE");
  assert.equal(requestBody.routingPreference, "TRAFFIC_UNAWARE");
  assert.equal(requestBody.units, "METRIC");

  const cachedRoute = await calculate();
  assert.equal(cachedRoute.distanceMeters, 2750.25);
  assert.equal(fetchCalls, 1, "validated routes are cached briefly");
  await calculate(77.4127, 23.2599);
  await calculate(77.4126, 23.2599, point(77.439, 23.28));
  assert.equal(fetchCalls, 3, "changed coordinates use distinct cache entries");
  process.env.GOOGLE_MAPS_API_KEY = `${testApiKey}-rotated`;
  await calculate();
  assert.equal(fetchCalls, 4, "a rotated key cannot use a prior cache entry");
  process.env.GOOGLE_MAPS_API_KEY = testApiKey;

  process.env.GOOGLE_MAPS_API_KEY = "your_google_maps_key";
  const placeholderConfig = getRoutingRuntimeConfig();
  assert.equal(placeholderConfig.apiKeyPresent, true);
  assert.equal(placeholderConfig.configurationValid, false);
  let fetchedWithPlaceholder = false;
  globalThis.fetch = async () => {
    fetchedWithPlaceholder = true;
    return response();
  };
  await assert.rejects(calculate(), error =>
    error.statusCode === 503 &&
    error.errorCode === "ROUTING_NOT_CONFIGURED" &&
    error.providerDiagnostics?.googleErrorCode === "PLACEHOLDER_API_KEY",
  );
  assert.equal(fetchedWithPlaceholder, false);
  process.env.GOOGLE_MAPS_API_KEY = testApiKey;

  const originalEnvironment = {
    provider: process.env.ROUTING_PROVIDER,
    apiKey: process.env.GOOGLE_MAPS_API_KEY,
  };

  delete process.env.ROUTING_PROVIDER;
  delete process.env.GOOGLE_MAPS_API_KEY;
  const missingConfig = getRoutingRuntimeConfig();
  assert.equal(missingConfig.provider, "google");
  assert.equal(missingConfig.apiKeyPresent, false);
  assert.equal(missingConfig.configurationValid, false);
  logRoutingStartupDiagnostics();
  assert.equal(JSON.parse(startupLogs.at(-1)).apiKeyPresent, false);
  let fetchedWithoutKey = false;
  globalThis.fetch = async () => {
    fetchedWithoutKey = true;
    return response();
  };
  await assert.rejects(calculate(), error =>
    error.statusCode === 503 &&
    error.errorCode === "ROUTING_NOT_CONFIGURED",
  );
  assert.equal(fetchedWithoutKey, false);

  process.env.ROUTING_PROVIDER = "osrm";
  process.env.GOOGLE_MAPS_API_KEY = testApiKey;
  assert.equal(getRoutingRuntimeConfig().configurationValid, false);
  await assert.rejects(calculate(), error =>
    error.statusCode === 503 &&
    error.errorCode === "ROUTING_PROVIDER_UNSUPPORTED",
  );
  process.env.ROUTING_PROVIDER = "google";
  process.env.GOOGLE_MAPS_API_KEY = testApiKey;

  await assert.rejects(
    calculateRoadRoute({
      origin: point(0, 0),
      destination: point(77.438, 23.28),
    }),
    error =>
      error.statusCode === 400 &&
      error.errorCode === "INVALID_COORDINATES",
  );
  await assert.rejects(
    calculateRoadRoute({
      origin: point(77.4, 23.2),
      destination: null,
    }),
    error =>
      error.statusCode === 400 &&
      error.errorCode === "INVALID_COORDINATES",
  );

  const expectProviderError = async ({
    status,
    payload,
    expectedCode,
    longitude,
    requestCount = 1,
  }) => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return response(status, payload);
    };
    await assert.rejects(calculate(longitude, 24.5), error =>
      error.errorCode === expectedCode &&
      error.providerDiagnostics?.providerHttpStatus === status,
    );
    assert.equal(calls, requestCount);
  };

  await expectProviderError({
    status: 403,
    payload: errorPayload(
      "PERMISSION_DENIED",
      "SERVICE_DISABLED",
      "Routes API has not been used in this project",
    ),
    expectedCode: "API_NOT_ENABLED",
    longitude: 78.01,
  });
  await expectProviderError({
    status: 403,
    payload: errorPayload(
      "FAILED_PRECONDITION",
      "BILLING_DISABLED",
      "Billing is not active for this project",
    ),
    expectedCode: "BILLING_NOT_ACTIVE",
    longitude: 78.02,
  });
  await expectProviderError({
    status: 403,
    payload: errorPayload(
      "INVALID_ARGUMENT",
      "API_KEY_INVALID",
      `API key not valid: ${testApiKey} at 18.5,73.8 https://private.test`,
    ),
    expectedCode: "API_KEY_INVALID",
    longitude: 78.03,
  });
  await expectProviderError({
    status: 403,
    payload: errorPayload(
      "PERMISSION_DENIED",
      "API_KEY_SERVICE_BLOCKED",
      "API key is not allowed to use this API",
    ),
    expectedCode: "API_KEY_RESTRICTED",
    longitude: 78.04,
  });
  await expectProviderError({
    status: 403,
    payload: errorPayload(
      "PERMISSION_DENIED",
      "API_KEY_IP_ADDRESS_BLOCKED",
      "API key is not allowed from this source",
    ),
    expectedCode: "API_KEY_RESTRICTED",
    longitude: 78.041,
  });
  let unknownAccessDenied;
  globalThis.fetch = async () =>
    response(403, {
      error: {
        code: 403,
        status: "PERMISSION_DENIED",
        message: "Permission denied on the service.",
        details: [
          {
            "@type": "type.googleapis.com/google.rpc.ErrorInfo",
            reason: "ACCESS_DENIED",
            domain: "googleapis.com",
            metadata: {
              service: "routes.googleapis.com",
              consumer: "projects/123456789",
              apiKey: testApiKey,
              activationUrl: "https://console.example.invalid/setup",
            },
          },
        ],
      },
    });
  await assert.rejects(calculate(78.042, 24.5), error => {
    unknownAccessDenied = error.providerDiagnostics;
    return error.errorCode === "PERMISSION_DENIED" &&
      error.providerDiagnostics?.diagnosticClassification ===
        "ACCESS_DENIED_UNCLASSIFIED";
  });
  assert.equal(unknownAccessDenied.providerHttpStatus, 403);
  assert.equal(unknownAccessDenied.googleErrorCode, "ACCESS_DENIED");
  assert.equal(
    unknownAccessDenied.sanitizedGoogleError.details[0].reason,
    "ACCESS_DENIED",
  );
  assert.equal(
    unknownAccessDenied.sanitizedGoogleError.details[0].metadata.service,
    "routes.googleapis.com",
  );
  assert.equal(
    unknownAccessDenied.sanitizedGoogleError.details[0].metadata.consumer,
    "projects/123456789",
  );
  assert.equal(
    unknownAccessDenied.sanitizedGoogleError.details[0].metadata.apiKey,
    "[REDACTED]",
  );
  assert.equal(
    unknownAccessDenied.sanitizedGoogleError.details[0].metadata.activationUrl,
    "[REDACTED_URL]",
  );
  await expectProviderError({
    status: 403,
    payload: errorPayload(
      "PERMISSION_DENIED",
      null,
      "The caller does not have permission",
    ),
    expectedCode: "PERMISSION_DENIED",
    longitude: 78.05,
  });
  assert.equal(
    diagnosticLogs.join("\n").includes(testApiKey),
    false,
    "provider logs never contain the API key",
  );
  assert.equal(
    diagnosticLogs.join("\n").includes("18.5,73.8"),
    false,
    "provider logs never contain coordinates",
  );
  assert.equal(
    diagnosticLogs.join("\n").includes("private.test"),
    false,
    "provider logs never contain provider URLs",
  );

  await expectProviderError({
    status: 429,
    payload: errorPayload(
      "RESOURCE_EXHAUSTED",
      "QUOTA_EXCEEDED",
      "Routes API quota exceeded",
    ),
    expectedCode: "QUOTA_EXCEEDED",
    longitude: 78.06,
  });
  await expectProviderError({
    status: 200,
    payload: { routes: [] },
    expectedCode: "NO_ROUTE_FOUND",
    longitude: 78.07,
  });
  await expectProviderError({
    status: 200,
    payload: { routes: [{ distanceMeters: 100, duration: "invalid" }] },
    expectedCode: "ROUTING_PROVIDER_UNAVAILABLE",
    longitude: 78.08,
  });

  await expectProviderError({
    status: 503,
    payload: {
      error: {
        status: "UNAVAILABLE",
        message: "Temporary provider failure",
      },
    },
    expectedCode: "ROUTING_PROVIDER_UNAVAILABLE",
    longitude: 78.09,
    requestCount: 2,
  });
  await expectProviderError({
    status: 408,
    payload: { error: { status: "DEADLINE_EXCEEDED" } },
    expectedCode: "ROUTING_TIMEOUT",
    longitude: 78.1,
    requestCount: 2,
  });

  let timeoutCalls = 0;
  globalThis.fetch = async () => {
    timeoutCalls += 1;
    const error = new Error("request timed out");
    error.name = "TimeoutError";
    throw error;
  };
  await assert.rejects(calculate(78.11, 24.5), error =>
    error.statusCode === 503 &&
    error.errorCode === "ROUTING_TIMEOUT" &&
    error.providerDiagnostics?.googleErrorCode === "DEADLINE_EXCEEDED",
  );
  assert.equal(timeoutCalls, 2);

  let receivedRequest;
  const providerServer = createServer(async (request, responseWriter) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    receivedRequest = {
      method: request.method,
      path: request.url,
      fieldMask: request.headers["x-goog-fieldmask"],
      apiKey: request.headers["x-goog-api-key"],
      body: JSON.parse(body),
    };
    responseWriter.writeHead(200, { "Content-Type": "application/json" });
    responseWriter.end(
      JSON.stringify({
        routes: [
          {
            distanceMeters: 1876,
            duration: "215s",
            polyline: { encodedPolyline: "local-route" },
          },
        ],
      }),
    );
  });
  await new Promise(resolve => providerServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = providerServer.address();
    globalThis.fetch = (url, options) => {
      const requestUrl = new URL(url);
      return originalFetch(
        new URL(
          `${requestUrl.pathname}${requestUrl.search}`,
          `http://127.0.0.1:${address.port}`,
        ),
        options,
      );
    };
    const route = await calculate(76.1111, 24.1111, point(76.2222, 24.2222));
    assert.equal(route.distanceMeters, 1876);
    assert.equal(route.durationSeconds, 215);
    assert.equal(route.encodedPolyline, "local-route");
    assert.equal(receivedRequest.method, "POST");
    assert.equal(receivedRequest.apiKey, testApiKey);
    assert.deepEqual(receivedRequest.body.origin.location.latLng, {
      latitude: 24.1111,
      longitude: 76.1111,
    });
    assert.match(
      receivedRequest.path,
      /^\/directions\/v2:computeRoutes$/,
    );
  } finally {
    await new Promise((resolve, reject) =>
      providerServer.close(error => (error ? reject(error) : resolve())),
    );
  }

  let releaseRequest;
  let concurrentCalls = 0;
  globalThis.fetch = async () => {
    concurrentCalls += 1;
    return new Promise(resolve => {
      releaseRequest = () => resolve(response());
    });
  };
  const firstConcurrent = calculate(79.61, 24.61);
  const secondConcurrent = calculate(79.61, 24.61);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(concurrentCalls, 1, "identical pending routes share one request");
  releaseRequest();
  await Promise.all([firstConcurrent, secondConcurrent]);

  console.log("Google Routes configuration and service tests passed");
} finally {
  globalThis.fetch = originalFetch;
  console.error = originalConsoleError;
  console.info = originalConsoleInfo;
  console.warn = originalConsoleWarn;
  if (originalProvider === undefined) delete process.env.ROUTING_PROVIDER;
  else process.env.ROUTING_PROVIDER = originalProvider;
  if (originalApiKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
  else process.env.GOOGLE_MAPS_API_KEY = originalApiKey;
}
