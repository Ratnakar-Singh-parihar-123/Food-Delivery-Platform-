import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  Send,
  Users,
  Bike,
  Store,
  CheckCircle,
  AlertCircle,
  Clock,
  X,
  Plus,
  Eye,
  LoaderCircle,
  Megaphone,
  Search,
  Calendar,
  ChevronRight,
  Tag,
  ShieldCheck,
  User,
  Layers,
  RefreshCw,
  Copy,
  ExternalLink,
  Inbox,
} from "lucide-react";

import {
  createVendorNotification,
  getVendorNotificationHistory,
} from "../../src/api/vendorApi";

import { getApiError } from "../../src/api/getApiError";
import { useSocket } from "../context/SocketContext";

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

/* ─── Helpers (unchanged) ─────────────────────────────── */
const getNotificationId = (notification) =>
  notification?._id || notification?.id || notification?.notificationId || null;

const getNotificationDate = (notification) =>
  notification?.createdAt ||
  notification?.sentAt ||
  notification?.updatedAt ||
  null;

const getAudienceValue = (notification) => {
  const audience = notification?.audience;
  if (!audience) return "unknown";
  if (typeof audience === "string") return audience;
  const type = audience?.type;
  if (type === "all") return "all";
  if (type === "vendor_customers") return "vendor_customers";
  if (type === "users") return "specific";
  if (type === "role") {
    const roles = Array.isArray(audience?.roles) ? audience.roles : [];
    const hasCustomer = roles.includes("customer");
    const hasRider = roles.includes("rider");
    const hasVendor = roles.includes("vendor");
    if (hasCustomer && hasRider) return "customers_riders";
    if (hasCustomer) return "customers";
    if (hasRider) return "riders";
    if (hasVendor) return "vendors";
    return "role";
  }
  return "unknown";
};

const getAudienceLabel = (notification) => {
  const value = getAudienceValue(notification);
  const labels = {
    all: "Everyone",
    customers: "Customers",
    riders: "Riders",
    vendors: "Vendors",
    vendor_customers: "My Customers",
    customers_riders: "Customers & Riders",
    specific: "Specific Users",
    role: "Role Based",
    unknown: "Unknown",
  };
  return labels[value] || "Unknown";
};

const getSenderType = (notification) =>
  notification?.sender?.type ||
  notification?.senderType ||
  notification?.createdByType ||
  notification?.sourceType ||
  "unknown";

const getSenderName = (notification) =>
  notification?.sender?.name ||
  notification?.senderName ||
  notification?.createdByName ||
  notification?.vendorName ||
  notification?.vendor?.name ||
  (getSenderType(notification) === "admin" ? "FoodMitra Admin" : "Unknown");

const getStatus = (notification) =>
  notification?.status ||
  (notification?.isActive === false ? "inactive" : "sent");

