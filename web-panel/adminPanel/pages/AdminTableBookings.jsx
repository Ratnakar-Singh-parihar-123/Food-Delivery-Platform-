import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Search,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getAdminTableBookingsApi,
  getAllVendorsApi,
  updateVendorTableBookingFeatureApi,
} from "../../src/api/adminApi";

const dateInputValue = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const toIsoStartOfDay = (value) =>
  value ? new Date(`${value}T00:00:00`).toISOString() : "";

const toIsoEndOfDay = (value) =>
  value ? new Date(`${value}T23:59:59.999`).toISOString() : "";

const formatMoneyPaise = (value) =>
  `₹${(Number(value || 0) / 100).toFixed(2)}`;

export default function AdminTableBookings() {
  const [vendors, setVendors] = useState([]);
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [bookings, setBookings] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [featureEdits, setFeatureEdits] = useState({});

  const selectedVendor = useMemo(
    () => vendors.find((vendor) => String(vendor._id) === selectedVendorId),
    [selectedVendorId, vendors],
  );
  const feature = selectedVendor?.tableBooking || {};
  const formValues =
    featureEdits.vendorId === selectedVendorId
      ? featureEdits
      : {
          vendorId: selectedVendorId,
          enabled: Boolean(feature.enabled),
          startsAt: dateInputValue(feature.startsAt),
          expiresAt: dateInputValue(feature.expiresAt),
        };
  const { enabled, startsAt, expiresAt } = formValues;

  const loadVendors = useCallback(async (requestedPage = 1) => {
    try {
      const response = await getAllVendorsApi({
        page: requestedPage,
        limit: 100,
        ...(search.trim() ? { search: search.trim() } : {}),
        businessType: "restaurant,dhaba,cafe",
      });
      const results = response?.data?.vendors || [];
      setVendors(results);
      setPage(requestedPage);
      setPages(response?.data?.pagination?.pages || 1);
      setSelectedVendorId((current) =>
        results.some((vendor) => String(vendor._id) === current)
          ? current
          : results[0]?._id
            ? String(results[0]._id)
            : "",
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load restaurant vendors.",
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  const refreshVendors = (requestedPage = 1) => {
    setLoading(true);
    setError("");
    loadVendors(requestedPage);
  };

  useEffect(() => {
    let active = true;
    const fetchVendors = async () => {
      try {
        const response = await getAllVendorsApi({
          page: 1,
          limit: 100,
          ...(search.trim() ? { search: search.trim() } : {}),
          businessType: "restaurant,dhaba,cafe",
        });
        if (!active) return;
        const results = response?.data?.vendors || [];
        setVendors(results);
        setPage(1);
        setPages(response?.data?.pagination?.pages || 1);
        setSelectedVendorId((current) =>
          results.some((vendor) => String(vendor._id) === current)
            ? current
            : results[0]?._id
              ? String(results[0]._id)
              : "",
        );
      } catch (requestError) {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load restaurant vendors.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchVendors();
    return () => {
      active = false;
    };
  }, [search]);

  useEffect(() => {
    let active = true;
    const fetchBookings = async () => {
      try {
        const response = await getAdminTableBookingsApi({
          page: 1,
          limit: 100,
          ...(selectedVendorId ? { vendorId: selectedVendorId } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        });
        if (active) setBookings(response?.data?.bookings || []);
      } catch (requestError) {
        if (active) {
          toast.error(
            requestError.response?.data?.message ||
              "Unable to load reservation records.",
          );
        }
      } finally {
        if (active) setBookingsLoading(false);
      }
    };
    fetchBookings();
    return () => {
      active = false;
    };
  }, [selectedVendorId, statusFilter]);

  const saveFeature = async () => {
    if (!selectedVendor) return;
    if (
      enabled &&
      (!startsAt || !expiresAt || new Date(expiresAt) <= new Date(startsAt))
    ) {
      toast.error("Choose a valid activation date and a later expiry date.");
      return;
    }
    if (enabled && (!feature.days?.length || !feature.slots?.length)) {
      toast.error("The vendor must configure booking days and slots first.");
      return;
    }

    setSaving(true);
    try {
      const response = await updateVendorTableBookingFeatureApi(
        selectedVendorId,
        {
          enabled,
          startsAt: toIsoStartOfDay(startsAt),
          expiresAt: toIsoEndOfDay(expiresAt),
          bookingFeePaise: 0,
        },
      );
      const updatedFeature = response?.data?.tableBooking;
      setVendors((current) =>
        current.map((vendor) =>
          String(vendor._id) === selectedVendorId
            ? { ...vendor, tableBooking: updatedFeature }
            : vendor,
        ),
      );
      toast.success(
        enabled ? "Table booking activated for this vendor." : "Table booking disabled.",
      );
    } catch (requestError) {
      toast.error(
        requestError.response?.data?.message ||
          "Could not update the table booking feature.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full border-[24px] border-orange-500/[0.06]" />
        <div className="relative flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-orange-600">
              Feature access
            </p>
            <h1 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">
              Table booking control
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
              Activation is managed per approved restaurant. The API checks
              feature dates and status for every customer and vendor request.
            </p>
          </div>
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <span>{error}</span>
          <button type="button" onClick={() => refreshVendors(page)} className="font-bold underline">
            Retry
          </button>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Store className="h-4 w-4 text-orange-600" />
            <h2 className="font-extrabold text-slate-900">Select a restaurant</h2>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              refreshVendors(1);
            }}
            className="mt-4 flex gap-2"
          >
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search restaurants</span>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name or owner"
                className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-orange-400"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-slate-900 px-4 text-xs font-bold text-white disabled:opacity-50"
            >
              Search
            </button>
          </form>

          <div className="mt-3 max-h-[360px] space-y-2 overflow-auto">
            {loading ? (
              <div className="flex min-h-32 items-center justify-center">
                <LoaderCircle className="h-5 w-5 animate-spin text-orange-500" />
              </div>
            ) : vendors.length ? (
              vendors.map((vendor) => {
                const active =
                  String(vendor._id) === selectedVendorId;
                return (
                  <button
                    type="button"
                    key={vendor._id}
                    onClick={() => {
                      setBookingsLoading(true);
                      setSelectedVendorId(String(vendor._id));
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-orange-300 bg-orange-50"
                        : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-slate-900">
                          {vendor.businessName}
                        </span>
                        <span className="mt-1 block text-xs capitalize text-slate-500">
                          {vendor.businessType} · {vendor.approvalStatus}
                        </span>
                      </span>
                      <span
                        className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                          vendor.tableBooking?.enabled
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {vendor.tableBooking?.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="py-8 text-center text-sm text-slate-500">
                No restaurants match this search.
              </p>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Page {page} of {pages}</span>
            <span className="flex gap-1">
              <button
                type="button"
                aria-label="Previous vendor page"
                disabled={page <= 1 || loading}
                onClick={() => refreshVendors(page - 1)}
                className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next vendor page"
                disabled={page >= pages || loading}
                onClick={() => refreshVendors(page + 1)}
                className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </span>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          {selectedVendor ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-orange-600" />
                    <h2 className="font-extrabold text-slate-900">
                      Feature activation
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {selectedVendor.businessName}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                    enabled
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {enabled ? "Enabled" : "Disabled"}
                </span>
              </div>

              <div className="mt-5 rounded-xl bg-slate-50 p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(event) =>
                      setFeatureEdits({
                        ...formValues,
                        enabled: event.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 accent-orange-500"
                  />
                  <span>
                    <span className="block text-sm font-bold text-slate-900">
                      Allow table reservations
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      Customers see the reservation action only while this
                      activation is valid.
                    </span>
                  </span>
                </label>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-slate-600">
                  Starts on
                  <input
                    type="date"
                    value={startsAt}
                    onChange={(event) =>
                      setFeatureEdits({
                        ...formValues,
                        startsAt: event.target.value,
                      })
                    }
                    className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Expires on
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(event) =>
                      setFeatureEdits({
                        ...formValues,
                        expiresAt: event.target.value,
                      })
                    }
                    className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900"
                  />
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Vendor setup: {feature.days?.length || 0} days ·{" "}
                  {feature.slots?.length || 0} slots · Reservation fee{" "}
                  {formatMoneyPaise(0)}
                </p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveFeature}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-orange-500 px-4 text-sm font-bold text-white transition hover:bg-orange-600 disabled:opacity-50"
                >
                  {saving ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Save activation
                </button>
              </div>
            </>
          ) : (
            <div className="flex min-h-52 flex-col items-center justify-center text-center">
              <Store className="h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-bold text-slate-700">
                Select a restaurant to manage access
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-orange-600" />
            <div>
              <h2 className="font-extrabold text-slate-900">Reservation records</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Admin view across customer and vendor bookings.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter reservations by status"
              value={statusFilter}
              onChange={(event) => {
                setBookingsLoading(true);
                setStatusFilter(event.target.value);
              }}
              className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
              <option value="completed">Completed</option>
            </select>
            {bookingsLoading ? (
              <LoaderCircle className="h-4 w-4 animate-spin text-orange-500" />
            ) : null}
          </div>
        </div>
        {bookings.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-[900px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Restaurant</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Date & time</th>
                  <th className="px-5 py-3">Party</th>
                  <th className="px-5 py-3">Payment</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((booking) => (
                  <tr key={booking._id} className="text-slate-700">
                    <td className="px-5 py-3 font-semibold">
                      {booking.vendor?.businessName || "Restaurant"}
                    </td>
                    <td className="px-5 py-3">
                      <span className="block font-medium text-slate-800">
                        {booking.customerSnapshot?.name || "Customer"}
                      </span>
                      <span className="text-xs text-slate-500">
                        {booking.customerSnapshot?.phone || ""}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      {booking.dateKey} · {booking.startTime}
                    </td>
                    <td className="px-5 py-3">
                      {booking.guests} guests
                      {booking.tableType ? ` · ${booking.tableType}` : ""}
                    </td>
                    <td className="px-5 py-3">
                      {formatMoneyPaise(booking.payment?.bookingFeePaise)}
                    </td>
                    <td className="px-5 py-3 capitalize">{booking.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-8 text-center text-sm text-slate-500">
            {bookingsLoading ? "Loading reservation records…" : "No reservations found."}
          </p>
        )}
      </section>
    </div>
  );
}
