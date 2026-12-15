import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { RefreshCw, Search, XCircle } from "lucide-react";
import {
  getAdminEventBookingsApi,
  processEventCancellationRefund,
} from "../../src/api/adminApi";
import {
  AdminErrorBanner,
  AdminLoadingState,
  AdminPageHeader,
  AdminSurface,
  fmBtnPrimary,
  fmBtnSecondary,
  fmInputClass,
} from "../components/ui/AdminUI";

const money = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
  })}`;

export default function AdminEventCancellations() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getAdminEventBookingsApi({ status: "cancelled" });
      setBookings(response?.data?.bookings || []);
    } catch (loadError) {
      setError(loadError?.response?.data?.message || "Unable to load event cancellations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const processRefund = async (booking) => {
    try {
      await processEventCancellationRefund(booking._id);
      toast.success("Refund reconciliation requested.");
      await load();
    } catch (processError) {
      toast.error(processError?.response?.data?.message || "Unable to process refund.");
    }
  };

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return bookings;
    return bookings.filter((booking) =>
      [
        booking._id,
        booking.customerSnapshot?.name,
        booking.customerSnapshot?.phone,
        booking.packageSnapshot?.name,
        booking.cancellation?.providerRefundId,
      ].some((value) => String(value || "").toLowerCase().includes(needle)),
    );
  }, [bookings, search]);

  if (loading) return <AdminLoadingState label="Loading event cancellations..." />;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <AdminPageHeader
        badge="Event Operations"
        icon={XCircle}
        title="Event Cancellations"
        subtitle="Review cancellation disputes, refund eligibility and gateway reconciliation."
        actions={
          <button type="button" className={fmBtnSecondary} onClick={load}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />
      <AdminErrorBanner message={error} onRetry={load} />
      <AdminSurface>
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${fmInputClass} !mt-0 pl-9`}
              placeholder="Search customer, booking or refund reference"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Booking</th>
                <th className="px-5 py-3 text-left">Customer</th>
                <th className="px-5 py-3 text-right">Advance</th>
                <th className="px-5 py-3 text-right">Eligible refund</th>
                <th className="px-5 py-3 text-left">Refund status</th>
                <th className="px-5 py-3 text-left">Provider reference</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((booking) => (
                <tr key={booking._id}>
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-900">{booking.packageSnapshot?.name || "Event"}</p>
                    <p className="mt-1 font-mono text-xs text-slate-500">{booking._id}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-semibold">{booking.customerSnapshot?.name || "Customer"}</p>
                    <p className="mt-1 text-xs text-slate-500">{booking.customerSnapshot?.phone || "—"}</p>
                  </td>
                  <td className="px-5 py-4 text-right font-bold">
                    {money(booking.payment?.amountPaise)}
                  </td>
                  <td className="px-5 py-4 text-right font-bold text-orange-700">
                    {money(booking.cancellation?.eligibleRefundPaise)}
                  </td>
                  <td className="px-5 py-4">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize">
                      {(booking.cancellation?.refundStatus || "not_requested").replaceAll("_", " ")}
                    </span>
                  </td>
                  <td className="px-5 py-4 font-mono text-xs">
                    {booking.cancellation?.providerRefundId || "—"}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {["pending", "failed"].includes(booking.cancellation?.refundStatus) ? (
                      <button
                        type="button"
                        className={fmBtnPrimary}
                        onClick={() => processRefund(booking)}
                      >
                        Process refund
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    No cancelled event bookings found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AdminSurface>
    </div>
  );
}
