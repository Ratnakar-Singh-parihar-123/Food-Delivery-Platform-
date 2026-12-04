import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Package,
  Search,
  X,
  Calendar,
  History,
  RefreshCw,
  IndianRupee,
  CheckCircle2,
  Eye,
} from "lucide-react";
import { format } from "date-fns";
import { getVendorOrdersApi } from "../../src/api/vendorApi";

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
      staggerChildren: 0.05,
      delayChildren: 0.06,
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
  placed: { badge: "bg-amber-50 text-amber-700 border-amber-200" },
  confirmed: { badge: "bg-blue-50 text-blue-700 border-blue-200" },
  preparing: { badge: "bg-purple-50 text-purple-700 border-purple-200" },
  ready_for_pickup: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  rider_assigned: { badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  picked_up: { badge: "bg-cyan-50 text-cyan-700 border-cyan-200" },
  on_the_way: { badge: "bg-orange-50 text-orange-700 border-orange-200" },
  delivered: { badge: "bg-slate-100 text-slate-700 border-slate-200" },
  cancelled: { badge: "bg-red-50 text-red-700 border-red-200" },
  rejected: { badge: "bg-red-50 text-red-700 border-red-200" },
};

const ORDER_STATUSES = [
  "placed",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "rider_assigned",
  "picked_up",
  "on_the_way",
  "delivered",
  "cancelled",
  "rejected",
];

const formatRupees = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatPaise = (value) =>
  `₹${(Number(value || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getPersonName = (person) =>
  [person?.firstName, person?.lastName].filter(Boolean).join(" ") || "Customer";

/* ═══════════════════════════════════════════════════════
   ORDER DETAILS MODAL — silky smooth
   ═══════════════════════════════════════════════════════ */
function OrderDetailsModal({ order, onClose }) {
  if (!order) return null;
  const allocation = order.financialAllocation;
  const statusMeta = STATUS_CONFIG[order.status] || STATUS_CONFIG.placed;

  return (
    <motion.div
      key="modal-backdrop"
      initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
      animate={{ opacity: 1, backdropFilter: "blur(6px)" }}
      exit={{ opacity: 0, backdropFilter: "blur(0px)" }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      onClick={onClose}
    >
      <motion.section
        key="modal-content"
        variants={modalContainer}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-7"
      >
        {/* ─── Header ──────────────────────────────── */}
        <motion.div
          variants={modalItem}
          className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-black text-slate-900">
                #
                {order.orderNumber || String(order._id).slice(-8).toUpperCase()}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${statusMeta.badge}`}
              >
                {order.status?.replace(/_/g, " ")}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {order.createdAt
                ? format(new Date(order.createdAt), "dd MMM yyyy, hh:mm a")
                : "—"}
            </p>
          </div>
          <motion.button
            type="button"
            onClick={onClose}
            whileHover={{ scale: 1.1, rotate: 90 }}
            whileTap={{ scale: 0.9 }}
            transition={springSnappy}
            className="p-2 transition-colors rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </motion.button>
        </motion.div>

        {/* ─── Info grid ───────────────────────────── */}
        <motion.div
          variants={modalItem}
          className="grid gap-3 mt-5 text-xs sm:grid-cols-2"
        >
          <Info label="Customer Name" value={getPersonName(order.customer)} />
          <Info
            label="Payment Method & Status"
            value={`${order.payment?.method || "—"} · ${order.payment?.status || "—"}`}
          />
          <Info
            label="Parent Order Ref"
            value={order.parentOrderId || "Standard Order"}
          />
          <Info label="Vendor Sub-Order ID" value={order._id} />
        </motion.div>

        {/* ─── Items ───────────────────────────────── */}
        <motion.section variants={modalItem} className="mt-5">
          <h4 className="mb-2 text-xs font-bold tracking-wider uppercase text-slate-400">
            Dishes Ordered
          </h4>
          <div className="overflow-hidden border divide-y divide-slate-100 rounded-2xl border-slate-100 bg-slate-50/40">
            {(order.items || []).map((item, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  delay: 0.28 + index * 0.04,
                  type: "spring",
                  stiffness: 300,
                  damping: 26,
                }}
                className="flex justify-between gap-4 p-3 text-xs"
              >
                <span className="font-semibold text-slate-700">
                  {item.quantity} × {item.name}
                </span>
                <span className="font-bold text-slate-900">
                  {formatRupees(
                    item.totalPrice ??
                      Number(item.unitPrice || 0) * Number(item.quantity || 0),
                  )}
                </span>
              </motion.div>
            ))}
            <div className="flex justify-between gap-4 p-3 text-sm font-black bg-white border-t border-slate-100">
              <span>Order Grand Total</span>
              <span className="text-orange-600">
                {formatRupees(order.pricing?.grandTotal)}
              </span>
            </div>
          </div>
        </motion.section>

        {/* ─── Financial Allocation ────────────────── */}
        {allocation && (
          <motion.section variants={modalItem} className="mt-5">
            <h4 className="mb-2 text-xs font-bold tracking-wider uppercase text-slate-400">
              Financial Allocation Breakdown
            </h4>
            <dl className="grid gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/50 p-4 text-xs sm:grid-cols-2">
              <Info
                label="Vendor Items Total"
                value={formatPaise(allocation.itemTotalPaise)}
              />
              <Info
                label="Discount Allocation"
                value={formatPaise(allocation.discountPaise)}
              />
              <Info label="Taxes" value={formatPaise(allocation.taxPaise)} />
              <Info
                label="Delivery Charge"
                value={formatPaise(allocation.deliveryChargePaise)}
              />
              <Info
                label="Platform Fee"
                value={formatPaise(allocation.platformFeePaise)}
              />
              <Info
                label="Platform Commission"
                value={`${allocation.commissionBps} bps · ${formatPaise(allocation.commissionPaise)}`}
              />
              <Info
                label="Vendor Net Payable"
                value={formatPaise(allocation.vendorPayablePaise)}
              />
              <Info
                label="Refundable Paired"
                value={formatPaise(allocation.refundablePaise)}
              />
            </dl>
          </motion.section>
        )}

        {/* ─── Cancellation ────────────────────────── */}
        <AnimatePresence>
          {order.cancellation?.reason && (
            <motion.div
              variants={modalItem}
              initial="hidden"
              animate="visible"
              exit="hidden"
              className="p-3 mt-4 text-xs font-medium text-red-900 border border-red-200 rounded-xl bg-red-50"
            >
              Cancellation Note: {order.cancellation.reason}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>
    </motion.div>
  );
}

