import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  LoaderCircle,
  ShieldCheck,
  Store,
  Users,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getAdminEventBookingsApi,
  getAllVendorsApi,
  updateAdminEventBookingApi,
  updateAdminEventBookingFeatureApi,
} from "../../src/api/adminApi";

const dateInputValue = value => {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const toIsoStartOfDay = value =>
  value ? new Date(`${value}T00:00:00`).toISOString() : "";

const toIsoEndOfDay = value =>
  value ? new Date(`${value}T23:59:59.999`).toISOString() : "";

const formatMoneyPaise = value =>
  `₹${(Number(value || 0) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const statusClass = status => {
  if (["confirmed", "completed"].includes(status)) {
    return "bg-emerald-50 text-emerald-700";
  }
  if (["rejected", "cancelled", "expired"].includes(status)) {
    return "bg-slate-100 text-slate-600";
  }
  return "bg-orange-50 text-orange-700";
};

export default function AdminEventBookings() {
  const [vendors, setVendors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [featureEdits, setFeatureEdits] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeBookingId, setActiveBookingId] = useState("");

  const selectedVendor = useMemo(
    () => vendors.find(vendor => String(vendor._id) === selectedVendorId),
    [selectedVendorId, vendors],
  );
  const feature = selectedVendor?.eventBooking || {};
  const formValues =
    featureEdits.vendorId === selectedVendorId
      ? featureEdits
      : {
          vendorId: selectedVendorId,
          enabled: Boolean(feature.enabled),
          startsAt: dateInputValue(feature.startsAt),
          expiresAt: dateInputValue(feature.expiresAt),
        };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [vendorResponse, bookingResponse] = await Promise.all([
        getAllVendorsApi({
          page: 1,
          limit: 100,
          businessType: "restaurant,dhaba,cafe",
        }),
        getAdminEventBookingsApi(statusFilter ? { status: statusFilter } : {}),
      ]);
      const nextVendors = vendorResponse?.data?.vendors || [];
      setVendors(nextVendors);
      setSelectedVendorId(current =>
        nextVendors.some(vendor => String(vendor._id) === current)
          ? current
          : String(nextVendors[0]?._id || ""),
      );
      setBookings(bookingResponse?.data?.bookings || []);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to load event booking administration");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const saveFeature = async event => {
    event.preventDefault();
    if (!selectedVendorId) {
      toast.error("Choose a restaurant first");
      return;
    }
    try {
      setSaving(true);
      const response = await updateAdminEventBookingFeatureApi(
        selectedVendorId,
        {
          enabled: Boolean(formValues.enabled),
          startsAt: toIsoStartOfDay(formValues.startsAt),
          expiresAt: toIsoEndOfDay(formValues.expiresAt),
        },
      );
      const updatedFeature = response?.data?.eventBooking;
      if (!updatedFeature) throw new Error("The server returned no feature status");
      setVendors(current =>
        current.map(vendor =>
          String(vendor._id) === selectedVendorId
            ? { ...vendor, eventBooking: updatedFeature }
            : vendor,
        ),
      );
      setFeatureEdits({});
      toast.success(
        formValues.enabled
          ? "Event Booking enabled for this vendor"
          : "Event Booking disabled for this vendor",
      );
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to update the feature");
    } finally {
      setSaving(false);
    }
  };

  const updateBooking = async (booking, action) => {
    try {
      setActiveBookingId(String(booking._id));
      await updateAdminEventBookingApi(booking._id, { action });
      toast.success("Event booking updated");
      await loadData();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to update event booking");
    } finally {
      setActiveBookingId("");
    }
  };

  const featureReady =
    Boolean(feature.packages?.some(item => item.isActive)) &&
    Boolean(feature.availableDays?.length) &&
    Boolean(feature.availableStartTimes?.length);

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-orange-600">
            Admin feature controls
          </p>
          <h1 className="mt-1 text-2xl font-black text-slate-900">Event bookings</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Enable the separate Event Booking feature per vendor and review requests, quotations and advance payments.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-orange-50 px-3 py-2 text-xs font-bold text-orange-800">
          <ShieldCheck className="h-4 w-4" /> Hidden until enabled per vendor
        </div>
      </header>

      <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-2">
          <Store className="h-5 w-5 text-orange-500" />
          <h2 className="text-base font-black text-slate-900">Vendor feature access</h2>
        </div>
        {vendors.length ? (
          <form onSubmit={saveFeature} className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr_auto] lg:items-end">
            <label className="text-xs font-bold text-slate-600">
              Restaurant vendor
              <select
                value={selectedVendorId}
                onChange={event => {
                  setSelectedVendorId(event.target.value);
                  setFeatureEdits({});
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                {vendors.map(vendor => (
                  <option key={vendor._id} value={vendor._id}>
                    {vendor.businessName} · {vendor.businessType}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">
              Starts on
              <input
                type="date"
                required
                value={formValues.startsAt || ""}
                onChange={event => setFeatureEdits({
                  ...formValues,
                  vendorId: selectedVendorId,
                  startsAt: event.target.value,
                })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="text-xs font-bold text-slate-600">
              Expires on
              <input
                type="date"
                required
                value={formValues.expiresAt || ""}
                onChange={event => setFeatureEdits({
                  ...formValues,
                  vendorId: selectedVendorId,
                  expiresAt: event.target.value,
                })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFeatureEdits({
                  ...formValues,
                  vendorId: selectedVendorId,
                  enabled: !formValues.enabled,
                })}
                className={`min-h-10 rounded-xl px-4 text-xs font-black ${
                  formValues.enabled
                    ? "bg-rose-50 text-rose-700"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {formValues.enabled ? "Disable" : "Enable"}
              </button>
              <button
                type="submit"
                disabled={saving || !selectedVendorId}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-orange-600 px-4 text-xs font-black text-white disabled:opacity-50"
              >
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Save
              </button>
            </div>
            <div className="lg:col-span-4">
              <p className="text-xs text-slate-500">
                {featureReady
                  ? `${feature.packages.filter(item => item.isActive).length} active package(s) · ${feature.guestCapacity || 0} concurrent guests · ${feature.availableStartTimes?.length || 0} start times`
                  : "This vendor must save at least one package, available day and start time before activation."}
              </p>
            </div>
          </form>
        ) : (
          <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            No restaurant, café or dhaba vendors are available.
          </p>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-orange-500" />
            <h2 className="text-lg font-black text-slate-900">All event requests</h2>
          </div>
          <select
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600"
          >
            <option value="">All statuses</option>
            {["pending", "quoted", "awaiting_payment", "confirmed", "rejected", "cancelled", "completed", "expired"].map(status => (
              <option key={status} value={status}>{status.replaceAll("_", " ")}</option>
            ))}
          </select>
        </div>
        {bookings.length ? (
          <div className="space-y-3">
            {bookings.map(booking => {
              const vendor = booking.vendor || {};
              const customer = booking.customerSnapshot || booking.customer || {};
              const busy = activeBookingId === String(booking._id);
              return (
                <article key={booking._id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-[220px]">
                      <p className="font-black text-slate-900">{vendor.businessName || "Restaurant"}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {customer.name || `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "Customer"} · {booking.eventType.replaceAll("_", " ")}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {booking.dateKey} at {booking.startTime} · {booking.guestCount} guests · {booking.durationMinutes} min
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1.5 text-[10px] font-black uppercase ${statusClass(booking.status)}`}>
                      {booking.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[10px] font-bold text-slate-500">Quotation total</p>
                      <p className="mt-1 text-sm font-black text-slate-800">{formatMoneyPaise(booking.quote?.totalPaise)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[10px] font-bold text-slate-500">Advance / payment status</p>
                      <p className="mt-1 text-sm font-black text-slate-800">
                        {formatMoneyPaise(booking.payment?.amountPaise)} · {booking.payment?.status || "not_required"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[10px] font-bold text-slate-500">Platform commission snapshot</p>
                      <p className="mt-1 text-sm font-black text-slate-800">{formatMoneyPaise(booking.financialSnapshot?.commissionPaise)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[10px] font-bold text-slate-500">Vendor payable snapshot</p>
                      <p className="mt-1 text-sm font-black text-slate-800">{formatMoneyPaise(booking.financialSnapshot?.vendorPayablePaise)}</p>
                    </div>
                  </div>
                  {booking.specialNotes ? (
                    <p className="mt-3 rounded-xl bg-orange-50/60 p-3 text-xs leading-5 text-slate-600">{booking.specialNotes}</p>
                  ) : null}
                  {["pending", "quoted"].includes(booking.status) ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => updateBooking(booking, "reject")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50"
                      >
                        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                        Reject request
                      </button>
                    </div>
                  ) : booking.status === "confirmed" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateBooking(booking, "complete")}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      Mark completed
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No event booking requests found for this filter.
          </div>
        )}
      </section>
    </div>
  );
}
