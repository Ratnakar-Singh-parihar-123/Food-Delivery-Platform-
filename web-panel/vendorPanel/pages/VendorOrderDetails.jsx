import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  Truck,
  Package,
  User,
  Phone,
  MapPin,
  FileText,
  IndianRupee,
  Calendar,
  CreditCard,
  ShieldAlert,
  LoaderCircle,
  Printer,
  ChevronRight,
  Sparkles,
  Bike,
  Check,
  X,
  RefreshCw,
  Hash,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import toast from "react-hot-toast";

import {
  getVendorOrderApi,
  acceptVendorOrderApi,
  rejectVendorOrderApi,
  updateVendorOrderStatusApi,
} from "../../src/api/vendorApi";
import { useSocket } from "../context/SocketContext";

// ─── Status Configuration ──────────────────────────────────
const STATUS_CONFIG = {
  placed: {
    label: "Placed",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-500",
    icon: CheckCircle2,
  },
  preparing: {
    label: "Preparing",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
    dot: "bg-purple-500",
    icon: Package,
  },
  ready_for_pickup: {
    label: "Ready for Pickup",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
    icon: CheckCircle2,
  },
  rider_assigned: {
    label: "Rider Assigned",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-500",
    icon: Bike,
  },
  picked_up: {
    label: "Picked Up",
    badge: "bg-cyan-50 text-cyan-700 border-cyan-200",
    dot: "bg-cyan-500",
    icon: Truck,
  },
  on_the_way: {
    label: "Out for Delivery",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
    icon: Truck,
  },
  delivered: {
    label: "Delivered",
    badge: "bg-gray-100 text-gray-700 border-gray-300",
    dot: "bg-gray-500",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelled",
    badge: "bg-red-50 text-red-700 border-red-200",
    dot: "bg-red-500",
    icon: AlertCircle,
  },
  rejected: {
    label: "Rejected",
    badge: "bg-red-50 text-red-700 border-red-200",
    dot: "bg-red-500",
    icon: AlertCircle,
  },
};