function Info({ label, value }) {
  return (
    <motion.div
      whileHover={{ x: 2 }}
      transition={springSnappy}
      className="min-w-0 p-1 rounded-lg"
    >
      <dt className="text-[11px] font-bold text-slate-400 uppercase">
        {label}
      </dt>
      <dd className="mt-0.5 font-bold break-words text-slate-800">
        {value || "—"}
      </dd>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════
   ORDER HISTORY PAGE
   ═══════════════════════════════════════════════════════ */
export default function OrderHistory() {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadOrders = useCallback(
    async (showLoader = true) => {
      if (showLoader) setLoading(true);
      else setRefreshing(true);
      setError("");

      try {
        const response = await getVendorOrdersApi({
          page,
          limit: 20,
          search: search.trim() || undefined,
          status: status || undefined,
        });
        setOrders(response?.data?.orders || []);
        setPagination(response?.data?.pagination || null);
      } catch (requestError) {
        setError(
          requestError?.response?.data?.message ||
            "Could not load order history.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, search, status],
  );

  useEffect(() => {
    loadOrders(true);
  }, [loadOrders]);

  const setFilter = (update) => {
    setPage(1);
    update();
  };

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
              className="p-2 text-orange-600 rounded-2xl bg-orange-50"
            >
              <History className="w-6 h-6" />
            </motion.div>
            <h2 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              Order History & Ledger
            </h2>
            <motion.span
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...springSnappy, delay: 0.15 }}
              className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-600"
            >
              Historical Log
            </motion.span>
          </div>
          <p className="text-xs text-slate-400">
            Archived logs of completed, delivered, and cancelled orders with
            commission breakdowns.
          </p>
        </div>

        <motion.button
          type="button"
          onClick={() => loadOrders(false)}
          whileHover={{ y: -1, scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          transition={springSnappy}
          className="self-start rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 sm:self-center"
          title="Refresh orders"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
        </motion.button>
      </motion.div>

      {/* ═══════════════════════════════════════════════
          SEARCH & FILTERS
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.1 }}
        className="flex flex-col justify-between gap-3 p-4 bg-white border shadow-sm rounded-2xl border-slate-100 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setFilter(() => setSearch(e.target.value))}
            placeholder="Search order number or ID..."
            className="w-full py-2 pl-10 pr-8 text-xs transition border outline-none rounded-xl border-slate-200 bg-slate-50 focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
          />
          <AnimatePresence>
            {search && (
              <motion.button
                type="button"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={springSnappy}
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.85 }}
                onClick={() => setFilter(() => setSearch(""))}
                className="absolute -translate-y-1/2 top-1/2 right-3 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <div className="min-w-[160px]">
          <select
            value={status}
            onChange={(e) => setFilter(() => setStatus(e.target.value))}
            className="w-full px-3 py-2 text-xs font-semibold capitalize transition border outline-none rounded-xl border-slate-200 bg-slate-50 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10"
          >
            <option value="">All Statuses</option>
            {ORDER_STATUSES.map((val) => (
              <option key={val} value={val}>
                {val.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
      </motion.div>

      {/* ─── Error banner ──────────────────────────── */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            transition={springSoft}
            className="flex items-center gap-2 px-4 py-3 overflow-hidden text-xs font-semibold text-red-700 border border-red-200 rounded-2xl bg-red-50"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════════════
          TABLE
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.16 }}
        className="p-4 overflow-hidden bg-white border shadow-sm rounded-3xl border-slate-100"
      >
        {loading ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={springSmooth}
            className="flex min-h-[300px] items-center justify-center text-xs text-slate-400"
          >
            <LoaderCircle className="w-6 h-6 mr-2 text-orange-500 animate-spin" />
            Loading order history...
          </motion.div>
        ) : orders.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  <th className="pb-3 pl-2">Order ID</th>
                  <th className="pb-3">Customer</th>
                  <th className="pb-3">Dishes</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3">Payment</th>
                  <th className="pb-3">Grand Total</th>
                  <th className="pb-3">Date</th>
                  <th className="pb-3 pr-2 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="font-medium divide-y divide-slate-100">
                {orders.map((order, idx) => {
                  const statusMeta =
                    STATUS_CONFIG[order.status] || STATUS_CONFIG.placed;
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
                      onClick={() => setSelectedOrder(order)}
                      className="group cursor-pointer transition-colors duration-150 hover:bg-[#fff8f3] active:bg-[#fdf6f0]"
                    >
                      <td className="py-3.5 pl-2 font-mono font-bold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                        #
                        {order.orderNumber ||
                          String(order._id).slice(-8).toUpperCase()}
                      </td>
                      <td className="py-3.5 font-bold text-slate-800">
                        {getPersonName(order.customer)}
                      </td>
                      <td className="py-3.5 text-slate-500">
                        {order.items?.length || 0} items
                      </td>
                      <td className="py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold capitalize ${statusMeta.badge}`}
                        >
                          {order.status?.replace(/_/g, " ") || "—"}
                        </span>
                      </td>
                      <td className="py-3.5 capitalize text-slate-600">
                        {order.payment?.status || "—"}
                      </td>
                      <td className="py-3.5 font-black text-slate-900">
                        {formatRupees(order.pricing?.grandTotal)}
                      </td>
                      <td className="py-3.5 text-slate-400">
                        {order.createdAt
                          ? format(new Date(order.createdAt), "dd MMM yyyy")
                          : "—"}
                      </td>
                      <td className="py-3.5 pr-2 text-right">
                        <motion.button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrder(order);
                          }}
                          whileHover={{ y: -1, scale: 1.12 }}
                          whileTap={{ scale: 0.9 }}
                          transition={springSnappy}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-orange-50 hover:text-orange-600"
                          title="View details"
                        >
                          <Eye className="w-4 h-4" />
                        </motion.button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={springSoft}
            className="p-12 text-center text-slate-400"
          >
            <Package className="mx-auto h-12 w-12 stroke-[1.5] text-slate-300" />
            <h4 className="mt-3 text-base font-black text-slate-800">
              No past orders match filters
            </h4>
            <p className="mt-1 text-xs text-slate-400">
              Try searching with another keyword or removing the status filter.
            </p>
          </motion.div>
        )}

        {/* ─── Pagination ──────────────────────────── */}
        {pagination?.pages > 1 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.25 }}
            className="flex items-center justify-between px-2 pt-4 text-xs border-t border-slate-100 text-slate-500"
          >
            <span>
              Page {pagination.page} of {pagination.pages} ({pagination.total}{" "}
              orders)
            </span>
            <div className="flex gap-1.5">
              <motion.button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
                whileHover={page <= 1 ? {} : { scale: 1.08 }}
                whileTap={page <= 1 ? {} : { scale: 0.9 }}
                transition={springSnappy}
                className="p-2 transition-colors border rounded-lg border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </motion.button>
              <motion.button
                type="button"
                disabled={page >= pagination.pages || loading}
                onClick={() => setPage((p) => p + 1)}
                whileHover={page >= pagination.pages ? {} : { scale: 1.08 }}
                whileTap={page >= pagination.pages ? {} : { scale: 0.9 }}
                transition={springSnappy}
                className="p-2 transition-colors border rounded-lg border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.div>
        )}
      </motion.div>

      {/* ─── Modal ─────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {selectedOrder && (
          <OrderDetailsModal
            order={selectedOrder}
            onClose={() => setSelectedOrder(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
