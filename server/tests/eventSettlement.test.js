import assert from "node:assert/strict";
import EventSettlement from "../models/EventSettlement.js";
import {
  buildEventSettlementSeed,
  calculateEventSettlementAmounts,
} from "../services/eventSettlementService.js";

const booking = {
  _id: "507f1f77bcf86cd799439011",
  vendor: "507f1f77bcf86cd799439012",
  customer: "507f1f77bcf86cd799439013",
  payment: {
    status: "paid",
    amountPaise: 10000,
    razorpayPaymentId: "pay_event_advance",
    paidAt: new Date("2026-10-10T12:00:00.000Z"),
  },
  financialSnapshot: {
    grossAmountPaise: 10000,
    commissionType: "percentage",
    commissionRateBps: 1250,
    commissionPaise: 1250,
    vendorPayablePaise: 8750,
    paymentStatus: "paid",
    configurationVersion: "config-v1",
  },
};

const seed = buildEventSettlementSeed(booking);
assert.equal(seed.grossAmountPaise, 10000);
assert.equal(seed.commissionPaise, 1250);
assert.equal(seed.vendorPayablePaise, 8750);
assert.equal(seed.remainingSettlementPaise, 8750);
assert.equal(seed.status, "pending");
assert.equal(seed.financialSnapshot.configurationVersion, "config-v1");
assert.equal(
  EventSettlement.schema.path("financialSnapshot").options.immutable,
  true,
);

const partial = calculateEventSettlementAmounts({
  vendorPayablePaise: 8750,
  refundAmountPaise: 1000,
  settledAmountPaise: 3000,
});
assert.equal(partial.vendorRefundAmountPaise, 1000);
assert.equal(partial.remainingSettlementPaise, 4750);
assert.throws(
  () =>
    calculateEventSettlementAmounts({
      vendorPayablePaise: 8750,
      settledAmountPaise: 8751,
    }),
  /cannot exceed/,
);
assert.throws(
  () =>
    buildEventSettlementSeed({
      ...booking,
      payment: { ...booking.payment, status: "order_created" },
    }),
  /verified event advances/,
);

const refunded = buildEventSettlementSeed({
  ...booking,
  payment: { ...booking.payment, status: "refunded" },
  financialSnapshot: {
    grossAmountPaise: 0,
    vendorPayablePaise: 0,
    commissionPaise: 0,
  },
});
assert.equal(refunded.grossAmountPaise, 10000);
assert.equal(refunded.refundAmountPaise, 10000);
assert.equal(refunded.remainingSettlementPaise, 0);
assert.equal(refunded.status, "cancelled");

console.log("event settlement paise, refund, and immutable snapshot checks ok");
