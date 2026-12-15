import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  ShoppingBag,
  ListOrdered,
  Map,
  Store,
  UserCheck,
  Utensils,
  Coffee,
  Cake,
  StoreIcon,
  Users,
  ClipboardCheck,
  DollarSign,
  Tag,
  Percent,
  Image,
  Bell,
  MapPin,
  Settings as SettingsIcon,
  CreditCard,
  HandCoins,
  Receipt,
  RefreshCw,
  LifeBuoy,
  Star,
  XCircle,
  BarChart3,
  TrendingUp,
  FileText,
  LogOut,
  UserRound,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  LoaderCircle,
  X,
  UtensilsCrossed,
  Compass,
  FolderOpenDot,
  Calendar,
  ShieldCheck,
  BedDouble,
} from "lucide-react";

import { useAdmin } from "../../context/AdminContext";
import { logoutAdmin } from "../../api/adminApi";
import { getApiError } from "../../api/getApiError";
import brandLogo from "../../assets/logo/MainBrandLogo.png";

const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || "http://localhost:9000";

const OPEN_WIDTH = 276;
const CLOSED_WIDTH = 78;

/* ─── Spring configs ──────────────────────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };

/* ─── Menu (identical) ────────────────────────────── */
const menuItems = [
  {
    label: "Main",
    items: [
      { label: "Dashboard", path: "/admin/dashboard", icon: LayoutDashboard },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Live Orders", path: "/admin/live/orders", icon: ShoppingBag },
      {
        label: "All Orders",
        path: "/admin/all/orders",
        icon: ListOrdered,
        badgeKey: "newOrdersCount",
      },
      {
        label: "Live Delivery Map",
        path: "/admin/live/delivery/map",
        icon: Map,
      },
      { label: "Explore", path: "/admin/explore", icon: Compass },
      {
        label: "Global Categories",
        path: "/admin/food/categories",
        icon: UtensilsCrossed,
      },
    ],
  },
  {
    label: "Tiffin Centers",
    icon: Store,
    items: [
      { label: "All Tiffin Houses", path: "/admin/tiffin/houses", icon: Store },
      {
        label: "Tiffin House Approvals",
        path: "/admin/tiffin/approvals",
        icon: Store,
        badgeKey: "pendingTiffinHouseCount",
      },
      {
        label: "Tiffin Earnings",
        path: "/admin/tiffin/earnings",
        icon: TrendingUp,
      },
      {
        label: "Subscriptions",
        path: "/admin/tiffin/subscriptions",
        icon: Calendar,
      },
      { label: "Reviews & Ratings", path: "/admin/tiffin/reviews", icon: Star },
    ],
  },
  {
    label: "Vendors",
    items: [
      { label: "All Vendors", path: "/admin/vendors", icon: Store },
      {
        label: "Table Reservations",
        path: "/admin/table-bookings",
        icon: Calendar,
      },
      {
        label: "Event Bookings",
        path: "/admin/event-bookings",
        icon: Calendar,
      },
      {
        label: "Room Reservations",
        path: "/admin/room-reservations",
        icon: BedDouble,
      },
      {
        label: "Feature Subscriptions",
        path: "/admin/feature-subscriptions",
        icon: Calendar,
      },
      { label: "Approval Center", path: "/admin/approvals", icon: UserCheck },
      { label: "Restaurants", path: "/admin/restaurants", icon: Utensils },
      {
        label: "Restaurant Gallery Review",
        path: "/admin/gallery/review",
        icon: Image,
      },
      { label: "Dhabas", path: "/admin/dhabas", icon: Coffee },
      { label: "Bakeries", path: "/admin/bakeries", icon: Cake },
      { label: "Cafes", path: "/admin/cafes", icon: StoreIcon },
    ],
  },
  {
    label: "Delivery Partners",
    items: [
      { label: "All Riders", path: "/admin/riders", icon: Users },
      {
        label: "Pending Approvals",
        path: "/admin/approvals",
        icon: ClipboardCheck,
      },
      {
        label: "Rider Payouts",
        path: "/admin/rider/payouts",
        icon: DollarSign,
      },
    ],
  },
  {
    label: "Customers",
    items: [{ label: "All Customers", path: "/admin/customers", icon: Users }],
  },
  {
    label: "Catalog",
    items: [
      { label: "Global Categories", path: "/admin/food/categories", icon: Tag },
    ],
  },
  {
    label: "Top Listings",
    items: [
      {
        label: "Popular Food",
        path: "/admin/popular/foods",
        icon: FolderOpenDot,
      },
    ],
  },
  {
    label: "Marketing",
    items: [
      {
        label: "Top Rated Vendors",
        path: "/admin/top/rated/vendors",
        icon: Star,
      },
      {
        label: "Administration",
        items: [
          {
            label: "Notifications",
            path: "/admin/notifications",
            icon: Bell,
            badgeKey: "unreadNotificationCount",
          },
        ],
      },
      { label: "Coupons", path: "/admin/coupons", icon: Percent },
      { label: "Banners", path: "/admin/banners", icon: Image },
      {
        label: "Push Notifications",
        path: "/admin/push/notifications",
        icon: Bell,
      },
    ],
  },
  {
    label: "Delivery Management",
    items: [
      { label: "Service Areas", path: "/admin/service/areas", icon: MapPin },
      {
        label: "Service Area Requests",
        path: "/admin/service-area-requests",
        icon: MapPin,
      },
      {
        label: "Delivery & Fee Configuration",
        path: "/admin/financial-settings",
        icon: SettingsIcon,
      },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Payments", path: "/admin/payments", icon: CreditCard },
      {
        label: "Registration Fees",
        path: "/admin/registration-fees",
        icon: Receipt,
      },
      { label: "Finance Centre", path: "/admin/finance", icon: BarChart3 },
      {
        label: "Receiving Accounts",
        path: "/admin/receiving-accounts",
        icon: CreditCard,
      },
      {
        label: "Vendor Settlements",
        path: "/admin/vendor/settlements",
        icon: HandCoins,
      },
      {
        label: "Event Settlements",
        path: "/admin/event-settlements",
        icon: Calendar,
      },
      {
        label: "Room Settlements",
        path: "/admin/room-reservation-settlements",
        icon: BedDouble,
      },
      {
        label: "Vendor Payout Accounts",
        path: "/admin/vendor-payout-accounts",
        icon: ShieldCheck,
      },
      { label: "Rider Payouts", path: "/admin/rider/payouts", icon: Receipt },
      { label: "Refunds", path: "/admin/refunds", icon: RefreshCw },
      {
        label: "Financial Settings",
        path: "/admin/financial-settings",
        icon: SettingsIcon,
      },
    ],
  },
  {
    label: "Support",
    items: [
      {
        label: "Support Tickets",
        path: "/admin/support-tickets",
        icon: LifeBuoy,
      },
      { label: "Cancellations", path: "/admin/cancellations", icon: XCircle },
    ],
  },
  {
    label: "Analytics",
    items: [
      { label: "Overview", path: "/admin/analytics/overview", icon: BarChart3 },
      {
        label: "Sales Analytics",
        path: "/admin/sales/analytics",
        icon: TrendingUp,
      },
      {
        label: "Order Analytics",
        path: "/admin/order/analytics",
        icon: BarChart3,
      },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Audit Logs", path: "/admin/audit/logs", icon: FileText },
      { label: "Settings", path: "/admin/settings", icon: SettingsIcon },
      { label: "Profile", path: "/admin/profile", icon: UserRound },
    ],
  },
];

