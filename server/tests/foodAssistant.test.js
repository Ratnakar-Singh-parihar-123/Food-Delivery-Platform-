import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.JWT_CUSTOMER_SECRET = "food-assistant-test-secret";
process.env.NODE_ENV = "test";
process.env.FOOD_ASSISTANT_RATE_LIMIT_MAX = "25";

const mongod = await MongoMemoryServer.create();
const mongoUri = mongod.getUri("foodmitra_food_assistant_test");

await mongoose.connect(mongoUri);

const { default: app } = await import("../app.js");
const { default: Customer } = await import("../models/customer.js");
const { default: Vendor } = await import("../models/vendor.js");
const { default: Category } = await import("../models/VendorCategory.js");
const { default: FoodCategory } = await import("../models/FoodCategory.js");
const { default: MenuItem } = await import("../models/MenuItem.js");

let aiBehavior = {
  mode: "normal",
  delayMs: 0,
  lastSystemPrompt: "",
  lastUserPayload: null,
  lastRequestBody: null,
};

const mockAiServer = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", async () => {
    if (aiBehavior.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, aiBehavior.delayMs));
    }

    if (req.url === "/v1/chat/completions" && req.method === "POST") {
      const parsed = JSON.parse(body || "{}");
      aiBehavior.lastRequestBody = parsed;
      aiBehavior.lastSystemPrompt = parsed.messages?.[0]?.content || "";
      aiBehavior.lastUserPayload = JSON.parse(parsed.messages?.[1]?.content || "{}");

      if (aiBehavior.mode === "unauthorized") {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Invalid API key" } }));
        return;
      }
      if (aiBehavior.mode === "model_not_found") {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: {
              message: "The model does not exist.",
              type: "invalid_request_error",
              code: "model_not_found",
            },
          }),
        );
        return;
      }
      if (aiBehavior.mode === "credit_exhausted") {
        res.writeHead(429, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: {
              message: "You have no credits remaining.",
              type: "insufficient_quota",
              code: "credit_balance_exhausted",
            },
          }),
        );
        return;
      }
      if (aiBehavior.mode === "rate_limited") {
        res.writeHead(429, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: {
              message: "Rate limit reached.",
              type: "rate_limit_error",
              code: "rate_limit_exceeded",
            },
          }),
        );
        return;
      }

      const catalog = aiBehavior.lastUserPayload.CATALOG_ITEMS || [];
      const firstId = catalog[0]?.id;
      const secondId = catalog[1]?.id;
      const fakeId = "65f000000000000000000999";

      const isHindi = /[\u0900-\u097F]/.test(
        aiBehavior.lastUserPayload.customerQuestion || "",
      );

      const content = JSON.stringify({
        answer: isHindi
          ? "आपकी पसंद के अनुसार ये ताज़ा और उपलब्ध शाकाहारी व्यंजन बेहतरीन रहेंगे।"
          : "Here are the best available FoodMitra dishes matching your request.",
        recommendedIds: [firstId, secondId, fakeId, "not-an-id"].filter(Boolean),
      });

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ message: { content } }],
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });
});

await new Promise((resolve) => mockAiServer.listen(0, "127.0.0.1", resolve));
const mockAiPort = mockAiServer.address().port;

const apiServer = app.listen(0, "127.0.0.1");
await new Promise((resolve) => apiServer.once("listening", resolve));
const baseUrl = `http://127.0.0.1:${apiServer.address().port}/api/2026/customers`;

const signCustomerToken = (customerId) =>
  jwt.sign(
    { id: String(customerId), type: "customer" },
    process.env.JWT_CUSTOMER_SECRET,
    {
      expiresIn: "10m",
      issuer: "food-delivery-platform",
      audience: "customer-app",
    },
  );

