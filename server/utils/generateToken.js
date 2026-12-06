import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

const signToken = ({ payload, secret, expiresIn, audience }) => {
  if (!secret) {
    throw new Error(`JWT secret is not configured for ${audience}`);
  }
  return jwt.sign(payload, secret, {
    expiresIn: expiresIn || "7d",
    issuer: "food-delivery-platform",
    audience,
  });
};

// ─── Generic token generator (NEW) ──────────────────────────
export const generateToken = (id, type) => {
  const config = {
    admin: {
      secret: process.env.JWT_ADMIN_SECRET,
      audience: "admin-panel",
      payload: { id, type: "admin", role: "admin" },
    },
    vendor: {
      secret: process.env.JWT_VENDOR_SECRET,
      audience: "vendor-panel",
      payload: { id, type: "vendor" },
    },
    customer: {
      secret: process.env.JWT_CUSTOMER_SECRET,
      audience: "customer-app",
      payload: { id, type: "customer" },
    },
    rider: {
      secret: process.env.JWT_RIDER_SECRET,
      audience: "rider-app",
      payload: { id, type: "rider" },
    },
    houseTiffin: {
      secret: process.env.JWT_HOUSE_TIFFIN_SECRET,
      audience: "house-tiffin-app",
      payload: { id, type: "houseTiffin", role: "tiffinHouse" },
    },
  };

  const cfg = config[type];
  if (!cfg) {
    throw new Error(`Invalid token type: ${type}`);
  }

  return signToken({
    payload: cfg.payload,
    secret: cfg.secret,
    audience: cfg.audience,
  });
};

// ─── Admin ──────────────────────────────────────────────────
export const generateAdminToken = (admin) => {
  return signToken({
    payload: {
      id: admin._id.toString(),
      role: admin.role || "admin",
      type: "admin",
    },
    secret: process.env.JWT_ADMIN_SECRET,
    expiresIn: process.env.JWT_ADMIN_EXPIRES_IN,
    audience: "admin-panel",
  });
};

// ─── Vendor ──────────────────────────────────────────────────
export const generateVendorToken = (vendor) => {
  const jti = randomUUID();
  return jwt.sign(
    {
      id: vendor._id.toString(),
      type: "vendor",
      authVersion: Number(vendor.authVersion || 0),
    },
    process.env.JWT_VENDOR_SECRET,
    {
      expiresIn: process.env.JWT_VENDOR_EXPIRES_IN || "7d",
      issuer: "food-delivery-platform",
      audience: "vendor-panel",
      jwtid: jti,
    },
  );
};

// ─── Customer ──────────────────────────────────────────────
export const generateCustomerToken = (customer) => {
  return signToken({
    payload: {
      id: customer._id.toString(),
      type: "customer",
    },
    secret: process.env.JWT_CUSTOMER_SECRET,
    expiresIn: process.env.JWT_CUSTOMER_EXPIRES_IN,
    audience: "customer-app",
  });
};

// ─── Rider ──────────────────────────────────────────────────
export const generateRiderToken = (rider) => {
  return signToken({
    payload: {
      id: rider._id.toString(),
      type: "rider",
    },
    secret: process.env.JWT_RIDER_SECRET,
    expiresIn: process.env.JWT_RIDER_EXPIRES_IN || "7d",
    audience: "rider-app",
  });
};

// ─── House Tiffin ───────────────────────────────────────────
export const generateHouseTiffinToken = (tiffinHouse) => {
  return signToken({
    payload: {
      id: (tiffinHouse._id || tiffinHouse.id).toString(),
      type: "houseTiffin",
      role: "tiffinHouse",
    },
    secret: process.env.JWT_HOUSE_TIFFIN_SECRET,
    expiresIn: process.env.JWT_HOUSE_TIFFIN_EXPIRES_IN || "30d",
    audience: "house-tiffin-app",
  });
};
