import assert from "node:assert/strict";
import { deriveParentOrderStatus } from "../services/multiVendorOrderService.js";
import { allocateProportionalPaise } from "../utils/money.js";

assert.equal(deriveParentOrderStatus([]), "placed");
assert.equal(deriveParentOrderStatus(["placed", "preparing"]), "placed");
assert.equal(deriveParentOrderStatus(["confirmed", "preparing"]), "confirmed");
assert.equal(
  deriveParentOrderStatus(["cancelled", "preparing"]),
  "partially_cancelled",
);
assert.equal(
  deriveParentOrderStatus(["cancelled", "rejected"]),
  "cancelled",
);
assert.equal(
  deriveParentOrderStatus(["cancelled", "delivered"]),
  "partially_cancelled",
);
assert.equal(deriveParentOrderStatus(["delivered", "delivered"]), "delivered");

assert.deepEqual(allocateProportionalPaise(101, [100, 100]), [51, 50]);
assert.deepEqual(allocateProportionalPaise(7, [1, 2, 4]), [1, 2, 4]);
assert.throws(() => allocateProportionalPaise(8, [1, 2, 4]));

console.log("multi-vendor status and paise allocation ok");
