import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";

export async function appendFinancialLedgerEntries(entries, { session } = {}) {
  for (const entry of entries) {
    if (
      !entry ||
      typeof entry.idempotencyKey !== "string" ||
      !entry.idempotencyKey ||
      !Number.isSafeInteger(entry.amountPaise) ||
      entry.amountPaise < 0
    ) {
      throw new Error("Financial ledger entries require a key and paise integer.");
    }

    let query = FinancialLedgerEntry.findOneAndUpdate(
      { idempotencyKey: entry.idempotencyKey },
      { $setOnInsert: entry },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
    if (session) query = query.session(session);
    const stored = await query.lean();
    const conflicting =
      !stored ||
      ["entryType", "direction", "amountPaise", "vendorType"].some(
        (field) => stored[field] !== (entry[field] ?? (field === "vendorType" ? "vendor" : undefined)),
      ) ||
      [
        "orderId",
        "parentOrderId",
        "paymentId",
        "vendorId",
        "refundId",
        "settlementId",
        "riderId",
        "cashCollectionId",
        "cashRemittanceId",
      ].some(
        (field) =>
          String(stored[field] || "") !== String(entry[field] || ""),
      ) ||
      String(stored.providerReference || "") !==
        String(entry.providerReference || "");
    if (conflicting) {
      throw new Error("Financial ledger idempotency key conflicts with an existing entry.");
    }
  }
}
