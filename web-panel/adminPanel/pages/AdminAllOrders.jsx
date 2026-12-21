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
  cancelAdminOrder,
  getAdminOrderDetails,
  getAdminOrders,
  updateAdminOrderStatus,
} from "../../src/api/adminApi";
import {
  AdminBadge,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  AdminPagination,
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
  return path.startsWith("/")
    ? `${STATIC_BASE}${path}`
    : `${STATIC_BASE}/${path}`;
};

const formatRoadDistance = (meters) => {
  if (!Number.isFinite(meters) || meters < 0) return null;
  const km = (meters / 1000).toFixed(2).replace(/\.?0+$/, "");
  return `${km} km (${Math.round(meters).toLocaleString("en-IN")} m)`;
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

/* ─── Springs (shared with rest of app) ───────────────── */
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Modal stagger variants ──────────────────────────── */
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
      staggerChildren: 0.05,
      delayChildren: 0.03,
    },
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

/* ─── Stat config ─────────────────────────────────────── */
const STAT_CARDS = [
  { label: "Page Orders", key: "total", icon: ShoppingBag, tone: "slate" },
  { label: "Pending", key: "pending", icon: Clock, tone: "amber" },
  { label: "Preparing", key: "preparing", icon: Package, tone: "purple" },
  { label: "Ready", key: "ready", icon: CheckCircle, tone: "blue" },
  { label: "Delivered", key: "delivered", icon: Truck, tone: "emerald" },
  { label: "Cancelled", key: "cancelled", icon: XCircle, tone: "rose" },
];

