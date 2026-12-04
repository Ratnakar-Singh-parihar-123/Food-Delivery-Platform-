import { useEffect, useState, useRef, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingBag,
  Clock3,
  CheckCircle2,
  IndianRupee,
  Zap,
  AlertCircle,
  ChevronRight,
  Package,
  User,
  Sparkles,
  Wallet,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  Plus,
  Utensils,
  RefreshCw,
  Phone,
  Eye,
  Check,
  X,
  Layers,
  ChefHat,
  Bike,
  ShieldCheck,
  BarChart3,
  Flame,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { formatDistanceToNow, format } from "date-fns";
import toast from "react-hot-toast";

import {
  getVendorDashboardApi,
  getVendorLiveOrdersApi,
  updateVendorOnlineStatusApi,
} from "../../src/api/vendorApi";
import { useVendor } from "../../src/context/VendorContext";
import {
  VendorPageHeader,
  VendorLoadingState,
  vendorSecondaryButton,
} from "../components/VendorUI";

/* ─── Springs (shared with rest of app) ───────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Stagger variants ────────────────────────────────── */
const pageContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05, delayChildren: 0.05 },
  },
};

const pageItem = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: "spring", stiffness: 300, damping: 26 },
  },
};

const tabContent = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 320, damping: 28 },
  },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15 } },
};

