import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Customer from "../models/customer.js";
import FinancialConfiguration from "../models/FinancialConfiguration.js";
import MenuItem from "../models/MenuItem.js";
import ServiceArea from "../models/serviceArea.js";
import Vendor from "../models/vendor.js";
import orderRoutes from "../routes/orderRoutes.js";
import { errorHandler } from "../middleware/error.js";
import { DEFAULT_FINANCIAL_SETTINGS } from "../services/financialConfigurationService.js";

const liveGoogleRoutesIntegration =
  process.env.TEST_LIVE_GOOGLE_ROUTES === "true";
if (liveGoogleRoutesIntegration) {
  await import("../config/loadEnvironment.js");
}
const originalFetch = globalThis.fetch;
const originalConsoleError = console.error;
const originalEnvironment = {
  JWT_CUSTOMER_SECRET: process.env.JWT_CUSTOMER_SECRET,
  ROUTING_PROVIDER: process.env.ROUTING_PROVIDER,
  GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
  NODE_ENV: process.env.NODE_ENV,
};
const capturedErrors = [];
let mongo;
let server;

try {
  process.env.JWT_CUSTOMER_SECRET = "order-quote-integration-secret";
  process.env.ROUTING_PROVIDER = "google";
  if (liveGoogleRoutesIntegration) {
    if (!process.env.GOOGLE_MAPS_API_KEY?.trim()) {
      throw new Error(
        "TEST_LIVE_GOOGLE_ROUTES requires GOOGLE_MAPS_API_KEY to be set",
      );
    }
  } else {
    process.env.GOOGLE_MAPS_API_KEY = "quote-integration-google-key";
  }
  process.env.NODE_ENV = "test";
  console.error = (...args) => capturedErrors.push(args.join(" "));

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri("order_quote_api_test"));

  const app = express();
  app.use(express.json());
  app.use("/api/2026/orders", orderRoutes);
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  await FinancialConfiguration.syncIndexes();

  const customerId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  const itemId = new mongoose.Types.ObjectId();
  const token = jwt.sign(
    { id: String(customerId), type: "customer" },
    process.env.JWT_CUSTOMER_SECRET,
  );
  const vendorLocation = { type: "Point", coordinates: [73.8, 18.5] };
  const deliveryAddress = {
    name: "Test Customer",
    phone: "9876543210",
    addressLine: "10 Test Street",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411001",
    location: { type: "Point", coordinates: [73.81, 18.5] },
  };
  const quotePayload = {
    vendors: [
      {
        vendorId: String(vendorId),
        vendorType: "vendor",
        items: [{ productId: String(itemId), quantity: 1 }],
      },
    ],
    deliveryAddress,
  };

  await Customer.collection.insertOne({
    _id: customerId,
    isActive: true,
  });
  await Vendor.collection.insertOne({
    _id: vendorId,
    businessName: "Test Kitchen",
    isActive: true,
    isOnline: true,
    acceptingOrders: true,
    address: { location: vendorLocation },
  });
  await MenuItem.collection.insertOne({
    _id: itemId,
    vendorId,
    name: "Test Meal",
    price: 100,
    isAvailable: true,
    image: "",
  });
  await ServiceArea.collection.insertOne({
    vendorId,
    name: "Test Zone",
    isActive: true,
    location: vendorLocation,
    radius: 5000,
    pinCodes: [],
    localities: [],
  });

  const savedConfiguration = () =>
    FinancialConfiguration.create({
      settings: {
        ...DEFAULT_FINANCIAL_SETTINGS,
        deliveryBaseFeePaise: 2000,
        deliveryPerKmPaise: 300,
        deliveryMinimumFeePaise: 2500,
      },
      effectiveAt: new Date(Date.now() - 1000),
      revision: 1,
      reason: "Order quote integration test",
      createdBy: customerId,
    });
  await savedConfiguration();

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/2026/orders/quote`;
  const postQuote = (body) =>
    originalFetch(baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  let routingCalls = 0;
  let routeRequest;
  if (!liveGoogleRoutesIntegration) {
    globalThis.fetch = async (url, options) => {
      routingCalls += 1;
      routeRequest = { url: new URL(url), options };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          routes: [
            {
              distanceMeters: 2500.5,
              duration: "420.25s",
              polyline: { encodedPolyline: "quote-integration-route" },
            },
          ],
        }),
      };
    };
  }

  const missingCoordinates = await postQuote({
    ...quotePayload,
    deliveryAddress: { ...deliveryAddress, location: undefined },
  });
  assert.equal(missingCoordinates.status, 400);
  assert.match((await missingCoordinates.json()).message, /map delivery location/i);
  assert.equal(routingCalls, 0);

  const outsideServiceArea = await postQuote({
    ...quotePayload,
    deliveryAddress: {
      ...deliveryAddress,
      location: { type: "Point", coordinates: [73.9, 18.5] },
    },
  });
  assert.equal(outsideServiceArea.status, 400);
  assert.match((await outsideServiceArea.json()).message, /outside the delivery service area/i);
  assert.equal(routingCalls, 0);

  await FinancialConfiguration.deleteMany({});
  const missingConfiguration = await postQuote(quotePayload);
  assert.equal(missingConfiguration.status, 503);
  assert.match(
    (await missingConfiguration.json()).message,
    /no active Admin Financial Configuration is effective/i,
  );
  assert.equal(routingCalls, 0);

  await savedConfiguration();
  const validQuote = await postQuote(quotePayload);
  assert.equal(validQuote.status, 200);
  const validBody = await validQuote.json();
  const vendorQuote = validBody.data.pricing.delivery.vendors[0];
  assert.equal(vendorQuote.delivery.routingProvider, "google");
  assert.ok(Number.isFinite(vendorQuote.distanceMeters));
  assert.equal(vendorQuote.distanceKm, vendorQuote.distanceMeters / 1000);
  if (liveGoogleRoutesIntegration) {
    const expectedDeliveryPaise = Math.max(
      2500,
      2000 + Math.round((vendorQuote.distanceMeters * 300) / 1000),
    );
    assert.ok(vendorQuote.distanceMeters > 0);
    assert.equal(vendorQuote.delivery.finalCharge, expectedDeliveryPaise / 100);
    assert.equal(
      validBody.data.pricing.deliveryCharge,
      expectedDeliveryPaise / 100,
    );
    console.log(
      JSON.stringify({
        liveGoogleRoutesQuote: {
          provider: vendorQuote.delivery.routingProvider,
          distanceMeters: vendorQuote.distanceMeters,
          distanceKm: vendorQuote.distanceKm,
          durationSeconds: vendorQuote.delivery.routeDurationSeconds,
          deliveryCharge: vendorQuote.delivery.finalCharge,
          grandTotal: validBody.data.pricing.grandTotal,
        },
      }),
    );
  } else {
    assert.equal(vendorQuote.distanceMeters, 2500.5);
    assert.equal(vendorQuote.distanceKm, 2.5005);
    assert.equal(validBody.data.pricing.deliveryCharge, 27.5);
    assert.equal(
      routeRequest.url.href,
      "https://routes.googleapis.com/directions/v2:computeRoutes",
    );
    assert.equal(routeRequest.options.method, "POST");
    assert.equal(
      routeRequest.options.headers["X-Goog-FieldMask"],
      "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    );
    assert.deepEqual(
      JSON.parse(routeRequest.options.body).origin.location.latLng,
      { latitude: 18.5, longitude: 73.8 },
    );
  }
  assert.match(validQuote.headers.get("x-request-id"), /^[0-9a-f-]{36}$/i);
  if (!liveGoogleRoutesIntegration) assert.equal(routingCalls, 1);

  globalThis.fetch = async () => {
    routingCalls += 1;
    return {
      ok: false,
      status: 503,
      json: async () => ({
        error: {
          status: "UNAVAILABLE",
          message: "Must not be exposed in customer response",
        },
      }),
    };
  };
  const providerFailure = await postQuote({
    ...quotePayload,
    deliveryAddress: {
      ...deliveryAddress,
      location: { type: "Point", coordinates: [73.811, 18.5] },
    },
  });
  assert.equal(providerFailure.status, 503);
  const providerFailureBody = await providerFailure.json();
  assert.equal(
    providerFailureBody.message,
    "Delivery routing service is temporarily unavailable",
  );
  assert.equal(
    providerFailureBody.errorCode,
    "ROUTING_PROVIDER_UNAVAILABLE",
  );
  assert.equal(Object.hasOwn(providerFailureBody, "stack"), false);
  assert.equal(
    providerFailureBody.message.includes("Must not be exposed"),
    false,
  );
  assert.equal(
    routingCalls,
    liveGoogleRoutesIntegration ? 2 : 3,
    "the transient Google response is retried once",
  );

  const routeLog = capturedErrors
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .find((entry) => entry?.event === "delivery_route_calculation_failed");
  const routeRequestId = providerFailure.headers.get("x-request-id");
  const requestLog = capturedErrors
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .find(
      (entry) =>
        entry?.event === "http_request_failed" &&
        entry.requestId === routeRequestId,
    );
  assert.equal(routeLog.googleErrorCode, "UNAVAILABLE");
  assert.equal(routeLog.providerHttpStatus, 503);
  assert.equal(requestLog.requestId, routeRequestId);
  assert.equal(Object.hasOwn(routeLog, "origin"), false);

  console.log("Order quote API valid, invalid, coverage, configuration, and Google-routing failure checks passed");
} finally {
  globalThis.fetch = originalFetch;
  console.error = originalConsoleError;
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongo) await mongo.stop();
}
