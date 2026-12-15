import React, { useEffect, useId, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

const TONE_STYLES = {
  orange: {
    iconBg: "bg-[#e85d3a]/10 text-[#e85d3a] ring-1 ring-[#e85d3a]/15",
    accent: "from-[#e85d3a] to-[#f4a261]",
    value: "text-slate-900",
  },
  emerald: {
    iconBg: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70",
    accent: "from-emerald-500 to-teal-500",
    value: "text-slate-900",
  },
  blue: {
    iconBg: "bg-sky-50 text-sky-600 ring-1 ring-sky-200/70",
    accent: "from-sky-500 to-indigo-500",
    value: "text-slate-900",
  },
  amber: {
    iconBg: "bg-amber-50 text-amber-600 ring-1 ring-amber-200/70",
    accent: "from-amber-500 to-orange-500",
    value: "text-slate-900",
  },
  rose: {
    iconBg: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/70",
    accent: "from-rose-500 to-red-500",
    value: "text-slate-900",
  },
  purple: {
    iconBg: "bg-violet-50 text-violet-600 ring-1 ring-violet-200/70",
    accent: "from-violet-500 to-purple-500",
    value: "text-slate-900",
  },
  slate: {
    iconBg: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
    accent: "from-slate-600 to-slate-800",
    value: "text-slate-900",
  },
};

export const fmBtnPrimary =
  "inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[12px] bg-[#e85d3a] px-4 py-2 text-sm font-semibold text-white shadow-[0_7px_18px_rgba(232,93,58,0.16)] transition duration-180 hover:-translate-y-px hover:bg-[#d44d2b] hover:shadow-[0_10px_24px_rgba(232,93,58,0.22)] active:translate-y-0 active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none";

export const fmBtnSecondary =
  "inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[12px] border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.025)] transition duration-180 hover:-translate-y-px hover:border-slate-300 hover:bg-slate-50 hover:shadow-[0_8px_18px_rgba(15,23,42,0.06)] active:translate-y-0 active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none";

export const fmBtnDanger =
  "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-rose-600/15 transition hover:bg-rose-700 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none";

export const fmInputClass =
  "w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#e85d3a] focus:outline-none focus:ring-3 focus:ring-[#e85d3a]/15 disabled:bg-slate-50 disabled:text-slate-500";

/**
 * Consistent FoodMitra SaaS Page Header
 */
export function AdminPageHeader({
  badge,
  icon: Icon,
  title,
  subtitle,
  actions,
  className = "",
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white px-5 py-5 shadow-xs sm:px-6 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full border-[28px] border-[#e85d3a]/[0.055]"
      />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          {badge && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e85d3a]/20 bg-[#fdf6f0] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#d44d2b] uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#e85d3a]" />
              {badge}
            </div>
          )}
          <div className="flex items-center gap-3">
            {Icon && (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e85d3a] text-white shadow-sm shadow-[#e85d3a]/20">
                <Icon className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
              )}
            </div>
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Clean KPI Stat Card (real data only — no synthetic trend numbers)
 */
export function AdminStatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = "orange",
  loading = false,
  onClick,
  className = "",
}) {
  const palette = TONE_STYLES[tone] || TONE_STYLES.orange;
  const Comp = onClick ? "button" : "div";

  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`fm-surface-interactive group relative w-full overflow-hidden p-4 text-left sm:p-5 ${
        onClick ? "cursor-pointer" : ""
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {label}
          </p>
          {loading ? (
            <div className="mt-2.5 h-8 w-24 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <p
              className={`fm-tabular mt-1.5 truncate text-2xl font-bold tracking-tight sm:text-[26px] ${palette.value}`}
            >
              {value}
            </p>
          )}
          {subtitle && (
            <p className="mt-1 truncate text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${palette.iconBg}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </Comp>
  );
}

export function AdminSurface({ children, className = "", padding = true }) {
  return (
    <div className={`fm-surface ${padding ? "p-4 sm:p-5" : ""} ${className}`}>
      {children}
    </div>
  );
}

export function AdminSearchInput({
  value,
  onChange,
  onClear,
  placeholder = "Search...",
  ariaLabel = "Search records",
  className = "",
}) {
  return (
    <search className={`relative flex-1 min-w-[200px] ${className}`}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={onChange}
        aria-label={ariaLabel}
        placeholder={placeholder}
        className={`${fmInputClass} pr-9 pl-10`}
      />
      {value && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </search>
  );
}

export function AdminFilterSelect({
  label,
  value,
  onChange,
  children,
  className = "",
  ariaLabel,
}) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase"
        >
          {label}
        </label>
      )}
      <select
        id={id}
        aria-label={ariaLabel || label}
        value={value}
        onChange={onChange}
        className={`${fmInputClass} cursor-pointer pr-8`}
      >
        {children}
      </select>
    </div>
  );
}

/**
 * Scroll-safe, keyboard-focusable responsive table container
 */
export function AdminTableWrapper({
  children,
  ariaLabel = "Data table",
  className = "",
}) {
  return (
    <div className={`fm-surface overflow-hidden ${className}`}>
      <div
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        className="fm-scrollbar overflow-x-auto focus:outline-none"
      >
        {children}
      </div>
    </div>
  );
}

export function AdminPagination({
  page,
  totalPages,
  total,
  onPageChange,
  itemLabel = "items",
}) {
  if (!totalPages || totalPages <= 1) {
    if (typeof total === "number" && total > 0) {
      return (
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
          <span>
            Showing <strong className="font-semibold text-slate-700">{total}</strong>{" "}
            {itemLabel}
          </span>
        </div>
      );
    }
    return null;
  }

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-slate-500">
        Page <strong className="font-semibold text-slate-800">{page}</strong> of{" "}
        <strong className="font-semibold text-slate-800">{totalPages}</strong>
        {typeof total === "number" && (
          <>
            {" "}
            (<span className="fm-tabular font-medium text-slate-700">{total}</span>{" "}
            {itemLabel})
          </>
        )}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-45"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-45"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function AdminLoadingState({ label = "Loading data..." }) {
  return (
    <div className="fm-surface flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#fdf6f0] text-[#e85d3a] ring-1 ring-[#e85d3a]/15">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
      <p className="text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}

export function AdminEmptyState({
  icon: Icon = Inbox,
  title = "No records found",
  description = "Try adjusting your search or filter criteria.",
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon className="h-6 w-6" />
      </div>
      <div className="max-w-sm space-y-1">
        <p className="text-sm font-semibold text-slate-800">{title}</p>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function AdminErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3.5 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

const BADGE_STYLE_MAP = {
  placed: { cls: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500", label: "Placed" },
  pending: { cls: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500", label: "Pending" },
  open: { cls: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500", label: "Open" },
  accepted: { cls: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", label: "Accepted" },
  confirmed: { cls: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", label: "Confirmed" },
  preparing: { cls: "bg-indigo-50 text-indigo-700 ring-indigo-200", dot: "bg-indigo-500", label: "Preparing" },
  ready: { cls: "bg-purple-50 text-purple-700 ring-purple-200", dot: "bg-purple-500", label: "Ready" },
  ready_for_pickup: { cls: "bg-purple-50 text-purple-700 ring-purple-200", dot: "bg-purple-500", label: "Ready for Pickup" },
  "waiting rider": { cls: "bg-orange-50 text-orange-700 ring-orange-200", dot: "bg-orange-500", label: "Waiting Rider" },
  assigned: { cls: "bg-cyan-50 text-cyan-700 ring-cyan-200", dot: "bg-cyan-500", label: "Assigned" },
  picked_up: { cls: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500", label: "Picked Up" },
  "picked up": { cls: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500", label: "Picked Up" },
  out_for_delivery: { cls: "bg-teal-50 text-teal-700 ring-teal-200", dot: "bg-teal-500", label: "Out for Delivery" },
  "on the way": { cls: "bg-cyan-50 text-cyan-700 ring-cyan-200", dot: "bg-cyan-500", label: "On The Way" },
  delivered: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Delivered" },
  approved: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Approved" },
  active: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Active" },
  online: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Online" },
  available: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Available" },
  paid: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Paid" },
  settled: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Settled" },
  resolved: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Resolved" },
  verified: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", label: "Verified" },
  eligible: { cls: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", label: "Eligible" },
  processing: { cls: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", label: "Processing" },
  busy: { cls: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500", label: "Busy" },
  held: { cls: "bg-orange-50 text-orange-800 ring-orange-200", dot: "bg-orange-500", label: "Held" },
  refunded: { cls: "bg-purple-50 text-purple-700 ring-purple-200", dot: "bg-purple-500", label: "Refunded" },
  cancelled: { cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500", label: "Cancelled" },
  rejected: { cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500", label: "Rejected" },
  blocked: { cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500", label: "Blocked" },
  suspended: { cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500", label: "Suspended" },
  failed: { cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500", label: "Failed" },
  inactive: { cls: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400", label: "Inactive" },
  offline: { cls: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400", label: "Offline" },
};

export function AdminBadge({ status, value, label, className = "" }) {
  const raw = status ?? value ?? "unknown";
  const key = String(raw).toLowerCase().trim();
  const mapped = BADGE_STYLE_MAP[key];
  const display =
    label ||
    mapped?.label ||
    String(raw)
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${
        mapped?.cls || "bg-slate-100 text-slate-700 ring-slate-200"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${mapped?.dot || "bg-slate-400"}`}
      />
      {display}
    </span>
  );
}