/* ─── Status config ───────────────────────────────────── */
const STATUS_BADGES = {
  placed: {
    label: "New Order",
    bg: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
  },
  confirmed: {
    label: "Confirmed",
    bg: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-500",
  },
  preparing: {
    label: "Preparing",
    bg: "bg-purple-50 text-purple-700 border-purple-200",
    dot: "bg-purple-500",
  },
  ready_for_pickup: {
    label: "Ready",
    bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  rider_assigned: {
    label: "Rider Assigned",
    bg: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-500",
  },
  picked_up: {
    label: "Picked Up",
    bg: "bg-cyan-50 text-cyan-700 border-cyan-200",
    dot: "bg-cyan-500",
  },
  on_the_way: {
    label: "Out for Delivery",
    bg: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
  },
  delivered: {
    label: "Delivered",
    bg: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
  },
  cancelled: {
    label: "Cancelled",
    bg: "bg-red-50 text-red-700 border-red-200",
    dot: "bg-red-500",
  },
  rejected: {
    label: "Rejected",
    bg: "bg-red-50 text-red-700 border-red-200",
    dot: "bg-red-500",
  },
};

/* ─── KPI card config ─────────────────────────────────── */
const KPI_CARDS = [
  {
    key: "todayOrders",
    title: "Today's Orders",
    icon: ShoppingBag,
    variant: "orange",
    subtitleKey: "todayRevenue",
    subtitlePrefix: "₹",
    subtitleSuffix: " today revenue",
    navigateTo: "/vendor/all/orders",
  },
  {
    key: "pendingOrders",
    title: "Pending Approval",
    icon: Clock3,
    variantKey: "pendingOrders",
    variantIf: "amber",
    subtitleIfActive: "Action needed: Accept order",
    subtitleIfInactive: "All new orders reviewed",
    navigateTo: "/vendor/new/orders",
  },
  {
    key: "acceptedOrders",
    title: "Accepted & Preparing",
    icon: ChefHat,
    variant: "purple",
    subtitle: "Food in preparation",
    navigateTo: "/vendor/preparing",
  },
  {
    key: "completedToday",
    title: "Completed Today",
    icon: CheckCircle2,
    variant: "emerald",
    subtitleKey: "completedOrders",
    subtitlePrefix: "",
    subtitleSuffix: " all-time deliveries",
    navigateTo: "/vendor/all/orders",
  },
  {
    key: "totalRevenue",
    title: "Total Lifetime Revenue",
    icon: IndianRupee,
    variant: "emerald",
    isCurrency: true,
    subtitleKey: "todayRevenue",
    subtitlePrefix: "₹",
    subtitleSuffix: " earned today",
    navigateTo: "/vendor/earnings",
  },
  {
    key: "totalVendorEarnings",
    title: "Your Net Earnings",
    icon: Wallet,
    variant: "orange",
    isCurrency: true,
    fallbackKey: "vendorEarning",
    subtitleKey: "vendorEarning",
    subtitlePrefix: "₹",
    subtitleSuffix: " credited today",
    navigateTo: "/vendor/earnings",
  },
  {
    key: "averageOrderValue",
    title: "Average Order Value",
    icon: TrendingUp,
    variant: "blue",
    isCurrency: true,
    subtitle: "Per delivered order",
  },
  {
    key: "cancelledOrders",
    title: "Cancelled / Rejected",
    icon: AlertCircle,
    variantKey: "cancelledOrders",
    variantIf: "red",
    subtitleKey: "totalOrders",
    subtitlePrefix: "",
    subtitleSuffix: " total lifetime orders",
  },
];

/* ═══════════════════════════════════════════════════════
   STAT CARD
   ═══════════════════════════════════════════════════════ */
function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = "default",
  onClick,
}) {
  const variantStyles = {
    orange:
      "border-orange-200/80 bg-gradient-to-br from-orange-50/70 to-white text-orange-600",
    amber:
      "border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white text-amber-600",
    emerald:
      "border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 to-white text-emerald-600",
    purple:
      "border-purple-200/80 bg-gradient-to-br from-purple-50/70 to-white text-purple-600",
    blue: "border-blue-200/80 bg-gradient-to-br from-blue-50/70 to-white text-blue-600",
    red: "border-red-200/80 bg-gradient-to-br from-red-50/70 to-white text-red-600",
    default: "border-slate-200/80 bg-white text-slate-600",
  };

  const currentStyle = variantStyles[variant] || variantStyles.default;

  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      transition={springSnappy}
      onClick={onClick}
      className={`relative rounded-2xl border bg-white p-5 shadow-xs transition-shadow duration-200 ${
        onClick ? "cursor-pointer hover:shadow-md" : ""
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
            {title}
          </p>
          <motion.h4
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, type: "spring", stiffness: 300 }}
            className="mt-1 text-2xl font-black tracking-tight text-slate-900"
          >
            {value}
          </motion.h4>
          {subtitle && (
            <p className="mt-1 text-xs font-medium truncate text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
        <motion.div
          whileHover={{ scale: 1.1, rotate: -4 }}
          transition={springSnappy}
          className={`shrink-0 rounded-xl border p-2.5 ${currentStyle}`}
        >
          <Icon className="w-5 h-5" />
        </motion.div>
      </div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════
   CUSTOM CHART TOOLTIP
   ═══════════════════════════════════════════════════════ */
function CustomChartTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="p-3 text-xs text-white border shadow-xl rounded-xl border-slate-800 bg-slate-900/95 backdrop-blur-md">
        <p className="pb-1 font-bold border-b border-slate-800 text-slate-300">
          {label}
        </p>
        <div className="mt-2 space-y-1">
          {payload.map((entry, index) => (
            <div
              key={`tooltip-${index}`}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-slate-400">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}:
              </span>
              <span className="font-bold text-white">
                {entry.name.toLowerCase().includes("revenue") ||
                entry.name.toLowerCase().includes("earning") ||
                entry.name.toLowerCase().includes("sales")
                  ? `₹${entry.value}`
                  : entry.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
}

/* ═══════════════════════════════════════════════════════
   MAIN DASHBOARD
   ═══════════════════════════════════════════════════════ */
export default function VendorDashboard() {
  const { vendor, setVendor } = useVendor();
  const navigate = useNavigate();

  const [dashboardData, setDashboardData] = useState(null);
  const [liveOrders, setLiveOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("live");
  const [chartMetric, setChartMetric] = useState("revenue");
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = async (showLoader = false) => {
    try {
      if (showLoader) setRefreshing(true);
      const res = await getVendorDashboardApi();
      if (res?.data) {
        setDashboardData(res.data);
        setError("");
      }
    } catch (err) {
      console.error("Dashboard error:", err);
      setError(
        err?.response?.data?.message || "Could not load dashboard statistics.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchLiveOrders = async () => {
    try {
      const res = await getVendorLiveOrdersApi();
      const orders = res?.data?.orders || [];
      setLiveOrders(orders);
    } catch (err) {
      console.error("Live orders error:", err);
    }
  };

  useEffect(() => {
    fetchDashboard(false);
    fetchLiveOrders();

    const interval = setInterval(() => {
      fetchLiveOrders();
      fetchDashboard(false);
    }, 6000);

    return () => clearInterval(interval);
  }, []);

  const stats = dashboardData?.stats || {};
  const menuStats = dashboardData?.menuStats || {};
  const orderTrends = dashboardData?.orderTrends || [];
  const statusBreakdown = dashboardData?.statusBreakdown || {};
  const recentOrders = dashboardData?.recentOrders || [];

  const resolveKPIValue = (config) => {
    const rawValue =
      stats[config.key] ?? (config.fallbackKey ? stats[config.fallbackKey] : 0);
    if (config.isCurrency) return `₹${rawValue || 0}`;
    return rawValue || 0;
  };

  const resolveKPISubtitle = (config) => {
    if (config.subtitle) return config.subtitle;

    if (config.subtitleIfActive !== undefined) {
      return stats[config.key] > 0
        ? config.subtitleIfActive
        : config.subtitleIfInactive;
    }

    if (config.subtitleKey) {
      const subValue = stats[config.subtitleKey] ?? 0;
      return `${config.subtitlePrefix}${subValue}${config.subtitleSuffix}`;
    }

    return null;
  };

  const resolveKPIVariant = (config) => {
    if (config.variantKey) {
      return stats[config.variantKey] > 0 ? config.variantIf : "default";
    }
    return config.variant;
  };

  /* ─── Loading ─────────────────────────────────────── */
  if (loading) {
    return <VendorLoadingState label="Loading your kitchen analytics..." />;
  }

  /* ─── Error ───────────────────────────────────────── */
  if (error && !dashboardData) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="max-w-xl p-8 mx-auto text-center bg-white border border-red-200 shadow-sm rounded-3xl"
      >
        <motion.div
          animate={{ rotate: [0, -8, 8, -4, 0] }}
          transition={{ duration: 0.8, ease: "easeInOut" }}
          className="flex items-center justify-center w-16 h-16 mx-auto mb-4 text-red-500 rounded-2xl bg-red-50"
        >
          <AlertCircle className="w-8 h-8" />
        </motion.div>
        <h3 className="text-lg font-black text-slate-900">
          Unable to load dashboard
        </h3>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
        <motion.button
          onClick={() => fetchDashboard(true)}
          whileHover={{ y: -1, scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          transition={springSnappy}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition-shadow hover:shadow-lg hover:shadow-orange-500/30"
        >
          <RefreshCw className="w-4 h-4" /> Try Again
        </motion.button>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={pageContainer}
      initial="hidden"
      animate="visible"
      className="pb-12 space-y-6"
    >
      {/* ═══════════════════════════════════════════════
          1. HERO BANNER
      ═══════════════════════════════════════════════ */}
      <VendorPageHeader
        eyebrow="Restaurant command center"
        icon={ChefHat}
        title={`${vendor?.businessName || "Restaurant Partner"} Dashboard`}
        subtitle={`${
          vendor?.isOnline ? "Open and accepting orders" : "Kitchen offline"
        } · ${liveOrders.length} live ${
          liveOrders.length === 1 ? "order" : "orders"
        } · ₹${stats.todayRevenue || 0} today`}
        actions={
          <>
            <Link to="/vendor/new/orders" className={vendorSecondaryButton}>
              <Zap className="h-4 w-4 text-[#e85d3a]" />
              Live Orders ({liveOrders.length})
            </Link>
            <Link
              to="/vendor/menu"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#e85d3a] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-[#e85d3a]/20 transition hover:bg-[#d44d2b]"
            >
              <Plus className="w-4 h-4" />
              Add Menu Item
            </Link>
            <button
              type="button"
              onClick={() => fetchDashboard(true)}
              className={`${vendorSecondaryButton} px-3`}
              title="Refresh Dashboard"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
          </>
        }
      />

      {/* <motion.section
        variants={pageItem}
        aria-label="Kitchen operations"
        className="grid overflow-hidden rounded-2xl border border-slate-200/90 bg-[#252a32] text-white shadow-[0_16px_44px_rgba(15,23,42,0.10)] md:grid-cols-[1.2fr_1fr]"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">
            <span className={`h-2 w-2 rounded-full ${vendor?.isOnline ? "bg-emerald-400" : "bg-slate-400"} ring-4 ${vendor?.isOnline ? "ring-emerald-400/10" : "ring-slate-400/10"}`} />
            Kitchen status
          </div>
          <p className="mt-2 text-xl font-bold tracking-tight">
            {vendor?.isOnline ? "Open for incoming orders" : "Kitchen is currently offline"}
          </p>
          <p className="mt-1 text-sm text-white/55">
            {liveOrders.length} live {liveOrders.length === 1 ? "order" : "orders"} · ₹{stats.todayRevenue || 0} today
          </p>
        </div>
        <div className="grid grid-cols-3 border-t border-white/10 bg-white/[0.025] md:border-l md:border-t-0">
          {[
            ["Pending", stats.pendingOrders || 0],
            ["Preparing", stats.acceptedOrders || 0],
            ["Completed", stats.completedToday || 0],
          ].map(([label, value]) => (
            <div key={label} className="px-3 py-5 text-center border-r border-white/10 last:border-r-0">
              <p className="text-xl font-bold tabular-nums">{value}</p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">{label}</p>
            </div>
          ))}
        </div>
      </motion.section> */}

      {/* ═══════════════════════════════════════════════
          2. KPI GRID
      ═══════════════════════════════════════════════ */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {KPI_CARDS.map((config) => (
          <motion.div key={config.key} variants={pageItem}>
            <StatCard
              title={config.title}
              value={resolveKPIValue(config)}
              subtitle={resolveKPISubtitle(config)}
              icon={config.icon}
              variant={resolveKPIVariant(config)}
              onClick={
                config.navigateTo
                  ? () => navigate(config.navigateTo)
                  : undefined
              }
            />
          </motion.div>
        ))}
      </div>

      {/* ═══════════════════════════════════════════════
          3. CHARTS + SIDE PANEL
      ═══════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Chart */}
        <motion.div
          variants={pageItem}
          className="p-6 bg-white border shadow-sm rounded-3xl border-slate-100 lg:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <motion.div
                  whileHover={{ scale: 1.1, rotate: -4 }}
                  transition={springSnappy}
                  className="rounded-lg bg-orange-50 p-1.5 text-orange-500"
                >
                  <BarChart3 className="w-4 h-4" />
                </motion.div>
                <h3 className="text-base font-black text-slate-900">
                  Performance & Revenue Analytics
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Real backend-aggregated order trends over the last 7 days
              </p>
            </div>

            {/* Metric Toggle — sliding pill */}
            <div className="flex items-center p-1 rounded-xl bg-slate-100">
              {[
                { key: "revenue", label: "Revenue (₹)" },
                { key: "orders", label: "Orders Count" },
              ].map((m) => {
                const isActive = chartMetric === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setChartMetric(m.key)}
                    className="relative rounded-lg px-3 py-1.5 text-xs font-bold transition-colors"
                  >
                    {isActive && (
                      <motion.span
                        layoutId="chart-metric-pill"
                        transition={springSnappy}
                        className="absolute inset-0 bg-white rounded-lg shadow-xs"
                      />
                    )}
                    <span
                      className={`relative ${
                        isActive
                          ? "text-orange-600"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {m.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-[280px] w-full pt-2">
            {orderTrends.length > 0 ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={chartMetric}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="w-full h-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    {chartMetric === "revenue" ? (
                      <AreaChart data={orderTrends}>
                        <defs>
                          <linearGradient
                            id="revenueGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="5%"
                              stopColor="#f97316"
                              stopOpacity={0.4}
                            />
                            <stop
                              offset="95%"
                              stopColor="#f97316"
                              stopOpacity={0}
                            />
                          </linearGradient>
                          <linearGradient
                            id="earningsGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="5%"
                              stopColor="#10b981"
                              stopOpacity={0.3}
                            />
                            <stop
                              offset="95%"
                              stopColor="#10b981"
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#f1f5f9"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="day"
                          tick={{
                            fill: "#94a3b8",
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{
                            fill: "#94a3b8",
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(val) => `₹${val}`}
                        />
                        <Tooltip content={<CustomChartTooltip />} />
                        <Legend
                          wrapperStyle={{
                            fontSize: 12,
                            fontWeight: 600,
                            paddingTop: 8,
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          name="Gross Sales"
                          stroke="#f97316"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#revenueGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="earnings"
                          name="Net Earnings"
                          stroke="#10b981"
                          strokeWidth={2}
                          fillOpacity={1}
                          fill="url(#earningsGrad)"
                        />
                      </AreaChart>
                    ) : (
                      <BarChart data={orderTrends} barGap={4}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#f1f5f9"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="day"
                          tick={{
                            fill: "#94a3b8",
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{
                            fill: "#94a3b8",
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip content={<CustomChartTooltip />} />
                        <Legend
                          wrapperStyle={{
                            fontSize: 12,
                            fontWeight: 600,
                            paddingTop: 8,
                          }}
                        />
                        <Bar
                          dataKey="orders"
                          name="Total Orders"
                          fill="#f97316"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="delivered"
                          name="Delivered"
                          fill="#10b981"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="cancelled"
                          name="Cancelled"
                          fill="#ef4444"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </motion.div>
              </AnimatePresence>
            ) : (
              <div className="flex items-center justify-center h-full text-xs text-slate-400">
                No orders registered in the last 7 days.
              </div>
            )}
          </div>
        </motion.div>

        {/* Right: Side Panel */}
        <motion.div variants={pageItem} className="space-y-6">
          {/* Menu Catalog */}
          <div className="p-6 bg-white border shadow-sm rounded-3xl border-slate-100">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <motion.div
                  whileHover={{ scale: 1.1, rotate: -4 }}
                  transition={springSnappy}
                  className="rounded-lg bg-orange-50 p-1.5 text-orange-500"
                >
                  <Utensils className="w-4 h-4" />
                </motion.div>
                <h3 className="text-base font-black text-slate-900">
                  Menu Catalog
                </h3>
              </div>
              <Link
                to="/vendor/menu"
                className="flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700"
              >
                Manage <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                {
                  label: "Total Items",
                  value: menuStats.totalItems || 0,
                  bg: "bg-slate-50",
                  text: "text-slate-900",
                },
                {
                  label: "Available",
                  value: menuStats.activeItems || 0,
                  bg: "bg-emerald-50",
                  text: "text-emerald-600",
                },
                {
                  label: "Out of Stock",
                  value: menuStats.inactiveItems || 0,
                  bg: "bg-amber-50",
                  text: "text-amber-600",
                },
              ].map((item, i) => (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 + i * 0.06, ...springSoft }}
                  whileHover={{ y: -2, scale: 1.02 }}
                  className={`rounded-2xl ${item.bg} p-3 transition-shadow hover:shadow-sm`}
                >
                  <span className={`block text-lg font-black ${item.text}`}>
                    {item.value}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase ${item.text} opacity-70`}
                  >
                    {item.label}
                  </span>
                </motion.div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500">
                Need to update pricing?
              </span>
              <motion.div whileHover={{ x: 2 }} transition={springSnappy}>
                <Link
                  to="/vendor/menu"
                  className="text-xs font-bold transition-colors text-slate-700 hover:text-orange-600"
                >
                  Edit Catalog →
                </Link>
              </motion.div>
            </div>
          </div>

          {/* Kitchen Workflow */}
          <div className="p-6 bg-white border shadow-sm rounded-3xl border-slate-100">
            <h3 className="flex items-center gap-2 mb-3 text-base font-black text-slate-900">
              <motion.div
                animate={{ rotate: [0, -8, 8, -4, 0] }}
                transition={{
                  repeat: Infinity,
                  duration: 3,
                  ease: "easeInOut",
                  repeatDelay: 2,
                }}
                className="rounded-lg bg-orange-50 p-1.5 text-orange-500"
              >
                <Flame className="w-4 h-4" />
              </motion.div>
              Kitchen Workflow
            </h3>

            <div className="space-y-2.5 text-xs">
              {[
                {
                  label: "Placed / Pending",
                  value: statusBreakdown.placed || 0,
                  dot: "bg-amber-400",
                },
                {
                  label: "Confirmed",
                  value: statusBreakdown.confirmed || 0,
                  dot: "bg-blue-500",
                },
                {
                  label: "Cooking / Preparing",
                  value: statusBreakdown.preparing || 0,
                  dot: "bg-purple-500",
                },
                {
                  label: "Ready for Pickup",
                  value: statusBreakdown.ready_for_pickup || 0,
                  dot: "bg-emerald-500",
                },
                {
                  label: "Out for Delivery",
                  value:
                    (statusBreakdown.picked_up || 0) +
                    (statusBreakdown.on_the_way || 0) +
                    (statusBreakdown.rider_assigned || 0),
                  dot: "bg-orange-500",
                },
                {
                  label: "Delivered",
                  value: statusBreakdown.delivered || 0,
                  dot: "bg-slate-400",
                  divider: true,
                },
              ].map((row, idx) => (
                <motion.div
                  key={row.label}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: 0.45 + idx * 0.04,
                    ...springSoft,
                  }}
                  whileHover={{ x: 2 }}
                  className={`flex items-center justify-between ${
                    row.divider ? "border-t border-slate-100 pt-2" : ""
                  }`}
                >
                  <span className="flex items-center gap-2 text-slate-600">
                    <motion.span
                      animate={
                        row.value > 0 ? { scale: [1, 1.25, 1] } : { scale: 1 }
                      }
                      transition={{
                        repeat: row.value > 0 ? Infinity : 0,
                        duration: 2,
                        ease: "easeInOut",
                      }}
                      className={`h-2.5 w-2.5 rounded-full ${row.dot}`}
                    />
                    {row.label}
                  </span>
                  <motion.span
                    animate={{ scale: row.value > 0 ? 1.05 : 1 }}
                    transition={springSnappy}
                    className={`rounded-md px-2 py-0.5 font-bold ${
                      row.value > 0
                        ? "bg-slate-100 text-slate-900"
                        : "text-slate-400"
                    }`}
                  >
                    {row.value}
                  </motion.span>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* ═══════════════════════════════════════════════
          4. LIVE & RECENT ORDERS
      ═══════════════════════════════════════════════ */}
      <motion.div
        variants={pageItem}
        className="p-6 bg-white border shadow-sm rounded-3xl border-slate-100"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-100">
          {/* Tab switcher with sliding pill */}
          <div className="flex items-center p-1 rounded-xl bg-slate-100">
            {[
              {
                key: "live",
                label: `Live Active Orders (${liveOrders.length})`,
                icon: Zap,
              },
              {
                key: "recent",
                label: `Recent Orders (${recentOrders.length})`,
                icon: ShoppingBag,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className="relative flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors"
                >
                  {isActive && (
                    <motion.span
                      layoutId="orders-tab-pill"
                      transition={springSnappy}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span
                    className={`relative flex items-center gap-1.5 ${
                      isActive
                        ? "text-orange-600"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        tab.key === "live" ? "text-orange-500" : ""
                      }`}
                    />
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>

          <motion.div whileHover={{ x: 2 }} transition={springSnappy}>
            <Link
              to="/vendor/all/orders"
              className="flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700"
            >
              View All Orders <ChevronRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>

        <div className="overflow-x-auto">
          <AnimatePresence mode="wait">
            {activeTab === "live" ? (
              <motion.div
                key="live"
                variants={tabContent}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                {liveOrders.length > 0 ? (
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        <th className="pb-3 pl-2">Order ID</th>
                        <th className="pb-3">Customer</th>
                        <th className="pb-3">Items</th>
                        <th className="pb-3">Total</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3">Time</th>
                        <th className="pb-3 pr-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="font-medium divide-y divide-slate-100">
                      {liveOrders.map((order, idx) => {
                        const badge =
                          STATUS_BADGES[order.status] || STATUS_BADGES.placed;
                        return (
                          <motion.tr
                            key={order._id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              delay: Math.min(idx * 0.03, 0.3),
                              duration: 0.32,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            onClick={() =>
                              navigate(`/vendor/orders/${order._id}`)
                            }
                            className="group cursor-pointer transition-colors duration-150 hover:bg-[#fff8f3] active:bg-[#fdf6f0]"
                          >
                            <td className="py-3.5 pl-2 font-mono font-bold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                              #
                              {order.orderNumber ||
                                String(order._id).slice(-8).toUpperCase()}
                            </td>
                            <td className="py-3.5 font-semibold text-slate-800">
                              {order.customer?.firstName
                                ? `${order.customer.firstName} ${order.customer.lastName || ""}`
                                : order.deliveryAddress?.name || "Customer"}
                            </td>
                            <td className="max-w-xs truncate py-3.5 text-slate-600">
                              {order.items
                                ?.map((i) => `${i.quantity}x ${i.name}`)
                                .join(", ") || "Food Items"}
                            </td>
                            <td className="py-3.5 font-bold text-slate-900">
                              ₹{order.pricing?.grandTotal || 0}
                            </td>
                            <td className="py-3.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.bg}`}
                              >
                                <motion.span
                                  animate={
                                    order.status === "placed"
                                      ? { scale: [1, 1.3, 1] }
                                      : { scale: 1 }
                                  }
                                  transition={{
                                    repeat:
                                      order.status === "placed" ? Infinity : 0,
                                    duration: 1.8,
                                    ease: "easeInOut",
                                  }}
                                  className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                                />
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-3.5 text-[11px] text-slate-400">
                              {order.createdAt
                                ? formatDistanceToNow(
                                    new Date(order.createdAt),
                                    { addSuffix: true },
                                  )
                                : "Recently"}
                            </td>
                            <td className="py-3.5 pr-2 text-right">
                              <motion.button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/vendor/orders/${order._id}`);
                                }}
                                whileHover={{ y: -1, scale: 1.05 }}
                                whileTap={{ scale: 0.94 }}
                                transition={springSnappy}
                                className="inline-flex items-center gap-1 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-600 transition-colors hover:bg-orange-100"
                              >
                                <Eye className="h-3.5 w-3.5" /> Details
                              </motion.button>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <div className="py-12 text-center text-slate-400">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={springSoft}
                      className="flex items-center justify-center w-16 h-16 mx-auto mb-3 text-orange-400 rounded-2xl bg-orange-50"
                    >
                      <ChefHat className="h-8 w-8 stroke-[1.5]" />
                    </motion.div>
                    <p className="text-sm font-bold text-slate-700">
                      No active orders right now
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      New incoming orders will appear here automatically in real
                      time.
                    </p>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="recent"
                variants={tabContent}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                {recentOrders.length > 0 ? (
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        <th className="pb-3 pl-2">Order ID</th>
                        <th className="pb-3">Customer</th>
                        <th className="pb-3">Items</th>
                        <th className="pb-3">Total</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3">Date</th>
                        <th className="pb-3 pr-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="font-medium divide-y divide-slate-100">
                      {recentOrders.map((order, idx) => {
                        const badge =
                          STATUS_BADGES[order.status] ||
                          STATUS_BADGES.delivered;
                        return (
                          <motion.tr
                            key={order._id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              delay: Math.min(idx * 0.03, 0.3),
                              duration: 0.32,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            onClick={() =>
                              navigate(`/vendor/orders/${order._id}`)
                            }
                            className="group cursor-pointer transition-colors duration-150 hover:bg-[#fff8f3] active:bg-[#fdf6f0]"
                          >
                            <td className="py-3.5 pl-2 font-mono font-bold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                              #
                              {order.orderNumber ||
                                String(order._id).slice(-8).toUpperCase()}
                            </td>
                            <td className="py-3.5 font-semibold text-slate-800">
                              {order.customer?.firstName
                                ? `${order.customer.firstName} ${order.customer.lastName || ""}`
                                : order.deliveryAddress?.name || "Customer"}
                            </td>
                            <td className="max-w-xs truncate py-3.5 text-slate-600">
                              {order.items
                                ?.map((i) => `${i.quantity}x ${i.name}`)
                                .join(", ") || "Food Items"}
                            </td>
                            <td className="py-3.5 font-bold text-slate-900">
                              ₹{order.pricing?.grandTotal || 0}
                            </td>
                            <td className="py-3.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.bg}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                                />
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-3.5 text-[11px] text-slate-400">
                              {order.createdAt
                                ? format(
                                    new Date(order.createdAt),
                                    "dd MMM, hh:mm a",
                                  )
                                : "N/A"}
                            </td>
                            <td className="py-3.5 pr-2 text-right">
                              <motion.button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/vendor/orders/${order._id}`);
                                }}
                                whileHover={{ y: -1, scale: 1.05 }}
                                whileTap={{ scale: 0.94 }}
                                transition={springSnappy}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-200"
                              >
                                <Eye className="h-3.5 w-3.5" /> Details
                              </motion.button>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <div className="py-12 text-center text-slate-400">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={springSoft}
                      className="flex items-center justify-center w-16 h-16 mx-auto mb-3 rounded-2xl bg-slate-50 text-slate-400"
                    >
                      <ShoppingBag className="h-8 w-8 stroke-[1.5]" />
                    </motion.div>
                    <p className="text-sm font-bold text-slate-700">
                      No past orders found
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Delivered and past order history will be shown here.
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}
