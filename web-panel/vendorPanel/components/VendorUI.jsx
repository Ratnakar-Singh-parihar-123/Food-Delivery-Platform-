import React from "react";
import { ArrowLeft, Inbox, LoaderCircle, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";

export const vendorPrimaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] bg-[#e85d3a] px-4 py-2 text-sm font-semibold text-white shadow-[0_7px_18px_rgba(232,93,58,0.16)] transition duration-180 hover:-translate-y-px hover:bg-[#d44d2b] hover:shadow-[0_10px_24px_rgba(232,93,58,0.22)] active:translate-y-0 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50";

export const vendorSecondaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] border border-slate-200/90 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.025)] transition duration-180 hover:-translate-y-px hover:border-slate-300 hover:bg-slate-50 hover:shadow-[0_8px_18px_rgba(15,23,42,0.06)] active:translate-y-0 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50";

export const vendorInputClass =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#e85d3a] focus:ring-4 focus:ring-[#e85d3a]/10";

export function VendorPageHeader({
  eyebrow = "Partner workspace",
  title,
  subtitle,
  icon: Icon,
  actions,
  back,
}) {
  const navigate = useNavigate();

  return (
    <header className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white px-4 py-4 shadow-xs sm:px-5 sm:py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full border-[28px] border-[#e85d3a]/[0.055]"
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {back ? (
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-xs transition hover:border-slate-300 hover:text-slate-800"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
            </button>
          ) : Icon ? (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e85d3a] text-white shadow-sm shadow-[#e85d3a]/20">
              <Icon className="h-5 w-5" />
            </div>
          ) : null}
          <div className="min-w-0">
            <p className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#d44d2b]">
              {eyebrow}
            </p>
            <h1 className="truncate text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1 max-w-3xl text-sm leading-5 text-slate-500">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export function VendorSurface({ children, className = "", padding = true }) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/90 bg-white shadow-xs ${
        padding ? "p-4 sm:p-5" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function VendorStatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  loading = false,
  tone = "orange",
  onClick,
}) {
  const tones = {
    orange: "bg-[#e85d3a]/10 text-[#e85d3a]",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    blue: "bg-sky-50 text-sky-600",
    purple: "bg-violet-50 text-violet-600",
    rose: "bg-rose-50 text-rose-600",
    slate: "bg-slate-100 text-slate-600",
  };
  const Component = onClick ? "button" : "div";

  return (
    <Component
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`group w-full rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md sm:p-5 ${
        onClick ? "cursor-pointer" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-8 w-24 rounded-lg bg-slate-100 animate-pulse" />
          ) : (
            <p className="mt-1.5 truncate text-2xl font-bold tracking-tight text-slate-950 sm:text-[26px]">
              {value}
            </p>
          )}
          {subtitle ? (
            <p className="mt-1 truncate text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        {Icon ? (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition group-hover:scale-105 ${
              tones[tone] || tones.orange
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
    </Component>
  );
}

export function VendorLoadingState({ label = "Loading partner data..." }) {
  return (
    <VendorSurface className="flex min-h-52 flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e85d3a]/10 text-[#e85d3a]">
        <LoaderCircle className="h-5 w-5 animate-spin" />
      </div>
      <p className="text-sm font-semibold text-slate-600">{label}</p>
    </VendorSurface>
  );
}

export function VendorEmptyState({
  icon: Icon = Inbox,
  title = "No records found",
  description = "Try adjusting your search or filter criteria.",
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon className="h-6 w-6" />
      </div>
      <p className="mt-3 text-sm font-bold text-slate-800">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function VendorStatusBadge({ status, label, tone }) {
  const key = String(status || tone || "").toLowerCase();
  const tones = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    placed: "bg-amber-50 text-amber-700 ring-amber-200",
    confirmed: "bg-sky-50 text-sky-700 ring-sky-200",
    preparing: "bg-violet-50 text-violet-700 ring-violet-200",
    ready: "bg-purple-50 text-purple-700 ring-purple-200",
    ready_for_pickup: "bg-purple-50 text-purple-700 ring-purple-200",
    active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    delivered: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    offline: "bg-slate-100 text-slate-600 ring-slate-200",
  };
  const display =
    label ||
    key.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${
        tones[key] || "bg-slate-100 text-slate-700 ring-slate-200"
      }`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
      />
      {display || "Unknown"}
    </span>
  );
}
