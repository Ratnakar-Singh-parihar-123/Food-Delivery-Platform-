import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  normalizeDeliveryAddress,
  deriveParentOrderStatus,
} from "../services/multiVendorOrderService.js";
import {
  calculateOrderFinancialSnapshot,
  DEFAULT_FINANCIAL_SETTINGS,
} from "../services/financialConfigurationService.js";
import {
  allocateProportionalPaise,
  fromPaise,
  toPaise,
} from "../utils/money.js";
import {
  verifyPaymentSignature,
  calculateSettlementBreakdown,
} from "../services/paymentService.js";
import { verifyWebhookSignature } from "../controllers/webhookController.js";

console.log("Starting Checkout & Payments Complete Test Suite...");

// ─── 1. Address Normalization & Validation ───
{
  // Valid Point with [longitude, latitude]
  const validAddress = {
    name: "Ratnakar",
    phone: "9876543210",
    addressLine: "Flat 101, Star Residency",
    city: "Bhopal",
    state: "Madhya Pradesh",
    pincode: "462001",
    location: {
      type: "Point",
      coordinates: [77.4126, 23.2599],
    },
  };
  const normalized = normalizeDeliveryAddress(validAddress);
  assert.equal(normalized.name, "Ratnakar");
  assert.equal(normalized.phone, "9876543210");
  assert.equal(normalized.location.coordinates[0], 77.4126);
  assert.equal(normalized.location.coordinates[1], 23.2599);

  // Valid latitude/longitude object format
  const latLngAddress = {
    fullName: "Ratnakar Singh",
    phone: "9876543210",
    address: "123 Main Road",
    city: "Indore",
    state: "MP",
    pincode: "452001",
    latitude: 22.7196,
    longitude: 75.8577,
  };
  const normLatLng = normalizeDeliveryAddress(latLngAddress);
  assert.equal(normLatLng.name, "Ratnakar Singh");
  assert.equal(normLatLng.location.coordinates[0], 75.8577);
  assert.equal(normLatLng.location.coordinates[1], 22.7196);

  // Rejects missing name
  assert.throws(
    () => normalizeDeliveryAddress({ ...validAddress, name: "" }),
    /contact name is required/,
  );

  // Rejects missing phone
  assert.throws(
    () => normalizeDeliveryAddress({ ...validAddress, phone: "" }),
    /phone number is required/,
  );

  // Rejects missing addressLine
  assert.throws(
    () => normalizeDeliveryAddress({ ...validAddress, addressLine: "" }),
    /Street address line is required/,
  );

  // Rejects missing pincode
  assert.throws(
    () => normalizeDeliveryAddress({ ...validAddress, pincode: "" }),
    /Pincode is required/,
  );

  // Rejects 0,0 invalid coordinates
  assert.throws(
    () =>
      normalizeDeliveryAddress({
        ...validAddress,
        location: { coordinates: [0, 0] },
      }),
    /Valid map delivery location coordinates are required/,
  );

  // Rejects out of range coordinates
  assert.throws(
    () =>
      normalizeDeliveryAddress({
        ...validAddress,
        location: { coordinates: [200, 45] },
      }),
    /Valid map delivery location coordinates are required/,
  );
  assert.throws(
    () =>
      normalizeDeliveryAddress({
        ...validAddress,
        location: { coordinates: [75, 95] },
      }),
    /Valid map delivery location coordinates are required/,
  );

  console.log("✔ Address normalization & strict validation passed");
}

