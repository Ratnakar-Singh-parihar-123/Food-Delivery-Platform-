import {
  Bell,
  LoaderCircle,
  User,
  Settings,
  LogOut,
  ChevronDown,
  ShieldCheck,
  LifeBuoy,
  CreditCard,
  Sparkles,
  Menu,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

import { useVendor } from "../../src/context/VendorContext";
import { updateVendorOnlineStatusApi } from "../../src/api/vendorApi";

/* ─── Springs (shared with rest of app) ───────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

const buildImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const baseUrl = import.meta.env.VITE_STATIC_BASE || "http://localhost:9000";
  const path = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

/* ─── Dropdown stagger ────────────────────────────────── */
const dropdownContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.03, delayChildren: 0.03 },
  },
};

const dropdownItem = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 400, damping: 28 },
  },
};

export default function VendorTopbar({ onMenuClick }) {
  const { vendor, setVendor, loading, logout } = useVendor();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const toggleStore = async () => {
    if (!vendor) return;
    try {
      setToggleLoading(true);
      const nextStatus = !vendor.isOnline;
      const response = await updateVendorOnlineStatusApi(nextStatus);
      const isOnlineVal = response?.data?.isOnline ?? nextStatus;
      const acceptingVal = response?.data?.acceptingOrders ?? nextStatus;

      setVendor((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          isOnline: isOnlineVal,
          acceptingOrders: acceptingVal,
        };
        localStorage.setItem("vendor", JSON.stringify(updated));
        return updated;
      });

      if (isOnlineVal) {
        toast.success("Store is now ONLINE & accepting customer orders!");
      } else {
        toast("Store is now OFFLINE. New orders are paused.", { icon: "⏸️" });
      }
    } catch (error) {
      console.error(
        "VENDOR ONLINE STATUS ERROR:",
        error?.response?.data || error,
      );
      toast.error(
        error?.response?.data?.message || "Failed to change restaurant status.",
      );
    } finally {
      setToggleLoading(false);
    }
  };

  const getProfileImage = () => {
    if (vendor?.profileImage && !imageError) {
      const url = buildImageUrl(vendor.profileImage);
      if (url) return url;
    }
    const name = encodeURIComponent(vendor?.businessName || "Vendor");
    return `https://ui-avatars.com/api/?name=${name}&background=f97316&color=fff&size=80&bold=true`;
  };

  const profileImage = getProfileImage();

  const handleLogout = async () => {
    try {
      setDropdownOpen(false);
      toast.loading("Signing out...", { id: "vendor-logout" });
      await logout();
      toast.success("Logged out successfully", { id: "vendor-logout" });
      navigate("/vendor/login", { replace: true });
    } catch (err) {
      console.error("Logout error:", err);
      navigate("/vendor/login", { replace: true });
    }
  };

  /* ─── Loading state ───────────────────────── */
  if (loading) {
    return (
      <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 border-b border-slate-200/80 bg-white/95 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
            className="w-8 h-8 rounded-lg bg-slate-100"
          />
          <motion.div
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{
              repeat: Infinity,
              duration: 1.4,
              ease: "easeInOut",
              delay: 0.15,
            }}
            className="w-32 h-4 rounded bg-slate-100"
          />
        </div>
        <LoaderCircle className="w-5 h-5 text-orange-500 animate-spin" />
      </header>
    );
  }

  if (!vendor) {
    return (
      <header className="sticky top-0 z-30 flex items-center h-16 px-4 border-b border-slate-200/80 bg-white/95 backdrop-blur-md sm:px-6">
        <p className="text-sm font-semibold text-slate-500">
          Vendor account not loaded
        </p>
      </header>
    );
  }

  return (
    <motion.header
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springSoft}
      className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-slate-200/70 bg-[rgba(255,255,255,0.9)] px-4 shadow-[0_1px_0_rgba(15,23,42,0.02)] backdrop-blur-2xl supports-[backdrop-filter]:bg-white/80 sm:px-6"
    >
      {/* Bottom gradient line */}
      <div className="absolute inset-x-0 bottom-0 h-px pointer-events-none bg-gradient-to-r from-transparent via-orange-400/25 to-transparent" />

      {/* ═══════════════════════════════════════════
          LEFT: MOBILE MENU + BUSINESS INFO
      ═══════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ ...springSoft, delay: 0.05 }}
        className="flex items-center min-w-0 gap-2.5"
      >
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open partner navigation"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <motion.div
          whileHover={{ scale: 1.06, rotate: -2 }}
          whileTap={{ scale: 0.94 }}
          transition={springSnappy}
          className="relative items-center justify-center hidden w-10 h-10 text-white shadow-md shrink-0 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-orange-500/25 sm:flex"
        >
          <Sparkles className="w-5 h-5" />
        </motion.div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <motion.h1
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springSoft, delay: 0.1 }}
              className="text-sm font-black truncate text-slate-900 sm:text-base"
            >
              {vendor.businessName || "Vendor Kitchen"}
            </motion.h1>
            <motion.span
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ ...springSnappy, delay: 0.15 }}
              className="hidden items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700 sm:inline-flex"
            >
              <Sparkles className="h-2.5 w-2.5 text-orange-500" />
              Partner
            </motion.span>
          </div>
          <p className="hidden truncate text-[11px] text-slate-400 sm:block">
            {vendor.email || "FoodMitra Merchant Platform"}
          </p>
        </div>
      </motion.div>

      {/* ═══════════════════════════════════════════
          RIGHT: STATUS · NOTIFICATIONS · PROFILE
      ═══════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, x: 8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ ...springSoft, delay: 0.1 }}
        className="flex items-center gap-2 sm:gap-3"
      >
        {/* ─── ONLINE / OFFLINE TOGGLE ──────────── */}
        <motion.button
          type="button"
          onClick={toggleStore}
          disabled={toggleLoading || vendor.approvalStatus !== "approved"}
          whileHover={
            toggleLoading || vendor.approvalStatus !== "approved"
              ? {}
              : { y: -1, scale: 1.02 }
          }
          whileTap={
            toggleLoading || vendor.approvalStatus !== "approved"
              ? {}
              : { scale: 0.96 }
          }
          transition={springSnappy}
          className={`relative flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold shadow-sm transition-colors sm:px-4 ${
            vendor.isOnline
              ? "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-emerald-500/25 hover:shadow-md hover:shadow-emerald-500/30"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          } disabled:cursor-not-allowed disabled:opacity-50`}
          title={
            vendor.isOnline
              ? "Click to set store Offline"
              : "Click to set store Online"
          }
        >
          {toggleLoading ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <span className="relative flex w-2 h-2">
              {vendor.isOnline && (
                <span className="absolute inline-flex w-full h-full bg-white rounded-full opacity-75 animate-ping" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  vendor.isOnline ? "bg-white" : "bg-slate-400"
                }`}
              />
            </span>
          )}
          <span className="hidden sm:inline">
            {vendor.isOnline ? "Store Open" : "Store Closed"}
          </span>
          <span className="sm:hidden">
            {vendor.isOnline ? "Open" : "Closed"}
          </span>
        </motion.button>

        {/* ─── NOTIFICATIONS ────────────────────── */}
        <motion.div
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.94 }}
          transition={springSnappy}
        >
          <Link
            to="/vendor/notifications"
            className="relative flex items-center justify-center w-10 h-10 transition-colors rounded-xl text-slate-500 hover:bg-orange-50 hover:text-orange-600"
            title="Notifications"
          >
            <motion.span
              animate={{ rotate: [0, -12, 12, -6, 0] }}
              transition={{
                duration: 0.9,
                repeat: Infinity,
                repeatDelay: 5,
                ease: "easeInOut",
              }}
              className="flex items-center"
            >
              <Bell className="w-5 h-5" />
            </motion.span>
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={springSnappy}
              className="absolute right-1.5 top-1.5 flex h-2.5 w-2.5"
            >
              <span className="absolute inline-flex w-full h-full bg-orange-400 rounded-full opacity-75 animate-ping" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-orange-500 ring-2 ring-white" />
            </motion.span>
          </Link>
        </motion.div>

        {/* ─── PROFILE DROPDOWN ─────────────────── */}
        <div className="relative" ref={dropdownRef}>
          <motion.button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={springSnappy}
            aria-expanded={dropdownOpen}
            className="flex items-center gap-2 p-1 pr-2 text-left transition-colors rounded-xl hover:bg-orange-50/60"
          >
            <motion.img
              whileHover={{ scale: 1.06 }}
              transition={springSnappy}
              src={profileImage}
              alt={vendor.businessName || "Vendor"}
              className="object-cover border shadow-xs h-9 w-9 rounded-xl border-slate-200 ring-2 ring-white"
              onError={() => setImageError(true)}
            />
            <div className="hidden md:block">
              <p className="max-w-[120px] truncate text-xs font-bold leading-tight text-slate-800">
                {vendor.businessName}
              </p>
              <p className="text-[10px] font-semibold capitalize text-emerald-600">
                {vendor.approvalStatus || "Approved"}
              </p>
            </div>
            <motion.span
              animate={{ rotate: dropdownOpen ? 180 : 0 }}
              transition={springSnappy}
              className="flex items-center"
            >
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </motion.span>
          </motion.button>

          <AnimatePresence>
            {dropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={springSnappy}
                className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_12px_40px_-8px_rgba(15,23,42,0.18)] backdrop-blur-md"
              >
                <motion.div
                  variants={dropdownContainer}
                  initial="hidden"
                  animate="visible"
                >
                  {/* Header */}
                  <motion.div
                    variants={dropdownItem}
                    className="p-4 border-b border-slate-100 bg-gradient-to-b from-slate-50/70 to-white"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={profileImage}
                        alt={vendor.businessName}
                        className="object-cover border border-orange-200 shadow-xs h-11 w-11 rounded-xl"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-black truncate text-slate-900">
                          {vendor.businessName}
                        </p>
                        <p className="text-xs truncate text-slate-500">
                          {vendor.email}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        <motion.span
                          animate={{ scale: [1, 1.25, 1] }}
                          transition={{
                            repeat: Infinity,
                            duration: 2,
                            ease: "easeInOut",
                          }}
                          className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                        />
                        KYC Approved
                      </span>
                      <span className="text-[11px] font-bold text-slate-600">
                        ★{" "}
                        {vendor.rating
                          ? Number(vendor.rating).toFixed(1)
                          : ""}
                      </span>
                    </div>
                  </motion.div>

                  {/* Nav links */}
                  <div className="space-y-0.5 p-2 text-xs font-semibold text-slate-700">
                    {[
                      {
                        to: "/vendor/profile",
                        icon: User,
                        label: "Restaurant Profile",
                      },
                      {
                        to: "/vendor/bank/details",
                        icon: CreditCard,
                        label: "Bank Account & Payouts",
                      },
                      {
                        to: "/vendor/settings",
                        icon: Settings,
                        label: "Store Settings",
                      },
                      {
                        to: "/vendor/support",
                        icon: LifeBuoy,
                        label: "Help & Support Center",
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <motion.div
                          key={item.to}
                          variants={dropdownItem}
                          whileHover={{ x: 2 }}
                          transition={springSnappy}
                        >
                          <Link
                            to={item.to}
                            onClick={() => setDropdownOpen(false)}
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-orange-50 hover:text-orange-600"
                          >
                            <Icon className="w-4 h-4 text-slate-400" />
                            {item.label}
                          </Link>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Logout */}
                  <motion.div
                    variants={dropdownItem}
                    className="p-2 border-t border-slate-100"
                  >
                    <motion.button
                      type="button"
                      onClick={handleLogout}
                      whileHover={{ x: 2 }}
                      whileTap={{ scale: 0.98 }}
                      transition={springSnappy}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-red-600 transition-colors hover:bg-red-50"
                    >
                      <LogOut className="w-4 h-4" />
                      Log Out of Vendor Panel
                    </motion.button>
                  </motion.div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* ═══════════════════════════════════════════
          MOBILE-ONLY MENU TRIGGER (opt-in)
          Uncomment if you need mobile sidebar access
      ═══════════════════════════════════════════ */}
      {/*
      <motion.button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("open-vendor-sidebar"))}
        whileTap={{ scale: 0.9 }}
        transition={springSnappy}
        aria-label="Open menu"
        className="fixed z-40 flex items-center justify-center w-12 h-12 text-white shadow-lg bottom-6 left-6 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-orange-500/40 lg:hidden"
      >
        <Menu className="w-5 h-5" />
      </motion.button>
      */}
    </motion.header>
  );
}
