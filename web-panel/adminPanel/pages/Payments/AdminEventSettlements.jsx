import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Filter,
  RefreshCw,
  Store,
  XCircle,
} from "lucide-react";
import {
  approveEventSettlementApi,
  cancelEventSettlementApi,
  getAdminEventSettlementsApi,
  processEventSettlementApi,
} from "../../../src/api/adminApi";
import {
  AdminConfirmDialog,
  AdminPageHeader,
  fmBtnPrimary,
} from "../../components/ui/AdminUI";

const runtimeNonce =
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const formatPaise = (value) =>
  `₹${(Number(value || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const parseRupeesToPaise = (value) => {
  const match = String(value).trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return NaN;
  const fraction = (match[2] || "").padEnd(2, "0");
  const paise = Number(match[1]) * 100 + Number(fraction);
  return Number.isSafeInteger(paise) ? paise : NaN;
};

const statusClass = {
  pending: "bg-amber-50 text-amber-700",
  approved: "bg-blue-50 text-blue-700",
  processing: "bg-violet-50 text-violet-700",
  completed: "bg-emerald-50 text-emerald-700",
  failed: "bg-red-50 text-red-700",
  cancelled: "bg-slate-100 text-slate-600",
};

export default function AdminEventSettlements() {
  const idempotencyNamespace = useId();
  const idempotencyCounter = useRef(0);
  const [settlements, setSettlements] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [amountInputs, setAmountInputs] = useState({});
  const [transferKeys, setTransferKeys] = useState({});
  const [expandedId, setExpandedId] = useState("");
  const [page, setPage] = useState(1);
  const [confirmAction, setConfirmAction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSettlements = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getAdminEventSettlementsApi({
        page,
        ...(status ? { status } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(vendorId.trim() ? { vendorId: vendorId.trim() } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      });
      const rows = response?.data?.settlements || [];
      setSettlements(rows);
      setPagination(response?.data?.pagination || null);
      setAmountInputs((current) => {
        const next = { ...current };
        for (const row of rows) {
          if (next[row._id] === undefined) {
            next[row._id] = (Number(row.remainingSettlementPaise || 0) / 100).toFixed(2);
          }
        }
        return next;
      });
      setTransferKeys((current) => {
        const next = { ...current };
        for (const row of rows) {
          if (row.status !== "processing") delete next[row._id];
        }
        return next;
      });
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Could not load event settlement records.",
      );
    } finally {
      setLoading(false);
    }
  }, [status, paymentStatus, vendorId, startDate, endDate, page]);

  useEffect(() => {
    Promise.resolve().then(loadSettlements);
  }, [loadSettlements]);

  const runAction = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      let response;
      if (action.kind === "approve") {
        response = await approveEventSettlementApi(action.id);
      } else if (action.kind === "cancel") {
        response = await cancelEventSettlementApi(action.id);
      } else {
        response = await processEventSettlementApi(
          action.id,
          action.amountPaise,
          action.idempotencyKey,
        );
      }
      setSuccess(response?.message || "Event settlement updated.");
      await loadSettlements();
    } catch (requestError) {
      const message =
        requestError?.response?.data?.message ||
        "Event settlement action failed.";
      await loadSettlements();
      setError(
        message,
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmSettlement = (row, kind) => {
    const amountPaise = parseRupeesToPaise(amountInputs[row._id]);
    if (
      kind === "process" &&
      (!Number.isSafeInteger(amountPaise) ||
        amountPaise < 1 ||
        amountPaise > row.remainingSettlementPaise)
    ) {
      setError("Enter a positive amount no greater than the remaining balance.");
      return;
    }
    let idempotencyKey;
    if (kind === "process") {
      idempotencyKey = transferKeys[row._id];
      if (!idempotencyKey) {
        idempotencyCounter.current += 1;
        idempotencyKey = `${runtimeNonce}:${idempotencyNamespace}:${idempotencyCounter.current}`;
      }
    }
    if (kind === "process" && !transferKeys[row._id]) {
      setTransferKeys((current) => ({ ...current, [row._id]: idempotencyKey }));
    }
    setConfirmAction({ kind, id: row._id, amountPaise, idempotencyKey });
  };

  return (
    <main className="mx-auto max-w-[1600px] space-y-5">
      <AdminPageHeader
        badge="Event Finance"
        icon={CircleDollarSign}
        title="Event Advance Settlements"
        subtitle="Review completed events, inspect immutable advance snapshots, and process full or partial vendor settlements."
        actions={
          <button
            type="button"
            onClick={loadSettlements}
            className={fmBtnPrimary}
            disabled={loading || busy}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <XCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {success && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {success}
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <span className="text-slate-500">
            Page {pagination.page} of {pagination.pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.pages || loading}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {Object.keys(statusClass).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Payment status
          <select
            value={paymentStatus}
            onChange={(event) => {
              setPaymentStatus(event.target.value);
              setPage(1);
            }}
            className="block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All payments</option>
            <option value="paid">Paid</option>
            <option value="partially_refunded">Partially refunded</option>
            <option value="refunded">Refunded</option>
            <option value="failed">Failed</option>
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          Vendor ID
          <input
            value={vendorId}
            onChange={(event) => {
              setVendorId(event.target.value);
              setPage(1);
            }}
            className="block w-64 rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Filter by vendor"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          From
          <input
            type="date"
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              setPage(1);
            }}
            className="block rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          To
          <input
            type="date"
            value={endDate}
            onChange={(event) => {
              setEndDate(event.target.value);
              setPage(1);
            }}
            className="block rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-slate-500">
          <Filter className="h-3.5 w-3.5" />
          {pagination?.total ?? settlements.length} record(s)
        </span>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-12 text-center text-sm text-slate-500">
          Loading event settlement ledger…
        </div>
      ) : settlements.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-12 text-center">
          <Store className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-semibold text-slate-700">No event settlements match these filters.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-slate-50 text-left text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Event / References</th>
                <th className="px-4 py-3 text-right">Gross advance</th>
                <th className="px-4 py-3 text-right">Commission</th>
                <th className="px-4 py-3 text-right">Refund</th>
                <th className="px-4 py-3 text-right">Remaining</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {settlements.map((row) => {
                const event = row.eventBookingId || {};
                const canApprove =
                  ["pending", "failed"].includes(row.status) &&
                  event.status === "completed" &&
                  row.remainingSettlementPaise > 0;
                const canCancel =
                  ["pending", "approved"].includes(row.status) &&
                  row.settledAmountPaise === 0;
                return (
                  <Fragment key={row._id}>
                    <tr className="align-top">
                      <td className="px-4 py-4">
                        <div className="font-bold text-slate-800">
                          {event.customEventType || event.eventType || "Event"}
                        </div>
                        <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {event.dateKey || "Date unavailable"} {event.startTime || ""}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          Vendor: {row.vendorId?.businessName || String(row.vendorId || "—")}
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-slate-400">
                          Booking {String(row.eventBookingId?._id || row.eventBookingId).slice(-10)}
                          {" · "}Payment {row.razorpayPaymentId}
                        </div>
                        <div className="mt-1 text-[10px] capitalize text-slate-500">
                          Payment {row.financialSnapshot?.paymentStatus || "unknown"} · Refund{" "}
                          {row.financialSnapshot?.refundStatus || "none"}
                        </div>
                        <button
                          type="button"
                          className="mt-2 text-xs font-semibold text-orange-700 hover:text-orange-800"
                          onClick={() =>
                            setExpandedId(expandedId === row._id ? "" : row._id)
                          }
                        >
                          {expandedId === row._id ? "Hide details" : "Commission and transfer details"}
                        </button>
                      </td>
                      <td className="px-4 py-4 text-right font-semibold">
                        {formatPaise(row.grossAmountPaise)}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div>{formatPaise(row.commissionPaise)}</div>
                        <div className="text-[10px] text-slate-400">
                          {row.commissionType === "percentage"
                            ? `${(Number(row.commissionRateBps || 0) / 100).toFixed(2)}%`
                            : `Fixed ${formatPaise(row.commissionFixedPaise)}`}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right text-red-700">
                        {formatPaise(row.refundAmountPaise)}
                      </td>
                      <td className="px-4 py-4 text-right font-bold text-slate-900">
                        {formatPaise(row.remainingSettlementPaise)}
                      </td>
                      <td className="px-4 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${statusClass[row.status] || "bg-slate-100 text-slate-600"}`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="flex min-w-48 flex-col items-end gap-2">
                          {canApprove && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => confirmSettlement(row, "approve")}
                              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                            >
                              Approve
                            </button>
                          )}
                          {row.status === "approved" && (
                            <div className="flex items-center gap-2">
                              <input
                                aria-label="Settlement amount in rupees"
                                type="number"
                                min="0.01"
                                step="0.01"
                                max={(row.remainingSettlementPaise / 100).toFixed(2)}
                                value={amountInputs[row._id] ?? ""}
                                onChange={(event) =>
                                  setAmountInputs((current) => ({
                                    ...current,
                                    [row._id]: event.target.value,
                                  }))
                                }
                                className="w-24 rounded-md border border-slate-200 px-2 py-1 text-right text-xs"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => confirmSettlement(row, "process")}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                              >
                                Transfer
                              </button>
                            </div>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => confirmSettlement(row, "cancel")}
                              className="text-xs font-semibold text-red-600 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedId === row._id && (
                      <tr>
                        <td colSpan={7} className="bg-slate-50 px-5 py-4">
                          <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                              <span className="text-slate-500">Configuration version</span>
                              <p className="font-bold">
                                {row.financialSnapshot?.configurationVersion || "Legacy snapshot"}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-500">Vendor payable snapshot</span>
                              <p className="font-bold">{formatPaise(row.vendorPayablePaise)}</p>
                            </div>
                            <div>
                              <span className="text-slate-500">Refund deduction from vendor</span>
                              <p className="font-bold">{formatPaise(row.vendorRefundAmountPaise)}</p>
                            </div>
                            <div>
                              <span className="text-slate-500">Tax / additional charges</span>
                              <p className="font-bold">
                                {formatPaise(row.taxPaise)} / {formatPaise(row.additionalChargesPaise)}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-500">Settled to date</span>
                              <p className="font-bold">{formatPaise(row.settledAmountPaise)}</p>
                            </div>
                            <div>
                              <span className="text-slate-500">Customer reference</span>
                              <p className="font-bold">
                                {row.customerId?.email || String(row.customerId || "—")}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 border-t border-slate-200 pt-3">
                            <p className="mb-2 font-bold text-slate-700">Transfer history</p>
                            {row.attempts?.length ? (
                              <div className="space-y-1">
                                {row.attempts.map((attempt) => (
                                  <div
                                    key={String(attempt.attemptId)}
                                    className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-600"
                                  >
                                    <span>
                                      {attempt.referenceId} · {attempt.status} · {formatPaise(attempt.amountPaise)}
                                    </span>
                                    <span>
                                      {attempt.transferId || "Provider reference pending"}
                                      {attempt.failureReason ? ` — ${attempt.failureReason}` : ""}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-slate-500">No transfer attempts.</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AdminConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={runAction}
        title={
          confirmAction?.kind === "process"
            ? "Initiate event settlement transfer?"
            : confirmAction?.kind === "approve"
              ? "Approve event settlement?"
              : "Cancel event settlement?"
        }
        message={
          confirmAction?.kind === "process"
            ? `A transfer of ${formatPaise(confirmAction.amountPaise)} will be submitted. Provider confirmation is required before marking it paid.`
            : "This action will be recorded in the financial audit log."
        }
        confirmLabel={
          confirmAction?.kind === "process"
            ? "Initiate transfer"
            : confirmAction?.kind === "approve"
              ? "Approve"
              : "Cancel settlement"
        }
        tone={confirmAction?.kind === "approve" ? "default" : "danger"}
      />
    </main>
  );
}