const TIMELINE_STEPS = [
  { key: "placed", label: "Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "preparing", label: "Kitchen Prep" },
  { key: "ready_for_pickup", label: "Ready" },
  { key: "on_the_way", label: "On Way" },
  { key: "delivered", label: "Delivered" },
];

export default function VendorOrderDetails({ orderId: propOrderId, onClose }) {
  const params = useParams();
  const navigate = useNavigate();
  const effectiveOrderId = propOrderId || params.id;

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const { socket, joinOrderRoom, leaveOrderRoom } = useSocket();

  const fetchOrder = useCallback(async () => {
    if (!effectiveOrderId) return;
    try {
      setLoading(true);
      const res = await getVendorOrderApi(effectiveOrderId);
      const orderData = res?.data?.order || res?.data || res;
      setOrder(orderData);
    } catch (err) {
      console.error("Failed to load order:", err);
      toast.error(err?.response?.data?.message || "Failed to load order details.");
    } finally {
      setLoading(false);
    }
  }, [effectiveOrderId]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  // Socket listener for live updates on this order
  useEffect(() => {
    if (!socket || !effectiveOrderId) return;
    joinOrderRoom(effectiveOrderId);

    const handleUpdate = (updated) => {
      if (updated && (updated._id === effectiveOrderId || updated.id === effectiveOrderId)) {
        setOrder((prev) => ({ ...prev, ...updated }));
        toast.success(`Order status updated: ${updated.status || ""}`);
      }
    };

    socket.on("order:status:updated", handleUpdate);
    socket.on("order:updated", handleUpdate);

    return () => {
      leaveOrderRoom(effectiveOrderId);
      socket.off("order:status:updated", handleUpdate);
      socket.off("order:updated", handleUpdate);
    };
  }, [socket, effectiveOrderId, joinOrderRoom, leaveOrderRoom]);

  // Action Handlers
  const handleAccept = async () => {
    try {
      setActionLoading(true);
      await acceptVendorOrderApi(effectiveOrderId);
      toast.success("Order accepted successfully!");
      await fetchOrder();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to accept order.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      toast.error("Please enter a reason for rejecting this order.");
      return;
    }
    try {
      setActionLoading(true);
      await rejectVendorOrderApi(effectiveOrderId, rejectReason);
      toast.success("Order rejected.");
      setRejectModalOpen(false);
      await fetchOrder();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to reject order.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    try {
      setActionLoading(true);
      await updateVendorOrderStatusApi(effectiveOrderId, nextStatus);
      toast.success(`Status updated to ${nextStatus.replace(/_/g, " ")}`);
      await fetchOrder();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update order status.");
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading order details...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-2xl p-8 mx-auto text-center bg-white border border-slate-200 rounded-3xl">
        <AlertCircle className="w-12 h-12 mx-auto text-red-500" />
        <h3 className="mt-4 text-lg font-bold text-slate-900">Order Not Found</h3>
        <p className="mt-1 text-sm text-slate-500">
          We couldn't retrieve this order. It may have expired or belongs to another vendor.
        </p>
        <button
          onClick={() => (onClose ? onClose() : navigate("/vendor/all/orders"))}
          className="inline-flex items-center gap-2 px-5 py-2.5 mt-5 text-sm font-bold text-white bg-orange-500 rounded-xl hover:bg-orange-600 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Orders
        </button>
      </div>
    );
  }

  const statusInfo = STATUS_CONFIG[order.status] || STATUS_CONFIG.placed;
  const StatusIcon = statusInfo.icon;

  const currentStepIndex = TIMELINE_STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === "cancelled" || order.status === "rejected";

  return (
    <div className="max-w-6xl pb-16 mx-auto space-y-6">
      {/* ─── Top Navigation & Controls ─── */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white border border-slate-100 shadow-sm rounded-2xl">
        <div className="flex items-center gap-3">
          {onClose ? (
            <button
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <button
              onClick={() => navigate(-1)}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-lg font-black text-slate-900">
                #{order.orderNumber || String(order._id).slice(-8).toUpperCase()}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusInfo.badge}`}
              >
                <span className={`w-2 h-2 rounded-full ${statusInfo.dot}`} />
                {statusInfo.label}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Placed on {order.createdAt ? format(new Date(order.createdAt), "dd MMM yyyy, hh:mm a") : "N/A"}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={fetchOrder}
            title="Refresh order"
            className="p-2.5 text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={handlePrint}
            title="Print invoice"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition"
          >
            <Printer className="w-4 h-4" /> Print KOT
          </button>

          {/* Lifecycle Action Buttons */}
          {order.status === "placed" && (
            <>
              <button
                onClick={() => setRejectModalOpen(true)}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl border border-red-200 transition disabled:opacity-50"
              >
                Reject Order
              </button>
              <button
                onClick={handleAccept}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
              >
                <Check className="w-4 h-4" /> Accept Order
              </button>
            </>
          )}

          {order.status === "confirmed" && (
            <button
              onClick={() => handleStatusChange("preparing")}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-purple-600 rounded-xl shadow-md shadow-purple-600/20 hover:bg-purple-700 transition disabled:opacity-50"
            >
              <Package className="w-4 h-4" /> Start Preparing
            </button>
          )}

          {order.status === "preparing" && (
            <button
              onClick={() => handleStatusChange("ready_for_pickup")}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-emerald-600 rounded-xl shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" /> Mark Ready for Pickup
            </button>
          )}
        </div>
      </div>

      {/* ─── Timeline Bar ─── */}
      {!isCancelled && (
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-2xl">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">
            Order Progress
          </h4>
          <div className="relative flex items-center justify-between">
            {/* Background line */}
            <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 bg-slate-100 -z-0" />
            <div
              className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-orange-500 transition-all duration-500 -z-0"
              style={{
                width: `${Math.max(0, (currentStepIndex / (TIMELINE_STEPS.length - 1)) * 100)}%`,
              }}
            />

            {TIMELINE_STEPS.map((step, idx) => {
              const isDone = currentStepIndex >= idx;
              const isCurrent = currentStepIndex === idx;

              return (
                <div key={step.key} className="relative z-10 flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all ${
                      isDone
                        ? "bg-orange-500 text-white shadow-md shadow-orange-500/30 ring-4 ring-orange-100"
                        : "bg-slate-100 text-slate-400"
                    } ${isCurrent ? "scale-110" : ""}`}
                  >
                    {isDone ? <Check className="w-4 h-4 stroke-[3]" /> : idx + 1}
                  </div>
                  <span
                    className={`mt-2 text-[11px] font-bold ${
                      isDone ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── Main Content Grid ─── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Items & Instructions (2 Cols) */}
        <div className="space-y-6 lg:col-span-2">
          {/* Order Items Card */}
          <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-2xl">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-orange-500" />
                <h3 className="text-base font-black text-slate-900">
                  Ordered Items ({order.items?.length || 0})
                </h3>
              </div>
              <span className="text-xs font-bold text-slate-400">
                Item Total: ₹{order.pricing?.itemTotal || 0}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {(order.items || []).map((item, index) => (
                <div key={index} className="flex items-center justify-between py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-8 h-8 text-xs font-black text-orange-600 bg-orange-50 rounded-xl">
                      {item.quantity}x
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{item.name}</h4>
                      {item.variant && (
                        <p className="text-xs text-slate-400">
                          {item.variant.name}: {item.variant.value}
                        </p>
                      )}
                      {item.addons && item.addons.length > 0 && (
                        <p className="text-xs text-slate-400">
                          Addons: {item.addons.map((a) => a.name).join(", ")}
                        </p>
                      )}
                      <p className="text-xs font-medium text-slate-500">₹{item.unitPrice} each</p>
                    </div>
                  </div>
                  <span className="text-sm font-black text-slate-900">
                    ₹{item.totalPrice || item.unitPrice * item.quantity}
                  </span>
                </div>
              ))}
            </div>

            {/* Customer Special Instructions */}
            {order.customerNote && (
              <div className="p-3.5 mt-4 bg-amber-50/70 border border-amber-200 rounded-xl text-amber-900">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                  Customer Cooking Note
                </p>
                <p className="mt-1 text-xs font-medium">{order.customerNote}</p>
              </div>
            )}
          </div>

          {/* Pricing & Earnings Card */}
          <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-2xl">
            <h3 className="text-base font-black text-slate-900 mb-4 flex items-center gap-2">
              <IndianRupee className="w-5 h-5 text-orange-500" /> Bill & Settlement Breakdown
            </h3>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Items Subtotal</span>
                <span>₹{order.pricing?.itemTotal || 0}</span>
              </div>
              {Boolean(order.pricing?.packagingCharge) && (
                <div className="flex justify-between text-slate-600">
                  <span>Packaging Charges</span>
                  <span>₹{order.pricing.packagingCharge}</span>
                </div>
              )}
              {Boolean(order.pricing?.tax) && (
                <div className="flex justify-between text-slate-600">
                  <span>Taxes & GST</span>
                  <span>₹{order.pricing.tax}</span>
                </div>
              )}
              {Boolean(order.pricing?.deliveryCharge) && (
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Charge</span>
                  <span>₹{order.pricing.deliveryCharge}</span>
                </div>
              )}
              {Boolean(order.pricing?.discount) && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Discount Applied ({order.coupon?.code || "PROMO"})</span>
                  <span>-₹{order.pricing.discount}</span>
                </div>
              )}
              <div className="pt-3 border-t border-slate-100 flex justify-between text-base font-black text-slate-900">
                <span>Customer Grand Total</span>
                <span className="text-orange-600">₹{order.pricing?.grandTotal || 0}</span>
              </div>
            </div>

            {/* Vendor Net Settlement Box */}
            <div className="mt-6 p-4 bg-orange-50/60 border border-orange-200 rounded-xl">
              <p className="text-xs font-bold text-orange-800 uppercase tracking-wider">
                Vendor Earning Details
              </p>
              <div className="mt-2 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500">Platform Commission:</span>
                  <p className="font-bold text-slate-800">
                    ₹{order.commission?.amount || 0} ({order.commission?.percentage || 0}%)
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Your Net Earning:</span>
                  <p className="text-base font-black text-emerald-600">
                    ₹{order.commission?.vendorEarning || order.pricing?.itemTotal || 0}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Customer & Delivery Info */}
        <div className="space-y-6">
          {/* Customer Details Card */}
          <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-2xl">
            <h3 className="text-base font-black text-slate-900 mb-4 flex items-center gap-2">
              <User className="w-5 h-5 text-orange-500" /> Customer Details
            </h3>

            <div className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">Customer Name</p>
                <p className="font-bold text-slate-800">
                  {order.customer?.firstName
                    ? `${order.customer.firstName} ${order.customer.lastName || ""}`
                    : order.deliveryAddress?.name || "Customer"}
                </p>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">Contact Phone</p>
                <a
                  href={`tel:${order.customer?.phone || order.deliveryAddress?.phone}`}
                  className="inline-flex items-center gap-1.5 font-bold text-orange-600 hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {order.customer?.phone || order.deliveryAddress?.phone || "No phone provided"}
                </a>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">Delivery Address</p>
                <div className="flex items-start gap-1.5 mt-1 text-slate-700">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <p className="text-xs font-medium leading-relaxed">
                    {[
                      order.deliveryAddress?.addressLine,
                      order.deliveryAddress?.landmark,
                      order.deliveryAddress?.city,
                      order.deliveryAddress?.state,
                      order.deliveryAddress?.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Address not available"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Rider Details Card */}
          <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-2xl">
            <h3 className="text-base font-black text-slate-900 mb-4 flex items-center gap-2">
              <Bike className="w-5 h-5 text-orange-500" /> Delivery Partner
            </h3>

            {order.rider ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                    {order.rider.firstName?.charAt(0) || "R"}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {order.rider.firstName} {order.rider.lastName || ""}
                    </h4>
                    <p className="text-xs text-slate-400">Assigned Delivery Rider</p>
                  </div>
                </div>
                {order.rider.phone && (
                  <a
                    href={`tel:${order.rider.phone}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call Rider ({order.rider.phone})
                  </a>
                )}
                {order.pickupCode && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Pickup Handover Code</p>
                    <p className="font-mono text-lg font-black text-slate-900 tracking-widest mt-0.5">
                      {order.pickupCode}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-4 text-center">
                <p className="text-xs text-slate-500">No delivery partner assigned yet.</p>
                <p className="text-[11px] text-amber-600 font-semibold mt-1">
                  A rider will be auto-allocated as food preparation finishes.
                </p>
              </div>
            )}
          </div>

          {/* Payment Method Card */}
          <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-2xl">
            <h3 className="text-base font-black text-slate-900 mb-4 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-orange-500" /> Payment Information
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Method</span>
                <span className="font-bold uppercase text-slate-800">
                  {order.payment?.method || "UPI"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status</span>
                <span
                  className={`font-bold capitalize ${
                    order.payment?.status === "paid" ? "text-emerald-600" : "text-amber-600"
                  }`}
                >
                  {order.payment?.status || "Pending"}
                </span>
              </div>
              {order.payment?.transactionId && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Transaction ID</span>
                  <span className="font-mono text-slate-800">{order.payment.transactionId}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Reject Order Modal ─── */}
      <AnimatePresence>
        {rejectModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md p-6 bg-white border border-slate-100 shadow-2xl rounded-3xl"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 text-red-600 bg-red-50 rounded-2xl">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">Reject Order</h3>
                  <p className="text-xs text-slate-500">Order #{order.orderNumber}</p>
                </div>
              </div>

              <p className="text-xs text-slate-600 mb-3">
                Please provide a reason for rejecting this order so the customer can be notified:
              </p>

              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="E.g., Item out of stock, kitchen closed, high rush..."
                rows={3}
                className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100 transition resize-none"
              />

              <div className="flex items-center justify-end gap-2 mt-5">
                <button
                  onClick={() => setRejectModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReject}
                  disabled={actionLoading}
                  className="px-5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition disabled:opacity-50"
                >
                  {actionLoading ? "Rejecting..." : "Confirm Reject"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
