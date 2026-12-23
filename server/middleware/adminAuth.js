import jwt from "jsonwebtoken";
import Admin from "../models/admin.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

const rolePermissions = {
  super_admin: ["*"],
  finance_admin: [
    "financial:read",
    "financial:write",
    "payments:read",
    "payments:manage",
  ],
  operations_admin: [
    "orders:read",
    "orders:manage",
    "orders:exception_cancel",
    "gallery:moderate",
    "riders:read",
    "riders:manage",
    "vendors:read",
    "vendors:manage",
    "vendors:documents:read",
  ],
  support_admin: ["orders:read", "refunds:read"],
};

export const adminHasPermission = (admin, permission) =>
  Boolean(
    admin &&
    (rolePermissions[admin.role]?.includes("*") ||
      rolePermissions[admin.role]?.includes(permission) ||
      admin.permissions?.includes(permission)),
  );

export const requireAdminPermission = (permission) =>
  asyncHandler(async (req, res, next) => {
    if (!adminHasPermission(req.admin, permission)) {
      throw new ApiError(403, "You do not have permission for this action");
    }
    next();
  });

export const protectAdmin = asyncHandler(async (req, res, next) => {
  let token;

  /* Authorization header */

  const authorization = req.headers.authorization;

  if (authorization && authorization.startsWith("Bearer ")) {
    token = authorization.split(" ")[1];
  }

  /* Cookie */

  if (!token && req.cookies?.adminToken) {
    token = req.cookies.adminToken;
  }

  if (!token) {
    throw new ApiError(401, "Admin login required");
  }

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_ADMIN_SECRET, {
      issuer: "food-delivery-platform",

      audience: "admin-panel",
    });
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  if (decoded.type !== "admin") {
    throw new ApiError(401, "Invalid admin token");
  }

  const admin = await Admin.findById(decoded.id);

  if (!admin) {
    throw new ApiError(401, "Admin does not exist");
  }

  if (!admin.isActive) {
    throw new ApiError(403, "Admin account is disabled");
  }

  req.admin = admin;

  next();
});
