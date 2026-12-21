import Order from "../models/order.js";
import { requestRefundForOrder } from "./orderFinancialService.js";
import { reconcileDeliveredRiderEarnings } from "./riderFinancialService.js";
import { generateWeeklyRiderPayouts } from "./riderPayoutService.js";
import { generateDueWeeklyVendorSettlements } from "./weeklyVendorSettlementService.js";
import { transitionParentedSubOrder } from "./multiVendorOrderService.js";

let processing = false;

export const processExpiredVendorOrders = async () => {
  if (processing) return { skipped: true };
  processing = true;

  try {
    const now = new Date();
    const expiredOrders = await Order.find({
      status: "placed",
      vendorAcceptanceDeadlineAt: { $lte: now },
    })
      .select("_id parentOrderId")
      .limit(100)
      .lean();

    let cancelled = 0;
    for (const expired of expiredOrders) {
      const cancellation = {
        cancelledBy: "system",
        reason: "Vendor acceptance timeout",
        cancelledAt: now,
      };
      const order = expired.parentOrderId
        ? await transitionParentedSubOrder({
            orderId: expired._id,
            parentOrderId: expired.parentOrderId,
            expectedStatus: "placed",
            status: "cancelled",
            deadlineBefore: now,
            update: { cancellation },
          })
        : await Order.findOneAndUpdate(
            {
              _id: expired._id,
              status: "placed",
              vendorAcceptanceDeadlineAt: { $lte: now },
            },
            { $set: { status: "cancelled", cancellation } },
            { returnDocument: "after", runValidators: true },
          );
      if (!order) continue;

      cancelled += 1;
      try {
        await requestRefundForOrder(order, {
          reason: "Vendor did not accept the order before the deadline",
          initiatedBy: "system",
        });
      } catch (error) {
        console.error(
          `Could not queue timeout refund for order ${order._id}:`,
          error,
        );
      }
    }

    const capturedCancelledOrders = await Order.find({
      status: { $in: ["cancelled", "rejected"] },
      "payment.method": { $ne: "cash" },
      "payment.status": { $in: ["pending", "paid", "partially_refunded"] },
    })
      .sort({ updatedAt: 1 })
      .limit(100);

    for (const order of capturedCancelledOrders) {
      try {
        await requestRefundForOrder(order, {
          reason: order.cancellation?.reason || "Order was cancelled",
          initiatedBy: "system",
        });
      } catch (error) {
        console.error(
          `Could not reconcile cancellation refund for order ${order._id}:`,
          error,
        );
      }
    }

    try {
      await reconcileDeliveredRiderEarnings();
    } catch (error) {
      console.error("Could not reconcile delivered rider earnings:", error);
    }
    try {
      await generateWeeklyRiderPayouts(now);
    } catch (error) {
      console.error("Could not generate weekly rider payouts:", error);
    }
    try {
      await generateDueWeeklyVendorSettlements(now);
    } catch (error) {
      console.error("Could not generate weekly vendor settlements:", {
        errorName: error.name,
        errorCode: error.code,
      });
    }

    return { cancelled, reconciled: capturedCancelledOrders.length };
  } finally {
    processing = false;
  }
};
