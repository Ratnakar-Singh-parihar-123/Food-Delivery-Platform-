import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

const uri = process.env.MONGODB_REPLICA_URI;
if (!uri) {
  throw new Error(
    "Set MONGODB_REPLICA_URI to an isolated local MongoDB replica-set test database",
  );
}
const databaseName = new URL(uri).pathname.slice(1).split("/")[0];
if (!databaseName.startsWith("foodmitra_test")) {
  throw new Error("Favorites integration tests require an isolated foodmitra_test database");
}

process.env.JWT_CUSTOMER_SECRET = "favorites-integration-test-secret";
const { default: app } = await import("../app.js");
const { default: Customer } = await import("../models/customer.js");
const { default: MenuItem } = await import("../models/MenuItem.js");
const { default: Tiffin } = await import("../models/Tiffin.js");
const { default: Vendor } = await import("../models/Vendor.js");
const { default: TiffinHouse } = await import("../models/TiffinHouse.js");

const makeId = () => new mongoose.Types.ObjectId();
const signCustomer = customerId =>
  jwt.sign(
    { id: String(customerId), type: "customer" },
    process.env.JWT_CUSTOMER_SECRET,
    {
      expiresIn: "10m",
      issuer: "food-delivery-platform",
      audience: "customer-app",
    },
  );

await mongoose.connect(uri);
const server = app.listen(0, "127.0.0.1");

