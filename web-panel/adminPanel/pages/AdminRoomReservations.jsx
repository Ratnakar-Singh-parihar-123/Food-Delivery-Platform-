import { useCallback, useEffect, useState } from "react";
import { BedDouble, RefreshCw } from "lucide-react";
import { getAdminRoomReservationsApi } from "../../src/api/adminApi";

const formatPaise = (value) =>
  `₹${(Number(value || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function AdminRoomReservations() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("");
  const [checkInFrom, setCheckInFrom] = useState("");
  const [checkInTo, setCheckInTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getAdminRoomReservationsApi({
        limit: 50,
        ...(status ? { status } : {}),
        ...(checkInFrom ? { checkInFrom } : {}),
        ...(checkInTo ? { checkInTo } : {}),
      });
      setRows(response?.data?.reservations || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load room reservations.");
    } finally {
      setLoading(false);
    }
  }, [status, checkInFrom, checkInTo]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="mx-auto max-w-[1500px] space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-orange-600">Hospitality</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-black text-slate-900"><BedDouble className="h-6 w-6 text-orange-600" /> Room reservations</h1>
          <p className="mt-1 text-sm text-slate-500">Authorized oversight of hotel stays and advance-payment states.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </header>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="text-xs font-bold text-slate-500">Status
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-800">
            <option value="">All statuses</option>
            {["pending", "awaiting_payment", "confirmed", "rejected", "cancelled", "checked_in", "completed", "no_show", "expired"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-500">Check-in from
          <input type="date" value={checkInFrom} onChange={(event) => setCheckInFrom(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-800" />
        </label>
        <label className="text-xs font-bold text-slate-500">Check-in to
          <input type="date" value={checkInTo} onChange={(event) => setCheckInTo(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-800" />
        </label>
      </section>
      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[1000px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Hotel</th><th className="px-4 py-3">Stay</th><th className="px-4 py-3">Rooms / guests</th><th className="px-4 py-3">Gross</th><th className="px-4 py-3">Advance</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Reservation</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row._id}>
                <td className="px-4 py-3 font-semibold text-slate-900">{row.vendorId?.businessName || "Hotel"}</td>
                <td className="px-4 py-3">{row.checkInDate} → {row.checkOutDate}</td>
                <td className="px-4 py-3">{row.roomType} × {row.numberOfRooms} · {row.guestCount} guests</td>
                <td className="px-4 py-3">{formatPaise(row.grossAmountPaise)}</td>
                <td className="px-4 py-3">{formatPaise(row.advanceAmountPaise)}</td>
                <td className="px-4 py-3 capitalize">{String(row.payment?.status || "—").replaceAll("_", " ")}</td>
                <td className="px-4 py-3 capitalize">{String(row.status).replaceAll("_", " ")}</td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan="7" className="px-4 py-12 text-center text-slate-500">No room reservations match these filters.</td></tr>}
          </tbody>
        </table>
        {loading && <p className="p-6 text-center text-sm text-slate-500">Loading room reservations…</p>}
      </section>
    </main>
  );
}
