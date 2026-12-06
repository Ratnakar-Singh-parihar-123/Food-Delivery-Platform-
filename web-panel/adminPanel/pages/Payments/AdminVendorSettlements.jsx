import { useEffect, useState, useCallback } from "react";
import {
  RefreshCw,
  Store,
  Filter,
  CheckCircle,
  RotateCw,
  XCircle,
} from "lucide-react";
import {
  getVendorSettlements,
  processVendorSettlement,
  reconcileVendorSettlement,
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

  const loadSettlements = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = {};
      if (statusFilter) params.status = statusFilter;
      const response = await getVendorSettlements(params);
      setSettlements(response?.data?.settlements || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load settlements");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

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
          <button onClick={loadSettlements} className={fmBtnPrimary}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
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
      <AdminConfirmDialog
        open={Boolean(settlementConfirm)}
        onClose={() => setSettlementConfirm(null)}
        onConfirm={confirmProcessSettlement}
        title="Process settlement"
        message="Submit this settlement for provider processing?"
        confirmLabel="Process settlement"
        tone="danger"
      />
    </div>
  );
};

export default AdminVendorSettlements;
