import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  MapPin,
  Maximize,
  Megaphone,
  Minimize,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  TicketPercent,
  User,
  X,
} from "lucide-react";

import { logoutAdmin } from "../../api/adminApi";
import { getApiError } from "../../api/getApiError";
import { useAdmin } from "../../context/AdminContext";

/* ─── Spring presets (shared with sidebar) ─────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };

/* ─── Page titles (unchanged) ──────────────────────── */
const pageTitles = {
  "/admin/dashboard": { title: "Dashboard", section: "Overview" },
  "/admin/live/orders": { title: "Live Orders", section: "Operations" },
  "/admin/all/orders": { title: "All Orders", section: "Operations" },
  "/admin/orders": { title: "Orders Overview", section: "Operations" },
  "/admin/orders/cancelled": {
    title: "Cancelled Orders",
    section: "Operations",
  },
  "/admin/live-map": { title: "Live Operations Map", section: "Operations" },
  "/admin/service/areas": { title: "Service Areas", section: "Operations" },
  "/admin/tiffin/houses": {
    title: "All Tiffin Houses",
    section: "Tiffin Centers",
  },
  "/admin/tiffin/approvals": {
    title: "Tiffin Approvals",
    section: "Tiffin Centers",
  },
  "/admin/tiffin/earnings": {
    title: "Tiffin Earnings",
    section: "Tiffin Centers",
  },
  "/admin/tiffin/subscriptions": {
    title: "Tiffin Subscriptions",
    section: "Tiffin Centers",
  },
  "/admin/tiffin/reviews": {
    title: "Tiffin Reviews",
    section: "Tiffin Centers",
  },
  "/admin/vendors": { title: "All Vendors", section: "Vendors" },
  "/admin/approvals": { title: "Pending Approvals", section: "Vendors" },
  "/admin/vendors/restaurants": { title: "Restaurants", section: "Vendors" },
  "/admin/vendors/dhabas": { title: "Dhabas", section: "Vendors" },
  "/admin/vendors/bakeries": { title: "Bakeries", section: "Vendors" },
  "/admin/vendors/cafes": { title: "Cafes", section: "Vendors" },
  "/admin/add-vendor": { title: "Add Vendor", section: "Vendors" },
  "/admin/riders": { title: "All Riders", section: "Delivery Partners" },
  "/admin/customers": { title: "Customer Directory", section: "Customers" },
  "/admin/categories": { title: "Global Food Categories", section: "Catalog" },
  "/admin/popular-foods": { title: "Popular Foods", section: "Catalog" },
  "/admin/explore": { title: "Explore Categories", section: "Catalog" },
  "/admin/top/rated/vendors": {
    title: "Top Rated Vendors",
    section: "Top Listings",
  },
  "/admin/coupons": { title: "Coupons & Promo Codes", section: "Marketing" },
  "/admin/banners": { title: "Promotional Banners", section: "Marketing" },
  "/admin/delivery-rules": {
    title: "Delivery Fee Rules",
    section: "Delivery Management",
  },
  "/admin/commission-settings": {
    title: "Financial Settings",
    section: "Finance",
  },
  "/admin/payments": { title: "All Transactions", section: "Finance" },
  "/admin/settlements": { title: "Vendor Settlements", section: "Finance" },
  "/admin/rider-payouts": { title: "Rider Payouts", section: "Finance" },
  "/admin/vendor-accounts": {
    title: "Vendor Bank Accounts",
    section: "Finance",
  },
  "/admin/payouts": { title: "Payout History", section: "Finance" },
  "/admin/refunds": { title: "Refund Requests", section: "Finance" },
  "/admin/support-tickets": { title: "Support Tickets", section: "Support" },
  "/admin/notifications": { title: "Notifications", section: "Alerts" },
  "/admin/analytics": { title: "Platform Analytics", section: "Analytics" },
  "/admin/reports": { title: "Revenue Reports", section: "Analytics" },
  "/admin/reports/sales": { title: "Sales Reports", section: "Analytics" },
  "/admin/reports/orders": { title: "Order Analytics", section: "Analytics" },
  "/admin/activity-logs": { title: "Audit Logs", section: "System" },
  "/admin/push/notifications": {
    title: "Notification Center",
    section: "System",
  },
  "/admin/profile": { title: "Admin Profile", section: "Account" },
  "/admin/settings": { title: "Admin Settings", section: "System" },
};