// ─── 2. Multi-Vendor & Tiffin House Financial Breakdown Calculations ───
{
  const financialConfig = {
    version: "v1_test",
    effectiveAt: new Date(),
    settings: {
      ...DEFAULT_FINANCIAL_SETTINGS,
      packagingFeePaise: 1000,
      platformFeePaise: 1500,
      deliveryPerKmPaise: 500,
      deliveryMinimumFeePaise: 2000,
    },
  };

  // Vendor 1 (Normal Restaurant): 2 items @ ₹250 = ₹500 (50000 paise)
  const v1Snapshot = calculateOrderFinancialSnapshot({
    financialConfig,
    vendor: { commissionPercentage: 15, minimumOrderAmount: 0 },
    itemTotalPaise: 50000,
    distanceMeters: 3500,
  });

  // Packaging fee: ₹10 (1000 paise), Delivery fee: min ₹20 (2000 paise) or ₹5/km (3.5*5 = 17.5 -> max is 20), Platform fee: ₹15 (1500 paise)
  assert.equal(v1Snapshot.packagingPaise, 1000);
  assert.equal(v1Snapshot.platformFeePaise, 1500);
  assert.equal(v1Snapshot.deliveryChargePaise, 2000);
  assert.equal(v1Snapshot.grandTotalPaise, 50000 + 1000 + 2000 + 1500); // 54500 paise = ₹545.00
  assert.equal(v1Snapshot.pricing.grandTotal, 545);
  assert.equal(v1Snapshot.pricing.delivery.distanceKm, 3.5);
  assert.equal(v1Snapshot.pricing.delivery.baseFee, 0);
  assert.equal(v1Snapshot.pricing.delivery.minimumFee, 20);
  assert.ok(
    v1Snapshot.pricing.breakdown.some((entry) => entry.key === "deliveryCharge"),
  );

  // Vendor 2 (Homely Tiffin House): 1 tiffin @ ₹120 = ₹120 (12000 paise), 6km distance
  const v2Snapshot = calculateOrderFinancialSnapshot({
    financialConfig,
    vendor: { commissionPercentage: 10, minimumOrderAmount: 0 },
    itemTotalPaise: 12000,
    distanceMeters: 6000,
  });

  // Packaging: ₹10 (1000), Delivery: 6km * ₹5 = ₹30 (3000 paise), Platform: ₹15 (1500 paise)
  assert.equal(v2Snapshot.packagingPaise, 1000);
  assert.equal(v2Snapshot.deliveryChargePaise, 3000);
  assert.equal(v2Snapshot.platformFeePaise, 1500);
  assert.equal(v2Snapshot.grandTotalPaise, 12000 + 1000 + 3000 + 1500); // 17500 paise = ₹175.00
  assert.equal(v2Snapshot.pricing.grandTotal, 175);

  // Combined Parent Order with ₹100 discount coupon (10000 paise)
  const totalItemPaise = 50000 + 12000; // 62000 paise
  const couponDiscountPaise = 10000; // ₹100
  const discountAllocations = allocateProportionalPaise(couponDiscountPaise, [
    50000, 12000,
  ]);

  // Proportional allocation: V1 gets 50000/62000 * 10000 = 8065 paise, V2 gets 1935 paise
  assert.equal(
    discountAllocations[0] + discountAllocations[1],
    couponDiscountPaise,
  );
  assert.equal(discountAllocations[0], 8065);
  assert.equal(discountAllocations[1], 1935);

  const sub1FinalPaise = v1Snapshot.grandTotalPaise - discountAllocations[0];
  const sub2FinalPaise = v2Snapshot.grandTotalPaise - discountAllocations[1];
  const parentGrandTotalPaise = sub1FinalPaise + sub2FinalPaise;

  // Verify ParentOrder grand total matches exact sum of sub-orders
  assert.equal(
    parentGrandTotalPaise,
    v1Snapshot.grandTotalPaise + v2Snapshot.grandTotalPaise - couponDiscountPaise,
  );
  assert.equal(
    fromPaise(parentGrandTotalPaise),
    fromPaise(sub1FinalPaise) + fromPaise(sub2FinalPaise),
  );

  console.log("✔ Financial calculations & proportional coupon allocation passed");
}

// ─── 3. Parent Order Status Derivation & Synchronization ───
{
  assert.equal(deriveParentOrderStatus([]), "placed");
  assert.equal(deriveParentOrderStatus(["placed", "placed"]), "placed");
  assert.equal(deriveParentOrderStatus(["placed", "confirmed"]), "placed");
  assert.equal(deriveParentOrderStatus(["confirmed", "preparing"]), "confirmed");
  assert.equal(
    deriveParentOrderStatus(["preparing", "ready_for_pickup"]),
    "preparing",
  );
  assert.equal(
    deriveParentOrderStatus(["picked_up", "on_the_way"]),
    "picked_up",
  );
  assert.equal(deriveParentOrderStatus(["delivered", "delivered"]), "delivered");
  assert.equal(
    deriveParentOrderStatus(["cancelled", "rejected"]),
    "cancelled",
  );
  assert.equal(
    deriveParentOrderStatus(["cancelled", "delivered"]),
    "partially_cancelled",
  );
  assert.equal(
    deriveParentOrderStatus(["rejected", "confirmed"]),
    "partially_cancelled",
  );

  console.log("✔ Parent order status state machine passed");
}

