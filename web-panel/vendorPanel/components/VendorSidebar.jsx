import { Link } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingBag,
  Utensils,
  Bell,
  Settings,
  LogOut,
  Star,
  LifeBuoy,
  Award,
  ChevronLeft,
  X,
  IndianRupee,
  Layers,
  History,
  Zap,
  CreditCard,
  ChefHat,
  CalendarDays,
  MapPin,
  FileText,
  Percent,
  Banknote,
} from "lucide-react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import toast from "react-hot-toast";

import { useVendor } from "../../src/context/VendorContext";
import brandLogo from "../../src/assets/logo/MainBrandLogo.png";

/* ─── Springs (shared with rest of app) ───────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Widths ──────────────────────────────────────────── */
const OPEN_WIDTH = 275;
const CLOSED_WIDTH = 78;

const buildImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const baseUrl = import.meta.env.VITE_STATIC_BASE || "http://localhost:9000";
  const path = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

const NAV_GROUPS = [
  {
    title: "WORKSPACE",
    items: [
      { path: "/vendor/dashboard", label: "Dashboard", icon: LayoutDashboard },
      {
        path: "/vendor/new/orders",
        label: "Live orders",
        icon: Zap,
      },
      { path: "/vendor/all/orders", label: "All orders", icon: ShoppingBag },
      { path: "/vendor/preparing", label: "In preparation", icon: ChefHat },
      { path: "/vendor/order/history", label: "Order history", icon: History },
    ],
  },
  {
    title: "STORE",
    items: [
      { path: "/vendor/menu", label: "Menu management", icon: Utensils },
      { path: "/vendor/add/categories", label: "Categories", icon: Layers },
      { path: "/vendor/profile", label: "Store location & profile", icon: MapPin },
      { path: "/vendor/popular/foods", label: "Popular items", icon: Award },
      { path: "/vendor/menu-import", label: "Smart menu import", icon: FileText },
      { path: "/vendor/service-areas", label: "Service areas", icon: MapPin, planned: true },
      { path: "/vendor/rooms", label: "Room management", icon: MapPin },
    ],
  },
  {
    title: "BOOKINGS & FINANCE",
    items: [
      {
        path: "/vendor/table-bookings",
        label: "Table bookings",
        featureLabel: true,
        icon: CalendarDays,
      },
      {
        path: "/vendor/event-bookings",
        label: "Birthday & event packages",
        icon: CalendarDays,
      },
      {
        path: "/vendor/earnings",
        label: "Earnings & payouts",
        icon: IndianRupee,
      },
      { path: "/vendor/feature-subscriptions", label: "Feature plans", icon: CalendarDays },
      { path: "/vendor/earnings", label: "COD reconciliation", icon: Banknote, planned: true },
      { path: "/vendor/earnings", label: "Reports", icon: FileText, planned: true },
    ],
  },
  {
    title: "ENGAGEMENT & ACCOUNT",
    items: [
      { path: "/vendor/notifications", label: "Notifications", icon: Bell },
      { path: "/vendor/reviews", label: "Reviews", icon: Star },
      { path: "/vendor/earnings", label: "Offers", icon: Percent, planned: true },
      { path: "/vendor/bank/details", label: "Payout account", icon: CreditCard },
      { path: "/vendor/settings", label: "Store settings", icon: Settings },
      { path: "/vendor/support", label: "Profile & support", icon: LifeBuoy },
    ],
  },
];

