import jwt from "jsonwebtoken";
import { parseCookie } from "cookie";

import Admin from "../models/admin.js";
import Vendor from "../models/vendor.js";
import Customer from "../models/customer.js";
import Rider from "../models/rider.js";
import VendorAuthSession from "../models/VendorAuthSession.js";
import TiffinHouse from "../models/TiffinHouse.js";

const tokenTypes = {
  admin: {
    Model: Admin,
    secret: () => process.env.JWT_ADMIN_SECRET,
    audience: "admin-panel",
  },
  vendor: {
    Model: Vendor,
    secret: () => process.env.JWT_VENDOR_SECRET,
    audience: "vendor-panel",
  },
  customer: {
    Model: Customer,
    secret: () => process.env.JWT_CUSTOMER_SECRET,
    audience: "customer-app",
  },
  rider: {
    Model: Rider,
    secret: () => process.env.JWT_RIDER_SECRET,
    audience: "rider-app",
  },
  houseTiffin: {
    Model: TiffinHouse,
    secret: () => process.env.JWT_HOUSE_TIFFIN_SECRET,
  },
};

const createAuthError = (message, code) => {
  const error = new Error(message);
  error.data = { code };
  return error;
};

export const socketAuth = async (socket, next) => {
  try {
    const suppliedToken = socket.handshake.auth?.token;
    let token =
      typeof suppliedToken === "string" && suppliedToken.trim()
        ? suppliedToken.trim()
        : null;
    if (!token && socket.handshake.headers.cookie) {
      const cookies = parseCookie(socket.handshake.headers.cookie);
      token =
        cookies.adminToken ||
        cookies.vendorToken ||
        cookies.customerToken ||
        cookies.riderToken;
    }

    if (!token) {
      return next(createAuthError("Authentication required", "AUTH_REQUIRED"));
    }

    const tokenPayload = jwt.decode(token);
    const tokenType =
      tokenPayload && typeof tokenPayload === "object"
        ? tokenPayload.type
        : null;
    if (!Object.hasOwn(tokenTypes, tokenType)) {
      return next(
        createAuthError(
          "Invalid or expired authentication token",
          "INVALID_TOKEN",
        ),
      );
    }
    const config = tokenTypes[tokenType];

    let decoded;
    try {
      decoded = jwt.verify(token, config.secret(), {
        ...(config.audience
          ? {
              issuer: "food-delivery-platform",
              audience: config.audience,
            }
          : {}),
      });
    } catch (error) {
      const expired = error.name === "TokenExpiredError";
      return next(
        createAuthError(
          expired
            ? "Authentication token expired"
            : "Invalid or expired authentication token",
          expired ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
        ),
      );
    }

    const userId = decoded.id || decoded._id || decoded.vendorId;
    if (!userId) {
      return next(
        createAuthError("Invalid authentication token payload", "INVALID_TOKEN"),
      );
    }

    const userQuery = config.Model.findById(userId);
    const user =
      tokenType === "vendor" && typeof userQuery?.select === "function"
        ? await userQuery.select("+authVersion")
        : await userQuery;
    if (!user) {
      return next(
        createAuthError(`${tokenType} account not found`, "ACCOUNT_NOT_FOUND"),
      );
    }

    if (user.isBlocked) {
      return next(
        createAuthError(`${tokenType} account blocked`, "ACCOUNT_BLOCKED"),
      );
    }
    if (user.isActive === false) {
      return next(
        createAuthError(`${tokenType} account inactive`, "ACCOUNT_INACTIVE"),
      );
    }
    if (tokenType === "vendor") {
      if (Number(decoded.authVersion || 0) !== Number(user.authVersion || 0)) {
        return next(
          createAuthError("Vendor session has been revoked", "SESSION_REVOKED"),
        );
      }
      if (decoded.jti) {
        const activeSession = await VendorAuthSession.exists({
          vendorId: user._id,
          jti: decoded.jti,
          revokedAt: null,
          expiresAt: { $gt: new Date() },
        });
        if (!activeSession) {
          return next(
            createAuthError(
              "Vendor session has been revoked or expired",
              "SESSION_REVOKED",
            ),
          );
        }
      }
    }

    socket.user = user;
    socket.userId = user._id.toString();
    socket.userType = tokenType;
    return next();
  } catch (error) {
    console.error("Socket authentication error:", {
      name: error.name,
      code: error.code,
      message: error.message,
    });
    return next(
      createAuthError("Socket authentication failed", "AUTHENTICATION_FAILED"),
    );
  }
};
