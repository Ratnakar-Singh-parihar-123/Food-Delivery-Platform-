import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import VendorServiceAreaRequest from "../models/VendorServiceAreaRequest.js";
import ServiceArea from "../models/serviceArea.js";
import Vendor from "../models/vendor.js";
import { createAuditLog } from "../services/auditLogService.js";
import { normalizeGeoPoint } from "../utils/geoUtils.js";

export const getAdminVendorServiceAreaRequests = asyncHandler(
  async (req, res) => {
    const filter = {};
    if (["pending", "approved", "rejected"].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.vendorId) filter.vendorId = req.query.vendorId;
    const requests = await VendorServiceAreaRequest.find(filter)
      .populate("vendorId", "businessName ownerFirstName ownerLastName")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    res.json({ success: true, data: { requests } });
  },
);

export const reviewVendorServiceAreaRequest = asyncHandler(
  async (req, res) => {
    const status = req.body?.status;
    if (!["approved", "rejected"].includes(status)) {
      throw new ApiError(400, "status must be approved or rejected");
    }
    const request = await VendorServiceAreaRequest.findById(req.params.requestId);
    if (!request) throw new ApiError(404, "Service-area request not found");
    if (request.status !== "pending") {
      throw new ApiError(409, "Service-area request was already reviewed");
    }
    if (status === "approved") {
      const vendor = await Vendor.findById(request.vendorId)
        .select("address.location")
        .lean();
      const vendorLocation = normalizeGeoPoint(vendor?.address?.location);
      if (
        !vendorLocation ||
        vendorLocation.coordinates[0] !== request.longitude ||
        vendorLocation.coordinates[1] !== request.latitude
      ) {
        throw new ApiError(
          409,
          "Vendor location changed after this request; ask the vendor to resubmit coverage",
        );
      }
    }
    if (status === "rejected") {
      const reason =
        typeof req.body?.rejectionReason === "string"
          ? req.body.rejectionReason.trim()
          : "";
      if (!reason) throw new ApiError(400, "A rejection reason is required");
      request.status = "rejected";
      request.rejectionReason = reason;
    } else {
      request.status = "approved";
      request.rejectionReason = "";
      await ServiceArea.updateOne(
        { vendorId: request.vendorId, name: request.name },
        {
          $set: {
            vendorId: request.vendorId,
            name: request.name,
            location: {
              type: "Point",
              coordinates: [request.longitude, request.latitude],
            },
            radius: request.radiusMetres,
            pinCodes: request.pinCodes,
            localities: request.localities,
            isActive: true,
          },
        },
        { upsert: true, runValidators: true },
      );
    }
    request.reviewedBy = req.admin._id;
    request.reviewedAt = new Date();
    await request.save();
    await createAuditLog({
      actor: {
        id: req.admin._id,
        type: "admin",
        name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
        email: req.admin.email,
      },
      action: `vendor_service_area_${status}`,
      module: "service_area",
      target: { id: request._id, type: "service_area_request", name: request.name },
      description:
        status === "rejected"
          ? request.rejectionReason
          : "Approved and activated vendor service area",
      req,
    });
    res.json({ success: true, data: { request } });
  },
);
