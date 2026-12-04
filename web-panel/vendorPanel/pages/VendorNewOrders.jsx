import { useEffect, useState, useRef, useMemo } from "react";
import {
  ShoppingBag,
  User,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  LoaderCircle,
  Eye,
  TrendingUp,
  Package,
  ChevronRight,
  Sparkles,
  Zap,
  Check,
  X,
  RefreshCw,
  Phone,
  MapPin,
  Bike,
  ChefHat,
  Volume2,
  VolumeX,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { formatDistanceToNow, format } from "date-fns";
import toast from "react-hot-toast";

import {
  getVendorLiveOrdersApi,
  acceptVendorOrderApi,
  rejectVendorOrderApi,
  updateVendorOrderStatusApi,
} from "../../src/api/vendorApi";
import VendorOrderDetails from "./VendorOrderDetails";
import {
  VendorPageHeader,
  vendorSecondaryButton,
} from "../components/VendorUI";

// ─── Status Badges ──────────────────────────────────────────
const STATUS_CONFIG = {
  placed: {
    label: "Awaiting Acceptance",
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
    label: "In Kitchen",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
    dot: "bg-purple-500",
    icon: ChefHat,
  },
  ready_for_pickup: {
    label: "Ready for Rider",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
    icon: Package,
  },
  rider_assigned: {
    label: "Rider Allocated",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-500",
    icon: Bike,
  },
  picked_up: {
    label: "Picked Up",
    badge: "bg-cyan-50 text-cyan-700 border-cyan-200",
    dot: "bg-cyan-500",
    icon: Bike,
  },
  on_the_way: {
    label: "Out for Delivery",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
    icon: Bike,
  },
};

export default function VendorNewOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'placed' | 'confirmed' | 'preparing' | 'ready_for_pickup'

  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [rejectModalOrder, setRejectModalOrder] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const previousIdsRef = useRef([]);

  // Fetch Live Orders
  const fetchLiveOrders = async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const res = await getVendorLiveOrdersApi();
      const list = res?.data?.orders || [];
      setOrders(list);

      // Check for new incoming orders
      const currentIds = list.map((o) => o._id);
      const newOrders = list.filter(
        (o) => !previousIdsRef.current.includes(o._id) && o.status === "placed",
      );

      if (newOrders.length > 0 && previousIdsRef.current.length > 0) {
        toast.custom(
          (t) => (
            <div className="flex items-center gap-3 p-4 bg-orange-600 text-white rounded-2xl shadow-xl">
              <Zap className="w-5 h-5 text-amber-300 animate-bounce" />
              <div>
                <p className="text-xs font-bold">New Order Received!</p>
                <p className="text-[11px] text-orange-100">Order #{newOrders[0].orderNumber}</p>
              </div>
            </div>
          ),
          { duration: 5000 },
        );
      }
      previousIdsRef.current = currentIds;
    } catch (err) {
      console.error("Live orders fetch error:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLiveOrders(true);
    const interval = setInterval(() => fetchLiveOrders(false), 5000);
    return () => clearInterval(interval);
  }, []);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    if (activeTab === "all") return orders;
    return orders.filter((o) => o.status === activeTab);
  }, [orders, activeTab]);

  // Tab counts
  const counts = useMemo(() => {
    const c = { all: orders.length, placed: 0, confirmed: 0, preparing: 0, ready: 0 };
    orders.forEach((o) => {
      if (o.status === "placed") c.placed++;
      else if (o.status === "confirmed") c.confirmed++;
      else if (o.status === "preparing") c.preparing++;
      else if (o.status === "ready_for_pickup") c.ready++;
    });
    return c;
  }, [orders]);

  // Actions
  const handleAccept = async (orderId) => {
    try {
      setActionLoading(true);
      await acceptVendorOrderApi(orderId);
      toast.success("Order accepted! Moved to confirmed.");
      fetchLiveOrders(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to accept order");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      toast.error("Please provide a rejection reason.");
      return;
    }
    try {
      setActionLoading(true);
      await rejectVendorOrderApi(rejectModalOrder._id, rejectReason);
      toast.success("Order rejected.");
      setRejectModalOrder(null);
      setRejectReason("");
      fetchLiveOrders(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to reject order");
    } finally {
      setActionLoading(false);
    }
  };

  const handleStatusChange = async (orderId, nextStatus) => {
    try {
      setActionLoading(true);
      await updateVendorOrderStatusApi(orderId, nextStatus);
      toast.success(`Status updated to ${nextStatus.replace(/_/g, " ")}`);
      fetchLiveOrders(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update status");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Connecting to live order feed...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Top Live Operations Cockpit Header ─── */}
      <VendorPageHeader
        eyebrow="Kitchen operations"
        icon={ChefHat}
        title="Live Orders"
        subtitle={`${orders.length} active · Real-time kitchen order dispatching · Auto-refresh every 5 seconds`}
        actions={
          <button
            onClick={() => fetchLiveOrders(false)}
            className={`${vendorSecondaryButton} px-3`}
            title="Refresh active orders"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        }
      />

      {/* ─── Filter Tabs ─── */}
      <div className="flex flex-wrap items-center gap-2 p-3 bg-white border border-slate-100 shadow-sm rounded-2xl">
        <button
          onClick={() => setActiveTab("all")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
            activeTab === "all"
              ? "bg-slate-900 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>All Live</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
            {counts.all}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("placed")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
            activeTab === "placed"
              ? "bg-orange-500 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>New / Pending</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              counts.placed > 0 ? "bg-red-500 text-white animate-pulse" : "bg-slate-200 text-slate-700"
            }`}
          >
            {counts.placed}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("confirmed")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
            activeTab === "confirmed"
              ? "bg-blue-600 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>Confirmed</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
            {counts.confirmed}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("preparing")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
            activeTab === "preparing"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>Cooking</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
            {counts.preparing}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("ready_for_pickup")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
            activeTab === "ready_for_pickup"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>Ready for Pickup</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
            {counts.ready}
          </span>
        </button>
      </div>

      {/* ─── Live Orders Grid ─── */}
      {filteredOrders.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-100 rounded-3xl">
          <ChefHat className="w-12 h-12 mx-auto text-slate-300 stroke-[1.5]" />
          <h4 className="mt-3 text-base font-black text-slate-800">No active live orders</h4>
          <p className="mt-1 text-xs text-slate-400">
            Incoming orders will appear here immediately as customers place them.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOrders.map((order) => {
            const statusBadge = STATUS_CONFIG[order.status] || STATUS_CONFIG.placed;
            const isNew = order.status === "placed";

            return (
              <motion.div
                key={order._id}
                layout
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className={`p-5 bg-white rounded-3xl border transition-all shadow-xs hover:shadow-md flex flex-col justify-between ${
                  isNew
                    ? "border-amber-300 ring-2 ring-amber-100"
                    : "border-slate-100"
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="font-mono font-bold text-sm text-slate-900 block">
                        #{order.orderNumber || String(order._id).slice(-8).toUpperCase()}
                      </span>
                      <span className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {order.createdAt
                          ? formatDistanceToNow(new Date(order.createdAt), { addSuffix: true })
                          : "Just now"}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                      {statusBadge.label}
                    </span>
                  </div>

                  {/* Customer details */}
                  <div className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-slate-800">
                        {order.customer?.firstName
                          ? `${order.customer.firstName} ${order.customer.lastName || ""}`
                          : order.deliveryAddress?.name || "Customer"}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {order.payment?.method?.toUpperCase() || "COD"} • ₹
                        {order.pricing?.grandTotal || 0}
                      </p>
                    </div>

                    <button
                      onClick={() => setSelectedOrderId(order._id)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
                      title="View Details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Items summary */}
                  <div className="p-3 bg-slate-50 rounded-xl space-y-1.5 text-xs">
                    {(order.items || []).slice(0, 4).map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between">
                        <span className="text-slate-700 font-semibold truncate max-w-[190px]">
                          {it.quantity}x {it.name}
                        </span>
                        <span className="font-bold text-slate-900">
                          ₹{it.totalPrice || (it.unitPrice || 0) * (it.quantity || 1)}
                        </span>
                      </div>
                    ))}
                    {(order.items || []).length > 4 && (
                      <p className="text-[10px] text-slate-400 font-semibold pt-1">
                        + {(order.items || []).length - 4} more items
                      </p>
                    )}
                  </div>

                  {/* Note */}
                  {order.customerNote && (
                    <div className="mt-2.5 p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 font-medium">
                      Note: {order.customerNote}
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  {order.status === "placed" && (
                    <>
                      <button
                        onClick={() => setRejectModalOrder(order)}
                        className="px-3 py-1.5 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleAccept(order._id)}
                        disabled={actionLoading}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-4 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-xs hover:brightness-105 transition"
                      >
                        <Check className="w-3.5 h-3.5" /> Accept Order
                      </button>
                    </>
                  )}

                  {order.status === "confirmed" && (
                    <button
                      onClick={() => handleStatusChange(order._id, "preparing")}
                      disabled={actionLoading}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-xs transition"
                    >
                      <ChefHat className="w-3.5 h-3.5" /> Start Cooking
                    </button>
                  )}

                  {order.status === "preparing" && (
                    <button
                      onClick={() => handleStatusChange(order._id, "ready_for_pickup")}
                      disabled={actionLoading}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Ready for Pickup
                    </button>
                  )}

                  {order.status === "ready_for_pickup" && (
                    <div className="w-full flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold text-emerald-600">Awaiting Rider Handover</span>
                      {order.pickupCode && (
                        <span className="font-mono font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-lg">
                          Code: {order.pickupCode}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ─── DETAILS MODAL ─── */}
      <AnimatePresence>
        {selectedOrderId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#F8FAFC] border border-slate-200 rounded-3xl shadow-2xl p-4 sm:p-6"
            >
              <button
                onClick={() => setSelectedOrderId(null)}
                className="absolute top-4 right-4 z-20 p-2 text-slate-500 hover:text-slate-800 bg-white hover:bg-slate-100 rounded-2xl shadow-sm border border-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
              <VendorOrderDetails
                orderId={selectedOrderId}
                onClose={() => {
                  setSelectedOrderId(null);
                  fetchLiveOrders(false);
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── REJECT MODAL ─── */}
      <AnimatePresence>
        {rejectModalOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md p-6 bg-white border border-slate-200 rounded-3xl shadow-2xl"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 text-red-600 bg-red-50 rounded-2xl">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Reject Incoming Order</h3>
                  <p className="text-xs text-slate-400">
                    Order #{rejectModalOrder.orderNumber}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600 mb-2">
                Specify reason for rejection so the customer is properly informed:
              </p>

              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="E.g., Item out of stock, kitchen closed, extreme rush..."
                rows={3}
                className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-red-500 transition resize-none"
              />

              <div className="flex items-center justify-end gap-2 mt-4">
                <button
                  onClick={() => setRejectModalOrder(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReject}
                  disabled={actionLoading}
                  className="px-5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition disabled:opacity-50"
                >
                  Confirm Reject
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