const formatDate = (date) => {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (date) => {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const badgeBase =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap";

/* ─── Badges (unchanged) ──────────────────────────────── */
function StatusBadge({ status }) {
  const config = {
    sent: {
      label: "Sent",
      className: "bg-green-50 text-green-600 border-green-200",
      icon: CheckCircle,
    },
    pending: {
      label: "Pending",
      className: "bg-amber-50 text-amber-600 border-amber-200",
      icon: Clock,
    },
    failed: {
      label: "Failed",
      className: "bg-red-50 text-red-600 border-red-200",
      icon: AlertCircle,
    },
    inactive: {
      label: "Inactive",
      className: "bg-gray-50 text-gray-500 border-gray-200",
      icon: AlertCircle,
    },
  };
  const current = config[status] || config.sent;
  const Icon = current.icon;
  return (
    <span className={`${badgeBase} ${current.className}`}>
      <Icon className="w-3 h-3" />
      {current.label}
    </span>
  );
}

function AudienceBadge({ notification }) {
  const audience = getAudienceValue(notification);
  const config = {
    all: {
      label: "Everyone",
      className: "bg-orange-50 text-orange-600 border-orange-200",
      icon: Users,
    },
    customers: {
      label: "Customers",
      className: "bg-purple-50 text-purple-600 border-purple-200",
      icon: Users,
    },
    riders: {
      label: "Riders",
      className: "bg-blue-50 text-blue-600 border-blue-200",
      icon: Bike,
    },
    vendors: {
      label: "Vendors",
      className: "bg-indigo-50 text-indigo-600 border-indigo-200",
      icon: Store,
    },
    vendor_customers: {
      label: "My Customers",
      className: "bg-pink-50 text-pink-600 border-pink-200",
      icon: Store,
    },
    customers_riders: {
      label: "Customers & Riders",
      className: "bg-cyan-50 text-cyan-600 border-cyan-200",
      icon: Users,
    },
    specific: {
      label: "Specific Users",
      className: "bg-gray-50 text-gray-600 border-gray-200",
      icon: User,
    },
    role: {
      label: "Role Based",
      className: "bg-cyan-50 text-cyan-600 border-cyan-200",
      icon: Layers,
    },
  };
  const current = config[audience] || {
    label: getAudienceLabel(notification),
    className: "bg-gray-50 text-gray-500 border-gray-200",
    icon: Layers,
  };
  const Icon = current.icon;
  return (
    <span className={`${badgeBase} ${current.className}`}>
      <Icon className="w-3 h-3" />
      {current.label}
    </span>
  );
}

function SenderBadge({ notification }) {
  const senderType = getSenderType(notification);
  const config = {
    admin: {
      label: "Admin",
      className: "bg-orange-50 text-orange-600 border-orange-200",
      icon: ShieldCheck,
    },
    vendor: {
      label: "Vendor",
      className: "bg-purple-50 text-purple-600 border-purple-200",
      icon: Store,
    },
    rider: {
      label: "Rider",
      className: "bg-blue-50 text-blue-600 border-blue-200",
      icon: Bike,
    },
    customer: {
      label: "Customer",
      className: "bg-green-50 text-green-600 border-green-200",
      icon: User,
    },
  };
  const current = config[senderType] || {
    label: "Unknown",
    className: "bg-gray-50 text-gray-500 border-gray-200",
    icon: Bell,
  };
  const Icon = current.icon;
  return (
    <span className={`${badgeBase} ${current.className}`}>
      <Icon className="w-3 h-3" />
      {current.label}
    </span>
  );
}

function TypeBadge({ type }) {
  const config = {
    general: {
      label: "General",
      className: "bg-gray-50 text-gray-600 border-gray-200",
    },
    promotion: {
      label: "Promotion",
      className: "bg-orange-50 text-orange-600 border-orange-200",
    },
    offer: {
      label: "Offer",
      className: "bg-green-50 text-green-600 border-green-200",
    },
    system: {
      label: "System",
      className: "bg-blue-50 text-blue-600 border-blue-200",
    },
    warning: {
      label: "Warning",
      className: "bg-red-50 text-red-600 border-red-200",
    },
  };
  const current = config[type] || config.general;
  return (
    <span className={`${badgeBase} ${current.className}`}>{current.label}</span>
  );
}

/* ═══════════════════════════════════════════════════════
   SEND NOTIFICATION MODAL
   ═══════════════════════════════════════════════════════ */
function SendNotificationModal({ onClose, onSend }) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState("all_customers");
  const [discountType, setDiscountType] = useState("none");
  const [discountValue, setDiscountValue] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title.trim()) return setError("Please enter notification title.");
    if (!message.trim()) return setError("Please enter notification message.");
    if (
      discountType === "percentage" &&
      (!discountValue ||
        Number(discountValue) < 1 ||
        Number(discountValue) > 100)
    )
      return setError("Percentage discount must be between 1 and 100.");
    if (
      discountType === "flat" &&
      (!discountValue || Number(discountValue) < 0)
    )
      return setError("Flat discount cannot be negative.");

    setError("");
    setLoading(true);

    try {
      const payload = {
        title: title.trim(),
        message: message.trim(),
        audience,
        discountType,
        discountValue: discountType === "none" ? 0 : Number(discountValue || 0),
        couponCode:
          discountType === "none" ? "" : couponCode.trim().toUpperCase(),
        expiresAt: null,
      };
      await onSend(payload);
      onClose();
    } catch (err) {
      console.error(
        "Send vendor notification error:",
        err?.response?.data || err,
      );
      setError(
        getApiError?.(err) ||
          err?.response?.data?.message ||
          "Failed to send notification.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
      animate={{ opacity: 1, backdropFilter: "blur(6px)" }}
      exit={{ opacity: 0, backdropFilter: "blur(0px)" }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
    >
      <motion.div
        variants={modalContainer}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        {/* Close */}
        <motion.button
          variants={modalItem}
          type="button"
          onClick={onClose}
          disabled={loading}
          whileHover={{ scale: 1.1, rotate: 90 }}
          whileTap={{ scale: 0.9 }}
          transition={springSnappy}
          className="absolute p-2 text-gray-400 transition-colors bg-gray-100 rounded-full top-5 right-5 hover:bg-gray-200 hover:text-gray-700 disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </motion.button>

        {/* Header */}
        <motion.div
          variants={modalItem}
          className="flex items-center gap-3 mb-6"
        >
          <motion.div
            whileHover={{ scale: 1.06, rotate: -3 }}
            transition={springSnappy}
            className="p-3 text-orange-600 bg-orange-100 rounded-2xl"
          >
            <Megaphone className="w-6 h-6" />
          </motion.div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Send Notification
            </h2>
            <p className="text-sm text-gray-400">
              Send a notification to your customers or delivery riders.
            </p>
          </div>
        </motion.div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Title */}
          <motion.div variants={modalItem}>
            <label className="mb-1.5 block text-xs font-bold tracking-wider text-gray-400 uppercase">
              Notification Title *
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Weekend Special Offer"
              maxLength={100}
              disabled={loading}
              className="w-full px-4 py-3 text-sm transition-all duration-200 border border-gray-200 outline-none rounded-xl focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 disabled:bg-gray-50"
            />
            <p className="mt-1 text-right text-[10px] text-gray-400">
              {title.length}/100
            </p>
          </motion.div>

          {/* Message */}
          <motion.div variants={modalItem}>
            <label className="mb-1.5 block text-xs font-bold tracking-wider text-gray-400 uppercase">
              Message *
            </label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your notification message..."
              maxLength={500}
              disabled={loading}
              className="w-full px-4 py-3 text-sm transition-all duration-200 border border-gray-200 outline-none resize-none rounded-xl focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 disabled:bg-gray-50"
            />
            <p className="mt-1 text-right text-[10px] text-gray-400">
              {message.length}/500
            </p>
          </motion.div>

          {/* Audience */}
          <motion.div variants={modalItem}>
            <label className="mb-1.5 block text-xs font-bold tracking-wider text-gray-400 uppercase">
              Send To *
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              disabled={loading}
              className="w-full px-4 py-3 text-sm transition bg-white border border-gray-200 outline-none rounded-xl focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 disabled:bg-gray-50"
            >
              <option value="all_customers">All My Customers</option>
              <option value="riders">All Delivery Riders</option>
            </select>
            <div className="flex items-start gap-2 p-3 mt-2 border border-orange-100 rounded-xl bg-orange-50">
              {audience === "all_customers" ? (
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
              ) : (
                <Bike className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
              )}
              <p className="text-xs leading-5 text-orange-700">
                {audience === "all_customers"
                  ? "This notification will be sent to customers who have previously completed a delivered order from your business."
                  : "This notification will be sent to delivery riders through the rider notification channel."}
              </p>
            </div>
          </motion.div>

          {/* Offer */}
          <motion.div
            variants={modalItem}
            className="p-4 border border-orange-100 rounded-2xl bg-orange-50/50"
          >
            <div className="flex items-center gap-2 mb-3">
              <Tag className="w-4 h-4 text-orange-500" />
              <span className="text-sm font-bold text-gray-800">
                Offer Details
              </span>
              <span className="text-xs text-gray-400">Optional</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value)}
                disabled={loading}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-orange-400 disabled:bg-gray-100"
              >
                <option value="none">No Discount</option>
                <option value="percentage">Percentage</option>
                <option value="flat">Flat Amount</option>
              </select>
              <input
                type="number"
                min="0"
                max={discountType === "percentage" ? 100 : undefined}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={
                  discountType === "percentage" ? "e.g. 20" : "e.g. 100"
                }
                disabled={loading || discountType === "none"}
                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-orange-400 disabled:bg-gray-100"
              />
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                maxLength={30}
                disabled={loading}
                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm uppercase outline-none focus:border-orange-400 disabled:bg-gray-100 sm:col-span-2"
              />
            </div>
          </motion.div>

          {/* Security info */}
          <motion.div
            variants={modalItem}
            className="p-4 border border-gray-100 rounded-2xl bg-gray-50"
          >
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-gray-500" />
              <div>
                <p className="text-sm font-bold text-gray-800">
                  Vendor notification
                </p>
                <p className="mt-1 text-xs leading-5 text-gray-500">
                  Notifications are sent from your approved vendor account. They
                  are delivered through FoodMitra's notification system.
                </p>
              </div>
            </div>
          </motion.div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                transition={springSoft}
                className="flex items-start gap-2 p-3 overflow-hidden text-sm text-red-600 border border-red-100 rounded-xl bg-red-50"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Buttons */}
          <motion.div variants={modalItem} className="flex gap-3 pt-1">
            <motion.button
              type="button"
              onClick={onClose}
              disabled={loading}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={springSnappy}
              className="flex-1 py-3 text-sm font-bold text-gray-600 transition-colors border border-gray-200 rounded-xl hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </motion.button>
            <motion.button
              type="submit"
              disabled={loading}
              whileHover={loading ? {} : { y: -1, scale: 1.01 }}
              whileTap={loading ? {} : { scale: 0.97 }}
              transition={springSnappy}
              className="flex items-center justify-center flex-1 gap-2 py-3 text-sm font-bold text-white transition-shadow shadow-md rounded-xl bg-gradient-to-r from-orange-500 to-red-500 shadow-orange-500/25 hover:shadow-lg hover:shadow-orange-500/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <LoaderCircle className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {loading ? "Sending..." : "Send Notification"}
            </motion.button>
          </motion.div>
        </form>
      </motion.div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════
   NOTIFICATION DETAIL MODAL — cascade reveal
   ═══════════════════════════════════════════════════════ */