const MODAL_SIZE_MAP = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  "2xl": "max-w-5xl",
};

/**
 * Accessible SaaS Modal Dialog
 */
export function AdminModal({
  open = true,
  onClose,
  title,
  subtitle,
  icon: Icon,
  size = "lg",
  children,
  footer,
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${
          MODAL_SIZE_MAP[size] || MODAL_SIZE_MAP.lg
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e85d3a]/10 text-[#e85d3a]">
                <Icon className="h-4.5 w-4.5" />
              </div>
            )}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="truncate text-base font-bold text-slate-900 sm:text-lg"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="fm-scrollbar flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {children}
        </div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Accessible Slide-over Right Drawer
 */
export function AdminDrawer({
  open = true,
  onClose,
  title,
  subtitle,
  children,
  footer,
  widthClass = "max-w-lg",
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`flex h-full w-full flex-col border-l border-slate-200 bg-white shadow-2xl ${widthClass}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="truncate text-base font-bold text-slate-900 sm:text-lg"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="fm-scrollbar flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {children}
        </div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Confirmation / Reason Dialog replacing window.confirm & window.prompt
 */
export function AdminConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = "Confirm action",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  requireInput = false,
  inputRequired = true,
  inputLabel = "Reason",
  inputPlaceholder = "Enter details...",
  defaultInput = "",
  loading = false,
}) {
  const [text, setText] = useState(defaultInput);
  const [err, setErr] = useState("");
  const inputId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => {
      setText(defaultInput || "");
      setErr("");
    }, 0);
    return () => clearTimeout(timer);
  }, [open, defaultInput]);

  if (!open) return null;

  const handleConfirm = () => {
    if (requireInput && inputRequired && !text.trim()) {
      setErr(`${inputLabel} is required`);
      return;
    }
    onConfirm?.(requireInput ? text.trim() : true);
  };

  return (
    <AdminModal
      open={open}
      onClose={loading ? undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className={fmBtnSecondary}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className={tone === "danger" ? fmBtnDanger : fmBtnPrimary}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {message && <p className="text-sm leading-relaxed text-slate-600">{message}</p>}
        {requireInput && (
          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold text-slate-700"
            >
              {inputLabel}
              {inputRequired && <span className="ml-0.5 text-rose-500">*</span>}
            </label>
            <textarea
              id={inputId}
              rows={3}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (err) setErr("");
              }}
              placeholder={inputPlaceholder}
              className={`${fmInputClass} resize-none`}
            />
            {err && <p className="text-xs font-medium text-rose-600">{err}</p>}
          </div>
        )}
      </div>
    </AdminModal>
  );
}


// =========================================
//  ADMIN PANEL ADDITIONS — New Components
// =========================================

import { AnimatePresence, motion } from "framer-motion";
import {
  ClipboardCopy,
  ClipboardCheck,
  MoreVertical,
  Star,
} from "lucide-react";

/* ── 1. AdminBadge (premium variant) ─────────────────────────── */
// NOTE: The original AdminBadge above handles status values.
// AdminPremiumBadge provides custom variant styling for labels/tags.
const PREMIUM_BADGE_VARIANTS = {
  default: "bg-slate-100 text-slate-700 ring-slate-200",
  primary: "bg-[#e85d3a]/10 text-[#e85d3a] ring-[#e85d3a]/25",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-700 ring-amber-200",
  danger: "bg-rose-50 text-rose-700 ring-rose-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  purple: "bg-violet-50 text-violet-700 ring-violet-200",
};

export function AdminPremiumBadge({
  children,
  variant = "default",
  size = "sm",
  dot = false,
  className = "",
}) {
  const cls = PREMIUM_BADGE_VARIANTS[variant] || PREMIUM_BADGE_VARIANTS.default;
  const sizeCls = size === "lg" ? "px-3 py-1 text-sm" : "px-2.5 py-0.5 text-xs";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset whitespace-nowrap ${cls} ${sizeCls} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            variant === "primary"
              ? "bg-[#e85d3a]"
              : variant === "success"
              ? "bg-emerald-500"
              : variant === "warning"
              ? "bg-amber-500"
              : variant === "danger"
              ? "bg-rose-500"
              : variant === "info"
              ? "bg-sky-500"
              : variant === "purple"
              ? "bg-violet-500"
              : "bg-slate-400"
          }`}
        />
      )}
      {children}
    </span>
  );
}

