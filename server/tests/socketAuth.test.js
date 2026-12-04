import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import Admin from "../models/admin.js";
import Vendor from "../models/vendor.js";
import { socketAuth } from "../socket/socketAuth.js";

process.env.JWT_ADMIN_SECRET = "test-admin-secret";
process.env.JWT_VENDOR_SECRET = "test-vendor-secret";

const originalAdminFindById = Admin.findById;
const originalVendorFindById = Vendor.findById;
let adminLookupCount = 0;

Admin.findById = async (id) => {
  adminLookupCount += 1;
  return { _id: { toString: () => String(id) } };
};
Vendor.findById = async (id) => ({
  _id: { toString: () => String(id) },
  isActive: true,
  isBlocked: false,
});

const makeToken = (type, id, secret, audience, expiresIn = "1h") =>
  jwt.sign(
    { id, type },
    secret,
    {
      issuer: "food-delivery-platform",
      audience,
      expiresIn,
    },
  );

const authenticate = (socket) =>
  new Promise((resolve) => {
    socketAuth(socket, resolve);
  });

try {
  const vendorToken = makeToken(
    "vendor",
    "vendor-1",
    process.env.JWT_VENDOR_SECRET,
    "vendor-panel",
  );
  const adminToken = makeToken(
    "admin",
    "admin-1",
    process.env.JWT_ADMIN_SECRET,
    "admin-panel",
  );
  const socket = {
    handshake: {
      auth: { token: vendorToken },
      headers: { cookie: `adminToken=${adminToken}` },
    },
  };

  assert.equal(await authenticate(socket), undefined);
  assert.equal(socket.userType, "vendor");
  assert.equal(socket.userId, "vendor-1");
  assert.equal(adminLookupCount, 0);

  const cookieSocket = {
    handshake: {
      auth: {},
      headers: { cookie: `vendorToken=${vendorToken}` },
    },
  };
  assert.equal(await authenticate(cookieSocket), undefined);
  assert.equal(cookieSocket.userType, "vendor");

  const expiredSocket = {
    handshake: {
      auth: {
        token: makeToken(
          "vendor",
          "vendor-1",
          process.env.JWT_VENDOR_SECRET,
          "vendor-panel",
          -1,
        ),
      },
      headers: {},
    },
  };
  const expiredError = await authenticate(expiredSocket);
  assert.equal(expiredError.message, "Authentication token expired");
  assert.equal(expiredError.data.code, "TOKEN_EXPIRED");

  const unauthenticatedError = await authenticate({
    handshake: { auth: {}, headers: {} },
  });
  assert.equal(unauthenticatedError.data.code, "AUTH_REQUIRED");
} finally {
  Admin.findById = originalAdminFindById;
  Vendor.findById = originalVendorFindById;
}

console.log("socket authentication contract checks ok");
