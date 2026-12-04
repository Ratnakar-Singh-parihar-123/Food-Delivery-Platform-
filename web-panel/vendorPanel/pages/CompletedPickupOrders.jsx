import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  X,
  Eye,
  Clock,
  MapPin,
  Package,
  IndianRupee,
  AlertCircle,
  CheckCircle2,
  Truck,
  User,
  Phone,
  Hash,
  LoaderCircle,
  RefreshCw,
  ShoppingBag,
  Zap,
  PackageCheck,
  Bike,
  Calendar,
  Check,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import toast from "react-hot-toast";

import {
  getVendorOrdersApi,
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
  ready_for_pickup: {
    label: "Ready for Pickup",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  rider_assigned: {
    label: "Rider Allocated",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-500",
  },
  picked_up: {
    label: "Picked Up by Rider",
    badge: "bg-cyan-50 text-cyan-700 border-cyan-200",
    dot: "bg-cyan-500",
  },
  on_the_way: {
    label: "Out for Delivery",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
  },
  delivered: {
    label: "Delivered to Customer",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
  },
};

const STAGE_FILTERS = [
  { key: "all", label: "All Handover Orders", color: "slate", countKey: "all" },
  {
    key: "ready",
    label: "Ready in Kitchen",
    color: "emerald",
    countKey: "ready",
  },
  {
    key: "in_transit",
    label: "With Rider (In Transit)",
    color: "orange",
    countKey: "in_transit",
  },
  {
    key: "delivered",
    label: "Delivered",
    color: "slate",
    countKey: "delivered",
  },
];

export default function CompletedPickupOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeStage, setActiveStage] = useState("all");
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  const fetchHandoverOrders = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const res = await getVendorOrdersApi();
      const list =
        res?.data?.orders || (Array.isArray(res?.data) ? res.data : []);
      const handoverList = list.filter((o) =>
        [
          "ready_for_pickup",
          "rider_assigned",
          "picked_up",
          "on_the_way",
          "delivered",
        ].includes(o.status),
      );
      setOrders(handoverList);
    } catch (err) {
      console.error("Failed to load handover orders:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchHandoverOrders(true);
    const interval = setInterval(() => fetchHandoverOrders(false), 8000);
    return () => clearInterval(interval);
  }, [fetchHandoverOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (activeStage === "ready") {
        if (o.status !== "ready_for_pickup" && o.status !== "rider_assigned")
          return false;
      } else if (activeStage === "in_transit") {
        if (o.status !== "picked_up" && o.status !== "on_the_way") return false;
      } else if (activeStage === "delivered") {
        if (o.status !== "delivered") return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const num = (o.orderNumber || String(o._id)).toLowerCase();
        const rider = (o.rider?.firstName || "").toLowerCase();
        const customer = (o.customer?.firstName || "").toLowerCase();
        if (!num.includes(q) && !rider.includes(q) && !customer.includes(q))
          return false;
      }

      return true;
    });
  }, [orders, activeStage, searchQuery]);

  const counts = useMemo(() => {
    const c = { all: orders.length, ready: 0, in_transit: 0, delivered: 0 };
    orders.forEach((o) => {
      if (o.status === "ready_for_pickup" || o.status === "rider_assigned")
        c.ready++;
      else if (o.status === "picked_up" || o.status === "on_the_way")
        c.in_transit++;
      else if (o.status === "delivered") c.delivered++;
    });
    return c;
  }, [orders]);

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
          <LoaderCircle className="w-8 h-8 animate-spin text-emerald-600" />
          <p className="text-sm font-semibold text-slate-500">
            Loading delivery handovers...
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="pb-12 space-y-6">
      {/* ═══════════════════════════════════════════════
          HEADER
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="flex flex-col justify-between gap-4 p-6 bg-white border shadow-sm rounded-3xl border-slate-100 sm:flex-row sm:items-center"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <motion.div
              whileHover={{ scale: 1.06, rotate: -3 }}
              whileTap={{ scale: 0.94 }}
              transition={springSnappy}
              className="p-2 rounded-2xl bg-emerald-50 text-emerald-600"
            >
              <Bike className="w-6 h-6" />
            </motion.div>
            <h2 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              Pickup & Delivery Handover
            </h2>
            <motion.span
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...springSnappy, delay: 0.15 }}
              className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700"
            >
              {orders.length} Handover Records
            </motion.span>
          </div>
          <p className="text-xs text-slate-400">
            Hand over ready food parcels to delivery riders using secure pickup
            codes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            onClick={() => fetchHandoverOrders(false)}
            whileHover={{ y: -1, scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            transition={springSnappy}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            title="Refresh handovers"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </motion.button>
        </div>
      </motion.div>

      {/* ═══════════════════════════════════════════════
          STAGE FILTERS
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.08 }}
        className="flex flex-wrap items-center gap-2 p-3 bg-white border shadow-sm rounded-2xl border-slate-100"
      >
        {STAGE_FILTERS.map((f) => {
          const isActive = activeStage === f.key;
          const activeClass =
            f.color === "emerald"
              ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/25"
              : f.color === "orange"
                ? "bg-orange-500 text-white shadow-md shadow-orange-500/25"
                : "bg-slate-900 text-white shadow-md shadow-slate-900/25";

          return (
            <motion.button
              key={f.key}
              type="button"
              onClick={() => setActiveStage(f.key)}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              transition={springSnappy}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                isActive
                  ? activeClass
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>{f.label}</span>
              <motion.span
                animate={{ scale: isActive ? 1.05 : 1 }}
                transition={springSnappy}
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/60 text-slate-600"
                }`}
              >
                {counts[f.countKey]}
              </motion.span>
            </motion.button>
          );
        })}
      </motion.div>

      {/* ═══════════════════════════════════════════════
          SEARCH
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.14 }}
        className="flex items-center justify-between gap-4 p-4 bg-white border shadow-sm rounded-2xl border-slate-100"
      >
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by order ID, rider, or customer..."
            className="w-full py-2 pl-10 pr-8 text-xs transition border outline-none rounded-xl border-slate-200 bg-slate-50 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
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
        <p className="hidden text-xs font-semibold text-slate-400 sm:block">
          Matching Orders: {filteredOrders.length}
        </p>
      </motion.div>

      {/* ═══════════════════════════════════════════════
          ORDERS GRID
      ═══════════════════════════════════════════════ */}
      {filteredOrders.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springSoft}
          className="p-12 text-center bg-white border rounded-3xl border-slate-100"
        >
          <Bike className="mx-auto h-12 w-12 stroke-[1.5] text-slate-300" />
          <h4 className="mt-3 text-base font-black text-slate-800">
            No orders in this stage
          </h4>
          <p className="mt-1 text-xs text-slate-400">
            Orders marked ready for pickup or on delivery route will appear
            here.
          </p>
        </motion.div>
      ) : (
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: 1,
              transition: { staggerChildren: 0.045, delayChildren: 0.06 },
            },
          }}
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
        >
          {filteredOrders.map((order) => {
            const statusConfig =
              STATUS_CONFIG[order.status] || STATUS_CONFIG.ready_for_pickup;
            const isReadyForPickup = order.status === "ready_for_pickup";
            const isInTransit =
              order.status === "picked_up" || order.status === "on_the_way";

            return (
              <motion.div
                key={order._id}
                variants={{
                  hidden: { opacity: 0, y: 16, scale: 0.97 },
                  visible: {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: {
                      type: "spring",
                      stiffness: 300,
                      damping: 26,
                    },
                  },
                }}
                whileHover={{ y: -3 }}
                transition={springSnappy}
                className="group flex flex-col justify-between rounded-3xl border border-slate-100 bg-white p-5 shadow-xs transition-shadow hover:border-emerald-200/60 hover:shadow-[0_10px_30px_-12px_rgba(16,185,129,0.25)]"
              >
                <div>
                  {/* Top Bar */}
                  <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="block font-mono text-sm font-bold transition-colors text-slate-900 group-hover:text-emerald-700">
                        #
                        {order.orderNumber ||
                          String(order._id).slice(-8).toUpperCase()}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-400">
                        {order.createdAt
                          ? format(new Date(order.createdAt), "dd MMM, hh:mm a")
                          : "Recent"}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusConfig.badge}`}
                    >
                      <motion.span
                        animate={
                          isInTransit ? { scale: [1, 1.3, 1] } : { scale: 1 }
                        }
                        transition={{
                          repeat: isInTransit ? Infinity : 0,
                          duration: 1.8,
                          ease: "easeInOut",
                        }}
                        className={`h-1.5 w-1.5 rounded-full ${statusConfig.dot}`}
                      />
                      {statusConfig.label}
                    </span>
                  </div>

                  {/* Pickup Code Hero */}
                  {order.pickupCode ? (
                    <motion.div
                      initial={
                        isReadyForPickup ? { scale: 0.95, opacity: 0 } : {}
                      }
                      animate={isReadyForPickup ? { scale: 1, opacity: 1 } : {}}
                      transition={{ ...springSnappy, delay: 0.2 }}
                      className="relative p-3 my-3 overflow-hidden text-center border rounded-2xl border-emerald-200 bg-gradient-to-br from-emerald-50 via-emerald-50/70 to-white"
                    >
                      {isReadyForPickup && (
                        <motion.div
                          animate={{ opacity: [0.4, 0.7, 0.4] }}
                          transition={{
                            repeat: Infinity,
                            duration: 2.4,
                            ease: "easeInOut",
                          }}
                          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.12),transparent_70%)]"
                        />
                      )}
                      <p className="relative text-[10px] font-bold tracking-widest text-emerald-800 uppercase">
                        Rider Pickup Handover Code
                      </p>
                      <motion.p
                        whileHover={{ scale: 1.05 }}
                        transition={springSnappy}
                        className="relative mt-0.5 font-mono text-2xl font-black tracking-widest text-emerald-900"
                      >
                        {order.pickupCode}
                      </motion.p>
                      <p className="relative mt-0.5 text-[10px] text-emerald-600">
                        Verify this code with the delivery rider upon food
                        handover
                      </p>
                    </motion.div>
                  ) : (
                    <div className="my-3 rounded-xl bg-slate-50 p-2.5 text-center text-xs text-slate-500">
                      Amount:{" "}
                      <strong className="text-slate-900">
                        ₹{order.pricing?.grandTotal || 0}
                      </strong>
                    </div>
                  )}

                  {/* Rider info */}
                  <div className="space-y-1.5 rounded-2xl bg-slate-50/80 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-500">
                        Assigned Rider:
                      </span>
                      <span className="font-bold text-slate-800">
                        {order.rider
                          ? `${order.rider.firstName} ${order.rider.lastName || ""}`
                          : "Searching rider..."}
                      </span>
                    </div>
                    {order.rider?.phone && (
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-500">
                          Rider Phone:
                        </span>
                        <a
                          href={`tel:${order.rider.phone}`}
                          className="font-bold text-blue-600 hover:underline"
                        >
                          {order.rider.phone}
                        </a>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/50">
                      <span className="font-medium text-slate-500">
                        Customer:
                      </span>
                      <span className="font-semibold text-slate-700">
                        {order.customer?.firstName ||
                          order.deliveryAddress?.name ||
                          "Customer"}
                      </span>
                    </div>
                  </div>

                  {/* Items */}
                  <div className="mt-3 text-xs text-slate-600">
                    <p className="line-clamp-1">
                      {(order.items || [])
                        .map((i) => `${i.quantity}x ${i.name}`)
                        .join(", ")}
                    </p>
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-100">
                  <span className="text-xs font-black text-slate-900">
                    ₹{order.pricing?.grandTotal || 0}
                  </span>

                  <motion.button
                    type="button"
                    onClick={() => setSelectedOrderId(order._id)}
                    whileHover={{ y: -1, scale: 1.04 }}
                    whileTap={{ scale: 0.94 }}
                    transition={springSnappy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-orange-50 hover:text-orange-600"
                  >
                    <Eye className="h-3.5 w-3.5" /> Full Details
                  </motion.button>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* ═══════════════════════════════════════════════
          DETAILS MODAL — silky smooth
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

              <motion.div variants={modalItem}>
                <VendorOrderDetails
                  orderId={selectedOrderId}
                  onClose={() => {
                    setSelectedOrderId(null);
                    fetchHandoverOrders(false);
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
