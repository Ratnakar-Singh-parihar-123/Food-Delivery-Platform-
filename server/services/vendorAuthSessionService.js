import jwt from "jsonwebtoken";
import VendorAuthSession from "../models/VendorAuthSession.js";
import Vendor from "../models/vendor.js";
import { generateVendorToken } from "../utils/generateToken.js";

const clientTypeFrom = (value) =>
  value === "web" || value === "mobile" ? value : "other";

export const createVendorAuthSessionService = ({
  sessionModel = VendorAuthSession,
  vendorModel = Vendor,
  tokenGenerator = generateVendorToken,
  now = () => new Date(),
} = {}) => ({
  create: async (vendor, { clientType, userAgent } = {}) => {
    const token = tokenGenerator(vendor);
    const decoded = jwt.decode(token);
    if (!decoded?.jti || !decoded?.exp) {
      throw new Error("Generated vendor token is missing session claims");
    }

    await sessionModel.create({
      vendorId: vendor._id,
      jti: decoded.jti,
      clientType: clientTypeFrom(clientType),
      userAgent: String(userAgent || "").slice(0, 300),
      expiresAt: new Date(decoded.exp * 1000),
    });
    return token;
  },

  isActive: async (vendorId, jti) => {
    if (!jti) return false;
    const session = await sessionModel.findOne({
      vendorId,
      jti,
      revokedAt: null,
      expiresAt: { $gt: now() },
    });
    return Boolean(session);
  },

  revoke: async (vendorId, jti) => {
    if (!jti) return false;
    const result = await sessionModel.updateOne(
      { vendorId, jti, revokedAt: null },
      { $set: { revokedAt: now() } },
    );
    return result.modifiedCount > 0;
  },

  revokeOthers: async (vendorId, currentJti) => {
    const result = await sessionModel.updateMany(
      {
        vendorId,
        revokedAt: null,
        ...(currentJti ? { jti: { $ne: currentJti } } : {}),
      },
      { $set: { revokedAt: now() } },
    );
    return result.modifiedCount;
  },

  revokeAll: async (vendorId) => {
    const vendor = await vendorModel.findByIdAndUpdate(
      vendorId,
      { $inc: { authVersion: 1 } },
      { returnDocument: "after", select: "+authVersion" },
    );
    if (!vendor) return false;
    await sessionModel.updateMany(
      { vendorId, revokedAt: null },
      { $set: { revokedAt: now() } },
    );
    return true;
  },
});

const vendorAuthSessionService = createVendorAuthSessionService();

export const createVendorAuthSession = vendorAuthSessionService.create;
export const isVendorAuthSessionActive = vendorAuthSessionService.isActive;
export const revokeVendorAuthSession = vendorAuthSessionService.revoke;
export const revokeOtherVendorAuthSessions =
  vendorAuthSessionService.revokeOthers;
export const revokeAllVendorAuthSessions = vendorAuthSessionService.revokeAll;