/* ── 2. AdminAvatar ───────────────────────────────────────────── */
export function AdminAvatar({
  src,
  name = "",
  size = 36,
  className = "",
  ring = false,
}) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  const style = { width: size, height: size, minWidth: size, minHeight: size };

  return (
    <div
      style={style}
      className={`relative inline-flex items-center justify-center rounded-full overflow-hidden select-none shrink-0 ${
        ring ? "ring-2 ring-white ring-offset-1" : ""
      } ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          className="h-full w-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
            e.currentTarget.nextSibling.style.display = "flex";
          }}
        />
      ) : null}
      <span
        style={{ display: src ? "none" : "flex", fontSize: size * 0.36 }}
        className="absolute inset-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e85d3a] to-[#f4a261] font-semibold text-white"
      >
        {initials || "?"}
      </span>
    </div>
  );
}

/* ── 3. AdminSkeleton / AdminSkeletonCard / AdminSkeletonTable ── */
export function AdminSkeleton({ className = "", style }) {
  return <div className={`fm-skeleton ${className}`} style={style} />;
}

export function AdminSkeletonCard({ className = "" }) {
  return (
    <div className={`fm-surface p-4 sm:p-5 space-y-3 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2 flex-1">
          <AdminSkeleton className="h-3 w-24 rounded" />
          <AdminSkeleton className="h-7 w-32 rounded-lg" />
          <AdminSkeleton className="h-3 w-20 rounded" />
        </div>
        <AdminSkeleton className="h-10 w-10 rounded-xl shrink-0" />
      </div>
    </div>
  );
}

