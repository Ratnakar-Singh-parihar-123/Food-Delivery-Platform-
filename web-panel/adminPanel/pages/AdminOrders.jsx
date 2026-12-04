import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import {
  Check,
  CheckCircle,
  Clock,
  Eye,
  LoaderCircle,
  MapPin,
  Package,
  RefreshCw,
  ShoppingBag,
  Store,
  Truck,
  User,
  XCircle,
} from "lucide-react";
import {
  getAdminLiveOrders,
  getAdminOrderDetails,
  getAdminOrders,
  updateAdminOrderStatus,
  cancelAdminOrder,
} from "../../src/api/adminApi";
import {
  AdminBadge,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  AdminSearchInput,
  AdminStatCard,
  AdminSurface,
  AdminTableWrapper,
  fmBtnPrimary,
  fmBtnSecondary,
  fmInputClass,
} from "../components/ui/AdminUI";

const STATIC_BASE =
  import.meta.env.VITE_STATIC_BASE ||
  "https://food-delivery-platform-ypx6.onrender.com";

const buildImageUrl = (path) => {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${STATIC_BASE}${cleanPath}`;
};

const STATUS_OPTIONS = [
  { value: "placed", label: "Placed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "preparing", label: "Preparing" },
  { value: "ready_for_pickup", label: "Ready for Pickup" },
  { value: "rider_assigned", label: "Rider Assigned" },
  { value: "picked_up", label: "Picked Up" },
  { value: "on_the_way", label: "On the Way" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "rejected", label: "Rejected" },
];

/* ─── Springs (shared with sidebar / navbar) ────────── */
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Modal stagger variants ─────────────────────────── */
const modalContainer = {
  hidden: { opacity: 0, scale: 0.97, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 28,
      staggerChildren: 0.055,
      delayChildren: 0.04,
    },
  },
};

const modalItem = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 300, damping: 26 },
  },
};

/* ─── Stat card config ───────────────────────────────── */
const STAT_CARDS = [
  { label: "Total", key: "total", icon: ShoppingBag, tone: "slate" },
  { label: "Pending", key: "pending", icon: Clock, tone: "amber" },
  { label: "Preparing", key: "preparing", icon: Package, tone: "purple" },
  { label: "Ready", key: "ready", icon: CheckCircle, tone: "blue" },
  { label: "Delivered", key: "delivered", icon: Truck, tone: "emerald" },
  { label: "Cancelled", key: "cancelled", icon: XCircle, tone: "rose" },
];

function OrderDetailModal({ order, onClose, onUpdateStatus }) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(order?.status || "");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setStatus(order?.status || "");
    setNote("");
    setLocalError("");
  }, [order]);

  if (!order) return null;

  const vendorImage = buildImageUrl(order.vendor?.profileImage);

  const handleStatusUpdate = async () => {
    if (status === order.status) return;
    setLocalError("");
    if (status === "rejected") {
      setLocalError(
        "Administrators cannot reject an order on behalf of a vendor. Use Cancelled with a reason if required.",
      );
      return;
    }
    if (status === "cancelled" && (!note.trim() || note.trim().length < 5)) {
      setLocalError(
        "Please enter a cancellation reason of at least 5 characters in the note field.",
      );
      return;
    }

    setLoading(true);
    try {
      await onUpdateStatus(order._id, status, note.trim());
    } catch (err) {
      console.error("Status update failed:", err);
      setLocalError(
        err?.response?.data?.message || "Failed to update order status",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminModal
      open={Boolean(order)}
      onClose={onClose}
      title={order.vendor?.businessName || "Order Details"}
      subtitle={`Order #${order.orderNumber}`}
      icon={ShoppingBag}
      size="xl"
    >
      <motion.div
        variants={modalContainer}
        initial="hidden"
        animate="visible"
        className="space-y-5"
      >
        {/* ─── Summary Card ──────────────────────── */}
        <motion.div
          variants={modalItem}
          className="flex flex-col gap-4 p-4 border rounded-2xl border-slate-200 bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-3.5">
            {vendorImage ? (
              <img
                src={vendorImage}
                alt={order.vendor?.businessName}
                className="h-14 w-14 rounded-2xl object-cover ring-2 ring-[#e85d3a]/20"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fdf6f0] text-[#e85d3a] ring-1 ring-[#e85d3a]/20">
                <Store className="w-6 h-6" />
              </div>
            )}
            <div>
              <p className="text-base font-bold text-slate-900">
                {order.vendor?.businessName || "Vendor"}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <AdminBadge status={order.status} />
                <span className="font-mono text-xs text-slate-500">
                  #{order.orderNumber}
                </span>
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold uppercase text-slate-500">
              Grand Total
            </p>
            <p className="fm-tabular text-2xl font-extrabold text-[#e85d3a]">
              ₹{Number(order.pricing?.grandTotal || 0).toLocaleString("en-IN")}
            </p>
          </div>
        </motion.div>

        {/* ─── Status Update Bar ─────────────────── */}
        <motion.div
          variants={modalItem}
          className="p-4 bg-white border rounded-2xl border-slate-200"
        >
          <p className="mb-3 text-xs font-bold tracking-wider uppercase text-slate-500">
            Update Order Status
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="order-status-select"
                className="block mb-1 text-xs font-semibold text-slate-700"
              >
                New Status
              </label>
              <select
                id="order-status-select"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setLocalError("");
                }}
                className={fmInputClass}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="order-status-note"
                className="block mb-1 text-xs font-semibold text-slate-700"
              >
                {status === "cancelled"
                  ? "Cancellation Reason *"
                  : "Admin Note"}
              </label>
              <input
                id="order-status-note"
                type="text"
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setLocalError("");
                }}
                placeholder={
                  status === "cancelled"
                    ? "Required reason (min 5 chars)..."
                    : "Optional status note..."
                }
                className={fmInputClass}
              />
            </div>
            <div className="flex items-end">
              <motion.button
                type="button"
                onClick={handleStatusUpdate}
                disabled={loading || status === order.status}
                whileHover={loading ? {} : { y: -1, scale: 1.01 }}
                whileTap={loading ? {} : { scale: 0.97 }}
                transition={springSnappy}
                className={`${fmBtnPrimary} w-full`}
              >
                {loading ? (
                  <LoaderCircle className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Update Status
              </motion.button>
            </div>
          </div>

          <AnimatePresence>
            {localError && (
              <motion.p
                initial={{ opacity: 0, y: -4, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                transition={{ duration: 0.2 }}
                className="mt-2.5 text-xs font-semibold text-rose-600"
              >
                {localError}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>

        {/* ─── Info Grid ─────────────────────────── */}
        <motion.div
          variants={modalItem}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <div className="p-4 border rounded-2xl border-slate-200 bg-slate-50/50">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-400">
              <User className="h-3.5 w-3.5" />
              Customer
            </div>
            <p className="mt-2 text-sm font-bold text-slate-900">
              {order.customer?.firstName} {order.customer?.lastName}
            </p>
            <p className="text-xs text-slate-600">
              {order.customer?.phone || "—"}
            </p>
            <p className="text-xs text-slate-500">
              {order.customer?.email || "—"}
            </p>
          </div>

          <div className="p-4 border rounded-2xl border-slate-200 bg-slate-50/50">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-400">
              <Store className="h-3.5 w-3.5" />
              Vendor
            </div>
            <p className="mt-2 text-sm font-bold text-slate-900">
              {order.vendor?.businessName || "—"}
            </p>
            <p className="text-xs text-slate-500">
              {[order.vendor?.address?.city, order.vendor?.address?.state]
                .filter(Boolean)
                .join(", ") || "—"}
            </p>
          </div>

          <div className="p-4 border rounded-2xl border-slate-200 bg-slate-50/50">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-400">
              <Truck className="h-3.5 w-3.5" />
              Delivery Partner
            </div>
            {order.rider ? (
              <>
                <p className="mt-2 text-sm font-bold text-slate-900">
                  {order.rider.firstName} {order.rider.lastName}
                </p>
                <p className="text-xs text-slate-600">{order.rider.phone}</p>
              </>
            ) : (
              <p className="mt-2 text-xs font-medium text-amber-600">
                No rider assigned yet
              </p>
            )}
          </div>

          <div className="p-4 border rounded-2xl border-slate-200 bg-slate-50/50">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-400">
              <MapPin className="h-3.5 w-3.5" />
              Delivery Address
            </div>
            <p className="mt-2 text-xs font-medium text-slate-800">
              {order.deliveryAddress?.addressLine || "—"}
            </p>
            <p className="text-xs text-slate-500">
              {[order.deliveryAddress?.city, order.deliveryAddress?.state]
                .filter(Boolean)
                .join(", ")}
              {order.deliveryAddress?.pincode
                ? ` - ${order.deliveryAddress.pincode}`
                : ""}
            </p>
            {order.deliveryAddress?.phone && (
              <p className="mt-0.5 text-xs text-slate-500">
                Phone: {order.deliveryAddress.phone}
              </p>
            )}
          </div>
        </motion.div>

        {/* ─── Items ─────────────────────────────── */}
        <motion.div variants={modalItem}>
          <h3 className="mb-2 text-xs font-bold tracking-wider uppercase text-slate-500">
            Order Items ({order.items?.length || 0})
          </h3>
          <div className="overflow-hidden bg-white border divide-y divide-slate-100 rounded-2xl border-slate-200">
            {order.items?.map((item, idx) => {
              const itemImage = buildImageUrl(item.image);
              return (
                <motion.div
                  key={item._id || idx}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: 0.28 + idx * 0.035,
                    duration: 0.26,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="flex items-center gap-3.5 px-4 py-3"
                >
                  {itemImage ? (
                    <img
                      src={itemImage}
                      alt={item.name}
                      className="object-cover w-12 h-12 border shrink-0 rounded-xl border-slate-200"
                    />
                  ) : (
                    <div className="flex items-center justify-center w-12 h-12 shrink-0 rounded-xl bg-slate-100 text-slate-400">
                      <Package className="w-5 h-5" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate text-slate-900">
                      <span className="mr-1.5 text-slate-500">
                        {item.quantity}×
                      </span>
                      {item.name}
                    </p>
                    {item.variant && Object.keys(item.variant).length > 0 && (
                      <p className="text-xs truncate text-slate-500">
                        {Object.entries(item.variant)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(", ")}
                      </p>
                    )}
                  </div>
                  <span className="text-sm font-bold fm-tabular text-slate-900">
                    ₹{item.totalPrice}
                  </span>
                </motion.div>
              );
            })}
            <div className="flex items-center justify-between px-4 py-3 bg-slate-50">
              <span className="text-sm font-bold text-slate-900">
                Order Total
              </span>
              <span className="fm-tabular text-base font-extrabold text-[#e85d3a]">
                ₹
                {Number(order.pricing?.grandTotal || 0).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AdminModal>
  );
}

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState("all");

  const fetchOrders = useCallback(
    async (mode = viewMode) => {
      try {
        setLoading(true);
        setError("");
        const response =
          mode === "live"
            ? await getAdminLiveOrders()
            : await getAdminOrders({ limit: 50 });
        setOrders(response.data.orders || []);
      } catch (err) {
        console.error("Failed to fetch orders:", err);
        setError(err?.response?.data?.message || "Failed to load orders");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [viewMode],
  );

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const filteredOrders = useMemo(() => {
    let result = orders;
    if (statusFilter !== "all") {
      result = result.filter((o) => o.status === statusFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (o) =>
          o.orderNumber?.toLowerCase().includes(q) ||
          o.customer?.firstName?.toLowerCase().includes(q) ||
          o.customer?.lastName?.toLowerCase().includes(q) ||
          o.vendor?.businessName?.toLowerCase().includes(q),
      );
    }
    return result;
  }, [orders, statusFilter, searchQuery]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchOrders();
  };

  const handleViewOrder = async (orderId) => {
    try {
      const response = await getAdminOrderDetails(orderId);
      setSelectedOrder(response.data.order);
    } catch (err) {
      console.error("Failed to fetch order details:", err);
      toast.error("Failed to load order details");
    }
  };

  const handleUpdateStatus = async (orderId, status, note) => {
    if (status === "cancelled") {
      await cancelAdminOrder(orderId, note);
      toast.success("Order cancelled cleanly");
    } else {
      await updateAdminOrderStatus(orderId, status, note);
      toast.success("Order status updated");
    }
    await fetchOrders();
    setSelectedOrder(null);
  };

  const stats = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter(
      (o) => o.status === "placed" || o.status === "confirmed",
    ).length;
    const preparing = orders.filter((o) => o.status === "preparing").length;
    const ready = orders.filter((o) => o.status === "ready_for_pickup").length;
    const delivered = orders.filter((o) => o.status === "delivered").length;
    const cancelled = orders.filter(
      (o) => o.status === "cancelled" || o.status === "rejected",
    ).length;
    return { total, pending, preparing, ready, delivered, cancelled };
  }, [orders]);

  if (loading && orders.length === 0) {
    return <AdminLoadingState label="Loading platform orders..." />;
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <AdminPageHeader
        badge="Order Dispatch"
        icon={ShoppingBag}
        title="Order Management"
        subtitle="Monitor active dispatches, inspect order items, and manage order lifecycle states."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex p-1 border rounded-xl border-slate-200 bg-slate-50">
              <motion.button
                type="button"
                onClick={() => {
                  setViewMode("all");
                  fetchOrders("all");
                }}
                whileTap={{ scale: 0.97 }}
                transition={springSnappy}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
                  viewMode === "all"
                    ? "bg-white text-[#d44d2b] shadow-xs ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All Orders
              </motion.button>
              <motion.button
                type="button"
                onClick={() => {
                  setViewMode("live");
                  fetchOrders("live");
                }}
                whileTap={{ scale: 0.97 }}
                transition={springSnappy}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
                  viewMode === "live"
                    ? "bg-white text-[#d44d2b] shadow-xs ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Live Orders
              </motion.button>
            </div>

            <motion.button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              whileHover={refreshing ? {} : { y: -1 }}
              whileTap={refreshing ? {} : { scale: 0.97 }}
              transition={springSnappy}
              className={fmBtnSecondary}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin text-[#e85d3a]" : ""}`}
              />
              Refresh
            </motion.button>
          </div>
        }
      />

      <section
        aria-label="Order dispatch summary"
        className="grid overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_10px_32px_rgba(15,23,42,0.045)] sm:grid-cols-4"
      >
        {[
          ["Visible", filteredOrders.length],
          ["Placed", filteredOrders.filter((order) => order.status === "placed").length],
          ["In kitchen", filteredOrders.filter((order) => ["confirmed", "preparing"].includes(order.status)).length],
          ["Out for delivery", filteredOrders.filter((order) => ["picked_up", "on_the_way", "out_for_delivery"].includes(order.status)).length],
        ].map(([label, value], index) => (
          <div
            key={label}
            className={`px-4 py-4 ${index > 0 ? "border-t border-slate-100 sm:border-l sm:border-t-0" : ""}`}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{label}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-950">{value}</p>
          </div>
        ))}
      </section>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={springSoft}
          >
            <AdminErrorBanner message={error} onRetry={handleRefresh} />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {STAT_CARDS.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: idx * 0.045,
                type: "spring",
                stiffness: 300,
                damping: 24,
              }}
            >
              <AdminStatCard
                label={card.label}
                value={stats[card.key]}
                icon={Icon}
                tone={card.tone}
              />
            </motion.div>
          );
        })}
      </div>

      <AdminSurface>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <AdminSearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery("")}
            placeholder="Search by order ID, customer, or vendor..."
            ariaLabel="Search orders"
          />

          <select
            aria-label="Filter orders by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${fmInputClass} sm:w-52`}
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <span className="text-xs font-medium shrink-0 text-slate-500">
            {filteredOrders.length} orders shown
          </span>
        </div>
      </AdminSurface>

      <AdminTableWrapper ariaLabel="Orders list">
        <table className="w-full text-sm text-left border-collapse">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-[11px] font-semibold tracking-wider text-slate-500 uppercase backdrop-blur-xs">
            <tr>
              <th className="px-4 py-3.5">Order ID</th>
              <th className="px-4 py-3.5">Customer</th>
              <th className="px-4 py-3.5">Vendor</th>
              <th className="px-4 py-3.5">Total</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Items</th>
              <th className="px-4 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <AdminEmptyState
                    icon={ShoppingBag}
                    title="No matching orders"
                    description="Adjust your view mode, search text, or status filter."
                  />
                </td>
              </tr>
            ) : (
              filteredOrders.map((order, idx) => (
                <motion.tr
                  key={order._id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: Math.min(idx * 0.02, 0.25),
                    duration: 0.32,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  onClick={() => handleViewOrder(order._id)}
                  className="cursor-pointer transition-colors duration-150 hover:bg-[#fdf6f0]/60 active:bg-[#fdf6f0]"
                >
                  <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#e85d3a]">
                    #{order.orderNumber}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center justify-center w-8 h-8 text-xs font-bold rounded-full shrink-0 bg-slate-100 text-slate-700">
                        {order.customer?.firstName?.charAt(0)?.toUpperCase() ||
                          "U"}
                      </div>
                      <span className="font-medium text-slate-900">
                        {order.customer?.firstName} {order.customer?.lastName}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {order.vendor?.businessName || "—"}
                  </td>
                  <td className="fm-tabular px-4 py-3.5 font-bold text-slate-900">
                    ₹
                    {Number(order.pricing?.grandTotal || 0).toLocaleString(
                      "en-IN",
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <AdminBadge status={order.status} />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-500">
                    {order.items?.length || 0} items
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <motion.button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleViewOrder(order._id);
                      }}
                      whileHover={{ y: -1, scale: 1.04 }}
                      whileTap={{ scale: 0.94 }}
                      transition={springSnappy}
                      title="View order details"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#fdf6f0] px-2.5 py-1.5 text-xs font-semibold text-[#d44d2b] ring-1 ring-[#e85d3a]/20 transition-colors hover:bg-[#e85d3a] hover:text-white"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </motion.button>
                  </td>
                </motion.tr>
              ))
            )}
          </tbody>
        </table>
      </AdminTableWrapper>

      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onUpdateStatus={handleUpdateStatus}
        />
      )}
    </div>
  );
}