// ─── 4. Razorpay Signature Verification & Security ───
{
  const secret = "test_razorpay_secret_key_123";
  process.env.RAZORPAY_KEY_SECRET = secret;

  const orderId = "order_rzp_987654";
  const paymentId = "pay_rzp_123456";
  const expectedPayload = `${orderId}|${paymentId}`;
  const validSignature = crypto
    .createHmac("sha256", secret)
    .update(expectedPayload)
    .digest("hex");

  // Valid signature
  assert.equal(
    verifyPaymentSignature(orderId, paymentId, validSignature),
    true,
  );

  // Tampered paymentId
  assert.equal(
    verifyPaymentSignature(orderId, "pay_tampered_999", validSignature),
    false,
  );

  // Tampered orderId
  assert.equal(
    verifyPaymentSignature("order_other_111", paymentId, validSignature),
    false,
  );

  // Tampered signature
  assert.equal(
    verifyPaymentSignature(orderId, paymentId, validSignature + "f"),
    false,
  );

  // Empty fields
  assert.equal(verifyPaymentSignature("", paymentId, validSignature), false);
  assert.equal(verifyPaymentSignature(orderId, "", validSignature), false);
  assert.equal(verifyPaymentSignature(orderId, paymentId, ""), false);

  console.log("✔ Razorpay payment signature verification & security passed");
}

// ─── 5. Razorpay Webhook Signature Verification ───
{
  const webhookSecret = "webhook_secret_xyz_789";
  const rawBody = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_001",
            order_id: "order_test_001",
            amount: 54500,
            currency: "INR",
            status: "captured",
          },
        },
      },
    }),
  );

  const validWebhookSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  // Valid webhook signature
  assert.equal(
    verifyWebhookSignature(rawBody, validWebhookSignature, webhookSecret),
    true,
  );

  // Tampered rawBody
  const tamperedRawBody = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { amount: 1000 } } },
    }),
  );
  assert.equal(
    verifyWebhookSignature(tamperedRawBody, validWebhookSignature, webhookSecret),
    false,
  );

  // Empty secret or signature
  assert.equal(
    verifyWebhookSignature(rawBody, validWebhookSignature, ""),
    false,
  );
  assert.equal(verifyWebhookSignature(rawBody, "", webhookSecret), false);

  console.log("✔ Razorpay webhook raw-body signature verification passed");
}

// ─── 6. Settlement Breakdown Calculations & Edge Cases ───
{
  // Full payment, no refunds
  const standard = calculateSettlementBreakdown({
    grossAmount: 1000,
    commissionAmount: 150,
    refundAmount: 0,
    platformFee: 15,
  });
  assert.equal(standard.grossAmount, 1000);
  assert.equal(standard.netPayable, 1000 - 150 - 15);

  // Partial refund: ₹300 refunded from ₹1000 order
  const partial = calculateSettlementBreakdown({
    grossAmount: 1000,
    commissionAmount: 150,
    refundAmount: 300,
  });
  assert.equal(partial.grossAmount, 1000);
  assert.equal(partial.netPayable, 550);

  // Full refund: ₹1000 refunded
  const full = calculateSettlementBreakdown({
    grossAmount: 1000,
    commissionAmount: 150,
    refundAmount: 1000,
  });
  assert.equal(full.netPayable, 0);

  // Over-refund protection (cannot result in negative payable)
  const over = calculateSettlementBreakdown({
    grossAmount: 1000,
    commissionAmount: 150,
    refundAmount: 1200,
  });
  assert.equal(over.netPayable, 0);

  console.log("✔ Settlement breakdown & refund resilience passed");
}

console.log("\n=======================================================");
console.log("ALL CHECKOUT & PAYMENT INTEGRATION TESTS PASSED 100%!");
console.log("=======================================================\n");