function NotificationDetailModal({ notification, onClose }) {
  if (!notification) return null;

  const discountType = notification?.offer?.discountType;
  const discountValue = notification?.offer?.discountValue;
  const hasOffer =
    discountType && discountType !== "none" && Number(discountValue) > 0;
  const senderType = getSenderType(notification);

  return (
    <motion.div
      initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
      animate={{ opacity: 1, backdropFilter: "blur(6px)" }}
      exit={{ opacity: 0, backdropFilter: "blur(0px)" }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <motion.div
        variants={modalContainer}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
      >
        {/* Header */}
        <motion.div
          variants={modalItem}
          className="sticky top-0 z-10 px-6 py-4 border-b border-gray-100 bg-white/95 backdrop-blur"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <motion.div
                whileHover={{ scale: 1.06, rotate: -3 }}
                transition={springSnappy}
                className="p-3 text-orange-600 bg-orange-100 rounded-2xl"
              >
                <Bell className="w-5 h-5" />
              </motion.div>
              <div>
                <h2 className="font-bold text-gray-900">
                  Notification Details
                </h2>
                <p className="text-xs text-gray-400">
                  {formatDateTime(getNotificationDate(notification))}
                </p>
              </div>
            </div>
            <motion.button
              type="button"
              onClick={onClose}
              whileHover={{ scale: 1.1, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="p-2 text-gray-500 transition-colors bg-gray-100 rounded-full hover:bg-gray-200"
            >
              <X className="w-4 h-4" />
            </motion.button>
          </div>
        </motion.div>

        <div className="p-6 space-y-5">
          {/* Title + badges */}
          <motion.div variants={modalItem}>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <TypeBadge type={notification.type} />
              <AudienceBadge notification={notification} />
              <SenderBadge notification={notification} />
              <StatusBadge status={getStatus(notification)} />
            </div>
            <h2 className="text-2xl font-bold leading-tight text-gray-900">
              {notification.title || "Notification"}
            </h2>
          </motion.div>

          {/* Message */}
          <motion.div
            variants={modalItem}
            className="p-5 rounded-2xl bg-gray-50"
          >
            <div className="flex items-center gap-2 mb-2">
              <div className="flex items-center justify-center w-6 h-6 bg-white rounded-lg">
                <Megaphone className="h-3.5 w-3.5 text-orange-500" />
              </div>
              <span className="text-xs font-bold tracking-wider text-gray-400 uppercase">
                Message
              </span>
            </div>
            <p className="text-sm leading-6 text-gray-700 whitespace-pre-wrap">
              {notification.message || "No message available."}
            </p>
          </motion.div>

          {/* Source */}
          <motion.div
            variants={modalItem}
            className="p-4 border border-gray-200 rounded-2xl"
          >
            <p className="mb-3 text-xs font-bold tracking-wider text-gray-400 uppercase">
              Notification Source
            </p>
            <div className="flex items-center gap-3">
              <div className="p-3 text-orange-500 rounded-xl bg-orange-50">
                {senderType === "vendor" ? (
                  <Store className="w-5 h-5" />
                ) : senderType === "rider" ? (
                  <Bike className="w-5 h-5" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
              </div>
              <div>
                <p className="font-bold text-gray-900">
                  {getSenderName(notification)}
                </p>
                <p className="text-xs text-gray-400 capitalize">
                  {senderType} notification
                </p>
              </div>
            </div>
          </motion.div>

          {/* Audience */}
          <motion.div
            variants={modalItem}
            className="p-4 border border-gray-200 rounded-2xl"
          >
            <p className="mb-3 text-xs font-bold tracking-wider text-gray-400 uppercase">
              Audience
            </p>
            <div className="flex items-center gap-3">
              <AudienceBadge notification={notification} />
              <p className="text-xs text-gray-500">
                Targeted to{" "}
                <span className="font-bold text-gray-800">
                  {getAudienceLabel(notification)}
                </span>
                .
              </p>
            </div>
          </motion.div>

          {/* Offer */}
          <AnimatePresence>
            {hasOffer && (
              <motion.div
                variants={modalItem}
                initial="hidden"
                animate="visible"
                className="p-5 border border-orange-200 rounded-2xl bg-orange-50"
              >
                <div className="flex items-center gap-2 mb-3">
                  <Tag className="w-5 h-5 text-orange-500" />
                  <span className="font-bold text-gray-900">Offer Details</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-3xl font-black text-orange-600">
                      {discountType === "percentage"
                        ? `${discountValue}% OFF`
                        : `₹${discountValue} OFF`}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Promotional discount
                    </p>
                  </div>
                  {notification?.offer?.couponCode && (
                    <motion.div
                      whileHover={{ scale: 1.03 }}
                      transition={springSnappy}
                      className="px-4 py-3 bg-white border border-orange-300 border-dashed rounded-xl"
                    >
                      <p className="text-[9px] font-bold tracking-widest text-gray-400 uppercase">
                        Coupon Code
                      </p>
                      <p className="mt-1 font-black tracking-wider text-gray-900">
                        {notification.offer.couponCode}
                      </p>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Action */}
          {notification?.action?.label && (
            <motion.div
              variants={modalItem}
              className="p-4 border border-gray-200 rounded-2xl"
            >
              <p className="mb-3 text-xs font-bold tracking-wider text-gray-400 uppercase">
                Action
              </p>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-gray-900">
                    {notification.action.label}
                  </p>
                  {notification.action.url && (
                    <p className="mt-1 text-xs text-gray-400 break-all">
                      {notification.action.url}
                    </p>
                  )}
                </div>
                <ExternalLink className="w-5 h-5 text-orange-500 shrink-0" />
              </div>
            </motion.div>
          )}

          {/* Info boxes */}
          <motion.div
            variants={modalItem}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <InfoBox
              label="Created"
              value={formatDateTime(notification.createdAt)}
            />
            <InfoBox
              label="Priority"
              value={notification.priority || "normal"}
            />
            <InfoBox label="Audience" value={getAudienceLabel(notification)} />
          </motion.div>

          {/* ID */}
          {getNotificationId(notification) && (
            <motion.div
              variants={modalItem}
              className="p-4 border border-gray-100 rounded-2xl bg-gray-50"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    Notification ID
                  </p>
                  <p className="mt-1 font-mono text-xs text-gray-600 break-all">
                    {String(getNotificationId(notification))}
                  </p>
                </div>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  transition={springSnappy}
                  onClick={() => {
                    const id = getNotificationId(notification);
                    if (id && navigator.clipboard) {
                      navigator.clipboard.writeText(String(id));
                    }
                  }}
                  className="p-2 text-gray-400 transition-colors bg-white border border-gray-200 rounded-lg shrink-0 hover:border-orange-200 hover:text-orange-500"
                  title="Copy notification ID"
                >
                  <Copy className="w-4 h-4" />
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* Close */}
          <motion.button
            variants={modalItem}
            type="button"
            onClick={onClose}
            whileHover={{ y: -1, scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            transition={springSnappy}
            className="w-full py-3 text-sm font-bold text-white transition-shadow shadow-md rounded-xl bg-gradient-to-r from-orange-500 to-red-500 shadow-orange-500/25 hover:shadow-lg hover:shadow-orange-500/30"
          >
            Close Details
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function InfoBox({ label, value }) {
  return (
    <motion.div
      whileHover={{ y: -2, scale: 1.02 }}
      transition={springSnappy}
      className="p-3 transition-shadow bg-white border border-gray-200 rounded-xl hover:shadow-sm"
    >
      <p className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
        {label}
      </p>
      <p className="mt-1 text-sm font-bold text-gray-800 capitalize truncate">
        {value}
      </p>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════ */
export default function VendorNotifications() {
  const { socket } = useSocket();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [audienceFilter, setAudienceFilter] = useState("");
  const [senderFilter, setSenderFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const loadNotifications = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      const response = await getVendorNotificationHistory();
      const data =
        response?.data?.notifications || response?.notifications || [];
      setNotifications(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(
        "Vendor notification history error:",
        error?.response?.data || error,
      );
      setNotifications([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadNotifications(true));
  }, [loadNotifications]);

  useEffect(() => {
    if (!socket) return undefined;
    const refreshOnNewNotification = () => loadNotifications(false);
    socket.on("notification:new", refreshOnNewNotification);
    socket.on("connect", refreshOnNewNotification);
    return () => {
      socket.off("notification:new", refreshOnNewNotification);
      socket.off("connect", refreshOnNewNotification);
    };
  }, [loadNotifications, socket]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadNotifications(false);
  };

  const filteredNotifications = useMemo(() => {
    let result = [...notifications];

    if (audienceFilter) {
      result = result.filter(
        (notification) => getAudienceValue(notification) === audienceFilter,
      );
    }
    if (senderFilter) {
      result = result.filter(
        (notification) => getSenderType(notification) === senderFilter,
      );
    }
    if (typeFilter) {
      result = result.filter(
        (notification) => notification?.type === typeFilter,
      );
    }
    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      result = result.filter((notification) => {
        const title = notification?.title || "";
        const message = notification?.message || "";
        const sender = getSenderName(notification);
        return (
          title.toLowerCase().includes(query) ||
          message.toLowerCase().includes(query) ||
          sender.toLowerCase().includes(query)
        );
      });
    }
    return result;
  }, [notifications, audienceFilter, senderFilter, typeFilter, searchQuery]);

  const handleSend = async (payload) => {
    try {
      await createVendorNotification(payload);
      await loadNotifications(false);
    } catch (error) {
      console.error(
        "Create vendor notification error:",
        error?.response?.data || error,
      );
      throw error;
    }
  };

  const total = notifications.length;
  const adminReceived = notifications.filter(
    (n) => getSenderType(n) === "admin",
  ).length;
  const vendorSent = notifications.filter(
    (n) => getSenderType(n) === "vendor",
  ).length;
  const customerNotifications = notifications.filter((n) => {
    const audience = getAudienceValue(n);
    return (
      audience === "customers" ||
      audience === "vendor_customers" ||
      audience === "specific" ||
      audience === "all" ||
      audience === "customers_riders"
    );
  }).length;
  const riderNotifications = notifications.filter((n) => {
    const audience = getAudienceValue(n);
    return (
      audience === "riders" ||
      audience === "all" ||
      audience === "customers_riders"
    );
  }).length;
  const activeNotifications = notifications.filter(
    (n) => getStatus(n) === "sent",
  ).length;

  if (loading) {
    return (
      <div className="flex min-h-[500px] items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={springSmooth}
          className="flex flex-col items-center gap-3"
        >
          <div className="p-4 rounded-2xl bg-orange-50">
            <LoaderCircle className="text-orange-500 h-7 w-7 animate-spin" />
          </div>
          <p className="text-sm font-medium text-gray-400">
            Loading notifications...
          </p>
        </motion.div>
      </div>
    );
  }

  const hasActiveFilters = Boolean(
    audienceFilter || senderFilter || typeFilter || searchQuery.trim(),
  );

  return (
    <div className="px-4 pb-10 mx-auto space-y-6 max-w-7xl">
      {/* ═══════════════════════════════════════════════
          HEADER
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-3">
          <motion.div
            whileHover={{ scale: 1.06, rotate: -3 }}
            whileTap={{ scale: 0.94 }}
            transition={springSnappy}
            className="p-3 text-orange-600 bg-orange-100 rounded-2xl"
          >
            <Bell className="w-6 h-6" />
          </motion.div>
          <div>
            <h1 className="text-2xl font-black text-gray-900">Notifications</h1>
            <p className="mt-1 text-sm text-gray-400">
              View FoodMitra updates and send notifications to your customers or
              delivery riders.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <motion.button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            whileHover={refreshing ? {} : { y: -1, scale: 1.02 }}
            whileTap={refreshing ? {} : { scale: 0.97 }}
            transition={springSnappy}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-bold text-gray-600 shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </motion.button>
          <motion.button
            type="button"
            onClick={() => setIsSendModalOpen(true)}
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={springSnappy}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition-shadow hover:shadow-lg hover:shadow-orange-500/30"
          >
            <Plus className="w-4 h-4" />
            Send Notification
          </motion.button>
        </div>
      </motion.div>

      {/* Info banner */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.05 }}
        className="p-4 border border-orange-100 rounded-2xl bg-orange-50"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-orange-500" />
          <div>
            <p className="text-sm font-bold text-orange-800">
              Vendor Notification Center
            </p>
            <p className="mt-1 text-xs leading-5 text-orange-700">
              You can receive notifications from FoodMitra Admin and view
              notifications sent from your vendor account. You can also send
              notifications to your customers and delivery riders.
            </p>
          </div>
        </div>
      </motion.div>

      {/* ═══════════════════════════════════════════════
          STATS — staggered pop
      ═══════════════════════════════════════════════ */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total", value: total, icon: Bell, color: "gray" },
          {
            label: "Admin Received",
            value: adminReceived,
            icon: ShieldCheck,
            color: "orange",
          },
          {
            label: "Vendor Sent",
            value: vendorSent,
            icon: Store,
            color: "purple",
          },
          {
            label: "Customers",
            value: customerNotifications,
            icon: Users,
            color: "pink",
          },
          {
            label: "Riders",
            value: riderNotifications,
            icon: Bike,
            color: "blue",
          },
          {
            label: "Active",
            value: activeNotifications,
            icon: CheckCircle,
            color: "green",
          },
        ].map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: 0.1 + idx * 0.045,
                type: "spring",
                stiffness: 300,
                damping: 24,
              }}
            >
              <StatCard {...stat} icon={Icon} />
            </motion.div>
          );
        })}
      </div>

      {/* ═══════════════════════════════════════════════
          SOURCE CARDS — staggered
      ═══════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          {
            icon: ShieldCheck,
            title: "Admin Notifications",
            description: "Updates and announcements sent by FoodMitra Admin",
            count: adminReceived,
            color: "orange",
          },
          {
            icon: Store,
            title: "Your Notifications",
            description: "Notifications created from your vendor account",
            count: vendorSent,
            color: "purple",
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springSoft, delay: 0.35 + idx * 0.05 }}
            >
              <SourceCard {...card} icon={Icon} />
            </motion.div>
          );
        })}
      </div>

      {/* ═══════════════════════════════════════════════
          SEARCH / FILTERS
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.45 }}
        className="p-4 bg-white border border-gray-200 shadow-sm rounded-2xl"
      >
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title, message or sender..."
            className="w-full rounded-xl border border-gray-200 py-2.5 pr-10 pl-10 text-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10"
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
                className="absolute top-1/2 right-3.5 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <FilterGroup
          label="Audience"
          icon={Users}
          options={[
            { value: "", label: "All", color: "gray" },
            { value: "vendor_customers", label: "My Customers", color: "pink" },
            { value: "customers", label: "Customers", color: "purple" },
            { value: "riders", label: "Riders", color: "blue" },
            { value: "all", label: "Everyone", color: "orange" },
          ]}
          value={audienceFilter}
          onChange={setAudienceFilter}
        />
        <FilterGroup
          label="Source"
          icon={ShieldCheck}
          options={[
            { value: "", label: "All Sources", color: "gray" },
            { value: "admin", label: "Admin", color: "orange" },
            { value: "vendor", label: "Vendor", color: "purple" },
          ]}
          value={senderFilter}
          onChange={setSenderFilter}
        />
        <FilterGroup
          label="Type"
          icon={Layers}
          options={[
            { value: "", label: "All Types", color: "gray" },
            { value: "promotion", label: "Promotion", color: "orange" },
            { value: "general", label: "General", color: "gray" },
            { value: "system", label: "System", color: "blue" },
            { value: "warning", label: "Warning", color: "red" },
          ]}
          value={typeFilter}
          onChange={setTypeFilter}
        />

        {hasActiveFilters && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={springSoft}
            className="flex items-center justify-between pt-4 mt-4 border-t border-gray-100"
          >
            <p className="text-xs text-gray-400">
              <span className="font-bold text-gray-700">
                {filteredNotifications.length}
              </span>{" "}
              result{filteredNotifications.length !== 1 ? "s" : ""} matching
              your filters
            </p>
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={springSnappy}
              onClick={() => {
                setSearchQuery("");
                setAudienceFilter("");
                setSenderFilter("");
                setTypeFilter("");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 hover:text-orange-700"
            >
              <X className="h-3.5 w-3.5" />
              Clear all
            </motion.button>
          </motion.div>
        )}
      </motion.div>

      {/* ═══════════════════════════════════════════════
          TABLE — clickable rows
      ═══════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.5 }}
        className="overflow-hidden bg-white border border-gray-200 shadow-sm rounded-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="font-bold text-gray-900">Notification History</h2>
            <p className="mt-0.5 text-xs text-gray-400">
              {filteredNotifications.length} notification
              {filteredNotifications.length !== 1 ? "s" : ""} found
            </p>
          </div>
          <div className="items-center hidden gap-2 text-xs text-gray-400 sm:flex">
            <motion.span
              animate={{ scale: [1, 1.2, 1] }}
              transition={{
                repeat: Infinity,
                duration: 2.2,
                ease: "easeInOut",
              }}
              className="w-2 h-2 bg-green-500 rounded-full"
            />
            Live data
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 bg-gray-50/80">
              <tr>
                {[
                  "Notification",
                  "Source",
                  "Audience",
                  "Type",
                  "Status",
                  "Date",
                  "Actions",
                ].map((heading, index) => (
                  <th
                    key={`${heading}-${index}`}
                    className={`px-4 py-3 text-[10px] font-bold tracking-wider text-gray-400 uppercase ${
                      index === 0
                        ? "px-5 text-left"
                        : index === 6
                          ? "text-right"
                          : "text-left"
                    }`}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              <AnimatePresence mode="popLayout">
                {filteredNotifications.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-5 py-16">
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={springSoft}
                        className="flex flex-col items-center justify-center"
                      >
                        <div className="p-4 rounded-2xl bg-gray-50">
                          <Inbox className="w-8 h-8 text-gray-300" />
                        </div>
                        <p className="mt-3 font-bold text-gray-700">
                          No notifications found
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {hasActiveFilters
                            ? "Try adjusting your search or filters."
                            : "Send your first notification to get started."}
                        </p>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              setAudienceFilter("");
                              setSenderFilter("");
                              setTypeFilter("");
                            }}
                            className="mt-3 text-xs font-bold text-orange-600 hover:text-orange-700"
                          >
                            Clear filters
                          </button>
                        )}
                      </motion.div>
                    </td>
                  </tr>
                ) : (
                  filteredNotifications.map((notification, index) => {
                    const id = getNotificationId(notification);
                    const rowKey =
                      id ||
                      `${notification?.createdAt || "notification"}-${notification?.title || "item"}-${index}`;

                    return (
                      <motion.tr
                        key={rowKey}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{
                          delay: Math.min(index * 0.02, 0.3),
                          duration: 0.32,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        onClick={() => setSelectedNotification(notification)}
                        className="group cursor-pointer transition-colors duration-150 hover:bg-[#fff8f3] active:bg-[#fdf6f0]"
                      >
                        {/* Notification */}
                        <td className="px-5 py-4">
                          <div className="flex min-w-[260px] items-start gap-3">
                            <motion.div
                              whileHover={{ scale: 1.08, rotate: -4 }}
                              transition={springSnappy}
                              className="mt-0.5 rounded-xl bg-orange-50 p-2.5 text-orange-500"
                            >
                              <Bell className="w-4 h-4" />
                            </motion.div>
                            <div className="min-w-0">
                              <p className="truncate font-bold text-gray-900 transition-colors group-hover:text-[#d44d2b]">
                                {notification.title || "Notification"}
                              </p>
                              <p className="mt-1 max-w-[280px] truncate text-xs text-gray-400">
                                {notification.message || "No message"}
                              </p>
                              {notification?.offer?.couponCode && (
                                <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-orange-50 px-2 py-1 text-[9px] font-bold text-orange-600">
                                  <Tag className="w-3 h-3" />
                                  {notification.offer.couponCode}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Source */}
                        <td className="px-4 py-4">
                          <div className="flex flex-col items-start gap-1.5">
                            <SenderBadge notification={notification} />
                            <span className="max-w-[140px] truncate text-[10px] text-gray-400">
                              {getSenderName(notification)}
                            </span>
                          </div>
                        </td>

                        {/* Audience */}
                        <td className="px-4 py-4">
                          <AudienceBadge notification={notification} />
                        </td>

                        {/* Type */}
                        <td className="px-4 py-4">
                          <TypeBadge type={notification.type} />
                        </td>

                        {/* Status */}
                        <td className="px-4 py-4">
                          <StatusBadge status={getStatus(notification)} />
                        </td>

                        {/* Date */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-1.5 whitespace-nowrap text-xs text-gray-500">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {formatDate(getNotificationDate(notification))}
                          </div>
                        </td>

                        {/* Actions — stopPropagation */}
                        <td className="px-4 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <motion.button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedNotification(notification);
                              }}
                              whileHover={{ y: -1, scale: 1.12 }}
                              whileTap={{ scale: 0.9 }}
                              transition={springSnappy}
                              title="View details"
                              className="p-2 text-gray-400 transition-colors rounded-lg hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Eye className="w-4 h-4" />
                            </motion.button>

                            <motion.button
                              type="button"
                              title="Copy notification ID"
                              disabled={!id}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (id && navigator.clipboard) {
                                  navigator.clipboard.writeText(String(id));
                                }
                              }}
                              whileHover={!id ? {} : { y: -1, scale: 1.12 }}
                              whileTap={!id ? {} : { scale: 0.9 }}
                              transition={springSnappy}
                              className="p-2 text-gray-400 transition-colors rounded-lg hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Copy className="w-4 h-4" />
                            </motion.button>

                            <motion.button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedNotification(notification);
                              }}
                              whileHover={{ x: 2 }}
                              transition={springSnappy}
                              title="Open details"
                              className="p-2 text-gray-300 transition-colors rounded-lg group-hover:text-orange-500"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </motion.button>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })
                )}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Send modal */}
      <AnimatePresence>
        {isSendModalOpen && (
          <SendNotificationModal
            onClose={() => setIsSendModalOpen(false)}
            onSend={handleSend}
          />
        )}
      </AnimatePresence>

      {/* Detail modal */}
      <AnimatePresence>
        {selectedNotification && (
          <NotificationDetailModal
            notification={selectedNotification}
            onClose={() => setSelectedNotification(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Sub-components ──────────────────────────────────── */
function StatCard({ label, value, icon: Icon, color = "gray" }) {
  const colors = {
    gray: "bg-gray-50 text-gray-500",
    green: "bg-green-50 text-green-500",
    amber: "bg-amber-50 text-amber-500",
    red: "bg-red-50 text-red-500",
    purple: "bg-purple-50 text-purple-500",
    orange: "bg-orange-50 text-orange-500",
    blue: "bg-blue-50 text-blue-500",
    indigo: "bg-indigo-50 text-indigo-500",
    pink: "bg-pink-50 text-pink-500",
  };

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={springSnappy}
      className="p-4 transition-shadow bg-white border border-gray-200 shadow-sm rounded-2xl hover:border-orange-100 hover:shadow-md"
    >
      <div className="flex items-center gap-3">
        <div className={`rounded-xl p-2.5 ${colors[color] || colors.gray}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xl font-black text-gray-900">{value}</p>
          <p className="truncate text-[11px] font-medium text-gray-400">
            {label}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

function SourceCard({ icon: Icon, title, description, count, color }) {
  const colors = {
    orange: "bg-orange-50 text-orange-500",
    purple: "bg-purple-50 text-purple-500",
    blue: "bg-blue-50 text-blue-500",
  };

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={springSnappy}
      className="flex items-center justify-between p-4 transition-shadow bg-white border border-gray-200 shadow-sm rounded-2xl hover:shadow-md"
    >
      <div className="flex items-center min-w-0 gap-3">
        <div className={`rounded-xl p-3 ${colors[color] || colors.orange}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-gray-900 truncate">{title}</p>
          <p className="mt-1 text-xs text-gray-400 truncate">{description}</p>
        </div>
      </div>
      <span className="ml-3 text-xl font-black text-gray-900">{count}</span>
    </motion.div>
  );
}

function FilterGroup({ label, icon: Icon, options, value, onChange }) {
  return (
    <div className="pt-4 mt-4 border-t border-gray-100">
      <div className="mb-2.5 flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 text-gray-400" />
        <span className="text-xs font-bold tracking-wider text-gray-400 uppercase">
          {label}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <FilterChip
            key={`${label}-${option.value || "default"}`}
            label={option.label}
            active={value === option.value}
            onClick={() => onChange(option.value)}
            color={option.color}
          />
        ))}
      </div>
    </div>
  );
}

function FilterChip({ label, active, onClick, color = "gray" }) {
  const colors = {
    gray: {
      normal: "border-gray-200 bg-white text-gray-500 hover:border-gray-300",
      active: "border-gray-300 bg-gray-100 text-gray-700 ring-2 ring-gray-100",
    },
    orange: {
      normal:
        "border-orange-200 bg-white text-orange-500 hover:border-orange-300",
      active:
        "border-orange-300 bg-orange-50 text-orange-600 ring-2 ring-orange-100",
    },
    purple: {
      normal:
        "border-purple-200 bg-white text-purple-500 hover:border-purple-300",
      active:
        "border-purple-300 bg-purple-50 text-purple-600 ring-2 ring-purple-100",
    },
    blue: {
      normal: "border-blue-200 bg-white text-blue-500 hover:border-blue-300",
      active: "border-blue-300 bg-blue-50 text-blue-600 ring-2 ring-blue-100",
    },
    pink: {
      normal: "border-pink-200 bg-white text-pink-500 hover:border-pink-300",
      active: "border-pink-300 bg-pink-50 text-pink-600 ring-2 ring-pink-100",
    },
    red: {
      normal: "border-red-200 bg-white text-red-500 hover:border-red-300",
      active: "border-red-300 bg-red-50 text-red-600 ring-2 ring-red-100",
    },
  };

  const current = colors[color] || colors.gray;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.96 }}
      transition={springSnappy}
      className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
        active ? current.active : current.normal
      }`}
    >
      {label}
    </motion.button>
  );
}