try {
  await new Promise(resolve => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/2026/customers`;
  const request = async (path, { token, ...options } = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    return { status: response.status, body: await response.json() };
  };

  const customer = await Customer.create({
    firstName: "Favorites",
    email: `favorites-${makeId()}@example.test`,
    password: "isolated-test-password",
  });
  const otherCustomer = await Customer.create({
    firstName: "Other",
    email: `other-${makeId()}@example.test`,
    password: "isolated-test-password",
  });
  const customerToken = signCustomer(customer._id);
  const otherToken = signCustomer(otherCustomer._id);
  const vendorId = makeId();
  const categoryId = makeId();
  const dishId = makeId();
  const concurrentDishId = makeId();
  const legacyDishId = makeId();
  const unavailableDishId = makeId();
  const deletedDishId = makeId();

  await Vendor.collection.insertOne({
    _id: vendorId,
    businessName: "Test Kitchen",
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
  });
  for (const [id, name, isAvailable = true] of [
    [dishId, "Test Dish"],
    [concurrentDishId, "Concurrent Dish"],
    [legacyDishId, "Legacy Favorite Dish"],
    [unavailableDishId, "Unavailable Dish", false],
    [deletedDishId, "Deleted Dish"],
  ]) {
    await MenuItem.collection.insertOne({
      _id: id,
      vendorId,
      categoryId,
      name,
      price: 125,
      image: "https://example.test/dish.jpg",
      isAvailable,
    });
  }

  await Customer.collection.updateOne(
    { _id: customer._id },
    {
      $push: {
        favourites: {
          itemId: legacyDishId,
          name: "Legacy Favorite Dish",
          savedAt: new Date(),
        },
      },
    },
  );
  const legacyDuplicate = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(legacyDishId),
      vendorId: String(vendorId),
      vendorType: "vendor",
    }),
  });
  assert.equal(legacyDuplicate.status, 200);
  assert.equal(
    (await Customer.findById(customer._id).select("favourites")).favourites.filter(
      entry => String(entry.itemId) === String(legacyDishId),
    ).length,
    1,
    "A legacy favorite without stored type/vendor fields is not duplicated",
  );

  const unauthenticated = await request("/favorites");
  assert.equal(unauthenticated.status, 401, "Favorites routes require authentication");
  const unauthenticatedAdd = await request("/favorites", {
    method: "POST",
    body: JSON.stringify({ itemId: String(makeId()) }),
  });
  assert.equal(unauthenticatedAdd.status, 401, "Adding favorites requires authentication");
  const unauthenticatedRemove = await request(`/favorites/${makeId()}`, {
    method: "DELETE",
  });
  assert.equal(
    unauthenticatedRemove.status,
    401,
    "Removing favorites requires authentication",
  );

  const invalidId = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({ itemId: "not-an-object-id" }),
  });
  assert.equal(invalidId.status, 400, "Invalid item IDs are rejected");

  const invalidType = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(dishId),
      vendorType: "vendor",
      favoriteType: "unsupported",
    }),
  });
  assert.equal(invalidType.status, 400, "Unsupported favorite types are rejected");

  const mismatch = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(dishId),
      vendorId: String(makeId()),
      vendorType: "vendor",
    }),
  });
  assert.equal(mismatch.status, 400, "A supplied vendor must own the food item");

  const unavailable = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(unavailableDishId),
      vendorType: "vendor",
    }),
  });
  assert.equal(unavailable.status, 409, "Unavailable food items cannot be added");

  const added = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(dishId),
      vendorId: String(vendorId),
      vendorType: "vendor",
    }),
  });
  assert.equal(added.status, 201);
  assert.equal(added.body.success, true);
  const savedDish = added.body.data.favourites.find(
    item => item.itemId === String(dishId),
  );
  assert.equal(savedDish.name, "Test Dish");
  assert.equal(savedDish.isAvailable, true);

  const duplicateAdds = await Promise.all(
    Array.from({ length: 5 }, () =>
      request("/favorites", {
        token: customerToken,
        method: "POST",
        body: JSON.stringify({
          itemId: String(concurrentDishId),
          vendorId: String(vendorId),
          vendorType: "vendor",
        }),
      }),
    ),
  );
  assert.ok(duplicateAdds.every(result => [200, 201].includes(result.status)));
  const afterConcurrentAdds = await Customer.findById(customer._id).select("favourites");
  assert.equal(
    afterConcurrentAdds.favourites.filter(
      entry => String(entry.itemId) === String(concurrentDishId),
    ).length,
    1,
    "Concurrent duplicate requests create only one saved favorite",
  );

  const tiffinHouseId = makeId();
  const tiffinId = makeId();
  await TiffinHouse.collection.insertOne({
    _id: tiffinHouseId,
    businessName: "Tiffin Test House",
    approvalStatus: "approved",
    isActive: true,
    isBlocked: false,
  });
  await Tiffin.collection.insertOne({
    _id: tiffinId,
    tiffinHouse: tiffinHouseId,
    name: "Lunch Box",
    price: 180,
    isAvailable: true,
  });
  const tiffinAdded = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(tiffinId),
      vendorType: "tiffinHouse",
    }),
  });
  assert.equal(tiffinAdded.status, 201, "Tiffin favorites resolve their own menu model");
  assert.equal(
    tiffinAdded.body.data.favourites.find(item => item.itemId === String(tiffinId))
      .vendorId,
    String(tiffinHouseId),
  );

  const tiffinHouseFavorite = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(tiffinHouseId),
      vendorType: "tiffinHouse",
      favoriteType: "restaurant",
    }),
  });
  assert.equal(tiffinHouseFavorite.status, 201);
  assert.equal(
    tiffinHouseFavorite.body.data.favourites.find(
      item => item.favoriteType === "restaurant" && item.vendorType === "tiffinHouse",
    ).name,
    "Tiffin Test House",
  );

  const restaurantAdded = await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(vendorId),
      vendorType: "vendor",
      favoriteType: "restaurant",
    }),
  });
  assert.equal(restaurantAdded.status, 201, "Restaurant favorites resolve vendor IDs");
  assert.equal(
    restaurantAdded.body.data.favourites.find(
      item => item.favoriteType === "restaurant" && item.vendorType === "vendor",
    )
      .name,
    "Test Kitchen",
  );

  for (const [id, vendorType, favoriteType] of [
    [tiffinId, "tiffinHouse", "dish"],
    [tiffinHouseId, "tiffinHouse", "restaurant"],
    [vendorId, "vendor", "restaurant"],
  ]) {
    const removed = await request(
      `/favorites/${id}?vendorType=${vendorType}&favoriteType=${favoriteType}`,
      { token: customerToken, method: "DELETE" },
    );
    assert.equal(removed.status, 200);
    assert.equal(
      removed.body.data.favourites.some(
        item =>
          item.itemId === String(id) &&
          item.vendorType === vendorType &&
          item.favoriteType === favoriteType,
      ),
      false,
      `Remove persists for ${vendorType} ${favoriteType} favorites`,
    );
    const persistedCustomer = await Customer.findById(customer._id).select(
      "favourites",
    );
    assert.equal(
      persistedCustomer.favourites.some(
        entry =>
          String(entry.itemId) === String(id) &&
          entry.vendorType === vendorType &&
          entry.favoriteType === favoriteType,
      ),
      false,
      `Database no longer contains the ${vendorType} ${favoriteType} favorite`,
    );
  }

  await MenuItem.collection.deleteOne({ _id: deletedDishId });
  await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(deletedDishId),
      vendorType: "vendor",
    }),
  }).then(result => {
    assert.equal(result.status, 404, "Deleted items cannot be newly favorited");
  });

  const deletedFavoriteId = makeId();
  await MenuItem.collection.insertOne({
    _id: deletedFavoriteId,
    vendorId,
    categoryId,
    name: "Saved Snapshot",
    price: 70,
    isAvailable: true,
  });
  await request("/favorites", {
    token: customerToken,
    method: "POST",
    body: JSON.stringify({ itemId: String(deletedFavoriteId), vendorType: "vendor" }),
  });
  await MenuItem.collection.deleteOne({ _id: deletedFavoriteId });
  const listWithDeletedItem = await request("/favorites", { token: customerToken });
  const deletedSnapshot = listWithDeletedItem.body.data.favourites.find(
    item => item.itemId === String(deletedFavoriteId),
  );
  assert.equal(deletedSnapshot.isDeleted, true);
  assert.equal(deletedSnapshot.isAvailable, false);
  assert.equal(deletedSnapshot.name, "Saved Snapshot");

  const otherCustomerAdded = await request("/favorites", {
    token: otherToken,
    method: "POST",
    body: JSON.stringify({
      itemId: String(dishId),
      vendorId: String(vendorId),
      vendorType: "vendor",
    }),
  });
  assert.equal(otherCustomerAdded.status, 201);
  const otherCustomerRemove = await request(`/favorites/${dishId}`, {
    token: otherToken,
    method: "DELETE",
  });
  assert.equal(otherCustomerRemove.status, 200);
  assert.equal(
    otherCustomerRemove.body.data.favourites.some(
      item => item.itemId === String(dishId),
    ),
    false,
  );
  const customerListAfterOtherRemoval = await request("/favorites", {
    token: customerToken,
  });
  assert.ok(
    customerListAfterOtherRemoval.body.data.favourites.some(
      item => item.itemId === String(dishId),
    ),
    "One customer's remove request does not alter another customer's favorites",
  );

  const removed = await request(`/favorites/${dishId}?vendorType=vendor&favoriteType=dish`, {
    token: customerToken,
    method: "DELETE",
  });
  assert.equal(removed.status, 200);
  assert.equal(
    removed.body.data.favourites.some(item => item.itemId === String(dishId)),
    false,
    "Remove persists against the authenticated customer's account",
  );

  console.log("Favorites API integration tests passed: auth, ownership, validation, availability, persistence, duplicate concurrency, tiffin, restaurant, deletion snapshots, add and remove.");
} finally {
  await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
}