const postFoodAssistant = async (payload, token) => {
  const response = await fetch(`${baseUrl}/food-assistant`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  return {
    status: response.status,
    headers: response.headers,
    body: await response.json(),
  };
};

try {
  // Seed real customer, vendors, categories, and menu items in MongoDB
  const customer = await Customer.create({
    firstName: "Aarav",
    email: "aarav@foodmitra.test",
    password: "secure-password-123",
  });
  const token = signCustomerToken(customer._id);

  const openVendor = await Vendor.create({
    ownerFirstName: "Ramesh",
    email: "spicegarden@foodmitra.test",
    phone: "9876543210",
    password: "vendor-password-123",
    businessName: "Spice Garden Kitchen",
    businessType: "restaurant",
    foodType: "veg_non_veg",
    isVeg: false,
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
    isOnline: true,
    acceptingOrders: true,
    address: { city: "Indore", locality: "Vijay Nagar" },
  });

  const offlineVendor = await Vendor.create({
    ownerFirstName: "Suresh",
    email: "closed@foodmitra.test",
    phone: "9876543211",
    password: "vendor-password-123",
    businessName: "Closed Dhaba",
    businessType: "dhaba",
    foodType: "pure_veg",
    isVeg: true,
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
    isOnline: false,
    acceptingOrders: false,
  });

  const pausedVendor = await Vendor.create({
    ownerFirstName: "Mahesh",
    email: "paused@foodmitra.test",
    phone: "9876543212",
    password: "vendor-password-123",
    businessName: "Paused Cafe",
    businessType: "cafe",
    foodType: "pure_veg",
    isVeg: true,
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
    isOnline: true,
    acceptingOrders: true,
    availabilityRestriction: {
      restricted: false,
      pausedUntil: new Date(Date.now() + 60 * 60 * 1000),
      reason: "Kitchen rush",
    },
  });

  const northIndianGlobal = await FoodCategory.create({
    name: "North Indian",
    type: "Food",
    isActive: true,
  });

  const activeCategoryId = new mongoose.Types.ObjectId();
  await Category.collection.insertOne({
    _id: activeCategoryId,
    vendorId: openVendor._id,
    globalCategoryId: northIndianGlobal._id,
    globalCategory: northIndianGlobal._id,
    name: "Main Course",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const activeCategory = { _id: activeCategoryId };

  const inactiveCategoryId = new mongoose.Types.ObjectId();
  await Category.collection.insertOne({
    _id: inactiveCategoryId,
    vendorId: openVendor._id,
    name: "Archived Specials",
    isActive: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const inactiveCategory = { _id: inactiveCategoryId };

  const paneerTikka = await MenuItem.create({
    vendorId: openVendor._id,
    categoryId: activeCategory._id,
    foodCategory: northIndianGlobal._id,
    name: "Spicy Paneer Tikka Masala",
    description: "Smoky roasted paneer cubes in rich spicy gravy",
    price: 180,
    isAvailable: true,
    isVeg: true,
    isPopular: true,
  });

  const dalTadka = await MenuItem.create({
    vendorId: openVendor._id,
    categoryId: activeCategory._id,
    foodCategory: northIndianGlobal._id,
    name: "Yellow Dal Tadka",
    description: "Comforting homestyle lentils tempered with cumin",
    price: 140,
    isAvailable: true,
    isVeg: true,
  });

  const butterChicken = await MenuItem.create({
    vendorId: openVendor._id,
    categoryId: activeCategory._id,
    foodCategory: northIndianGlobal._id,
    name: "Butter Chicken",
    description: "Creamy tomato chicken curry",
    price: 260,
    isAvailable: true,
    isVeg: false,
  });

  const expensivePaneer = await MenuItem.create({
    vendorId: openVendor._id,
    categoryId: activeCategory._id,
    foodCategory: northIndianGlobal._id,
    name: "Royal Paneer Platter",
    description: "Assorted paneer starters",
    price: 450,
    isAvailable: true,
    isVeg: true,
  });

  const unavailableDish = await MenuItem.create({
    vendorId: openVendor._id,
    categoryId: activeCategory._id,
    name: "Sold Out Biryani",
    price: 170,
    isAvailable: false,
    isVeg: true,
  });

  const inactiveCategoryDish = await MenuItem.create({
    vendorId: openVendor._id,
    categoryId: inactiveCategory._id,
    name: "Inactive Category Dish",
    price: 150,
    isAvailable: true,
    isVeg: true,
  });

  const offlineVendorDish = await MenuItem.create({
    vendorId: offlineVendor._id,
    categoryId: activeCategory._id,
    name: "Offline Vendor Veg Thali",
    price: 120,
    isAvailable: true,
    isVeg: true,
  });

  const pausedVendorDish = await MenuItem.create({
    vendorId: pausedVendor._id,
    categoryId: activeCategory._id,
    name: "Paused Vendor Veg Sandwich",
    price: 110,
    isAvailable: true,
    isVeg: true,
  });

  // 1. Authentication check
  const unauthRes = await postFoodAssistant({ prompt: "veg lunch" });
  assert.equal(unauthRes.status, 401);
  assert.equal(unauthRes.body.success, false);

  // 2. Input validation checks
  const emptyPromptRes = await postFoodAssistant({ prompt: "   " }, token);
  assert.equal(emptyPromptRes.status, 400);

  const shortPromptRes = await postFoodAssistant({ prompt: "a" }, token);
  assert.equal(shortPromptRes.status, 400);

  const longPromptRes = await postFoodAssistant(
    { prompt: "x".repeat(501) },
    token,
  );
  assert.equal(longPromptRes.status, 400);

  const badVegOnlyRes = await postFoodAssistant(
    { prompt: "something spicy", vegOnly: "yes" },
    token,
  );
  assert.equal(badVegOnlyRes.status, 400);

  // 3. Missing AI credentials check
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.AI_PROVIDER;
  const missingCredsRes = await postFoodAssistant(
    { prompt: "Something spicy and vegetarian" },
    token,
  );
  assert.equal(missingCredsRes.status, 503);
  assert.equal(missingCredsRes.body.success, false);
  assert.match(missingCredsRes.body.message, /not configured/i);

  // Configure mock OpenAI endpoint via standard env vars
  process.env.AI_PROVIDER = "openai";
  process.env.OPENAI_API_KEY = "test-openai-secret-key";
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${mockAiPort}/v1`;
  process.env.OPENAI_MODEL = "gpt-4o-mini";
  process.env.FOOD_ASSISTANT_TIMEOUT_MS = "3000";

  // 4. English query: veg + budget under 200
  const enRes = await postFoodAssistant(
    { prompt: "Something spicy and vegetarian under 200" },
    token,
  );
  assert.equal(enRes.status, 200);
  assert.equal(enRes.body.success, true);
  assert.equal(typeof enRes.body.data.answer, "string");
  assert.ok(Array.isArray(enRes.body.data.recommendations));
  assert.equal(enRes.body.data.recommendations.length, 2);

  // Verify candidate filtering sent to AI
  const sentCatalogIds = (aiBehavior.lastUserPayload.CATALOG_ITEMS || []).map(
    (item) => item.id,
  );
  assert.ok(sentCatalogIds.includes(String(paneerTikka._id)));
  assert.ok(sentCatalogIds.includes(String(dalTadka._id)));
  assert.ok(!sentCatalogIds.includes(String(butterChicken._id)));
  assert.ok(!sentCatalogIds.includes(String(expensivePaneer._id)));
  assert.ok(!sentCatalogIds.includes(String(unavailableDish._id)));
  assert.ok(!sentCatalogIds.includes(String(inactiveCategoryDish._id)));
  assert.ok(!sentCatalogIds.includes(String(offlineVendorDish._id)));
  assert.ok(!sentCatalogIds.includes(String(pausedVendorDish._id)));

  // Verify response shape & real MongoDB IDs (hallucinated/invalid IDs stripped)
  for (const rec of enRes.body.data.recommendations) {
    assert.ok(mongoose.Types.ObjectId.isValid(rec.id));
    assert.equal(rec.isVeg, true);
    assert.ok(rec.price <= 200);
    assert.equal(rec.vendorName, "Spice Garden Kitchen");
    assert.equal(rec.vendorId, String(openVendor._id));
  }
  assert.equal(enRes.body.data.recommendations[0].id, String(paneerTikka._id));
  assert.equal(enRes.body.data.recommendations[0].name, "Spicy Paneer Tikka Masala");
  assert.equal(enRes.body.data.recommendations[0].price, 180);

  // 5. Hindi query: शाकाहारी + तीखा
  const hiRes = await postFoodAssistant(
    { prompt: "मुझे कुछ तीखा और शाकाहारी खाना चाहिए 200 रुपये के अंदर" },
    token,
  );
  assert.equal(hiRes.status, 200);
  assert.equal(hiRes.body.success, true);
  assert.match(hiRes.body.data.answer, /शाकाहारी/);
  assert.equal(hiRes.body.data.recommendations[0].id, String(paneerTikka._id));

  // 6. Rate limit headers check
  assert.equal(hiRes.headers.get("ratelimit-limit"), "25");

  // 7. Request timeout check (3000ms timeout vs 3200ms AI delay)
  aiBehavior.delayMs = 3200;
  const timeoutRes = await postFoodAssistant(
    { prompt: "Something comforting for lunch" },
    token,
  );
  assert.equal(timeoutRes.status, 504);
  assert.equal(timeoutRes.body.success, false);
  aiBehavior.delayMs = 0;

  // 8. Upstream auth, model_not_found, billing, and rate-limit error checks
  aiBehavior.mode = "unauthorized";
  const authErrRes = await postFoodAssistant(
    { prompt: "Something comforting for lunch" },
    token,
  );
  assert.equal(authErrRes.status, 503);
  assert.ok(!JSON.stringify(authErrRes.body).includes("test-openai-secret-key"));

  aiBehavior.mode = "model_not_found";
  const modelErrRes = await postFoodAssistant(
    { prompt: "Something comforting for lunch" },
    token,
  );
  assert.equal(modelErrRes.status, 503);
  assert.match(modelErrRes.body.message, /not found/i);

  aiBehavior.mode = "credit_exhausted";
  const quotaErrRes = await postFoodAssistant(
    { prompt: "Something comforting for lunch" },
    token,
  );
  assert.equal(quotaErrRes.status, 503);
  assert.match(quotaErrRes.body.message, /billing|quota/i);

  aiBehavior.mode = "rate_limited";
  const rateErrRes = await postFoodAssistant(
    { prompt: "Something comforting for lunch" },
    token,
  );
  assert.equal(rateErrRes.status, 429);
  aiBehavior.mode = "normal";

  // 9. Verify gpt-5.4-mini uses max_completion_tokens and omits temperature
  process.env.OPENAI_MODEL = "gpt-5.4-mini";
  const gpt5Res = await postFoodAssistant(
    { prompt: "Something spicy and vegetarian under 200" },
    token,
  );
  assert.equal(gpt5Res.status, 200);
  assert.equal(aiBehavior.lastRequestBody.max_completion_tokens, 500);
  assert.equal(aiBehavior.lastRequestBody.max_tokens, undefined);
  assert.equal(aiBehavior.lastRequestBody.temperature, undefined);

  console.log("All FoodMitra Food Assistant integration tests passed!");
} finally {
  await mongoose.disconnect();
  await mongod.stop();
  await new Promise((resolve) => apiServer.close(resolve));
  await new Promise((resolve) => mockAiServer.close(resolve));
}
