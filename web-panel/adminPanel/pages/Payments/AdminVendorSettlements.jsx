import { useEffect, useState, useCallback } from "react";
import {
  RefreshCw,
  Store,
  Filter,
  CheckCircle,
  RotateCw,
  XCircle,
  Download,
  CalendarDays,
} from "lucide-react";
import {
  getVendorSettlements,
  processVendorSettlement,
  reconcileVendorSettlement,
  getWeeklyVendorSettlements,
  generateWeeklyVendorSettlements,
  processWeeklyVendorSettlement,
  reconcileWeeklyVendorSettlement,
  downloadWeeklyVendorSettlementReport,
  getVendorSettlementPreferences,
  updateAdminVendorSettlementPreference,
} from "../../../src/api/adminApi";
import {
  AdminPageHeader,
  fmBtnPrimary,
  AdminConfirmDialog,
} from "../../components/ui/AdminUI";

const AdminVendorSettlements = () => {
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [settlementConfirm, setSettlementConfirm] = useState(null);
  const [weeklyConfirm, setWeeklyConfirm] = useState(null);
  const [weeklySettlements, setWeeklySettlements] = useState([]);
  const [weeklyStatusFilter, setWeeklyStatusFilter] = useState("");
  const [vendorPreferences, setVendorPreferences] = useState([]);
  const [selectedPreferenceVendor, setSelectedPreferenceVendor] = useState("");
  const [selectedPreference, setSelectedPreference] = useState("inherit");
  const [preferenceReason, setPreferenceReason] = useState("");
  const [savingPreference, setSavingPreference] = useState(false);
  const [generatingWeekly, setGeneratingWeekly] = useState(false);

  const loadSettlements = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = {};
      if (statusFilter) params.status = statusFilter;
      const weeklyParams = {};
      if (weeklyStatusFilter) weeklyParams.status = weeklyStatusFilter;
      const [response, weeklyResponse, preferenceResponse] = await Promise.all([
        getVendorSettlements(params),
        getWeeklyVendorSettlements(weeklyParams),
        getVendorSettlementPreferences(),
      ]);
      setSettlements(response?.data?.settlements || []);
      setWeeklySettlements(weeklyResponse?.data?.settlements || []);
      const preferences = preferenceResponse?.data?.preferences || [];
      setVendorPreferences(preferences);
      setSelectedPreferenceVendor((current) =>
        current || String(preferences[0]?.vendorId || ""),
      );
      if (!selectedPreferenceVendor && preferences[0]) {
        setSelectedPreference(preferences[0].preference || "inherit");
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load settlements");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, weeklyStatusFilter, selectedPreferenceVendor]);

  useEffect(() => {
    Promise.resolve().then(loadSettlements);
  }, [loadSettlements]);

  const handleProcess = async (settlementId) => {
    setSettlementConfirm(settlementId);
  };

  const confirmProcessSettlement = async () => {
    if (!settlementConfirm) return;
    const settlementId = settlementConfirm;
    setSettlementConfirm(null);
    try {
      const response = await processVendorSettlement(settlementId);
      setSuccess(
        response?.message ||
          "Settlement request submitted; provider confirmation is pending.",
      );
      loadSettlements();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to process settlement");
      setTimeout(() => setError(""), 3000);
    }
  };

  const saveVendorPreference = async () => {
    if (!selectedPreferenceVendor || preferenceReason.trim().length < 3) {
      setError("Select a vendor and enter a reason for the preference change.");
      return;
    }
    setSavingPreference(true);
    setError("");
    try {
      await updateAdminVendorSettlementPreference(
        selectedPreferenceVendor,
        selectedPreference,
        preferenceReason.trim(),
      );
      setPreferenceReason("");
      setSuccess("Vendor payment preference saved for future settlement records.");
      await loadSettlements();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update vendor preference");
    } finally {
      setSavingPreference(false);
    }
  };

  const generateWeeklyBatches = async () => {
    setGeneratingWeekly(true);
    setError("");
    try {
      const response = await generateWeeklyVendorSettlements();
      setSuccess(response?.message || "Weekly settlement generation completed.");
      await loadSettlements();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to generate weekly settlements");
    } finally {
      setGeneratingWeekly(false);
    }
  };

  const confirmProcessWeeklySettlement = async () => {
    if (!weeklyConfirm) return;
    const settlementId = weeklyConfirm;
    setWeeklyConfirm(null);
    try {
      const response = await processWeeklyVendorSettlement(settlementId);
      setSuccess(response?.message || "Weekly payout submitted; awaiting provider confirmation.");
      await loadSettlements();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to process weekly payout");
    }
  };

  const reconcileWeekly = async (settlementId) => {
    try {
      const response = await reconcileWeeklyVendorSettlement(settlementId);
      setSuccess(response?.message || "Weekly payout reconciled with RazorpayX.");
      await loadSettlements();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to reconcile weekly payout");
    }
  };

  const downloadReport = async (settlementId) => {
    try {
      const blob = await downloadWeeklyVendorSettlementReport(settlementId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `weekly-vendor-settlement-${settlementId}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to download settlement report");
    }
  };

  const handleReconcile = async (settlementId) => {
    try {
      const response = await reconcileVendorSettlement(settlementId);
      setSuccess(response?.message || "Settlement reconciliation completed.");
      await loadSettlements();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(
        err?.response?.data?.message || "Failed to reconcile settlement",
      );
      setTimeout(() => setError(""), 4000);
    }
  };

  const formatCurrency = (value) => {
    const amount = Number(value || 0);
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const statusColors = {
    pending: "bg-yellow-100 text-yellow-700",
    eligible: "bg-green-100 text-green-700",
    batched: "bg-indigo-100 text-indigo-700",
    processing: "bg-blue-100 text-blue-700",
    paid: "bg-emerald-100 text-emerald-700",
    failed: "bg-red-100 text-red-700",
    held: "bg-gray-100 text-gray-700",
    reversed: "bg-purple-100 text-purple-700",
    partially_reversed: "bg-fuchsia-100 text-fuchsia-700",
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      {/* ─── HEADER ─────────────────────────────────────────── */}
      <AdminPageHeader
        badge="Vendor Finance"
        icon={Store}
        title="Vendor Settlements"
        subtitle="Manage and process settlements for completed orders."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={generateWeeklyBatches}
              disabled={generatingWeekly}
              className={fmBtnPrimary}
            >
              <CalendarDays className="h-4 w-4" />
              {generatingWeekly ? "Generating…" : "Generate due weekly batches"}
            </button>
            <button onClick={loadSettlements} className={fmBtnPrimary}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        }
      />

      {/* ─── ALERTS ──────────────────────────────────────────── */}
      {success && (
        <div className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-green-700 border border-green-200 rounded-xl bg-green-50 animate-in fade-in slide-in-from-top-2">
          <CheckCircle className="w-4 h-4 text-green-500" />
          {success}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-red-600 border border-red-200 rounded-xl bg-red-50 animate-in fade-in slide-in-from-top-2">
          <XCircle className="w-4 h-4 text-red-500" />
          {error}
        </div>
      )}

      <section className="grid gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm lg:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="font-bold text-gray-900">Vendor payment preference</h2>
          <p className="mt-1 text-xs text-gray-500">
            Preference changes are effective for settlement records created after the change. Existing records stay unchanged.
          </p>
          <label className="mt-4 block text-xs font-semibold text-gray-600">
            Vendor
            <select
              value={selectedPreferenceVendor}
              onChange={(event) => {
                const vendorId = event.target.value;
                const vendor = vendorPreferences.find(
                  (item) => String(item.vendorId) === vendorId,
                );
                setSelectedPreferenceVendor(vendorId);
                setSelectedPreference(vendor?.preference || "inherit");
              }}
              className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">Select vendor</option>
              {vendorPreferences.map((item) => (
                <option key={item.vendorId} value={item.vendorId}>
                  {item.businessName}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block text-xs font-semibold text-gray-600">
            Settlement mode
            <select
              value={selectedPreference}
              onChange={(event) => setSelectedPreference(event.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="inherit">Use platform default</option>
              <option value="per_order">Per order</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
          <label className="mt-3 block text-xs font-semibold text-gray-600">
            Change reason
            <input
              value={preferenceReason}
              onChange={(event) => setPreferenceReason(event.target.value)}
              maxLength={500}
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm"
              placeholder="Required for audit history"
            />
          </label>
          <button
            type="button"
            onClick={saveVendorPreference}
            disabled={savingPreference || !selectedPreferenceVendor}
            className="mt-3 rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {savingPreference ? "Saving…" : "Save preference"}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-gray-500">
                <th className="py-2 pr-3">Vendor</th>
                <th className="py-2 pr-3">Selected</th>
                <th className="py-2 pr-3">Effective</th>
                <th className="py-2">Effective date</th>
                <th className="py-2">Next weekly cutoff</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {vendorPreferences.slice(0, 8).map((item) => (
                <tr key={item.vendorId}>
                  <td className="py-2 pr-3 font-semibold">{item.businessName}</td>
                  <td className="py-2 pr-3 capitalize">{item.preference.replace("_", " ")}</td>
                  <td className="py-2 pr-3 capitalize">{item.effectiveFrequency.replace("_", " ")}</td>
                  <td className="py-2 text-xs text-gray-500">
                    {item.effectiveAt ? new Date(item.effectiveAt).toLocaleString() : "—"}
                  </td>
                  <td className="py-2 text-xs text-gray-500">
                    {item.nextSettlementAt
                      ? new Date(item.nextSettlementAt).toLocaleString()
                      : "Per-order mode"}
                  </td>
                </tr>
              ))}
              {!vendorPreferences.length && (
                <tr><td className="py-4 text-gray-500" colSpan={5}>No approved vendors found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ─── FILTERS ────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-4 p-4 bg-white border border-gray-200 shadow-sm rounded-2xl">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <span className="text-sm font-medium text-gray-600">Filter:</span>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2 text-sm bg-white border border-gray-200 rounded-lg outline-none focus:border-orange-400"
        >
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="eligible">Eligible</option>
          <option value="batched">In weekly batch</option>
          <option value="processing">Processing</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
          <option value="held">Held</option>
          <option value="reversed">Reversed</option>
          <option value="partially_reversed">Partially reversed</option>
        </select>
        <span className="ml-auto text-sm text-gray-400">
          {settlements.length} settlement{settlements.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* ─── CONTENT ────────────────────────────────────────── */}
      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-orange-200 rounded-full animate-spin border-t-orange-500" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Store className="w-6 h-6 text-orange-500" />
            </div>
          </div>
        </div>
      ) : settlements.length === 0 ? (
        <div className="py-12 text-center bg-white border border-gray-200 rounded-2xl">
          <Store className="w-12 h-12 mx-auto text-gray-300" />
          <h3 className="mt-4 text-lg font-black text-gray-800">
            No settlements found
          </h3>
          <p className="mt-2 text-sm text-gray-400">
            Try changing your filter or refresh the page.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden bg-white border border-gray-200 shadow-sm rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-gray-100 bg-gray-50/50">
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-left text-gray-500 uppercase">
                    Vendor / Tiffin House
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-left text-gray-500 uppercase">
                    Order
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Gross
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Commission
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Gateway fees
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Net Payable
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-left text-gray-500 uppercase">
                    Transfer reference
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-center text-gray-500 uppercase">
                    Status
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {settlements.map((item) => (
                  <tr
                    key={item._id}
                    className="transition hover:bg-orange-50/30"
                  >
                    <td className="px-5 py-4 font-medium text-gray-800">
                      {item.vendorId?.businessName || "N/A"}
                      {item.vendorType === "tiffinHouse" && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Tiffin House
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-gray-600">
                      <span className="font-mono text-xs">
                        {item.orderId?._id?.slice(-8) || "N/A"}
                      </span>
                      <span className="mt-1 block text-[10px] font-semibold uppercase text-slate-400">
                        {item.settlementFrequency === "weekly" ? "Weekly batch" : "Per order"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right text-gray-800">
                      {formatCurrency(item.grossAmount)}
                    </td>
                    <td className="px-5 py-4 text-right text-gray-800">
                      {formatCurrency(item.commission)}
                    </td>
                    <td className="px-5 py-4 text-right text-gray-800">
                      {formatCurrency(
                        Number(item.gatewayFeePaise || 0) / 100 +
                          (item.attempts || []).reduce(
                            (sum, attempt) =>
                              sum + Number(attempt.routeFeePaise || 0) / 100,
                            0,
                          ),
                      )}
                    </td>
                    <td className="px-5 py-4 font-bold text-right text-gray-900">
                      {formatCurrency(
                        item.netPayablePaise == null
                          ? item.netPayable
                          : item.netPayablePaise / 100,
                      )}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-gray-600">
                      {item.transferId ||
                        item.attempts?.at(-1)?.transferId ||
                        "Not assigned"}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold ${statusColors[item.status] || "bg-gray-100"}`}
                      >
                        {item.status?.toUpperCase()}
                        {(item.failureReason || item.holdCode) && (
                          <span className="mt-1 block max-w-48 text-[10px] font-normal normal-case text-gray-500">
                            {item.failureReason || item.holdCode}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        {["eligible", "failed", "held"].includes(item.status) && (
                          <button
                            onClick={() => handleProcess(item._id)}
                            className="px-3 py-1.5 text-xs font-bold text-white bg-orange-500 rounded-lg hover:bg-orange-600 transition"
                          >
                            {item.status === "failed" ? "Retry" : "Process"}
                          </button>
                        )}
                        {[
                          "processing",
                          "paid",
                          "reversed",
                          "partially_reversed",
                        ].includes(item.status) && (
                          <button
                            onClick={() => handleReconcile(item._id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition"
                          >
                            <RotateCw className="h-3 w-3" />
                            Reconcile
                          </button>
                        )}
                        {![
                          "eligible",
                          "failed",
                          "held",
                          "processing",
                          "paid",
                          "reversed",
                          "partially_reversed",
                        ].includes(item.status) && (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-gray-900">Weekly settlements</h2>
            <p className="mt-1 text-xs text-gray-500">
              Batch creation is ledger-backed. Payouts remain pending until RazorpayX confirms processing.
            </p>
          </div>
          <select
            value={weeklyStatusFilter}
            onChange={(event) => setWeeklyStatusFilter(event.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All weekly statuses</option>
            {["eligible", "processing", "paid", "failed", "held", "reversed"].map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </div>
        {weeklySettlements.length ? (
          <div className="space-y-3">
            {weeklySettlements.map((batch) => (
              <article key={batch._id} className="rounded-xl border border-gray-100 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-gray-900">
                      {batch.vendorId?.businessName || "Vendor"}
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      {new Date(batch.periodStart).toLocaleString()} – {new Date(batch.periodEnd).toLocaleString()}
                      {" · "}{batch.orderBreakdown?.length || 0} order(s)
                    </p>
                    <p className="mt-1 font-mono text-xs text-gray-600">
                      {batch.providerReference || "Payout not initiated"}
                      {batch.providerPayoutId ? ` · ${batch.providerPayoutId}` : ""}
                      {batch.providerUtr ? ` · UTR ${batch.providerUtr}` : ""}
                      {batch.bankAccountLast4 ? ` · Bank ****${batch.bankAccountLast4}` : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${statusColors[batch.status] || "bg-gray-100 text-gray-700"}`}>
                    {batch.status}
                  </span>
                </div>
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
                  <div>Gross <strong className="block text-sm">{formatCurrency(batch.grossAmountPaise / 100)}</strong></div>
                  <div>Commission <strong className="block text-sm">{formatCurrency(batch.commissionPaise / 100)}</strong></div>
                  <div>Refunds <strong className="block text-sm">{formatCurrency(batch.refundAdjustmentPaise / 100)}</strong></div>
                  <div>Adjustments <strong className="block text-sm">{formatCurrency(batch.otherAdjustmentPaise / 100)}</strong></div>
                  <div>Net payable <strong className="block text-sm">{formatCurrency(batch.netPayablePaise / 100)}</strong></div>
                </div>
                {batch.failureReason && (
                  <p className="mt-2 text-xs text-amber-700">{batch.failureReason}</p>
                )}
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-600">
                    Included order breakdown
                  </summary>
                  <div className="mt-2 space-y-1">
                    {(batch.orderBreakdown || []).map((item) => (
                      <p key={item.settlementId} className="text-xs text-gray-600">
                        Order {item.orderId?.orderNumber || String(item.orderId?._id || item.orderId).slice(-8)}
                        {" · Gross "}{formatCurrency(item.grossAmountPaise / 100)}
                        {" · Commission "}{formatCurrency(item.commissionPaise / 100)}
                        {" · Refund "}{formatCurrency(item.refundAdjustmentPaise / 100)}
                        {" · Net "}{formatCurrency(item.netPayablePaise / 100)}
                      </p>
                    ))}
                  </div>
                </details>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadReport(batch._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
                  >
                    <Download className="h-3 w-3" /> Download report
                  </button>
                  {["eligible", "failed"].includes(batch.status) ||
                  (batch.status === "held" && batch.holdCode === "minimum_payout_threshold") ? (
                    <button
                      type="button"
                      onClick={() => setWeeklyConfirm(batch._id)}
                      className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      {batch.status === "failed" ? "Retry payout" : "Initiate payout"}
                    </button>
                  ) : null}
                  {["processing", "paid"].includes(batch.status) && batch.providerPayoutId && (
                    <button
                      type="button"
                      onClick={() => reconcileWeekly(batch._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
                    >
                      <RotateCw className="h-3 w-3" /> Reconcile provider status
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-gray-50 p-4 text-center text-sm text-gray-500">
            No weekly settlement batches match this status.
          </p>
        )}
      </section>
      <AdminConfirmDialog
        open={Boolean(settlementConfirm)}
        onClose={() => setSettlementConfirm(null)}
        onConfirm={confirmProcessSettlement}
        title="Process settlement"
        message="Submit this settlement for provider processing?"
        confirmLabel="Process settlement"
        tone="danger"
      />
      <AdminConfirmDialog
        open={Boolean(weeklyConfirm)}
        onClose={() => setWeeklyConfirm(null)}
        onConfirm={confirmProcessWeeklySettlement}
        title="Initiate weekly vendor payout"
        message="This action submits a real bank payout through RazorpayX when live credentials and a verified vendor bank account are configured. Continue?"
        confirmLabel="Initiate payout"
        tone="danger"
      />
    </div>
  );
};

export default AdminVendorSettlements;