/* =====================================================
   SIDEBAR
===================================================== */

export default function Sidebar({
  open,
  isMobile,
  setOpen,
  notificationCounts,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { admin, adminLoading, logout } = useAdmin();

  const [logoutLoading, setLogoutLoading] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const closeSidebar = () => {
    if (isMobile) setOpen(false);
  };

  useEffect(() => {
    if (isMobile) setOpen(false);
  }, [isMobile, location.pathname, setOpen]);

  const handleLogout = async () => {
    try {
      setLogoutLoading(true);
      setLogoutError("");
      await logoutAdmin();
    } catch (error) {
      console.error("Admin logout error:", error);
      setLogoutError(getApiError(error, "Unable to logout."));
    } finally {
      logout();
      setLogoutLoading(false);
      navigate("/admin/login", { replace: true });
    }
  };

  const adminName =
    admin?.fullName ||
    `${admin?.firstName || ""} ${admin?.lastName || ""}`.trim() ||
    "Administrator";
  const adminRole = formatRole(admin?.role);
  const canManageTableBookings =
    admin?.role === "super_admin" ||
    admin?.permissions?.includes("features:manage");
  const visibleMenuItems = menuItems
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          ![
            "/admin/table-bookings",
            "/admin/event-bookings",
            "/admin/feature-subscriptions",
          ].includes(item.path) || canManageTableBookings,
      ),
    }))
    .filter((group) => group.items.length > 0);
  const profileImageUrl = admin?.profileImage
    ? `${API_ORIGIN}${admin.profileImage}`
    : null;

  const sidebarWidth = open ? OPEN_WIDTH : CLOSED_WIDTH;

  return (
    <>
      {/* ─── Mobile overlay ──────────────────────── */}
      <AnimatePresence>
        {isMobile && open && (
          <motion.button
            type="button"
            aria-label="Close sidebar"
            initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
            animate={{ opacity: 1, backdropFilter: "blur(6px)" }}
            exit={{ opacity: 0, backdropFilter: "blur(0px)" }}
            transition={{ duration: 0.25 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/55 md:hidden"
          />
        )}
      </AnimatePresence>

      {/* ─── Sidebar ────────────────────────────── */}
      <motion.aside
        aria-label="Admin Navigation Sidebar"
        initial={false}
        animate={{ width: sidebarWidth }}
        transition={springSmooth}
        style={{ willChange: "width" }}
        className={`
          fixed inset-y-0 left-0 z-50
          flex flex-col
          bg-white/95 backdrop-blur-xl
          border-r border-slate-200/70
          shadow-[2px_0_20px_-6px_rgba(15,23,42,0.08),4px_0_32px_-12px_rgba(15,23,42,0.06)]
          ${isMobile && !open ? "-translate-x-full" : "translate-x-0"}
          ${isMobile ? "transition-transform duration-300 ease-out" : ""}
        `}
      >
        {/* Subtle top gradient line */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#e85d3a]/30 to-transparent" />

        {/* ─── Brand Header ──────────────────────── */}
        <div
          className={`
            flex h-[72px] shrink-0 items-center border-b border-slate-100/80
            ${open ? "justify-between px-4" : "justify-center px-2"}
          `}
        >
          <NavLink
            to="/admin/dashboard"
            onClick={closeSidebar}
            className="flex min-w-0 items-center gap-2.5 outline-none"
          >
            <motion.div
              whileHover={{ scale: 1.05, rotate: -2 }}
              whileTap={{ scale: 0.94 }}
              transition={springSnappy}
              className="relative shrink-0"
            >
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-[#e85d3a]/15 to-[#f4a261]/15 blur-lg" />
              <img
                src={brandLogo}
                alt="FoodMitra"
                className={`relative w-auto object-contain drop-shadow-sm ${
                  open ? "h-10 max-w-[44px]" : "h-9 max-w-[40px]"
                }`}
              />
            </motion.div>
            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  key="brand-text"
                  initial={{ opacity: 0, x: -8, width: 0 }}
                  animate={{ opacity: 1, x: 0, width: "auto" }}
                  exit={{ opacity: 0, x: -8, width: 0 }}
                  transition={{ ...springSoft, duration: 0.25 }}
                  className="min-w-0 overflow-hidden"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-extrabold tracking-tight text-slate-900">
                      Food<span className="text-[#e85d3a]">Mitra</span>
                    </span>
                    <span className="rounded-md bg-[#fdf6f0] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#d44d2b] ring-1 ring-[#e85d3a]/20 uppercase">
                      Admin
                    </span>
                  </div>
                  <p className="truncate text-[11px] font-medium text-slate-400">
                    Operations Console
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </NavLink>

          {isMobile && open && (
            <motion.button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation menu"
              whileHover={{ scale: 1.08, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg shrink-0 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4.5 w-4.5" />
            </motion.button>
          )}
        </div>

        {/* ─── Navigation ────────────────────────── */}
        <nav
          aria-label="Admin sections"
          className="flex-1 px-3 py-4 space-y-3 overflow-y-auto fm-sidebar-scroll"
        >
          {visibleMenuItems.map((group, index) => (
            <SidebarGroup
              key={group.label}
              group={group}
              open={open}
              currentPath={location.pathname}
              closeSidebar={closeSidebar}
              badges={notificationCounts}
              index={index}
            />
          ))}
        </nav>

        {/* ─── Logout error ──────────────────────── */}
        <AnimatePresence>
          {open && logoutError && (
            <motion.div
              initial={{ opacity: 0, height: 0, y: 4 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: 4 }}
              transition={springSoft}
              className="px-3 pb-2 overflow-hidden"
            >
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                {logoutError}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── Profile footer ────────────────────── */}
        <div className="p-3 border-t border-slate-100 bg-gradient-to-b from-slate-50/60 to-slate-50/90">
          <motion.div
            whileHover={{
              y: -1,
              boxShadow: "0 4px 16px -4px rgba(15,23,42,0.12)",
            }}
            transition={springSnappy}
            className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 ${
              open ? "p-2.5" : "p-1.5"
            }`}
          >
            <div
              className={`flex items-center ${open ? "gap-2.5" : "justify-center"}`}
            >
              <NavLink
                to="/admin/profile"
                onClick={closeSidebar}
                title={!open ? adminName : undefined}
                className="relative group/profile shrink-0"
              >
                <motion.div
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  transition={springSnappy}
                >
                  {adminLoading ? (
                    <div className="flex items-center justify-center h-9 w-9 rounded-xl bg-slate-100">
                      <LoaderCircle className="h-4 w-4 animate-spin text-[#e85d3a]" />
                    </div>
                  ) : profileImageUrl ? (
                    <img
                      src={profileImageUrl}
                      alt={adminName}
                      className="object-cover shadow-sm h-9 w-9 rounded-xl ring-2 ring-white"
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#e85d3a] to-[#f4a261] text-xs font-bold text-white shadow-sm ring-2 ring-white">
                      {getInitials(adminName)}
                    </div>
                  )}
                </motion.div>
                <motion.span
                  animate={{ scale: [1, 1.15, 1] }}
                  transition={{
                    repeat: Infinity,
                    duration: 2.5,
                    ease: "easeInOut",
                  }}
                  className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 shadow-sm"
                />
              </NavLink>

              <AnimatePresence initial={false}>
                {open && (
                  <motion.div
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ ...springSoft, duration: 0.2 }}
                    className="flex flex-1 items-center gap-2.5 overflow-hidden"
                  >
                    <NavLink
                      to="/admin/profile"
                      onClick={closeSidebar}
                      className="flex-1 min-w-0"
                    >
                      <p className="truncate text-xs font-bold text-slate-800 transition-colors hover:text-[#e85d3a]">
                        {adminLoading ? "Loading..." : adminName}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                        {adminRole}
                      </p>
                    </NavLink>

                    <motion.button
                      type="button"
                      onClick={handleLogout}
                      disabled={logoutLoading}
                      title="Logout"
                      aria-label="Logout"
                      whileHover={{ scale: 1.08, rotate: -6 }}
                      whileTap={{ scale: 0.88 }}
                      transition={springSnappy}
                      className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg shrink-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      {logoutLoading ? (
                        <LoaderCircle className="w-4 h-4 animate-spin" />
                      ) : (
                        <LogOut className="w-4 h-4" />
                      )}
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </motion.aside>

      {/* ─── Floating Toggle Button (desktop) ──────── */}
      {!isMobile && (
        <motion.button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
          initial={false}
          animate={{ left: sidebarWidth }}
          transition={springSmooth}
          whileHover={{ scale: 1.12 }}
          whileTap={{ scale: 0.88 }}
          className="
            fixed top-[88px] z-[60] hidden md:flex
            h-8 w-8 -translate-x-1/2 items-center justify-center
            rounded-full border border-slate-200/80 bg-white
            text-slate-500 shadow-[0_2px_10px_rgba(15,23,42,0.1)]
            transition-colors duration-200
            hover:border-[#e85d3a]/50 hover:bg-[#fdf6f0] hover:text-[#e85d3a]
            hover:shadow-[0_4px_16px_rgba(232,93,58,0.28)]
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e85d3a]/40
          "
        >
          <motion.span
            animate={{ rotate: open ? 0 : 180 }}
            transition={springSnappy}
            className="flex items-center justify-center"
          >
            <ChevronLeft className="w-4 h-4" />
          </motion.span>
        </motion.button>
      )}
    </>
  );
}

/* =====================================================
   SIDEBAR GROUP
===================================================== */

function SidebarGroup({
  group,
  open,
  currentPath,
  closeSidebar,
  badges,
  index = 0,
}) {
  const [expanded, setExpanded] = useState(true);
  const toggleGroup = () => setExpanded((prev) => !prev);
  const hasItems = group.items && group.items.length > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springSoft, delay: Math.min(index * 0.025, 0.25) }}
      className="space-y-1"
    >
      {open ? (
        <motion.button
          type="button"
          onClick={toggleGroup}
          aria-expanded={expanded}
          whileHover={{ x: 1 }}
          whileTap={{ scale: 0.98 }}
          transition={springSnappy}
          className="group/label flex w-full items-center justify-between rounded-lg px-2.5 py-1 text-left transition-colors duration-150 hover:bg-slate-100/60"
        >
          <span className="text-[10px] font-bold tracking-[0.12em] text-slate-400 uppercase transition-colors group-hover/label:text-slate-600">
            {group.label}
          </span>
          {hasItems && (
            <motion.span
              animate={{ rotate: expanded ? 0 : -90 }}
              transition={springSnappy}
              className="transition-colors text-slate-400 group-hover/label:text-slate-600"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </motion.span>
          )}
        </motion.button>
      ) : (
        <div className="w-6 h-px mx-auto my-2 bg-slate-200/80" />
      )}

      <AnimatePresence initial={false}>
        {(expanded || !open) && (
          <motion.div
            key="group-items"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-0.5 overflow-hidden"
          >
            {group.items.map((item, i) =>
              item.items?.length ? (
                <SidebarGroup
                  key={`${group.label}-${item.label}`}
                  group={item}
                  open={open}
                  currentPath={currentPath}
                  closeSidebar={closeSidebar}
                  badges={badges}
                  index={i}
                />
              ) : (
                <SidebarItem
                  key={`${item.path}-${item.label}`}
                  item={item}
                  open={open}
                  currentPath={currentPath}
                  closeSidebar={closeSidebar}
                  badges={badges}
                />
              ),
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* =====================================================
   SIDEBAR ITEM
===================================================== */

function SidebarItem({ item, open, currentPath, closeSidebar, badges }) {
  const Icon = item.icon;
  const isActive = currentPath === item.path;
  const badge = item.badgeKey ? badges?.[item.badgeKey] : item.badge;
  const hasBadge = badge !== undefined && badge > 0;

  return (
    <motion.div
      whileHover={!isActive ? { x: open ? 2 : 0 } : {}}
      transition={springSnappy}
    >
      <NavLink
        to={item.path}
        onClick={closeSidebar}
        title={!open ? item.label : undefined}
        aria-current={isActive ? "page" : undefined}
        className={`
          group relative flex min-h-[42px] items-center rounded-xl
          transition-colors duration-200
          ${open ? "gap-2.5 px-2.5" : "justify-center px-2"}
          ${
            isActive
              ? "bg-gradient-to-r from-[#fdf6f0] via-[#fef3ec] to-[#fffaf6] font-semibold text-[#d44d2b] ring-1 ring-[#e85d3a]/25 shadow-[0_2px_10px_-4px_rgba(232,93,58,0.25)]"
              : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900"
          }
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e85d3a]/40 focus-visible:ring-offset-1
        `}
      >
        {/* Active glow backdrop */}
        {isActive && (
          <motion.span
            layoutId="active-bar"
            aria-hidden="true"
            transition={springSmooth}
            className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#e85d3a] shadow-[0_0_10px_rgba(232,93,58,0.65)]"
          />
        )}

        {/* Icon with magnetic micro-animation */}
        <motion.span
          whileHover={{ scale: 1.1, rotate: isActive ? 0 : -3 }}
          whileTap={{ scale: 0.9 }}
          transition={springSnappy}
          className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-200 ${
            isActive
              ? "text-[#e85d3a]"
              : "text-slate-400 group-hover:text-slate-700"
          }`}
        >
          <Icon
            className="h-[17px] w-[17px]"
            strokeWidth={isActive ? 2.2 : 1.9}
          />

          {!open && hasBadge && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={springSnappy}
              className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#e85d3a] px-1 text-[8px] font-bold text-white ring-2 ring-white"
            >
              {badge > 9 ? "9+" : badge}
            </motion.span>
          )}
        </motion.span>

        {/* Expanded content */}
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -6 }}
              transition={{ ...springSoft, duration: 0.2 }}
              className="flex items-center flex-1 min-w-0"
            >
              <span className="min-w-0 flex-1 truncate text-[13px]">
                {item.label}
              </span>

              {hasBadge && (
                <motion.span
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={springSnappy}
                  className={`relative ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    isActive
                      ? "bg-[#e85d3a] text-white shadow-[0_2px_8px_rgba(232,93,58,0.4)]"
                      : "bg-[#fdf6f0] text-[#d44d2b] ring-1 ring-[#e85d3a]/25"
                  }`}
                >
                  {!isActive && (
                    <span className="absolute inset-0 animate-ping rounded-full bg-[#e85d3a]/35" />
                  )}
                  <span className="relative">{badge}</span>
                </motion.span>
              )}

              {isActive && !hasBadge && (
                <motion.span
                  initial={{ x: -3, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={springSnappy}
                  className="shrink-0 text-[#e85d3a]/70"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </motion.span>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collapsed tooltip — smooth fade+slide */}
        {!open && (
          <div
            role="tooltip"
            className="pointer-events-none absolute left-[64px] top-1/2 z-[80] -translate-y-1/2 opacity-0 transition-all duration-200 ease-out group-hover:translate-x-0 group-hover:opacity-100"
          >
            <div className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-xl shadow-slate-900/20">
              {item.label}
              {hasBadge && (
                <span className="rounded-full bg-[#e85d3a] px-1.5 py-0.5 text-[9px] font-bold">
                  {badge}
                </span>
              )}
            </div>
            <span className="absolute left-[-4px] top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900" />
          </div>
        )}
      </NavLink>
    </motion.div>
  );
}

/* =====================================================
   HELPERS
===================================================== */

function formatRole(role) {
  if (!role) return "Administrator";
  return role
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function getInitials(name) {
  if (!name) return "A";
  const words = name.trim().split(" ").filter(Boolean);
  if (words.length === 1) return words[0].charAt(0).toUpperCase();
  return `${words[0].charAt(0)}${words[words.length - 1].charAt(0)}`.toUpperCase();
}