export function AdminSkeletonTable({ rows = 5, cols = 4, className = "" }) {
  return (
    <div className={`fm-surface overflow-hidden ${className}`}>
      {/* header */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 flex gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <AdminSkeleton key={i} className="h-3 rounded" style={{ flex: i === 0 ? 2 : 1 }} />
        ))}
      </div>
      {/* rows */}
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="flex gap-4 items-center border-b border-slate-50 px-4 py-3.5 last:border-0"
        >
          {Array.from({ length: cols }).map((_, c) => (
            <AdminSkeleton
              key={c}
              className="h-4 rounded"
              style={{ flex: c === 0 ? 2 : 1, opacity: 1 - r * 0.12 }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ── 4. AdminTabBar ───────────────────────────────────────────── */
export function AdminTabBar({
  tabs,
  active,
  onChange,
  className = "",
}) {
  // tabs: [{ key: string, label: string, count?: number }]
  return (
    <div
      className={`flex items-center gap-1 overflow-x-auto scrollbar-hide border-b border-slate-200 ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`relative shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? "text-[#e85d3a]"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                  isActive
                    ? "bg-[#e85d3a]/12 text-[#e85d3a]"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {tab.count}
              </span>
            )}
            {isActive && (
              <motion.span
                layoutId="fm-tab-indicator"
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#e85d3a]"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── 5. AdminSectionTitle ─────────────────────────────────────── */
export function AdminSectionTitle({
  title,
  subtitle,
  action,
  className = "",
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div>
        <h3 className="text-base font-bold text-slate-900 sm:text-lg">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ── 6. AdminInfoRow ──────────────────────────────────────────── */
export function AdminInfoRow({
  label,
  value,
  icon: Icon,
  mono = false,
  className = "",
}) {
  return (
    <div className={`flex items-start justify-between gap-4 py-2.5 border-b border-slate-100 last:border-0 ${className}`}>
      <div className="flex items-center gap-2 shrink-0 min-w-0">
        {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
        <span className="text-sm text-slate-500 truncate">{label}</span>
      </div>
      <span
        className={`text-sm font-medium text-slate-900 text-right break-all ${
          mono ? "font-mono text-xs" : ""
        }`}
      >
        {value ?? <span className="text-slate-400 italic">—</span>}
      </span>
    </div>
  );
}

/* ── 7. AdminDropdownMenu ─────────────────────────────────────── */
export function AdminDropdownMenu({
  trigger,
  items,
  align = "right",
  className = "",
}) {
  // items: [{ label, icon?: LucideIcon, onClick, danger?: bool, disabled?: bool }]
  const [open, setOpen] = useState(false);
  const ref = React.useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} className={`relative inline-block ${className}`}>
      <div onClick={() => setOpen((v) => !v)}>
        {trigger ?? (
          <button
            type="button"
            aria-label="Open menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        )}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -6 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className={`absolute z-50 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg ${
              align === "left" ? "left-0" : "right-0"
            }`}
          >
            {items.map((item, i) =>
              item.separator ? (
                <div key={i} className="my-1 h-px bg-slate-100" />
              ) : (
                <button
                  key={i}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onClick?.();
                  }}
                  className={`fm-dropdown-item ${item.danger ? "danger" : ""} disabled:opacity-40 disabled:pointer-events-none`}
                >
                  {item.icon && <item.icon className="h-3.5 w-3.5 shrink-0" />}
                  {item.label}
                </button>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── 8. AdminFormField ────────────────────────────────────────── */
export function AdminFormField({
  label,
  required = false,
  error,
  hint,
  children,
  className = "",
}) {
  const id = useId();
  const childWithId = React.cloneElement(
    React.Children.only(children),
    {
      id,
      "aria-invalid": error ? "true" : undefined,
      "aria-describedby": error ? `${id}-err` : hint ? `${id}-hint` : undefined,
      className: [
        children.props.className ?? fmInputClass,
        error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-400/15" : "",
      ]
        .join(" ")
        .trim(),
    }
  );

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </label>
      )}
      {childWithId}
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-slate-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/* ── 9. AdminStatsGrid ────────────────────────────────────────── */
export function AdminStatsGrid({ children, cols = 4, className = "" }) {
  const colMap = {
    1: "grid-cols-1",
    2: "grid-cols-1 sm:grid-cols-2",
    3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
    4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  };
  return (
    <div className={`grid gap-4 ${colMap[cols] || colMap[4]} ${className}`}>
      {children}
    </div>
  );
}

/* ── 10. AdminRatingStars ─────────────────────────────────────── */
export function AdminRatingStars({
  rating = 0,
  max = 5,
  size = 14,
  showLabel = true,
  className = "",
}) {
  const clamped = Math.min(Math.max(Number(rating), 0), max);
  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <div className="flex items-center gap-0.5">
        {Array.from({ length: max }).map((_, i) => {
          const filled = i < Math.floor(clamped);
          const half = !filled && i < clamped;
          return (
            <span key={i} className="relative" style={{ width: size, height: size }}>
              <Star
                style={{ width: size, height: size }}
                className="text-slate-200"
                fill="currentColor"
              />
              {(filled || half) && (
                <span
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: half ? "50%" : "100%" }}
                >
                  <Star
                    style={{ width: size, height: size }}
                    className="text-amber-400"
                    fill="currentColor"
                  />
                </span>
              )}
            </span>
          );
        })}
      </div>
      {showLabel && (
        <span className="text-xs font-semibold text-slate-700 fm-tabular">
          {clamped.toFixed(1)}
        </span>
      )}
    </div>
  );
}

/* ── 11. AdminCopyButton ──────────────────────────────────────── */
export function AdminCopyButton({
  text,
  label = "Copy",
  size = "sm",
  className = "",
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(String(text));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback: ignore silently
    }
  };

  const small = size === "sm";
  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? "Copied!" : `Copy ${label}`}
      className={`inline-flex items-center gap-1 rounded-lg border transition ${
        copied
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-800"
      } ${small ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-sm"} font-medium ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex items-center gap-1"
          >
            <ClipboardCheck className={small ? "h-3 w-3" : "h-3.5 w-3.5"} />
            Copied!
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex items-center gap-1"
          >
            <ClipboardCopy className={small ? "h-3 w-3" : "h-3.5 w-3.5"} />
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

/* ── 12. AdminTimeAgo ─────────────────────────────────────────── */
function getTimeAgo(date) {
  const now = Date.now();
  const ts = typeof date === "string" || typeof date === "number" ? new Date(date).getTime() : date instanceof Date ? date.getTime() : NaN;
  if (isNaN(ts)) return "Unknown";
  const diff = Math.max(0, Math.floor((now - ts) / 1000));
  if (diff < 60) return diff <= 5 ? "Just now" : `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function AdminTimeAgo({ date, className = "", updateInterval = 60000 }) {
  const [label, setLabel] = useState(() => getTimeAgo(date));

  useEffect(() => {
    const immediate = setTimeout(() => setLabel(getTimeAgo(date)), 0);
    const id = setInterval(() => setLabel(getTimeAgo(date)), updateInterval);
    return () => {
      clearTimeout(immediate);
      clearInterval(id);
    };
  }, [date, updateInterval]);

  const ts = date instanceof Date ? date.toISOString() : typeof date === "string" ? date : new Date(date).toISOString();

  return (
    <time
      dateTime={ts}
      title={new Date(ts).toLocaleString()}
      className={`text-xs text-slate-400 ${className}`}
    >
      {label}
    </time>
  );
}
