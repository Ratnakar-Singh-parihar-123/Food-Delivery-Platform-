import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { createVendorAuthSessionService } from "../services/vendorAuthSessionService.js";

process.env.JWT_VENDOR_SECRET = "vendor-session-test-secret";

let now = new Date();
const rows = new Map();
const vendor = { _id: "vendor-1", authVersion: 0 };

const sessionModel = {
  async create(record) {
    rows.set(record.jti, { ...record, revokedAt: null });
  },
  async findOne(query) {
    const record = rows.get(query.jti);
    if (
      !record ||
      String(record.vendorId) !== String(query.vendorId) ||
      record.revokedAt !== query.revokedAt ||
      record.expiresAt <= query.expiresAt.$gt
    ) {
      return null;
    }
    return record;
  },
  async updateOne(query, update) {
    const record = rows.get(query.jti);
    if (!record || String(record.vendorId) !== String(query.vendorId) || record.revokedAt) {
      return { modifiedCount: 0 };
    }
    record.revokedAt = update.$set.revokedAt;
    return { modifiedCount: 1 };
  },
  async updateMany(query, update) {
    let modifiedCount = 0;
    for (const record of rows.values()) {
      const currentJtiMatches =
        !query.jti || record.jti !== query.jti.$ne;
      if (
        String(record.vendorId) === String(query.vendorId) &&
        !record.revokedAt &&
        currentJtiMatches
      ) {
        record.revokedAt = update.$set.revokedAt;
        modifiedCount += 1;
      }
    }
    return { modifiedCount };
  },
};

const service = createVendorAuthSessionService({
  sessionModel,
  vendorModel: {
    async findByIdAndUpdate(id, update) {
      if (String(id) !== vendor._id) return null;
      vendor.authVersion += update.$inc.authVersion;
      return { ...vendor };
    },
  },
  tokenGenerator: (targetVendor) =>
    jwt.sign(
      {
        id: targetVendor._id,
        type: "vendor",
        authVersion: targetVendor.authVersion,
        iat: Math.floor(now.getTime() / 1000),
      },
      process.env.JWT_VENDOR_SECRET,
      {
        jwtid: randomUUID(),
        expiresIn: "1h",
        issuer: "food-delivery-platform",
        audience: "vendor-panel",
      },
    ),
  now: () => now,
});

const webToken = await service.create(vendor, { clientType: "web" });
const mobileToken = await service.create(vendor, { clientType: "mobile" });
const webJti = jwt.decode(webToken).jti;
const mobileJti = jwt.decode(mobileToken).jti;

assert.notEqual(webJti, mobileJti);
assert.equal(await service.isActive(vendor._id, webJti), true);
assert.equal(await service.isActive(vendor._id, mobileJti), true);

assert.equal(await service.revoke(vendor._id, webJti), true);
assert.equal(await service.isActive(vendor._id, webJti), false);
assert.equal(await service.isActive(vendor._id, mobileJti), true);

const replacementWebToken = await service.create(vendor, { clientType: "web" });
const replacementWebJti = jwt.decode(replacementWebToken).jti;
assert.equal(await service.revokeOthers(vendor._id, replacementWebJti), 1);
assert.equal(await service.isActive(vendor._id, replacementWebJti), true);
assert.equal(await service.isActive(vendor._id, mobileJti), false);

assert.equal(await service.revokeAll(vendor._id), true);
assert.equal(vendor.authVersion, 1);
assert.equal(await service.isActive(vendor._id, replacementWebJti), false);

const expiredToken = await service.create(vendor, { clientType: "mobile" });
const expiredJti = jwt.decode(expiredToken).jti;
now = new Date(now.getTime() + 2 * 60 * 60 * 1000);
assert.equal(await service.isActive(vendor._id, expiredJti), false);

console.log("vendor independent session, logout, revoke-all, and expiry checks passed");
