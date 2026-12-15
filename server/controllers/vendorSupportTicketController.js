import crypto from "node:crypto";
import SupportTicket from "../models/supportTicket.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { createAuditLog } from "../services/auditLogService.js";

export const createVendorSupportTicket = asyncHandler(async (req, res) => {
  const subject = typeof req.body?.subject === "string" ? req.body.subject.trim() : "";
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const type = ["Payment", "Delivery", "Vendor", "Rider", "Order", "General"].includes(req.body?.type)
    ? req.body.type
    : "General";
  if (subject.length < 3 || subject.length > 120) {
    throw new ApiError(400, "Subject must be between 3 and 120 characters");
  }
  if (message.length < 10 || message.length > 2000) {
    throw new ApiError(400, "Message must be between 10 and 2000 characters");
  }
  const ticket = await SupportTicket.create({
    ticketId: `FM-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
    vendorId: req.vendor._id,
    issue: `${subject}\n\n${message}`,
    type,
    priority: "Medium",
    status: "open",
  });
  await createAuditLog({
    actor: {
      id: req.vendor._id,
      type: "vendor",
      name: req.vendor.businessName,
      email: req.vendor.email,
    },
    action: "create",
    module: "support_ticket",
    target: { id: ticket._id, type: "support_ticket", name: ticket.ticketId },
    description: "Vendor created a support ticket",
    req,
  });
  res.status(201).json({
    success: true,
    data: {
      ticket: {
        id: ticket.ticketId,
        status: ticket.status,
        type: ticket.type,
        createdAt: ticket.createdAt,
      },
    },
  });
});

export const getVendorSupportTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ vendorId: req.vendor._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .select("ticketId issue priority type status resolution resolvedAt createdAt")
    .lean();
  res.status(200).json({
    success: true,
    data: {
      tickets: tickets.map((ticket) => ({
        id: ticket.ticketId,
        issue: ticket.issue,
        priority: ticket.priority,
        type: ticket.type,
        status: ticket.status,
        resolution: ticket.resolution || "",
        resolvedAt: ticket.resolvedAt || null,
        createdAt: ticket.createdAt,
      })),
    },
  });
});