const quickJumpRoutes = Object.entries(pageTitles).map(([path, meta]) => ({
  path,
  title: meta.title,
  section: meta.section,
}));

const quickAddLinks = [
  {
    label: "Live Orders",
    description: "Monitor active dispatch queue",
    path: "/admin/live/orders",
    icon: LayoutGrid,
  },
  {
    label: "Pending Approvals",
    description: "Review vendor & rider KYC",
    path: "/admin/approvals",
    icon: ShieldCheck,
  },
  {
    label: "Service Area",
    description: "Manage delivery cities & zones",
    path: "/admin/service/areas",
    icon: MapPin,
  },
  {
    label: "Food Category",
    description: "Manage global catalog taxonomy",
    path: "/admin/categories",
    icon: Tag,
  },
  {
    label: "Create Coupon",
    description: "Launch promo discounts",
    path: "/admin/coupons",
    icon: TicketPercent,
  },
  {
    label: "Create Banner",
    description: "Update app promotional slots",
    path: "/admin/banners",
    icon: Megaphone,
  },
];

export default function TopNavbar({ notificationCount = 0 }) {
  const location = useLocation();
  const navigate = useNavigate();

  const [logoutLoading, setLogoutLoading] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const searchInputRef = useRef(null);
  const searchContainerRef = useRef(null);
  const quickAddRef = useRef(null);
  const profileRef = useRef(null);

  const { admin, adminLoading: loading, logout } = useAdmin();
  const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || "http://localhost:9000";

  const pageMeta = useMemo(() => {
    const path = location.pathname;
    if (pageTitles[path]) return pageTitles[path];
    const lastSegment = path.split("/").filter(Boolean).pop() || "Dashboard";
    return {
      title: lastSegment
        .replace(/-/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()),
      section: "Workspace",
    };
  }, [location.pathname]);

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quickJumpRoutes.slice(0, 8);
    return quickJumpRoutes
      .filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.section.toLowerCase().includes(q) ||
          r.path.toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [searchQuery]);

  useEffect(() => {
    setProfileOpen(false);
    setQuickAddOpen(false);
    setSearchOpen(false);
    setSearchQuery("");
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setQuickAddOpen(false);
        setProfileOpen(false);
      }
    };
    const onMouseDown = (e) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target)
      )
        setSearchOpen(false);
      if (quickAddRef.current && !quickAddRef.current.contains(e.target))
        setQuickAddOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target))
        setProfileOpen(false);
    };
    const onFullscreenChange = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, []);

  const handleLogout = async () => {
    try {
      setLogoutLoading(true);
      await logoutAdmin();
    } catch (err) {
      console.error("Logout API error:", getApiError(err));
    } finally {
      logout();
      setLogoutLoading(false);
      navigate("/admin/login", { replace: true });
    }
  };

  const handleFullscreen = async () => {
    try {
      if (!document.fullscreenElement)
        await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch (error) {
      console.error("Fullscreen error:", error);
    }
  };

  const adminName =
    admin?.fullName ||
    `${admin?.firstName || ""} ${admin?.lastName || ""}`.trim() ||
    "Admin";

  const adminRole = admin?.role
    ? admin.role
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ")
    : "Administrator";

  const profileImageUrl = admin?.profileImage
    ? `${API_ORIGIN}${admin.profileImage}`
    : null;

  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center gap-3 border-b border-slate-200/70 bg-[rgba(255,255,255,0.88)] px-4 shadow-[0_1px_0_rgba(15,23,42,0.02)] backdrop-blur-2xl supports-[backdrop-filter]:bg-white/78 md:px-6">
      {/* Subtle bottom gradient line */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#e85d3a]/20 to-transparent" />

      {/* ─── Left: Page title ──────────────────────── */}
      <div className="flex items-center min-w-0 gap-3 shrink-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${pageMeta.section}-${pageMeta.title}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="min-w-0"
          >
            <div className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-400 sm:flex">
              <span>FoodMitra</span>
              <span className="text-slate-300">/</span>
              <span className="text-slate-500">{pageMeta.section}</span>
            </div>
            <h1 className="text-sm font-bold tracking-tight truncate text-slate-900 sm:text-base">
              {pageMeta.title}
            </h1>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* ─── Center: Quick Jump Search ─────────────── */}
      <div
        ref={searchContainerRef}
        className="relative flex-1 hidden max-w-md mx-auto md:block"
      >
        <motion.div
          animate={{ scale: searchOpen ? 1.01 : 1 }}
          transition={springSnappy}
          className="relative"
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filteredRoutes.length > 0)
                navigate(filteredRoutes[0].path);
            }}
            aria-label="Jump to admin page"
            placeholder="Jump to orders, vendors, settlements..."
            className="h-10 w-full rounded-xl border border-slate-200/80 bg-slate-50/70 pr-16 pl-10 text-sm text-slate-800 placeholder:text-slate-400 transition-all duration-200 focus:border-[#e85d3a] focus:bg-white focus:shadow-[0_0_0_4px_rgba(232,93,58,0.1)] focus:outline-none"
          />
          {searchQuery ? (
            <motion.button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear quick jump"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={springSnappy}
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.85 }}
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </motion.button>
          ) : (
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 lg:inline-block"></kbd>
          )}
        </motion.div>

        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={springSnappy}
              className="absolute right-0 left-0 mt-2 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_12px_40px_-8px_rgba(15,23,42,0.15)]"
            >
              <div className="border-b border-slate-100 px-3.5 py-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Quick Navigation
              </div>
              <div className="fm-nav-scroll max-h-72 overflow-y-auto p-1.5">
                {filteredRoutes.length === 0 ? (
                  <p className="px-3 py-4 text-xs text-center text-slate-500">
                    No matching admin sections found.
                  </p>
                ) : (
                  filteredRoutes.map((route) => (
                    <motion.button
                      key={route.path}
                      type="button"
                      onClick={() => navigate(route.path)}
                      whileHover={{ x: 2 }}
                      whileTap={{ scale: 0.98 }}
                      transition={springSnappy}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-[#fdf6f0] hover:text-[#d44d2b]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate text-slate-800">
                          {route.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {route.section}
                        </p>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </motion.button>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ─── Right: Actions ─────────────────────────── */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Quick Add */}
        <div ref={quickAddRef} className="relative hidden sm:block">
          <motion.button
            type="button"
            onClick={() => {
              setQuickAddOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-expanded={quickAddOpen}
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            transition={springSnappy}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e85d3a] to-[#f4a261] px-3.5 text-xs font-semibold text-white shadow-[0_4px_14px_-4px_rgba(232,93,58,0.5)] transition-shadow hover:shadow-[0_8px_20px_-4px_rgba(232,93,58,0.55)]"
          >
            <motion.span
              animate={{ rotate: quickAddOpen ? 45 : 0 }}
              transition={springSnappy}
              className="flex items-center"
            >
              <Plus className="w-4 h-4" />
            </motion.span>
            <span className="hidden lg:inline">Quick Action</span>
            <motion.span
              animate={{ rotate: quickAddOpen ? 180 : 0 }}
              transition={springSnappy}
              className="flex items-center"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </motion.span>
          </motion.button>

          <AnimatePresence>
            {quickAddOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={springSnappy}
                className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2 shadow-[0_12px_40px_-8px_rgba(15,23,42,0.15)]"
              >
                <div className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Jump to Action
                </div>
                <div className="space-y-0.5">
                  {quickAddLinks.map((item) => {
                    const Icon = item.icon;
                    return (
                      <motion.div
                        key={item.path}
                        whileHover={{ x: 2 }}
                        transition={springSnappy}
                      >
                        <Link
                          to={item.path}
                          onClick={() => setQuickAddOpen(false)}
                          className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-[#fdf6f0]"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e85d3a]/10 text-[#e85d3a]">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800">
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              {item.description}
                            </p>
                          </div>
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Notifications */}
        <motion.div
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.94 }}
          transition={springSnappy}
        >
          <Link
            to="/admin/notifications"
            aria-label="View notifications"
            onClick={() => setProfileOpen(false)}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition-colors hover:border-[#e85d3a]/40 hover:bg-[#fdf6f0] hover:text-[#e85d3a]"
          >
            <motion.span
              animate={
                notificationCount > 0 ? { rotate: [0, -12, 12, -6, 0] } : {}
              }
              transition={{
                duration: 0.9,
                repeat: Infinity,
                repeatDelay: 4,
                ease: "easeInOut",
              }}
              className="flex items-center"
            >
              <Bell className="h-4.5 w-4.5" />
            </motion.span>
            {notificationCount > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={springSnappy}
                className="absolute -top-1 -right-1 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white"
              >
                {notificationCount > 99 ? "99+" : notificationCount}
              </motion.span>
            )}
          </Link>
        </motion.div>

        {/* Fullscreen */}
        <motion.button
          type="button"
          onClick={handleFullscreen}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          whileHover={{ y: -1, scale: 1.05 }}
          whileTap={{ scale: 0.92 }}
          transition={springSnappy}
          className="hidden h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition-colors hover:border-[#e85d3a]/40 hover:bg-[#fdf6f0] hover:text-[#e85d3a] md:inline-flex"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={isFullscreen ? "min" : "max"}
              initial={{ scale: 0.6, opacity: 0, rotate: -30 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.6, opacity: 0, rotate: 30 }}
              transition={{ duration: 0.18 }}
              className="flex items-center"
            >
              {isFullscreen ? (
                <Minimize className="h-4.5 w-4.5" />
              ) : (
                <Maximize className="h-4.5 w-4.5" />
              )}
            </motion.span>
          </AnimatePresence>
        </motion.button>

        {/* Profile */}
        <div ref={profileRef} className="relative">
          <motion.button
            type="button"
            disabled={loading}
            aria-expanded={profileOpen}
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setQuickAddOpen(false);
            }}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={springSnappy}
            className="flex h-10 items-center gap-2 rounded-xl border border-slate-200/80 bg-white pr-2.5 pl-1.5 transition-colors hover:border-[#e85d3a]/40 hover:bg-[#fdf6f0]/50 disabled:opacity-60"
          >
            {loading ? (
              <div className="flex items-center justify-center rounded-lg h-7 w-7 bg-slate-100">
                <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#e85d3a]" />
              </div>
            ) : profileImageUrl ? (
              <img
                src={profileImageUrl}
                alt={adminName}
                className="object-cover rounded-lg h-7 w-7 ring-1 ring-slate-200"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#e85d3a] to-[#f4a261] text-xs font-bold text-white shadow-sm">
                {adminName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="hidden text-left lg:block">
              <p className="max-w-[110px] truncate text-xs font-bold text-slate-800">
                {loading ? "Loading..." : adminName}
              </p>
              <p className="max-w-[110px] truncate text-[10px] text-slate-400">
                {adminRole}
              </p>
            </div>
            <motion.span
              animate={{ rotate: profileOpen ? 180 : 0 }}
              transition={springSnappy}
              className="flex items-center"
            >
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </motion.span>
          </motion.button>

          <AnimatePresence>
            {profileOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={springSnappy}
                className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_12px_40px_-8px_rgba(15,23,42,0.15)]"
              >
                <div className="p-4 border-b border-slate-100 bg-gradient-to-b from-slate-50/80 to-white">
                  <div className="flex items-center gap-3">
                    {profileImageUrl ? (
                      <img
                        src={profileImageUrl}
                        alt={adminName}
                        className="h-11 w-11 rounded-xl object-cover ring-2 ring-[#e85d3a]/25"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#e85d3a] to-[#f4a261] text-base font-bold text-white shadow-sm">
                        {adminName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate text-slate-900">
                        {adminName}
                      </p>
                      <p className="text-xs truncate text-slate-500">
                        {admin?.email || "Administrator"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#e85d3a]/20 bg-[#fdf6f0] px-2.5 py-0.5 text-[10px] font-bold text-[#d44d2b]">
                    <motion.span
                      animate={{ scale: [1, 1.25, 1] }}
                      transition={{
                        repeat: Infinity,
                        duration: 2,
                        ease: "easeInOut",
                      }}
                      className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                    />
                    {adminRole}
                  </div>
                </div>

                <div className="p-1.5">
                  <motion.div whileHover={{ x: 2 }} transition={springSnappy}>
                    <Link
                      to="/admin/profile"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      My Profile
                    </Link>
                  </motion.div>
                  <motion.div whileHover={{ x: 2 }} transition={springSnappy}>
                    <Link
                      to="/admin/settings"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      Settings
                    </Link>
                  </motion.div>
                </div>

                <div className="border-t border-slate-100 p-1.5">
                  <motion.button
                    type="button"
                    disabled={logoutLoading}
                    onClick={handleLogout}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.98 }}
                    transition={springSnappy}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-60"
                  >
                    {logoutLoading ? (
                      <LoaderCircle className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogOut className="w-4 h-4" />
                    )}
                    {logoutLoading ? "Logging out..." : "Logout"}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
