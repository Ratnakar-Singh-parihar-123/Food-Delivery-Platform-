import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Admin from "../models/admin.js";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import financialConfigurationRoutes from "../routes/adminFinancialConfigurationRoutes.js";
import { errorHandler } from "../middleware/error.js";
import {
  calculateOrderFinancialSnapshot,
  getFinancialSettingsAt,
} from "../services/financialConfigurationService.js";
import {
  isAutomaticCancellationRefundEnabled,
} from "../services/orderFinancialService.js";
import { getEffectiveCodStatus } from "../services/vendorOperationsService.js";

const originalRoutingProvider = process.env.ROUTING_PROVIDER;
const originalGoogleApiKey = process.env.GOOGLE_MAPS_API_KEY;
process.env.JWT_ADMIN_SECRET = "financial-configuration-integration-secret";
process.env.NODE_ENV = "test";
process.env.ROUTING_PROVIDER = "google";

const mongo = await MongoMemoryServer.create();
const databaseName = "financial_configuration_test";
await mongoose.connect(mongo.getUri(databaseName));
const originalFetch = globalThis.fetch;
const testGoogleApiKey = "admin-diagnostic-google-key";

const app = express();
app.use(express.json());
app.use("/admin/financial-config", financialConfigurationRoutes);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");

try {
  await new Promise((resolve) => server.once("listening", resolve));
  await FinancialConfiguration.syncIndexes();

  const admin = await Admin.create({
    firstName: "Finance",
    lastName: "Tester",
    email: "finance-config@example.test",
    password: "integration-test-password",
    role: "finance_admin",
    isActive: true,
  });
  const token = jwt.sign(
    { id: String(admin._id), type: "admin" },
    process.env.JWT_ADMIN_SECRET,
    {
      issuer: "food-delivery-platform",
      audience: "admin-panel",
    },
  );
  const baseUrl = `http://127.0.0.1:${server.address().port}/admin/financial-config`;
  const request = (method, body, requestToken = token, url = baseUrl) =>
    globalThis.fetch(url, {
      method,
      headers: {
        ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  const unauthenticated = await request("GET", undefined, "");
  assert.equal(unauthenticated.status, 401);
  const supportAdmin = await Admin.create({
    firstName: "Support",
    email: "support-config@example.test",
    password: "integration-test-password",
    role: "support_admin",
    isActive: true,
  });
  const supportToken = jwt.sign(
    { id: String(supportAdmin._id), type: "admin" },
    process.env.JWT_ADMIN_SECRET,
    {
      issuer: "food-delivery-platform",
      audience: "admin-panel",
    },
  );
  const forbidden = await request("GET", undefined, supportToken);
  assert.equal(forbidden.status, 403);

  const diagnosticUrl = `${baseUrl}/routing-diagnostic`;
  const unauthenticatedDiagnostic = await request(
    "POST",
    {
      origin: { latitude: 18.5, longitude: 73.8 },
      destination: { latitude: 18.51, longitude: 73.81 },
    },
    "",
    diagnosticUrl,
  );
  assert.equal(unauthenticatedDiagnostic.status, 401);
  const forbiddenDiagnostic = await request(
    "POST",
    {
      origin: { latitude: 18.5, longitude: 73.8 },
      destination: { latitude: 18.51, longitude: 73.81 },
    },
    supportToken,
    diagnosticUrl,
  );
  assert.equal(forbiddenDiagnostic.status, 403);

  const invalidDiagnostic = await request(
    "POST",
    {
      origin: { latitude: "invalid", longitude: 73.8 },
      destination: { latitude: 18.51, longitude: 73.81 },
    },
    token,
    diagnosticUrl,
  );
  assert.equal(invalidDiagnostic.status, 400);
  assert.equal(
    (await invalidDiagnostic.json()).errorCode,
    "ROUTING_INVALID_REQUEST",
  );

  delete process.env.GOOGLE_MAPS_API_KEY;
  const missingKeyDiagnostic = await request(
    "POST",
    {
      origin: { latitude: 18.5, longitude: 73.8 },
      destination: { latitude: 18.51, longitude: 73.81 },
    },
    token,
    diagnosticUrl,
  );
  assert.equal(missingKeyDiagnostic.status, 503);
  const missingKeyBody = await missingKeyDiagnostic.json();
  assert.equal(missingKeyBody.errorCode, "ROUTING_NOT_CONFIGURED");
  assert.equal(missingKeyBody.diagnostics.provider, "google");
  assert.equal(missingKeyBody.diagnostics.apiKeyPresent, false);
  assert.equal(missingKeyBody.diagnostics.configurationValid, false);
  assert.equal(
    missingKeyBody.diagnostics.configurationValidationStatus,
    "invalid",
  );
  assert.match(
    missingKeyDiagnostic.headers.get("x-request-id"),
    /^[0-9a-f-]{36}$/i,
  );

  process.env.GOOGLE_MAPS_API_KEY = testGoogleApiKey;
  let routingRequest;
  let simulateProviderFailure = false;
  globalThis.fetch = async (url, options) => {
    if (
      String(url) ===
      "https://routes.googleapis.com/directions/v2:computeRoutes"
    ) {
      routingRequest = { url: new URL(url), options };
      return {
        ok: !simulateProviderFailure,
        status: simulateProviderFailure ? 403 : 200,
        json: async () =>
          simulateProviderFailure
            ? {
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
                    },
                  },
                ],
                },
              }
            : {
                routes: [
                  {
                    distanceMeters: 1234.5,
                    duration: "300.25s",
                    polyline: { encodedPolyline: "diagnostic-route" },
                  },
                ],
              },
      };
    }
    return originalFetch(url, options);
  };
  const diagnosticResponse = await request(
    "POST",
    {
      origin: { latitude: 18.5, longitude: 73.8 },
      destination: { latitude: 18.51, longitude: 73.81 },
    },
    token,
    diagnosticUrl,
  );
  assert.equal(diagnosticResponse.status, 200);
  const diagnostic = await diagnosticResponse.json();
  assert.match(
    diagnosticResponse.headers.get("x-request-id"),
    /^[0-9a-f-]{36}$/i,
  );
  assert.equal(diagnostic.data.provider, "google");
  assert.equal(diagnostic.data.apiKeyPresent, true);
  assert.equal(diagnostic.data.configurationValid, true);
  assert.match(diagnostic.data.apiKeyFingerprint, /^[a-f0-9]{12}$/);
  assert.equal(diagnostic.data.configurationValidationStatus, "valid");
  assert.equal(
    diagnostic.data.apiKeyEnvironmentVariable,
    "GOOGLE_MAPS_API_KEY",
  );
  assert.equal(diagnostic.data.method, "POST");
  assert.equal(diagnostic.data.travelMode, "DRIVE");
  assert.equal(diagnostic.data.routingPreference, "TRAFFIC_UNAWARE");
  assert.equal(
    diagnostic.data.routePath,
    "/directions/v2:computeRoutes",
  );
  assert.equal(diagnostic.data.googleResponseStatus, 200);
  assert.equal(diagnostic.data.googleErrorCode, null);
  assert.equal(diagnostic.data.requestId, diagnosticResponse.headers.get("x-request-id"));
  assert.equal(diagnostic.data.distanceMeters, 1234.5);
  assert.equal(diagnostic.data.distanceKm, 1.2345);
  assert.equal(diagnostic.data.durationSeconds, 300.25);
  assert.equal(Object.hasOwn(diagnostic.data, "apiKey"), false);
  assert.equal(JSON.stringify(diagnostic).includes(testGoogleApiKey), false);
  assert.equal(JSON.stringify(diagnostic).includes("18.5"), false);
  assert.equal(
    routingRequest.url.href,
    "https://routes.googleapis.com/directions/v2:computeRoutes",
  );
  assert.equal(routingRequest.options.method, "POST");
  assert.equal(
    routingRequest.options.headers["X-Goog-Api-Key"],
    testGoogleApiKey,
  );
  assert.equal(
    routingRequest.options.headers["X-Goog-FieldMask"],
    "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
  );
  assert.deepEqual(
    JSON.parse(routingRequest.options.body).origin.location.latLng,
    { latitude: 18.5, longitude: 73.8 },
  );

  simulateProviderFailure = true;
  const providerDiagnosticFailure = await request(
    "POST",
    {
      origin: { latitude: 18.5, longitude: 73.8 },
      destination: { latitude: 18.52, longitude: 73.82 },
    },
    token,
    diagnosticUrl,
  );
  assert.equal(providerDiagnosticFailure.status, 503);
  const providerDiagnosticBody = await providerDiagnosticFailure.json();
  assert.equal(
    providerDiagnosticBody.diagnostics.googleResponseStatus,
    403,
  );
  assert.equal(
    providerDiagnosticBody.diagnostics.googleErrorCode,
    "ACCESS_DENIED",
  );
  assert.equal(
    providerDiagnosticBody.diagnostics.diagnosticClassification,
    "ACCESS_DENIED_UNCLASSIFIED",
  );
  assert.equal(
    providerDiagnosticBody.diagnostics.googleError.status,
    "PERMISSION_DENIED",
  );
  assert.equal(
    providerDiagnosticBody.diagnostics.googleError.details[0].reason,
    "ACCESS_DENIED",
  );
  assert.equal(
    providerDiagnosticBody.diagnostics.googleError.details[0].metadata.service,
    "routes.googleapis.com",
  );
  assert.equal(
    providerDiagnosticBody.diagnostics.googleError.details[0].metadata.consumer,
    "projects/123456789",
  );
  assert.equal(JSON.stringify(providerDiagnosticBody).includes("18.5"), false);
  assert.equal(
    JSON.stringify(providerDiagnosticBody).includes("routes.google.invalid"),
    false,
  );
  assert.equal(
    JSON.stringify(providerDiagnosticBody).includes(testGoogleApiKey),
    false,
  );

  const initialResponse = await request("GET");
  assert.equal(initialResponse.status, 200);
  assert.match(initialResponse.headers.get("cache-control"), /no-store/);
  const initial = await initialResponse.json();
  assert.equal(initial.data.active.version, null);

  const firstSave = await request("PUT", {
    settings: {
      deliveryBaseFeePaise: 3000,
      deliveryPerKmPaise: 400,
      deliveryMinimumFeePaise: 3500,
      packagingFeePaise: 800,
      platformFeePaise: 250,
      foodOrderCommission: { enabled: true, rateBps: 1800 },
    },
    reason: "Test financial settings persistence",
    expectedVersion: "",
    expectedRevision: 0,
  });
  assert.equal(firstSave.status, 201);
  const firstBody = await firstSave.json();
  const savedId = firstBody.data.configuration._id;
  assert.equal(firstBody.data.configuration.settings.deliveryBaseFeePaise, 3000);
  assert.equal(
    firstBody.data.configuration.settings.foodOrderCommission.rateBps,
    1800,
  );

  const storedFirst = await FinancialConfiguration.findById(savedId).lean();
  assert.equal(storedFirst.settings.packagingFeePaise, 800);
  assert.equal(storedFirst.settings.platformFeePaise, 250);
  assert.equal(storedFirst.settings.deliveryBaseFeePaise, 3000);
  assert.equal(storedFirst.settings.deliveryPerKmPaise, 400);
  assert.equal(storedFirst.settings.deliveryMinimumFeePaise, 3500);

  const refreshedResponse = await request("GET");
  const refreshed = await refreshedResponse.json();
  assert.equal(refreshed.data.active.version, savedId);
  assert.equal(refreshed.data.active.settings.packagingFeePaise, 800);

  const secondSave = await request("PUT", {
    settings: {
      deliveryBaseFeePaise: 4500,
      foodOrderCommission: { enabled: false },
      codEnabled: false,
      codMaximumOrderPaise: 25000,
      cancellationRefundBeforeAcceptance: false,
    },
    reason: "Test partial nested settings update",
    expectedVersion: savedId,
    expectedRevision: firstBody.data.currentRevision,
  });
  assert.equal(secondSave.status, 201);
  const secondBody = await secondSave.json();
  const secondSettings = secondBody.data.configuration.settings;
  assert.equal(secondSettings.deliveryBaseFeePaise, 4500);
  assert.equal(secondSettings.deliveryPerKmPaise, 400);
  assert.equal(secondSettings.deliveryMinimumFeePaise, 3500);
  assert.equal(secondSettings.packagingFeePaise, 800);
  assert.equal(secondSettings.platformFeePaise, 250);
  assert.equal(secondSettings.foodOrderCommission.enabled, false);
  assert.equal(secondSettings.foodOrderCommission.rateBps, 1800);
  assert.equal(secondSettings.codEnabled, false);
  assert.equal(secondSettings.codMaximumOrderPaise, 25000);
  assert.equal(secondSettings.cancellationRefundBeforeAcceptance, false);

  const storedSecond = await FinancialConfiguration.findById(
    secondBody.data.configuration._id,
  ).lean();
  assert.equal(storedSecond.settings.foodOrderCommission.rateBps, 1800);
  assert.equal(storedSecond.settings.foodOrderCommission.enabled, false);
  const codStatus = await getEffectiveCodStatus({ codOverride: "inherit" });
  assert.equal(codStatus.enabled, false);
  assert.equal(codStatus.maximumOrderPaise, 25000);

  const financialConfig = await getFinancialSettingsAt();
  const quote = calculateOrderFinancialSnapshot({
    financialConfig,
    vendor: { commissionOverrideBps: null },
    itemTotalPaise: 10000,
    distanceMeters: 2000,
  });
  assert.equal(quote.pricing.delivery.baseFee, 45);
  assert.equal(quote.pricing.delivery.additionalDistanceCharge, 8);
  assert.equal(quote.pricing.delivery.finalCharge, 53);
  assert.equal(quote.pricing.grandTotal, 163.5);
  assert.equal(quote.commissionPaise, 0);
  assert.equal(
    isAutomaticCancellationRefundEnabled({
      financialSnapshot: quote.snapshot,
    }),
    false,
  );

  const countBeforeConflict = await FinancialConfiguration.countDocuments();
  const staleSave = await request("PUT", {
    settings: { packagingFeePaise: 999 },
    reason: "Test stale admin write rejection",
    expectedVersion: savedId,
    expectedRevision: firstBody.data.currentRevision,
  });
  assert.equal(staleSave.status, 409);
  assert.equal(
    (await FinancialConfiguration.countDocuments()),
    countBeforeConflict,
  );

  const concurrentRevision = secondBody.data.currentRevision;
  const concurrentVersion = secondBody.data.configuration._id;
  const concurrentAdmin = await Admin.create({
    firstName: "Second",
    email: "finance-config-second@example.test",
    password: "integration-test-password",
    role: "finance_admin",
    isActive: true,
  });
  const concurrentToken = jwt.sign(
    { id: String(concurrentAdmin._id), type: "admin" },
    process.env.JWT_ADMIN_SECRET,
    {
      issuer: "food-delivery-platform",
      audience: "admin-panel",
    },
  );
  const concurrentSaves = await Promise.all([
    request("PUT", {
      settings: { packagingFeePaise: 900 },
      reason: "Concurrent financial update A",
      expectedVersion: concurrentVersion,
      expectedRevision: concurrentRevision,
    }),
    request("PUT", {
      settings: { platformFeePaise: 350 },
      reason: "Concurrent financial update B",
      expectedVersion: concurrentVersion,
      expectedRevision: concurrentRevision,
    }, concurrentToken),
  ]);
  assert.deepEqual(
    concurrentSaves.map((response) => response.status).sort(),
    [201, 409],
  );
  assert.equal(
    (await FinancialConfiguration.countDocuments()),
    countBeforeConflict + 1,
  );

  const invalidSave = await request("PUT", {
    settings: { deliveryBaseFeePaise: -100 },
    reason: "Test negative amount rejection",
    expectedVersion: (await getFinancialSettingsAt()).version,
    expectedRevision: (await getFinancialSettingsAt()).revision,
  });
  assert.equal(invalidSave.status, 400);
  assert.equal(
    (await FinancialConfiguration.countDocuments()),
    countBeforeConflict + 1,
  );

  console.log("Financial configuration persistence integration checks passed");
} finally {
  globalThis.fetch = originalFetch;
  if (originalRoutingProvider === undefined) {
    delete process.env.ROUTING_PROVIDER;
  } else {
    process.env.ROUTING_PROVIDER = originalRoutingProvider;
  }
  if (originalGoogleApiKey === undefined) {
    delete process.env.GOOGLE_MAPS_API_KEY;
  } else {
    process.env.GOOGLE_MAPS_API_KEY = originalGoogleApiKey;
  }
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await mongo.stop();
}
