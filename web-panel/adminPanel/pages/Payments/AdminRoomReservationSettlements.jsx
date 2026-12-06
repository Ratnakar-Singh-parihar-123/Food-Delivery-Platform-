import { useCallback, useEffect, useState } from "react";
import { BedDouble, RefreshCw } from "lucide-react";
import {
  getAdminRoomReservationSettlementsApi,
  processAdminRoomReservationSettlementApi,
} from "../../../src/api/adminApi";
import { AdminPageHeader, fmBtnPrimary } from "../../components/ui/AdminUI";

const formatPaise = (value) =>
  `₹${(Number(value || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const makeIdempotencyKey = () =>
  globalThis.crypto?.randomUUID?.() ||
  `room-settlement-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export default function AdminRoomReservationSettlements() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getAdminRoomReservationSettlementsApi({
        limit: 50,
        ...(status ? { status } : {}),
      });
      setRows(response?.data?.settlements || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load room settlements.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const process = async (row) => {
    const remaining = Number(row.remainingSettlementPaise || 0);
    if (!Number.isSafeInteger(remaining) || remaining < 1) return;
    const approvedStay = row.roomReservationId?.status === "completed";
    if (!approvedStay) {
      setError("The stay must be completed before settlement.");
      return;
    }
    if (!window.confirm(`Initiate a Razorpay Route transfer of ${formatPaise(remaining)} to ${row.vendorId?.businessName || "this hotel"}?`)) return;
    setBusyId(row._id);
    setError("");
    setNotice("");
    try {
      const response = await processAdminRoomReservationSettlementApi(
        row._id,
        remaining,
        makeIdempotencyKey(),
      );
      setNotice(response?.message || "Transfer submitted; provider confirmation is authoritative.");
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Transfer could not be initiated.");
      await load();
    } finally {
      setBusyId("");
    }
  };

  return (
    <main className="mx-auto max-w-[1500px] space-y-5">
      <AdminPageHeader
        badge="Hospitality Finance"
        icon={BedDouble}
        title="Room reservation settlements"
        subtitle="Transfer verified room advances after the stay is completed. Provider transfer confirmation updates settlement state."
        actions={
          <button type="button" onClick={load} disabled={loading} className={fmBtnPrimary}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        }
      />
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="text-xs font-bold uppercase text-slate-500">
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="ml-3 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium normal-case text-slate-800">
            <option value="">All statuses</option>
            {["pending", "approved", "processing", "completed", "failed", "reversed", "cancelled"].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </section>
      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Hotel / reservation</th><th className="px-4 py-3">Advance gross</th><th className="px-4 py-3">Commission</th><th className="px-4 py-3">Refunds</th><th className="px-4 py-3">Remaining payable</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Transfer</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const reservation = row.roomReservationId || {};
              const canProcess = ["pending", "approved", "failed"].includes(row.status) && Number(row.remainingSettlementPaise) > 0;
              return (
                <tr key={row._id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{row.vendorId?.businessName || "Hotel"}</p>
                    <p className="mt-1 text-xs text-slate-500">{reservation.roomType || "Room"} · {reservation.checkInDate || "—"} → {reservation.checkOutDate || "—"}</p>
                  </td>
                  <td className="px-4 py-3">{formatPaise(row.grossAmountPaise)}</td>
                  <td className="px-4 py-3">{formatPaise(row.commissionPaise)}</td>
                  <td className="px-4 py-3">{formatPaise(row.refundAmountPaise)}</td>
                  <td className="px-4 py-3 font-semibold">{formatPaise(row.remainingSettlementPaise)}</td>
                  <td className="px-4 py-3 capitalize">{row.status}</td>
                  <td className="px-4 py-3">
                    {canProcess ? (
                      <button type="button" disabled={busyId === row._id} onClick={() => process(row)} className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                        {busyId === row._id ? "Submitting…" : "Transfer balance"}
                      </button>
                    ) : <span className="text-xs text-slate-400">{row.attempts?.length ? `${row.attempts.length} attempt(s)` : "—"}</span>}
                  </td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && <tr><td colSpan="7" className="px-4 py-12 text-center text-slate-500">No room reservation settlement records found.</td></tr>}
          </tbody>
        </table>
        {loading && <p className="p-6 text-center text-sm text-slate-500">Loading room settlements…</p>}
      </section>
    </main>
  );
}