/* ─── Allocation tile ─────────────────────────────────── */
function AllocationValue({ label, paise, index = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        delay: 0.32 + index * 0.035,
        type: "spring",
        stiffness: 320,
        damping: 26,
      }}
      whileHover={{ y: -2, scale: 1.02 }}
      className="rounded-xl border border-slate-100 bg-gradient-to-br from-slate-50/80 to-white px-3 py-2.5 transition-shadow hover:border-[#e85d3a]/25 hover:shadow-[0_4px_14px_-6px_rgba(232,93,58,0.25)]"
    >
      <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
      <dd className="fm-tabular mt-0.5 text-sm font-bold text-slate-900">
        ₹
        {(Number(paise || 0) / 100).toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </dd>
    </motion.div>
  );
}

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
  const routeRows = Array.isArray(order.pricing?.delivery?.vendors)
    ? order.pricing.delivery.vendors
    : Number.isFinite(order.pricing?.delivery?.distanceMeters) &&
        order.pricing.delivery.distanceMeters >= 0
      ? [{
          businessName: order.vendor?.businessName || "Vendor",
          distanceMeters: order.pricing.delivery.distanceMeters,
          delivery: order.pricing.delivery,
        }]
      : [];

  const handleStatusUpdate = async () => {
    if (status === order.status) return;
    setLocalError("");
    if (status === "rejected") {
      setLocalError(
        "An administrator cannot reject an order on behalf of a vendor. Use Cancelled with a reason if required.",
      );
      return;
    }
    if (status === "cancelled" && (!note.trim() || note.trim().length < 5)) {
      setLocalError(
        "A cancellation reason of at least 5 characters is required in the note field.",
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
        {/* ─── Top Banner ─────────────────────────── */}
        <motion.div
          variants={modalItem}
          className="flex flex-col gap-4 p-4 border rounded-2xl border-slate-200 bg-gradient-to-br from-slate-50/90 to-white sm:flex-row sm:items-center sm:justify-between"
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
              Total Amount
            </p>
            <p className="fm-tabular text-2xl font-extrabold text-[#e85d3a]">
              ₹{Number(order.pricing?.grandTotal || 0).toLocaleString("en-IN")}
            </p>
          </div>
        </motion.div>

        {/* ─── Status Update ──────────────────────── */}
        <motion.div
          variants={modalItem}
          className="p-4 bg-white border rounded-2xl border-slate-200"
        >
          <p className="mb-3 text-xs font-bold tracking-wider uppercase text-slate-500">
            Update Status
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="all-order-status"
                className="block mb-1 text-xs font-semibold text-slate-700"
              >
                Status
              </label>
              <select
                id="all-order-status"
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
                htmlFor="all-order-note"
                className="block mb-1 text-xs font-semibold text-slate-700"
              >
                {status === "cancelled" ? "Cancellation Reason *" : "Note"}
              </label>
              <input
                id="all-order-note"
                type="text"
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setLocalError("");
                }}
                placeholder={
                  status === "cancelled"
                    ? "Enter reason (min 5 chars)..."
                    : "Add a note..."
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
                Update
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

        {/* ─── Info Cards ─────────────────────────── */}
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
              Rider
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
                No rider assigned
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

        {/* ─── Order Items ────────────────────────── */}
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
                    duration: 0.28,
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
              <span className="text-sm font-bold text-slate-900">Total</span>
              <span className="fm-tabular text-base font-extrabold text-[#e85d3a]">
                ₹
                {Number(order.pricing?.grandTotal || 0).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </motion.div>

        <motion.section
          variants={modalItem}
          className="p-4 bg-white border rounded-2xl border-slate-200"
        >
          <h3 className="text-xs font-bold tracking-wider uppercase text-slate-500">
            Delivery route snapshot
          </h3>
          {routeRows.length ? (
            <div className="mt-3 space-y-3">
              {routeRows.map((route, index) => {
                const distance = formatRoadDistance(
                  route.distanceMeters ?? route.delivery?.distanceMeters,
                );
                if (!distance) return null;
                const delivery = route.delivery || route;
                return (
                  <div
                    key={`${route.vendorId || route.businessName}-${index}`}
                    className="rounded-xl bg-slate-50 p-3"
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      {route.businessName || "Vendor"} · {distance}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Customer fee: base ₹{Number(delivery.baseFee || 0).toFixed(2)}
                      {" + "}distance ₹
                      {Number(delivery.additionalDistanceCharge || 0).toFixed(2)}
                      {" · minimum ₹"}
                      {Number(delivery.minimumFee || 0).toFixed(2)}
                      {" · final ₹"}
                      {Number(delivery.finalCharge || 0).toFixed(2)}
                    </p>
                    {Number(delivery.serviceArea?.radiusMeters) > 0 ? (
                      <p className="mt-1 text-xs text-slate-500">
                        Eligibility coverage:{" "}
                        {Number(delivery.serviceArea.radiusMeters / 1000)
                          .toFixed(1)
                          .replace(/\.0$/, "")}{" "}
                        km radius
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              This historical order has no saved road-route distance.
            </p>
          )}
          {Number.isSafeInteger(order.financialSnapshot?.riderDeliveryFeePaise) ? (
            <p className="mt-3 text-xs font-medium text-slate-700">
              Rider earning snapshot: ₹
              {(order.financialSnapshot.riderDeliveryFeePaise / 100).toFixed(2)}
              {" · separate from the customer delivery fee"}
            </p>
          ) : null}
        </motion.section>

        {/* ─── Marketplace Allocation ─────────────── */}
        <motion.section
          variants={modalItem}
          className="p-4 bg-white border rounded-2xl border-slate-200"
        >
          <h3 className="text-xs font-bold tracking-wider uppercase text-slate-500">
            Marketplace Allocation
          </h3>
          <p className="mt-1.5 text-xs text-slate-600">
            {order.parentOrderId
              ? `Sub-order of parent ${String(order.parentOrderId)}`
              : "Legacy single-vendor order"}
            {order.vendorType ? ` · ${order.vendorType}` : ""}
          </p>

          {order.financialAllocation ? (
            <dl className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <AllocationValue
                index={0}
                label="Vendor items"
                paise={order.financialAllocation.itemTotalPaise}
              />
              <AllocationValue
                index={1}
                label="Discount"
                paise={order.financialAllocation.discountPaise}
              />
              <AllocationValue
                index={2}
                label="Tax"
                paise={order.financialAllocation.taxPaise}
              />
              <AllocationValue
                index={3}
                label="Delivery"
                paise={order.financialAllocation.deliveryChargePaise}
              />
              <AllocationValue
                index={4}
                label="Platform fee"
                paise={order.financialAllocation.platformFeePaise}
              />
              <AllocationValue
                index={5}
                label="Commission"
                paise={order.financialAllocation.commissionPaise}
              />
              <AllocationValue
                index={6}
                label="Vendor payable"
                paise={order.financialAllocation.vendorPayablePaise}
              />
              <AllocationValue
                index={7}
                label="Refundable"
                paise={order.financialAllocation.refundablePaise}
              />
            </dl>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              No immutable allocation snapshot is available for this order.
            </p>
          )}

          <AnimatePresence>
            {order.cancellation?.reason && (
              <motion.p
                initial={{ opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, y: -6, height: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="p-3 mt-3 overflow-hidden text-xs font-medium border rounded-xl border-amber-200 bg-amber-50 text-amber-900"
              >
                Cancellation reason: {order.cancellation.reason}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.section>
      </motion.div>
    </AdminModal>
  );
}

export default function AdminAllOrders({ initialStatus = "all" }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  useEffect(() => {
    setStatusFilter(initialStatus);
    setPage(1);
  }, [initialStatus]);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getAdminOrders({
        page,
        limit: 20,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      });
      setOrders(response.data.orders || []);
      setPagination(response.data.pagination || null);
    } catch (err) {
      console.error("Failed to fetch orders:", err);
      setError(err?.response?.data?.message || "Failed to load orders");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, statusFilter]);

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
      toast.success("Order cancelled");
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
    return <AdminLoadingState label="Loading orders ledger..." />;
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <AdminPageHeader
        badge={initialStatus === "cancelled" ? "Exceptions" : "Order Ledger"}
        icon={ShoppingBag}
        title={
          initialStatus === "cancelled" ? "Cancelled Orders" : "All Orders"
        }
        subtitle={
          initialStatus === "cancelled"
            ? "Review cancelled vendor sub-orders and their recorded cancellation reasons."
            : "View and manage vendor sub-orders, financial allocations, and legacy orders."
        }
        actions={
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
        }
      />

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
            placeholder="Search this page by order ID, customer, or vendor..."
            ariaLabel="Search orders"
          />

          <select
            aria-label="Filter orders by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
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
            {pagination?.total ?? filteredOrders.length} orders found
          </span>
        </div>
      </AdminSurface>

      <AdminTableWrapper ariaLabel="All orders table">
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
                    description="Try clearing filters or moving to another page."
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
                  className="group cursor-pointer transition-colors duration-150 hover:bg-[#fdf6f0]/60 active:bg-[#fdf6f0]"
                >
                  <td className="px-4 py-3.5">
                    <span className="font-mono text-xs font-bold text-[#e85d3a]">
                      #{order.orderNumber}
                    </span>
                    {order.parentOrderId && (
                      <span className="mt-0.5 block text-[11px] text-slate-400">
                        Parent {String(order.parentOrderId).slice(-8)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 transition-colors group-hover:bg-[#e85d3a]/10 group-hover:text-[#d44d2b]">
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
                      title="View details"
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

        <AdminPagination
          page={pagination?.page || page}
          totalPages={pagination?.pages || 1}
          total={pagination?.total}
          onPageChange={setPage}
          itemLabel="orders"
        />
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
