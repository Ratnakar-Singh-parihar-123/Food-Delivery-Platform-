import asyncHandler from "../utils/asyncHandler.js";
import VendorCodLedger from "../models/VendorCodLedger.js";

export const getVendorCodLedger = asyncHandler(async (req, res) => {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const skip = (page - 1) * limit;
  const filter = { vendorId: req.vendor._id };

  const [entries, total, summary] = await Promise.all([
    VendorCodLedger.find(filter)
      .populate("orderId", "orderNumber status payment.status pricing.grandTotal")
      .populate("riderId", "firstName lastName phone")
      .sort({ collectedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    VendorCodLedger.countDocuments(filter),
    VendorCodLedger.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          collectedPaise: { $sum: "$collectedAmountPaise" },
          remittedPaise: { $sum: "$remittedAmountPaise" },
          adminReceivedPaise: { $sum: "$adminReceivedAmountPaise" },
          outstandingPaise: { $sum: "$outstandingAmountPaise" },
          shortPaise: { $sum: "$shortAmountPaise" },
          excessPaise: { $sum: "$excessAmountPaise" },
          vendorPayablePaise: { $sum: "$vendorPayablePaise" },
          vendorSettledPaise: { $sum: "$vendorSettledAmountPaise" },
        },
      },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      summary: summary[0] || {
        collectedPaise: 0,
        remittedPaise: 0,
        adminReceivedPaise: 0,
        outstandingPaise: 0,
        shortPaise: 0,
        excessPaise: 0,
        vendorPayablePaise: 0,
        vendorSettledPaise: 0,
      },
      entries,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});
