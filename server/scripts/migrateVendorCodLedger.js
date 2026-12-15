import mongoose from "mongoose";
import Order from "../models/order.js";
import RiderCashCollection from "../models/RiderCashCollection.js";
import VendorCodLedger from "../models/VendorCodLedger.js";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is required");
  process.exit(1);
}

await mongoose.connect(uri);

const collections = await RiderCashCollection.find({
  status: { $in: ["collected", "remitted"] },
}).lean();

let created = 0;
let updated = 0;

for (const collection of collections) {
  const order = await Order.findById(collection.orderId).select(
    "vendor vendorType financialAllocation financialSnapshot commission",
  );
  if (!order?.vendor) continue;
  await RiderCashCollection.updateOne(
    { _id: collection._id },
    {
      $set: {
        vendorId: order.vendor,
        vendorType: order.vendorType || "vendor",
      },
    },
  );
  const vendorPayablePaise =
    order.financialAllocation?.vendorPayablePaise ??
    order.financialSnapshot?.vendorPayablePaise ??
    Math.round(Number(order.commission?.vendorEarning || 0) * 100);
  const remitted = Number(collection.remittedAmountPaise || 0);
  const outstanding = Math.max(
    Number(collection.amountPaise || 0) - remitted,
    0,
  );
  const result = await VendorCodLedger.updateOne(
    { orderId: collection.orderId },
    {
      $set: {
        vendorId: order.vendor,
        vendorType: order.vendorType || "vendor",
        riderId: collection.riderId,
        collectedAmountPaise: collection.amountPaise,
        remittedAmountPaise: remitted,
        adminReceivedAmountPaise: remitted,
        outstandingAmountPaise: outstanding,
        vendorPayablePaise: Number.isSafeInteger(vendorPayablePaise)
          ? vendorPayablePaise
          : 0,
        collectedAt: collection.collectedAt || collection.createdAt,
        lastRemittedAt: collection.remittedAt || null,
        status:
          outstanding === 0
            ? "admin_received"
            : remitted > 0
              ? "partially_remitted"
              : "collected",
      },
    },
    { upsert: true },
  );
  if (result.upsertedCount) created += 1;
  else updated += 1;
}

console.log(
  `Vendor COD ledger migration complete: ${created} created, ${updated} updated`,
);
await mongoose.disconnect();
