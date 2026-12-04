import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  X,
  Clock,
  Package,
  AlertCircle,
  CheckCircle2,
  Truck,
  User,
  Phone,
  Hash,
  LoaderCircle,
  RefreshCw,
  ChefHat,
  Bike,
  Check,
  Eye,
  Flame,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import toast from "react-hot-toast";

import {
  getVendorOrdersApi,
  updateVendorOrderStatusApi,
} from "../../src/api/vendorApi";
import VendorOrderDetails from "./VendorOrderDetails";

export default function PreparingOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const fetchPreparingOrders = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const res = await getVendorOrdersApi({ status: "preparing" });
      const list = res?.data?.orders || (Array.isArray(res?.data) ? res.data : []);
      // Filter specifically for preparing
      const prepList = list.filter((o) => o.status === "preparing");
      setOrders(prepList);
    } catch (err) {
      console.error("Failed to load preparing orders:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPreparingOrders(true);
    const interval = setInterval(() => fetchPreparingOrders(false), 8000);
    return () => clearInterval(interval);
  }, [fetchPreparingOrders]);

  const handleMarkReady = async (orderId) => {
    try {
      setActionLoadingId(orderId);
      await updateVendorOrderStatusApi(orderId, "ready_for_pickup");
      toast.success("Order marked Ready for Pickup!");
      await fetchPreparingOrders(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update order status");
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const q = searchQuery.toLowerCase().trim();
    return orders.filter((o) => {
      const num = (o.orderNumber || String(o._id)).toLowerCase();
      const customer = (o.customer?.firstName || "").toLowerCase();
      const items = (o.items || []).map((i) => (i.name || "").toLowerCase()).join(" ");
      return num.includes(q) || customer.includes(q) || items.includes(q);
    });
  }, [orders, searchQuery]);

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-purple-600 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading kitchen orders...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-2xl bg-purple-50 text-purple-600">
              <ChefHat className="w-6 h-6" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Kitchen Display (Cooking)
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
              {orders.length} Cooking
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Dishes currently in kitchen preparation. Mark ready when packed for rider pickup.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchPreparingOrders(false)}
            className="p-2.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition"
            title="Refresh kitchen orders"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* ─── Search ─── */}
      <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search kitchen orders by ID or dish..."
            className="w-full pl-10 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-purple-500 focus:bg-white transition"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400 font-semibold hidden sm:block">
          Active Prep Queue: {filteredOrders.length}
        </p>
      </div>

      {/* ─── Kitchen Cards Grid ─── */}
      {filteredOrders.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-100 rounded-3xl">
          <ChefHat className="w-12 h-12 mx-auto text-slate-300 stroke-[1.5]" />
          <h4 className="mt-3 text-base font-black text-slate-800">No dishes currently cooking</h4>
          <p className="mt-1 text-xs text-slate-400">
            Accept confirmed incoming orders to send them to the kitchen preparation queue.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOrders.map((order) => {
            const isActionBusy = actionLoadingId === order._id;
            return (
              <div
                key={order._id}
                className="p-5 bg-white border border-purple-100 rounded-3xl shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Top Bar */}
                  <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="font-mono font-bold text-sm text-slate-900 block">
                        #{order.orderNumber || String(order._id).slice(-8).toUpperCase()}
                      </span>
                      <span className="text-[11px] text-purple-600 font-semibold flex items-center gap-1 mt-0.5">
                        <Flame className="w-3 h-3 text-purple-500 animate-pulse" />
                        Cooking for{" "}
                        {order.createdAt
                          ? formatDistanceToNow(new Date(order.createdAt))
                          : "recently"}
                      </span>
                    </div>

                    <button
                      onClick={() => setSelectedOrderId(order._id)}
                      className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition"
                      title="View Details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Customer Info */}
                  <div className="py-2.5 flex items-center justify-between text-xs text-slate-600">
                    <span className="font-bold text-slate-800">
                      {order.customer?.firstName
                        ? `${order.customer.firstName} ${order.customer.lastName || ""}`
                        : "Customer"}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {order.items?.length || 0} items
                    </span>
                  </div>

                  {/* Cooking Item Checklist */}
                  <div className="p-3 bg-purple-50/40 border border-purple-100/60 rounded-2xl space-y-2 text-xs">
                    {(order.items || []).map((it, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <span className="font-black text-purple-700 bg-purple-100 px-1.5 py-0.2 rounded text-[10px]">
                            {it.quantity}x
                          </span>
                          <span className="font-bold text-slate-900 leading-tight">{it.name}</span>
                        </div>
                        {it.variant && (
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {it.variant.value}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Special Cooking Note */}
                  {order.customerNote && (
                    <div className="mt-2.5 p-2 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 font-medium">
                      Note: {order.customerNote}
                    </div>
                  )}

                  {/* Delivery partner info */}
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Bike className="w-3.5 h-3.5 text-indigo-500" />
                      {order.rider ? order.rider.firstName : "Rider allocating..."}
                    </span>
                    <span className="font-bold text-slate-700">
                      ₹{order.pricing?.grandTotal || 0}
                    </span>
                  </div>
                </div>

                {/* Mark Ready Button */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <button
                    onClick={() => handleMarkReady(order._id)}
                    disabled={isActionBusy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 rounded-xl shadow-md shadow-emerald-600/20 transition disabled:opacity-50"
                  >
                    {isActionBusy ? (
                      <LoaderCircle className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Mark Ready for Pickup
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── ORDER DETAILS DRAWER ─── */}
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
                  fetchPreparingOrders(false);
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
