import React, { useEffect, useState, useCallback } from "react";
import {
  RefreshCw,
  Truck,
  IndianRupee,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  LoaderCircle,
  Calendar,
} from "lucide-react";
import {
  confirmRiderCashRemittance,
  getRiderCashRemittances,
  getRiderPayouts,
  approveRiderPayout,
  rejectRiderCashRemittance,
} from "../../../src/api/adminApi";
import {
  AdminPageHeader,
  fmBtnPrimary,
  AdminConfirmDialog,
} from "../../components/ui/AdminUI";

const AdminRiderPayouts = () => {
  const [payouts, setPayouts] = useState([]);
  const [remittances, setRemittances] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [riderFilter, setRiderFilter] = useState("");
  const [payoutConfirm, setPayoutConfirm] = useState(null);

  const loadPayouts = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (riderFilter) params.riderId = riderFilter;
      const [response, cashResponse] = await Promise.all([
        getRiderPayouts(params),
        getRiderCashRemittances(params),
      ]);
      setPayouts(response?.data?.payouts || []);
      setRemittances(cashResponse?.data?.remittances || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load rider payouts");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, riderFilter]);

  useEffect(() => {
    loadPayouts();
  }, [loadPayouts]);

  const handleApprove = async (payoutId) => {
    setPayoutConfirm({ type: "approve", id: payoutId });
  };

  const confirmApprove = async () => {
    if (!payoutConfirm) return;
    const payoutId = payoutConfirm.id;
    setPayoutConfirm(null);
    try {
      await approveRiderPayout(payoutId);
      setSuccess("Rider payout approved; provider confirmation is still required");
      loadPayouts();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to approve payout");
    }
  };

  const handleConfirmRemittance = async (remittanceId) => {
    setPayoutConfirm({ type: "remittance", id: remittanceId });
  };

  const confirmRemittance = async () => {
    if (!payoutConfirm) return;
    const remittanceId = payoutConfirm.id;
    setPayoutConfirm(null);
    try {
      await confirmRiderCashRemittance(remittanceId);
      setSuccess("Rider cash remittance confirmed");
      loadPayouts();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to confirm cash remittance");
    }
  };

  const handleRejectRemittance = async (remittanceId) => {
    setPayoutConfirm({ type: "reject-remittance", id: remittanceId });
  };

  const confirmRejectRemittance = async (reason) => {
    if (!payoutConfirm) return;
    const remittanceId = payoutConfirm.id;
    setPayoutConfirm(null);
    try {
      await rejectRiderCashRemittance(remittanceId, reason.trim());
      setSuccess("Rider cash remittance rejected");
      loadPayouts();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to reject cash remittance");
    }
  };

  const formatCurrency = (value) => {
    const amount = Number(value || 0) / 100;
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (date) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const statusColors = {
    pending: "bg-yellow-100 text-yellow-700",
    approved: "bg-blue-100 text-blue-700",
    processing: "bg-purple-100 text-purple-700",
    paid: "bg-emerald-100 text-emerald-700",
    failed: "bg-red-100 text-red-700",
    cancelled: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      {/* ─── HEADER ─────────────────────────────────────────── */}
      <AdminPageHeader
        badge="Rider Finance"
        icon={Truck}
        title="Rider Finance"
        subtitle="Review weekly payout records and verify rider cash remittances."
        actions={
          <button onClick={loadPayouts} className={fmBtnPrimary}>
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
          <option value="approved">Approved</option>
          <option value="processing">Processing</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <input
          type="text"
          placeholder="Rider ID"
          value={riderFilter}
          onChange={(e) => setRiderFilter(e.target.value)}
          className="w-40 px-4 py-2 text-sm bg-white border border-gray-200 rounded-lg outline-none focus:border-orange-400"
        />
        <span className="ml-auto text-sm text-gray-400">
          {payouts.length} payout{payouts.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* ─── CONTENT ────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-bold text-gray-900">Cash remittances</h2>
          <p className="mt-1 text-sm text-gray-500">Confirm physical cash only after it has been received and reconciled.</p>
        </div>
        {remittances.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">No cash remittances found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 text-left">Rider</th>
                  <th className="px-5 py-3 text-left">Submitted</th>
                  <th className="px-5 py-3 text-left">Reference</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {remittances.map((item) => (
                  <tr key={item._id}>
                    <td className="px-5 py-3">{item.riderId?.firstName} {item.riderId?.lastName} · {item.riderId?.phone}</td>
                    <td className="px-5 py-3">{formatDate(item.createdAt)}</td>
                    <td className="px-5 py-3">{item.reference || "—"}</td>
                    <td className="px-5 py-3 text-right font-semibold">{formatCurrency(item.amountPaise)}</td>
                    <td className="px-5 py-3 capitalize">{item.status}</td>
                    <td className="px-5 py-3 text-right">
                      {item.status === "pending" ? (
                        <div className="flex justify-end gap-2">
                          <button onClick={() => handleConfirmRemittance(item._id)} className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white">Confirm</button>
                          <button onClick={() => handleRejectRemittance(item._id)} className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">Reject</button>
                        </div>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-orange-200 rounded-full animate-spin border-t-orange-500" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Truck className="w-6 h-6 text-orange-500" />
            </div>
          </div>
        </div>
      ) : payouts.length === 0 ? (
        <div className="py-12 text-center bg-white border border-gray-200 rounded-2xl">
          <Truck className="w-12 h-12 mx-auto text-gray-300" />
          <h3 className="mt-4 text-lg font-black text-gray-800">
            No rider payouts found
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
                    Rider
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-left text-gray-500 uppercase">
                    Period
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Gross
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Adjustments
                  </th>
                  <th className="px-5 py-4 text-xs font-bold tracking-wider text-right text-gray-500 uppercase">
                    Net Payable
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
                {payouts.map((item) => (
                  <tr
                    key={item._id}
                    className="transition hover:bg-orange-50/30"
                  >
                    <td className="px-5 py-4 font-medium text-gray-800">
                      {`${item.riderId?.firstName || ""} ${item.riderId?.lastName || ""}`.trim() ||
                        item.riderId?.phone ||
                        "N/A"}
                    </td>
                    <td className="px-5 py-4 text-xs text-gray-600">
                      {item.periodStart && formatDate(item.periodStart)} —{" "}
                      {item.periodEnd && formatDate(item.periodEnd)}
                    </td>
                    <td className="px-5 py-4 text-right text-gray-800">
                      {formatCurrency(item.grossEarnings)}
                    </td>
                    <td className="px-5 py-4 text-right text-gray-800">
                      {formatCurrency(item.adjustments)}
                    </td>
                    <td className="px-5 py-4 font-bold text-right text-gray-900">
                      {formatCurrency(item.netPayable)}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold ${statusColors[item.status] || "bg-gray-100"}`}
                      >
                        {item.status?.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      {item.status === "pending" ? (
                        <button
                          onClick={() => handleApprove(item._id)}
                          className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition"
                        >Approve</button>
                      ) : item.status === "approved" ? (
                        <span className="text-xs text-gray-500">
                          Payout provider unavailable
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <AdminConfirmDialog
        open={Boolean(payoutConfirm)}
        onClose={() => setPayoutConfirm(null)}
        onConfirm={(reason) => {
          if (payoutConfirm?.type === "approve") confirmApprove();
          if (payoutConfirm?.type === "remittance") confirmRemittance();
          if (payoutConfirm?.type === "reject-remittance") confirmRejectRemittance(reason);
        }}
        title={
          payoutConfirm?.type === "reject-remittance"
            ? "Reject remittance"
            : payoutConfirm?.type === "remittance"
              ? "Confirm remittance"
              : "Approve rider payout"
        }
        message={
          payoutConfirm?.type === "reject-remittance"
            ? "Provide a clear reason for rejecting this cash remittance."
            : payoutConfirm?.type === "remittance"
              ? "Confirm that this rider has remitted the recorded cash?"
              : "Approve this weekly payout for provider processing?"
        }
        confirmLabel={
          payoutConfirm?.type === "reject-remittance"
            ? "Reject remittance"
            : payoutConfirm?.type === "remittance"
              ? "Confirm remittance"
              : "Approve payout"
        }
        tone="danger"
        requireInput={payoutConfirm?.type === "reject-remittance"}
        inputLabel="Rejection reason"
        inputPlaceholder="Enter a reason with at least five characters"
      />
    </div>
  );
};

export default AdminRiderPayouts;
