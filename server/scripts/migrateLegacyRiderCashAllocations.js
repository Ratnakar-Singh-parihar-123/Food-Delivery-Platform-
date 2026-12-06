import "dotenv/config";
import mongoose from "mongoose";
import RiderCashCollection from "../models/RiderCashCollection.js";
import RiderCashRemittance from "../models/RiderCashRemittance.js";

const applyChanges = process.argv.includes("--apply");
if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is required to inspect legacy rider COD deposits.");
}

const allocateLegacyRemittances = async (riderId, session) => {
  const remittances = await RiderCashRemittance.find({
    riderId,
    status: "confirmed",
    $or: [{ allocations: { $exists: false } }, { allocations: { $size: 0 } }],
  })
    .sort({ processedAt: 1, createdAt: 1, _id: 1 })
    .session(session);
  const collections = await RiderCashCollection.find({
    riderId,
    status: { $in: ["collected", "remitted"] },
  })
    .sort({ collectedAt: 1, _id: 1 })
    .session(session);

  const balances = new Map(
    collections.map((collection) => [
      String(collection._id),
      {
        amountPaise: collection.amountPaise,
        remittedAmountPaise:
          collection.status === "remitted"
            ? collection.amountPaise
            : Number(collection.remittedAmountPaise || 0),
        status: collection.status,
        remittedAt: collection.remittedAt,
      },
    ]),
  );
  const updates = [];

  for (const remittance of remittances) {
    let remainingPaise = remittance.amountPaise;
    const allocations = [];
    for (const collection of collections) {
      if (remainingPaise === 0) break;
      const balance = balances.get(String(collection._id));
      const availablePaise = balance.amountPaise - balance.remittedAmountPaise;
      if (availablePaise <= 0) continue;

      const allocatedPaise = Math.min(availablePaise, remainingPaise);
      balance.remittedAmountPaise += allocatedPaise;
      if (balance.remittedAmountPaise === balance.amountPaise) {
        balance.status = "remitted";
        balance.remittedAt = remittance.processedAt || remittance.createdAt;
      }
      allocations.push({ collectionId: collection._id, amountPaise: allocatedPaise });
      remainingPaise -= allocatedPaise;
    }
    if (remainingPaise !== 0) {
      throw new Error(
        `Confirmed deposits exceed recorded collections for rider ${riderId}; no updates were applied for this rider.`,
      );
    }
    updates.push({ remittance, allocations });
  }

  if (applyChanges) {
    for (const collection of collections) {
      const balance = balances.get(String(collection._id));
      const changed =
        Number(collection.remittedAmountPaise || 0) !== balance.remittedAmountPaise ||
        collection.status !== balance.status;
      if (!changed) continue;
      await RiderCashCollection.updateOne(
        { _id: collection._id, riderId },
        {
          $set: {
            remittedAmountPaise: balance.remittedAmountPaise,
            status: balance.status,
            ...(balance.remittedAt ? { remittedAt: balance.remittedAt } : {}),
          },
        },
        { session },
      );
    }
    for (const { remittance, allocations } of updates) {
      await RiderCashRemittance.updateOne(
        { _id: remittance._id, riderId, status: "confirmed" },
        { $set: { allocations } },
        { session },
      );
    }
  }

  return {
    riderId: String(riderId),
    remittances: updates.length,
    allocatedPaise: updates.reduce(
      (total, { allocations }) =>
        total + allocations.reduce((sum, allocation) => sum + allocation.amountPaise, 0),
      0,
    ),
  };
};

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const riderIds = await RiderCashRemittance.distinct("riderId", {
    status: "confirmed",
    $or: [{ allocations: { $exists: false } }, { allocations: { $size: 0 } }],
  });
  const results = [];
  for (const riderId of riderIds) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await allocateLegacyRemittances(riderId, session);
      });
      results.push(result);
    } finally {
      await session.endSession();
    }
  }
  console.log(
    JSON.stringify(
      {
        mode: applyChanges ? "apply" : "dry-run",
        riders: results.length,
        remittances: results.reduce((total, result) => total + result.remittances, 0),
        allocatedPaise: results.reduce((total, result) => total + result.allocatedPaise, 0),
        results,
      },
      null,
      2,
    ),
  );
} finally {
  await mongoose.disconnect();
}
