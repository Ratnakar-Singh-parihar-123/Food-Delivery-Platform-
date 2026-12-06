import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRiderAssignmentPayload } from "../utils/riderAssignmentPayload.js";

test("builds a customer-safe rider assignment event", () => {
  const payload = buildRiderAssignmentPayload({
    order: {
      _id: "order-1",
      parentOrderId: "parent-1",
    },
    rider: {
      _id: "rider-1",
      firstName: "Amit",
      lastName: "Kumar",
      phone: "9876543210",
      profileImage: "/uploads/riders/rider.jpg",
      email: "private@example.test",
      password: "private-password-hash",
    },
  });

  assert.equal(payload.eventId, "rider-assignment:order-1:rider-1");
  assert.equal(payload.parentOrderId, "parent-1");
  assert.deepEqual(payload.rider, {
    id: "rider-1",
    name: "Amit Kumar",
    phone: "9876543210",
    profileImage: "/uploads/riders/rider.jpg",
  });
  assert.equal("email" in payload.rider, false);
  assert.equal("password" in payload.rider, false);
});

test("rejects missing order or rider identity", () => {
  assert.equal(
    buildRiderAssignmentPayload({
      order: {},
      rider: { _id: "rider-1" },
    }),
    null,
  );
  assert.equal(
    buildRiderAssignmentPayload({
      order: { _id: "order-1" },
      rider: {},
    }),
    null,
  );
});
