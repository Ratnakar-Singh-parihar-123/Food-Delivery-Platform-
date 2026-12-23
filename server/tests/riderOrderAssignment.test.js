import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Order from "../models/order.js";
import Rider from "../models/rider.js";
import Vendor from "../models/vendor.js";
import Delivery from "../models/Delivery.js";
import {
  getNearbyOrders,
  riderAcceptOrder,
} from "../controllers/orderController.js";
import {
  riderRejectOrder,
  riderCancelOrder,
} from "../controllers/riderController.js";

const callController = (controller, { body = {}, params = {}, user = {}, io = null }) =>
  new Promise((resolve, reject) => {
    controller(
      {
        body,
        params,
        query: {},
        user,
        userType: "rider",
        app: { get: () => io },
      },
      {
        statusCode: 200,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          resolve({ statusCode: this.statusCode, payload });
        },
      },
      reject,
    );
  });

const expectError = async (controller, ctx, expectedStatus) => {
  await assert.rejects(callController(controller, ctx), (err) => {
    assert.equal(err.statusCode, expectedStatus, `Expected ${expectedStatus}, got ${err.statusCode}: ${err.message}`);
    return true;
  });
};

let mongo;
const emitted = [];
const mockIo = {
  to(room) {
    return {
      emit(event, data) {
        emitted.push({ room, event, data });
      },
    };
  },
};

try {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const coords = [75.8577, 22.7196];
  const vendor = await Vendor.create({
    businessName: "Test Kitchen",
    ownerFirstName: "Owner",
    ownerLastName: "Test",
    email: "testkitchen@example.com",
    phone: "9876543210",
    password: "hashedpassword123",
    businessType: "restaurant",
    address: {
      addressLine: "1 Main St",
      city: "Indore",
      state: "MP",
      pincode: "452001",
      location: { type: "Point", coordinates: coords },
    },
  });

  const makeRider = (phone) =>
    Rider.create({
      phone,
      firstName: "Rider",
      lastName: phone.slice(-2),
      isActive: true,
      isOnline: true,
      isAvailable: true,
      currentLocation: { type: "Point", coordinates: coords },
    });

  const [riderA, riderB, riderC] = await Promise.all([
    makeRider("9000000001"),
    makeRider("9000000002"),
    makeRider("9000000003"),
  ]);

  const order = await Order.create({
    orderNumber: `FM-TEST-${Date.now()}`,
    customer: new mongoose.Types.ObjectId(),
    vendor: vendor._id,
    vendorType: "vendor",
    items: [
      {
        product: new mongoose.Types.ObjectId(),
        name: "Paneer Tikka",
        unitPrice: 200,
        quantity: 1,
        totalPrice: 200,
      },
    ],
    pricing: { itemTotal: 200, subtotal: 200, grandTotal: 200 },
    payment: { method: "upi", status: "paid" },
    status: "ready_for_pickup",
    deliveryAddress: {
      name: "Test Customer",
      addressLine: "2 Market Rd",
      city: "Indore",
      state: "MP",
      pincode: "452001",
      phone: "9999999999",
      location: { type: "Point", coordinates: coords },
    },
  });

  // 1. Rider C rejects unassigned order -> does NOT cancel customer order & excludes Rider C
  await callController(riderRejectOrder, {
    body: { orderId: order._id, reason: "Too far" },
    user: { id: riderC._id },
    io: mockIo,
  });
  const afterReject = await Order.findById(order._id);
  assert.equal(afterReject.status, "ready_for_pickup");
  assert.equal(afterReject.rider, null);
  assert.equal(afterReject.rejectedRiders.length, 1);

  const nearbyC = await callController(getNearbyOrders, {
    user: { id: riderC._id },
  });
  assert.equal(nearbyC.payload.data.orders.length, 0);

  await expectError(
    riderAcceptOrder,
    { body: { orderId: order._id }, user: { id: riderC._id }, io: mockIo },
    403,
  );

  // 2. Exclusive acceptance: Rider A and Rider B race -> only ONE succeeds
  const results = await Promise.allSettled([
    callController(riderAcceptOrder, {
      body: { orderId: order._id },
      user: { id: riderA._id },
      io: mockIo,
    }),
    callController(riderAcceptOrder, {
      body: { orderId: order._id },
      user: { id: riderB._id },
      io: mockIo,
    }),
  ]);
  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1, "Exactly one rider must win the acceptance race");
  assert.equal(rejected.length, 1, "Second rider must be rejected");
  assert.ok(emitted.some((e) => e.event === "order:taken" && e.room === "role:rider"));

  const assigned = await Order.findById(order._id);
  const winnerId = String(assigned.rider);
  const loserId = winnerId === String(riderA._id) ? String(riderB._id) : String(riderA._id);

  // 3. Loser cannot cancel winner's order
  await expectError(
    riderCancelOrder,
    {
      params: { orderId: order._id },
      body: { reason: "Vehicle breakdown" },
      user: { id: loserId },
      io: mockIo,
    },
    403,
  );

  // 4. Winner cancels pre-pickup order -> released to pool & winner excluded
  const cancelRes = await callController(riderCancelOrder, {
    params: { orderId: order._id },
    body: { reason: "Vehicle breakdown", note: "Flat tyre" },
    user: { id: winnerId },
    io: mockIo,
  });
  assert.equal(cancelRes.payload.data.reassignedToPool, true);

  const released = await Order.findById(order._id);
  assert.equal(released.status, "ready_for_pickup");
  assert.equal(released.rider, null);
  assert.equal(await Delivery.countDocuments({ orderId: order._id }), 0);

  // Duplicate cancel by old winner must fail with 403
  await expectError(
    riderCancelOrder,
    {
      params: { orderId: order._id },
      body: { reason: "Vehicle breakdown" },
      user: { id: winnerId },
      io: mockIo,
    },
    403,
  );

  // 5. Loser can now accept the reassigned order
  await callController(riderAcceptOrder, {
    body: { orderId: order._id },
    user: { id: loserId },
    io: mockIo,
  });

  // 6. Post-pickup cancel escalates (409 POST_PICKUP_CANCELLATION_REVIEW)
  await Order.updateOne({ _id: order._id }, { $set: { status: "picked_up" } });
  const escalated = await callController(riderCancelOrder, {
    params: { orderId: order._id },
    body: { reason: "Accident or emergency" },
    user: { id: loserId },
    io: mockIo,
  });
  assert.equal(escalated.statusCode, 409);
  assert.equal(escalated.payload.code, "POST_PICKUP_CANCELLATION_REVIEW");

  // 7. Delivered order cannot be cancelled
  await Order.updateOne({ _id: order._id }, { $set: { status: "delivered" } });
  await expectError(
    riderCancelOrder,
    {
      params: { orderId: order._id },
      body: { reason: "Other", note: "late cancel" },
      user: { id: loserId },
      io: mockIo,
    },
    400,
  );

  console.log("Rider exclusive assignment, reject, and cancel integration tests passed.");
} finally {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (mongo) await mongo.stop();
}