export default function VendorSidebar({
  isMobile,
  mobileOpen,
  setMobileOpen,
  isOpen,
  onToggle,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { vendor, logout } = useVendor();
  const [imageError, setImageError] = useState(false);

  const handleLogout = async () => {
    try {
      toast.loading("Signing out...", { id: "vendor-logout" });
      await logout();
      toast.success("Signed out", { id: "vendor-logout" });
      navigate("/vendor/login", { replace: true });
    } catch {
      navigate("/vendor/login", { replace: true });
    }
  };

  const getProfileImage = () => {
    if (vendor?.profileImage && !imageError) {
      const url = buildImageUrl(vendor.profileImage);
      if (url) return url;
    }
    const name = encodeURIComponent(vendor?.businessName || "Vendor");
    return `https://ui-avatars.com/api/?name=${name}&background=f97316&color=fff&size=64&bold=true`;
  };

  const profileImage = getProfileImage();
  const sidebarWidth = isOpen ? OPEN_WIDTH : CLOSED_WIDTH;

  /* ═══════════════════════════════════════════════════
     SIDEBAR CONTENT (reused by desktop + mobile)
  ═══════════════════════════════════════════════════ */
  const renderSidebarContent = (isDrawer = false) => {
    const showFull = isDrawer || isOpen;

    return (
      <div className="flex flex-col h-full bg-white select-none">
        {/* Subtle top gradient line */}
        <div className="absolute inset-x-0 top-0 h-px pointer-events-none bg-gradient-to-r from-transparent via-orange-400/40 to-transparent" />

        {/* ─── BRAND HEADER ─────────────────────────── */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-slate-100 ${
            showFull ? "justify-between px-4" : "justify-center px-2"
          }`}
        >
          <Link
            to="/vendor/dashboard"
            onClick={() => isDrawer && setMobileOpen(false)}
            className="flex min-w-0 items-center gap-2.5"
          >
            <motion.div
              whileHover={{ scale: 1.06, rotate: -2 }}
              whileTap={{ scale: 0.94 }}
              transition={springSnappy}
              className="relative shrink-0"
            >
              <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-orange-400/20 to-amber-400/20 blur-md" />
              <img
                src={brandLogo}
                alt="FoodMitra Logo"
                className="relative object-contain w-8 h-8 rounded-lg drop-shadow-sm"
              />
            </motion.div>

            <AnimatePresence initial={false}>
              {showFull && (
                <motion.div
                  initial={{ opacity: 0, x: -6, width: 0 }}
                  animate={{ opacity: 1, x: 0, width: "auto" }}
                  exit={{ opacity: 0, x: -6, width: 0 }}
                  transition={{ ...springSoft, duration: 0.2 }}
                  className="min-w-0 overflow-hidden"
                >
                  <span className="block text-base font-black leading-tight tracking-tight text-slate-900">
                    Food<span className="text-orange-500">Mitra</span>
                  </span>
                  <span className="block text-[10px] font-bold tracking-widest text-orange-600 uppercase">
                    Vendor Partner
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </Link>

          {isDrawer && (
            <motion.button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              whileHover={{ scale: 1.1, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg shrink-0 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </motion.button>
          )}
        </div>

        {/* ─── NAVIGATION ───────────────────────────── */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto fm-sidebar-scroll">
          {NAV_GROUPS.map((group, groupIdx) => (
            <motion.div
              key={groupIdx}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                ...springSoft,
                delay: Math.min(groupIdx * 0.04, 0.2),
              }}
              className="space-y-1"
            >
              {showFull ? (
                <p className="px-3 pb-1.5 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                  {group.title}
                </p>
              ) : (
                <div className="w-6 h-px mx-auto my-2 bg-slate-200/80" />
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  location.pathname === item.path ||
                  (item.path === "/vendor/all/orders" &&
                    location.pathname.startsWith("/vendor/orders/"));
                const label =
                  item.featureLabel && vendor?.tableBookingEnabled
                    ? "Table Reservations"
                    : item.label;

                if (item.planned) {
                  return (
                    <div
                      key={`${item.label}-${item.path}`}
                      aria-disabled="true"
                      title={`${label} — planned, not available yet`}
                      className={`flex min-h-[42px] items-center rounded-xl text-xs font-semibold text-slate-400 ${
                        showFull ? "gap-3 px-3" : "justify-center px-0"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-slate-300" />
                      {showFull ? (
                        <>
                          <span className="flex-1 truncate">{label}</span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-slate-500">
                            Planned
                          </span>
                        </>
                      ) : null}
                    </div>
                  );
                }

                return (
                  <motion.div
                    key={item.path}
                    whileHover={!isActive ? { x: showFull ? 2 : 0 } : {}}
                    transition={springSnappy}
                  >
                    <NavLink
                      to={item.path}
                      onClick={() => isDrawer && setMobileOpen(false)}
                      title={!showFull ? label : undefined}
                      className={({ isActive }) =>
                        `group relative flex min-h-[42px] items-center rounded-xl text-xs font-bold transition-colors duration-200 ${
                          showFull ? "gap-3 px-3" : "justify-center px-0"
                        } ${
                          isActive
                            ? "bg-[#df6345] text-white shadow-sm"
                            : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {/* Sliding active indicator */}
                          {isActive && showFull && (
                            <motion.span
                              layoutId="vendor-active-bar"
                              transition={springSmooth}
                              className="absolute top-1/2 -left-1 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)]"
                            />
                          )}

                          <motion.span
                            whileHover={{
                              scale: 1.1,
                              rotate: isActive ? 0 : -3,
                            }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="flex items-center justify-center shrink-0"
                          >
                            <Icon
                              className={`h-4 w-4 transition-colors ${
                                isActive
                                  ? "text-white"
                                  : "text-slate-400 group-hover:text-slate-700"
                              }`}
                            />
                          </motion.span>

                          {showFull && (
                            <motion.span
                              initial={{ opacity: 0, x: -4 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ ...springSoft, duration: 0.15 }}
                              className="flex-1 tracking-tight truncate"
                            >
                              {label}
                            </motion.span>
                          )}

                          {showFull && item.badge && (
                            <motion.span
                              initial={{ scale: 0.8, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={springSnappy}
                              className={`relative rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase ${
                                isActive
                                  ? "bg-white text-orange-600"
                                  : "bg-orange-100 text-orange-600"
                              }`}
                            >
                              {!isActive && (
                                <span className="absolute inset-0 rounded-full animate-ping bg-orange-400/40" />
                              )}
                              <span className="relative">{item.badge}</span>
                            </motion.span>
                          )}

                          {/* Collapsed tooltip */}
                          {!showFull && (
                            <div className="pointer-events-none absolute left-[60px] top-1/2 z-50 hidden -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-lg group-hover:flex">
                              {label}
                              {item.badge && (
                                <span className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[9px] font-bold">
                                  {item.badge}
                                </span>
                              )}
                              <span className="absolute top-1/2 left-[-4px] h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900" />
                            </div>
                          )}
                        </>
                      )}
                    </NavLink>
                  </motion.div>
                );
              })}
            </motion.div>
          ))}
        </nav>

        {/* ─── PROFILE CARD ─────────────────────────── */}
        <div className="p-3 border-t border-slate-100 bg-gradient-to-b from-slate-50/70 to-slate-50/90">
          <motion.div
            whileHover={{ y: -1 }}
            transition={springSnappy}
            className={`flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white shadow-xs transition-shadow hover:shadow-md ${
              !showFull ? "justify-center p-1.5" : "p-2"
            }`}
          >
            <Link
              to="/vendor/profile"
              onClick={() => isDrawer && setMobileOpen(false)}
              className="relative group/profile shrink-0"
            >
              <motion.div
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                transition={springSnappy}
              >
                <img
                  src={profileImage}
                  alt={vendor?.businessName || "Vendor"}
                  className="object-cover border rounded-lg shadow-sm h-9 w-9 border-slate-100 ring-2 ring-white"
                  onError={() => setImageError(true)}
                />
              </motion.div>
              <motion.span
                animate={
                  vendor?.isOnline ? { scale: [1, 1.15, 1] } : { scale: 1 }
                }
                transition={{
                  repeat: vendor?.isOnline ? Infinity : 0,
                  duration: 2.2,
                  ease: "easeInOut",
                }}
                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                  vendor?.isOnline ? "bg-emerald-500" : "bg-slate-400"
                }`}
                title={vendor?.isOnline ? "Online" : "Offline"}
              />
            </Link>

            {showFull && (
              <Link
                to="/vendor/profile"
                onClick={() => isDrawer && setMobileOpen(false)}
                className="flex-1 min-w-0"
              >
                <p className="text-xs font-black truncate transition-colors text-slate-800 hover:text-orange-600">
                  {vendor?.businessName || "Restaurant Partner"}
                </p>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                  <span
                    className={`font-semibold ${
                      vendor?.isOnline ? "text-emerald-600" : "text-slate-400"
                    }`}
                  >
                    {vendor?.isOnline ? "Taking Orders" : "Closed"}
                  </span>
                  <span>•</span>
                  <span className="font-bold text-amber-500">
                    {vendor?.rating
                      ? `★ ${Number(vendor.rating).toFixed(1)}`
                      : ""}
                  </span>
                </div>
              </Link>
            )}

            {showFull && (
              <motion.button
                type="button"
                onClick={handleLogout}
                whileHover={{ scale: 1.1, rotate: -6 }}
                whileTap={{ scale: 0.88 }}
                transition={springSnappy}
                className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg shrink-0 text-slate-400 hover:bg-red-50 hover:text-red-600"
                title="Log out"
              >
                <LogOut className="w-4 h-4" />
              </motion.button>
            )}
          </motion.div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* ═══════════════════════════════════════════════
          DESKTOP FIXED SIDEBAR
      ═══════════════════════════════════════════════ */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarWidth }}
        transition={springSmooth}
        style={{ willChange: "width" }}
        className="fixed top-0 bottom-0 left-0 z-40 hidden overflow-hidden border-r border-slate-200/80 bg-white/95 shadow-[2px_0_20px_-6px_rgba(15,23,42,0.08)] backdrop-blur-xl lg:block"
      >
        {renderSidebarContent(false)}
      </motion.aside>

      {/* ═══════════════════════════════════════════════
          FLOATING DESKTOP TOGGLE PILL
      ═══════════════════════════════════════════════ */}
      <motion.button
        type="button"
        onClick={onToggle}
        aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"}
        title={isOpen ? "Collapse sidebar" : "Expand sidebar"}
        initial={false}
        animate={{ left: sidebarWidth }}
        transition={springSmooth}
        whileHover={{ scale: 1.12 }}
        whileTap={{ scale: 0.88 }}
        className="fixed top-[88px] z-[60] hidden h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-500 shadow-[0_2px_10px_rgba(15,23,42,0.1)] transition-colors duration-200 hover:border-orange-400/50 hover:bg-orange-50 hover:text-orange-600 hover:shadow-[0_4px_16px_rgba(249,115,22,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/40 lg:flex"
      >
        <motion.span
          animate={{ rotate: isOpen ? 0 : 180 }}
          transition={springSnappy}
          className="flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" />
        </motion.span>
      </motion.button>

      {/* ═══════════════════════════════════════════════
          MOBILE SLIDE-OVER DRAWER
      ═══════════════════════════════════════════════ */}
      <AnimatePresence>
        {isMobile && mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            />

            {/* Slide-out panel */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={springSmooth}
              className="relative flex h-full w-[290px] max-w-[85vw] flex-col shadow-2xl"
            >
              {renderSidebarContent(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
