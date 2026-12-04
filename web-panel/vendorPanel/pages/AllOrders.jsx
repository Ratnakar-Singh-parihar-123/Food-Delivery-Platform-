import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  X,
  Eye,
  Bike,
  Clock,
  Package,
  AlertCircle,
  CheckCircle2,
  Truck,
  LoaderCircle,
  RefreshCw,
  Calendar,
  ChefHat,
} from "lucide-react";
import { format, isToday, isYesterday, subDays } from "date-fns";
import toast from "react-hot-toast";

import {
  getVendorOrdersApi,
  acceptVendorOrderApi,
  updateVendorOrderStatusApi,
} from "../../src/api/vendorApi";
import VendorOrderDetails from "./VendorOrderDetails";

/* ─── Springs (shared with rest of app) ───────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Modal stagger variants ──────────────────────────── */
const modalContainer = {
  hidden: { opacity: 0, scale: 0.96, y: 20 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 280,
      damping: 28,
      staggerChildren: 0.06,
      delayChildren: 0.08,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 20,
    transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
  },
};

const modalItem = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 300, damping: 26 },
  },
};

/* ─── Status config ───────────────────────────────────── */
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
    icon: ChefHat,
  },
  ready_for_pickup: {
    label: "Ready",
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
    label: "On the Way",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
    icon: Truck,
  },
  delivered: {
    label: "Delivered",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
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

const FILTER_CHIPS = [
  { key: "all", label: "All Orders", color: "default", countKey: "all" },
  { key: "placed", label: "New / Placed", color: "orange", countKey: "placed" },
  {
    key: "confirmed",
    label: "Confirmed",
    color: "blue",
    countKey: "confirmed",
  },
  {
    key: "preparing",
    label: "Preparing",
    color: "purple",
    countKey: "preparing",
  },
  {
    key: "ready_for_pickup",
    label: "Ready to Pickup",
    color: "emerald",
    countKey: "ready_for_pickup",
  },
  {
    key: "delivered",
    label: "Delivered",
    color: "default",
    countKey: "delivered",
  },
  { key: "cancelled", label: "Cancelled", color: "red", countKey: "cancelled" },
];

const DATE_FILTERS = [
  { key: "all", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "Past 7 Days" },
];

/* ─── Filter Chip ─────────────────────────────────────── */
function FilterChip({ label, count, active, onClick, color = "orange" }) {
  const activeColors = {
    orange: "bg-orange-500 text-white shadow-md shadow-orange-500/25",
    blue: "bg-blue-600 text-white shadow-md shadow-blue-500/25",
    purple: "bg-purple-600 text-white shadow-md shadow-purple-500/25",
    emerald: "bg-emerald-600 text-white shadow-md shadow-emerald-500/25",
    red: "bg-red-600 text-white shadow-md shadow-red-500/25",
    default: "bg-slate-800 text-white shadow-md shadow-slate-800/25",
  };

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.96 }}
      transition={springSnappy}
      className={`relative inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
        active
          ? activeColors[color] || activeColors.default
          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
      }`}
    >
      <span>{label}</span>
      {count !== undefined && (
        <motion.span
          animate={{
            scale: active ? 1.05 : 1,
          }}
          transition={springSnappy}
          className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
            active ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
          }`}
        >
          {count}
        </motion.span>
      )}
    </motion.button>
  );
}

export default function AllOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  const fetchOrders = useCallback(async (showLoader = false) => {
    try {
      if (!showLoader) setRefreshing(true);

      const res = await getVendorOrdersApi();
      const orderList =
        res?.data?.orders || (Array.isArray(res?.data) ? res.data : []);
      setOrders(orderList);
    } catch (err) {
      console.error("Failed to load vendor orders:", err);
      toast.error(err?.response?.data?.message || "Failed to load orders");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    void getVendorOrdersApi()
      .then((res) => {
        if (!ignore) {
          const orderList =
            res?.data?.orders || (Array.isArray(res?.data) ? res.data : []);
          setOrders(orderList);
        }
      })
      .catch((err) => {
        if (!ignore) {
          console.error("Failed to load vendor orders:", err);
          toast.error(err?.response?.data?.message || "Failed to load orders");
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  const counts = useMemo(() => {
    const map = {
      all: orders.length,
      placed: 0,
      confirmed: 0,
      preparing: 0,
      ready_for_pickup: 0,
      delivered: 0,
      cancelled: 0,
    };
    orders.forEach((o) => {
      if (o.status === "placed") map.placed++;
      else if (o.status === "confirmed") map.confirmed++;
      else if (o.status === "preparing") map.preparing++;
      else if (o.status === "ready_for_pickup") map.ready_for_pickup++;
      else if (o.status === "delivered") map.delivered++;
      else if (o.status === "cancelled" || o.status === "rejected")
        map.cancelled++;
    });
    return map;
  }, [orders]);

  const handleAcceptOrder = async (orderId, e) => {
    e.stopPropagation();
    try {
      await acceptVendorOrderApi(orderId);
      toast.success("Order accepted!");
      fetchOrders(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to accept order");
    }
  };

  const handleUpdateStatus = async (orderId, nextStatus, e) => {
    e.stopPropagation();
    try {
      await updateVendorOrderStatusApi(orderId, nextStatus);
      toast.success(`Order marked as ${nextStatus.replace(/_/g, " ")}`);
      fetchOrders(false);
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to update order status",
      );
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter !== "all") {
        if (statusFilter === "cancelled") {
          if (order.status !== "cancelled" && order.status !== "rejected")
            return false;
        } else if (order.status !== statusFilter) {
          return false;
        }
      }

      if (dateFilter !== "all" && order.createdAt) {
        const orderDate = new Date(order.createdAt);
        if (dateFilter === "today" && !isToday(orderDate)) return false;
        if (dateFilter === "yesterday" && !isYesterday(orderDate)) return false;
        if (dateFilter === "week") {
          const sevenDaysAgo = subDays(new Date(), 7);
          if (orderDate < sevenDaysAgo) return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const num = (order.orderNumber || String(order._id)).toLowerCase();
        const custName = (
          order.customer?.firstName
            ? `${order.customer.firstName} ${order.customer.lastName || ""}`
            : order.deliveryAddress?.name || ""
        ).toLowerCase();
        const items = (order.items || [])
          .map((i) => (i.name || "").toLowerCase())
          .join(" ");

        if (!num.includes(q) && !custName.includes(q) && !items.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [orders, statusFilter, dateFilter, searchQuery]);

  /* ─── Loading state ────────────────────────────────── */
  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={springSmooth}
          className="flex flex-col items-center gap-3"
        >
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">
            Loading your orders...
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="pb-12 space-y-6">
      {/* ═══════════════════════════════════════════════
          PAGE HEADER
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="flex flex-col justify-between gap-4 p-6 bg-white border shadow-sm rounded-3xl border-slate-100 sm:flex-row sm:items-center"
      >
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              Order Management
            </h2>
            <motion.span
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...springSnappy, delay: 0.15 }}
              className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-600"
            >
              {orders.length} Total
            </motion.span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Monitor, accept, cook, and track delivery handovers across all your
            customer orders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            onClick={() => fetchOrders(false)}
            whileHover={{ y: -1, scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            transition={springSnappy}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            title="Refresh orders"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </motion.button>
        </div>
      </motion.div>

      {/* ═══════════════════════════════════════════════
          STATUS FILTER TABS
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.08 }}
        className="flex flex-wrap items-center gap-2 p-3 overflow-x-auto bg-white border shadow-sm rounded-2xl border-slate-100"
      >
        {FILTER_CHIPS.map((chip) => (
          <FilterChip
            key={chip.key}
            label={chip.label}
            count={counts[chip.countKey]}
            active={statusFilter === chip.key}
            onClick={() => setStatusFilter(chip.key)}
            color={chip.color}
          />
        ))}
      </motion.div>

      {/* ═══════════════════════════════════════════════
          SEARCH + DATE FILTER
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.14 }}
        className="flex flex-col justify-between gap-3 p-4 bg-white border shadow-sm rounded-2xl border-slate-100 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by order ID, customer name, or dish..."
            className="w-full py-2 pl-10 pr-8 text-xs transition border outline-none rounded-xl border-slate-200 bg-slate-50 focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
          />
          <AnimatePresence>
            {searchQuery && (
              <motion.button
                type="button"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={springSnappy}
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.85 }}
                onClick={() => setSearchQuery("")}
                className="absolute -translate-y-1/2 top-1/2 right-3 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Calendar className="hidden w-4 h-4 text-slate-400 sm:block" />
          <div className="flex items-center p-1 font-bold rounded-xl bg-slate-100">
            {DATE_FILTERS.map((df) => {
              const isActive = dateFilter === df.key;
              return (
                <button
                  key={df.key}
                  type="button"
                  onClick={() => setDateFilter(df.key)}
                  className="relative px-3 py-1 text-xs transition-colors rounded-lg"
                >
                  {isActive && (
                    <motion.span
                      layoutId="vendor-date-pill"
                      transition={springSnappy}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span
                    className={`relative ${
                      isActive
                        ? "text-orange-600"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {df.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </motion.div>

      {/* ═══════════════════════════════════════════════
          ORDERS TABLE
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.2 }}
        className="p-4 overflow-hidden bg-white border shadow-sm rounded-3xl border-slate-100"
      >
        {filteredOrders.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={springSoft}
            className="p-12 text-center text-slate-400"
          >
            <Package className="mx-auto h-12 w-12 stroke-[1.5] text-slate-300" />
            <h4 className="mt-3 text-base font-black text-slate-800">
              No orders found
            </h4>
            <p className="mt-1 text-xs text-slate-400">
              {searchQuery
                ? `No orders matching "${searchQuery}". Try adjusting your filters.`
                : "No customer orders recorded for the selected criteria."}
            </p>
          </motion.div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  <th className="pb-3 pl-2">Order ID</th>
                  <th className="pb-3">Customer & Delivery</th>
                  <th className="pb-3">Dishes</th>
                  <th className="pb-3">Amount</th>
                  <th className="pb-3">Payment</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3">Rider</th>
                  <th className="pb-3 pr-2 text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="font-medium divide-y divide-slate-100">
                {filteredOrders.map((order, idx) => {
                  const statusInfo =
                    STATUS_CONFIG[order.status] || STATUS_CONFIG.placed;
                  const isPaid = order.payment?.status === "paid";

                  return (
                    <motion.tr
                      key={order._id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: Math.min(idx * 0.025, 0.3),
                        duration: 0.32,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      onClick={() => setSelectedOrderId(order._id)}
                      className="group cursor-pointer transition-colors duration-150 hover:bg-[#fff8f3] active:bg-[#fdf6f0]"
                    >
                      {/* Order # */}
                      <td className="py-3.5 pl-2">
                        <span className="block font-mono font-bold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                          #
                          {order.orderNumber ||
                            String(order._id).slice(-8).toUpperCase()}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {order.createdAt
                            ? format(
                                new Date(order.createdAt),
                                "dd MMM, hh:mm a",
                              )
                            : "Recent"}
                        </span>
                      </td>

                      {/* Customer */}
                      <td className="py-3.5">
                        <p className="font-bold text-slate-900">
                          {order.customer?.firstName
                            ? `${order.customer.firstName} ${order.customer.lastName || ""}`
                            : order.deliveryAddress?.name || "Customer"}
                        </p>
                        <p className="line-clamp-1 max-w-[180px] text-[10px] text-slate-400">
                          {order.deliveryAddress?.addressLine ||
                            "Address provided"}
                        </p>
                      </td>

                      {/* Items */}
                      <td className="py-3.5">
                        <p className="line-clamp-1 max-w-[200px] font-semibold text-slate-800">
                          {(order.items || [])
                            .map((i) => `${i.quantity}x ${i.name}`)
                            .join(", ") || "Food Items"}
                        </p>
                        <span className="text-[10px] text-slate-400">
                          {order.items?.length || 0} unique item
                          {order.items?.length !== 1 ? "s" : ""}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 font-black text-slate-900">
                        ₹{order.pricing?.grandTotal || 0}
                      </td>

                      {/* Payment */}
                      <td className="py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isPaid
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isPaid ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                          />
                          {order.payment?.method?.toUpperCase() || "COD"} •{" "}
                          {isPaid ? "Paid" : "Pending"}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusInfo.badge}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusInfo.dot}`}
                          />
                          {statusInfo.label}
                        </span>
                      </td>

                      {/* Rider */}
                      <td className="py-3.5">
                        {order.rider ? (
                          <div className="flex items-center gap-1.5">
                            <Bike className="h-3.5 w-3.5 text-indigo-500" />
                            <span className="font-semibold text-slate-700">
                              {order.rider.firstName}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            Auto-assigning
                          </span>
                        )}
                      </td>

                      {/* Quick Action */}
                      <td className="py-3.5 pr-2 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {order.status === "placed" && (
                            <motion.button
                              type="button"
                              onClick={(e) => handleAcceptOrder(order._id, e)}
                              whileHover={{ y: -1, scale: 1.05 }}
                              whileTap={{ scale: 0.94 }}
                              transition={springSnappy}
                              className="rounded-lg bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm shadow-orange-500/25 transition-colors hover:bg-orange-600"
                            >
                              Accept
                            </motion.button>
                          )}
                          {order.status === "confirmed" && (
                            <motion.button
                              type="button"
                              onClick={(e) =>
                                handleUpdateStatus(order._id, "preparing", e)
                              }
                              whileHover={{ y: -1, scale: 1.05 }}
                              whileTap={{ scale: 0.94 }}
                              transition={springSnappy}
                              className="rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm shadow-purple-500/25 transition-colors hover:bg-purple-700"
                            >
                              Cook
                            </motion.button>
                          )}
                          {order.status === "preparing" && (
                            <motion.button
                              type="button"
                              onClick={(e) =>
                                handleUpdateStatus(
                                  order._id,
                                  "ready_for_pickup",
                                  e,
                                )
                              }
                              whileHover={{ y: -1, scale: 1.05 }}
                              whileTap={{ scale: 0.94 }}
                              transition={springSnappy}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm shadow-emerald-500/25 transition-colors hover:bg-emerald-700"
                            >
                              Ready
                            </motion.button>
                          )}
                          <motion.button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedOrderId(order._id);
                            }}
                            whileHover={{ y: -1, scale: 1.12 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            title="View full order details"
                          >
                            <Eye className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* ═══════════════════════════════════════════════
          ORDER DETAILS MODAL — silky smooth
      ═══════════════════════════════════════════════ */}
      <AnimatePresence mode="wait">
        {selectedOrderId && (
          <motion.div
            key="modal-backdrop"
            initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
            animate={{ opacity: 1, backdropFilter: "blur(6px)" }}
            exit={{ opacity: 0, backdropFilter: "blur(0px)" }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-900/60 sm:p-6"
            onClick={() => setSelectedOrderId(null)}
          >
            <motion.div
              key="modal-content"
              variants={modalContainer}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-slate-200 bg-[#F8FAFC] p-4 shadow-2xl sm:p-6"
            >
              {/* Close button — animates in last */}
              <motion.button
                variants={modalItem}
                type="button"
                onClick={() => setSelectedOrderId(null)}
                whileHover={{ scale: 1.1, rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                transition={springSnappy}
                className="absolute z-20 p-2 transition-colors bg-white border shadow-sm top-4 right-4 rounded-2xl border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close order details"
              >
                <X className="w-5 h-5" />
              </motion.button>

              {/* Body — cascades in from parent variants */}
              <motion.div variants={modalItem}>
                <VendorOrderDetails
                  orderId={selectedOrderId}
                  onClose={() => {
                    setSelectedOrderId(null);
                    fetchOrders(false);
                  }}
                />
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
