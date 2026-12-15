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
  getRiderCashReport,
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
  const [orderFilter, setOrderFilter] = useState("");
  const [depositStatusFilter, setDepositStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [depositPage, setDepositPage] = useState(1);
  const [collectionPage, setCollectionPage] = useState(1);
  const [cashReport, setCashReport] = useState(null);
  const [depositPagination, setDepositPagination] = useState(null);
  const [collectionPagination, setCollectionPagination] = useState(null);
  const [payoutConfirm, setPayoutConfirm] = useState(null);

  const loadPayouts = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (riderFilter) params.riderId = riderFilter;
      const depositParams = { page: depositPage, limit: 25 };
      const reportParams = { page: collectionPage, limit: 25 };
      if (riderFilter) {
        depositParams.riderId = riderFilter;
        reportParams.riderId = riderFilter;
      }
      if (orderFilter) reportParams.orderId = orderFilter;
      if (depositStatusFilter) depositParams.status = depositStatusFilter;
      if (startDate) {
        depositParams.startDate = startDate;
        reportParams.startDate = startDate;
      }
      if (endDate) {
        depositParams.endDate = endDate;
        reportParams.endDate = endDate;
      }
      const [response, cashResponse, reportResponse] = await Promise.all([
        getRiderPayouts(params),
        getRiderCashRemittances(depositParams),
        getRiderCashReport(reportParams),
      ]);
      setPayouts(response?.data?.payouts || []);
      setRemittances(cashResponse?.data?.remittances || []);
      setDepositPagination(cashResponse?.data?.pagination || null);
      setCashReport(reportResponse?.data || null);
      setCollectionPagination(reportResponse?.data?.pagination || null);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load rider payouts");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [
    statusFilter,
    riderFilter,
    orderFilter,
    depositStatusFilter,
    startDate,
    endDate,
    depositPage,
    collectionPage,
  ]);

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

  const confirmRemittance = async (physicallyReceivedPaiseText) => {
    if (!payoutConfirm) return;
    const remittanceId = payoutConfirm.id;
    setPayoutConfirm(null);
    try {
      const remittance = remittances.find((item) => item._id === remittanceId);
      const rupees = Number(physicallyReceivedPaiseText);
      if (!Number.isFinite(rupees) || rupees <= 0) {
        setError("Enter a valid physical cash amount.");
        return;
      }
      const physicallyReceivedPaise = Math.round(rupees * 100);
      if (physicallyReceivedPaise > Number(remittance?.amountPaise || 0) * 2) {
        setError("Physical receipt exceeds a reasonable remittance range.");
        return;
      }
      await confirmRiderCashRemittance(
        remittanceId,
        physicallyReceivedPaise,
      );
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
          onChange={(e) => {
            setRiderFilter(e.target.value);
            setDepositPage(1);
            setCollectionPage(1);
          }}
          className="w-40 px-4 py-2 text-sm bg-white border border-gray-200 rounded-lg outline-none focus:border-orange-400"
        />
        <input
          type="text"
          placeholder="Order ID"
          value={orderFilter}
          onChange={(event) => {
            setOrderFilter(event.target.value);
            setCollectionPage(1);
          }}
          className="w-40 px-4 py-2 text-sm bg-white border border-gray-200 rounded-lg outline-none focus:border-orange-400"
        />
        <label className="flex items-center gap-2 text-xs text-gray-500">
          From
          <input
            type="date"
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              setDepositPage(1);
              setCollectionPage(1);
            }}
            className="rounded-lg border border-gray-200 px-2 py-2"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-gray-500">
          To
          <input
            type="date"
            value={endDate}
            onChange={(event) => {
              setEndDate(event.target.value);
              setDepositPage(1);
              setCollectionPage(1);
            }}
            className="rounded-lg border border-gray-200 px-2 py-2"
          />
        </label>
        <span className="ml-auto text-sm text-gray-400">
          {payouts.length} payout{payouts.length !== 1 ? "s" : ""}
        </span>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["COD collected", cashReport?.summary?.collectedPaise],
          ["COD outstanding", cashReport?.summary?.outstandingPaise],
          ["Pending COD settlement", cashReport?.summary?.pendingDepositPaise],
          ["Completed remittances", cashReport?.summary?.verifiedDepositPaise],
          ["Rejected deposits", cashReport?.summary?.rejectedDepositPaise],
          ["Short cash", cashReport?.summary?.shortDepositPaise],
          ["Excess cash", cashReport?.summary?.excessDepositPaise],
        ].map(([label, amount]) => (
          <article
            key={label}
            className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
              {label}
            </p>
            <p className="mt-2 text-lg font-black text-gray-900">
              {formatCurrency(amount)}
            </p>
          </article>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-bold text-gray-900">Rider-wise COD balance</h2>
            <p className="mt-1 text-xs text-gray-500">
              Totals follow the selected date and rider filters.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 text-left">Rider</th>
                  <th className="px-5 py-3 text-right">Orders</th>
                  <th className="px-5 py-3 text-right">Collected</th>
                  <th className="px-5 py-3 text-right">Outstanding</th>
                  <th className="px-5 py-3 text-right">Short</th>
                  <th className="px-5 py-3 text-right">Excess</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(cashReport?.byRider || []).map((item) => (
                  <tr key={item._id}>
                    <td className="px-5 py-3">
                      {`${item.rider?.firstName || ""} ${item.rider?.lastName || ""}`.trim() ||
                        item.rider?.phone ||
                        String(item._id)}
                    </td>
                    <td className="px-5 py-3 text-right">{item.orderCount}</td>
                    <td className="px-5 py-3 text-right">
                      {formatCurrency(item.collectedPaise)}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">
                      {formatCurrency(item.outstandingPaise)}
                    </td>
                  </tr>
                ))}
                {!cashReport?.byRider?.length && (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-gray-500">
                      No rider COD collections for this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-bold text-gray-900">Date-wise reconciliation</h2>
            <p className="mt-1 text-xs text-gray-500">
              Collections and deposits are grouped by their recorded dates.
            </p>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {(cashReport?.dailyCollections || []).map((day) => {
              const deposits = (cashReport?.dailyDeposits || []).filter(
                (entry) => entry._id.date === day._id,
              );
              return (
                <div
                  key={day._id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-3 text-sm"
                >
                  <span className="font-semibold">{day._id}</span>
                  <span>{day.orders} orders · {formatCurrency(day.amountPaise)} collected</span>
                  <span className="text-xs text-gray-500">
                    {deposits.length
                      ? deposits
                          .map(
                            (entry) =>
                              `${entry._id.status}: ${formatCurrency(entry.amountPaise)}`,
                          )
                          .join(" · ")
                      : "No deposit requests"}
                  </span>
                </div>
              );
            })}
            {!cashReport?.dailyCollections?.length && (
              <p className="px-5 py-6 text-center text-sm text-gray-500">
                No daily reconciliation rows for this filter.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-bold text-gray-900">Vendor-wise COD reconciliation</h2>
          <p className="mt-1 text-xs text-gray-500">
            Rider custody and Admin receipt remain separate from vendor settlement.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-3 text-left">Vendor</th>
                <th className="px-5 py-3 text-right">Collected</th>
                <th className="px-5 py-3 text-right">Rider remitted</th>
                <th className="px-5 py-3 text-right">Admin received</th>
                <th className="px-5 py-3 text-right">Outstanding</th>
                <th className="px-5 py-3 text-right">Vendor payable</th>
                <th className="px-5 py-3 text-right">Vendor settled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(cashReport?.byVendor || []).map((item) => (
                <tr key={item._id}>
                  <td className="px-5 py-3 font-semibold">
                    {item.vendor?.businessName ||
                      `${item.vendor?.ownerFirstName || ""} ${item.vendor?.ownerLastName || ""}`.trim() ||
                      String(item._id)}
                  </td>
                  <td className="px-5 py-3 text-right">{formatCurrency(item.collectedPaise)}</td>
                  <td className="px-5 py-3 text-right">{formatCurrency(item.remittedPaise)}</td>
                  <td className="px-5 py-3 text-right">{formatCurrency(item.adminReceivedPaise)}</td>
                  <td className="px-5 py-3 text-right font-semibold">{formatCurrency(item.outstandingPaise)}</td>
                  <td className="px-5 py-3 text-right text-rose-600">{formatCurrency(item.shortPaise)}</td>
                  <td className="px-5 py-3 text-right text-emerald-600">{formatCurrency(item.excessPaise)}</td>
                  <td className="px-5 py-3 text-right">{formatCurrency(item.vendorPayablePaise)}</td>
                  <td className="px-5 py-3 text-right">{formatCurrency(item.vendorSettledPaise)}</td>
                </tr>
              ))}
              {!cashReport?.byVendor?.length && (
                <tr>
                  <td colSpan={9} className="px-5 py-6 text-center text-gray-500">
                    No vendor COD reconciliation rows for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-bold text-gray-900">Order-wise COD collections</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-3 text-left">Collected</th>
                <th className="px-5 py-3 text-left">Order</th>
                <th className="px-5 py-3 text-left">Rider</th>
                <th className="px-5 py-3 text-right">COD amount</th>
                <th className="px-5 py-3 text-right">Remaining</th>
                <th className="px-5 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(cashReport?.collections || []).map((item) => (
                <tr key={item._id}>
                  <td className="px-5 py-3">{formatDate(item.collectedAt)}</td>
                  <td className="px-5 py-3 font-mono">
                    {item.orderId?.orderNumber || String(item.orderId?._id || item.orderId)}
                  </td>
                  <td className="px-5 py-3">
                    {`${item.riderId?.firstName || ""} ${item.riderId?.lastName || ""}`.trim() ||
                      item.riderId?.phone ||
                      "N/A"}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {formatCurrency(item.amountPaise)}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold">
                    {formatCurrency(item.outstandingPaise)}
                  </td>
                  <td className="px-5 py-3 capitalize">{item.status}</td>
                </tr>
              ))}
              {!cashReport?.collections?.length && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-gray-500">
                    No collections found for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {collectionPagination?.pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-sm">
            <span>
              Page {collectionPagination.page} of {collectionPagination.pages} ·{" "}
              {collectionPagination.total} collections
            </span>
            <div className="flex gap-2">
              <button
                disabled={collectionPage <= 1}
                onClick={() => setCollectionPage((current) => current - 1)}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={collectionPage >= collectionPagination.pages}
                onClick={() => setCollectionPage((current) => current + 1)}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ─── CONTENT ────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="font-bold text-gray-900">COD remittance reconciliation</h2>
            <p className="mt-1 text-sm text-gray-500">
              Provider-confirmed online settlements clear automatically. Verify only physical cash deposits here.
            </p>
          </div>
          <select
            value={depositStatusFilter}
            onChange={(event) => {
              setDepositStatusFilter(event.target.value);
              setDepositPage(1);
            }}
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
          >
            <option value="">All deposits</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        {remittances.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">No cash remittances found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 text-left">Rider</th>
                  <th className="px-5 py-3 text-left">Collected orders</th>
                  <th className="px-5 py-3 text-left">Method / reference</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">COD outstanding</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Verification history</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {remittances.map((item) => {
                  const orderReferences =
                    item.status === "pending"
                      ? (item.openCollections || []).map((collection) => ({
                          orderNumber: collection.orderNumber,
                          amountPaise: collection.outstandingPaise,
                        }))
                      : (item.allocations || []).map((allocation) => ({
                          orderNumber:
                            allocation.collectionId?.orderId?.orderNumber,
                          amountPaise: allocation.amountPaise,
                        }));
                  const rider = item.riderId || {};
                  return (
                    <tr key={item._id}>
                      <td className="px-5 py-3">
                        <div className="font-semibold">
                          {rider.firstName} {rider.lastName}
                        </div>
                        <div className="text-xs text-gray-500">{rider.phone}</div>
                      </td>
                      <td className="max-w-64 px-5 py-3">
                        {orderReferences.length ? (
                          orderReferences.map((reference, index) => (
                            <span
                              key={`${reference.orderNumber || "order"}-${index}`}
                              className="mr-1 inline-block rounded bg-gray-100 px-2 py-1 text-xs"
                            >
                              {reference.orderNumber || "Order"} ·{" "}
                              {formatCurrency(reference.amountPaise)}
                            </span>
                          ))
                        ) : (
                          <span className="text-gray-400">
                            No linked order allocations
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div>{formatDate(item.createdAt)}</div>
                        <div className="text-xs text-gray-500">
                          {item.settlementMethod === "razorpay"
                            ? `Razorpay · ${(item.paymentStatus || "payment pending").replaceAll("_", " ")}`
                            : item.reference || item.notes || "Physical cash"}
                        </div>
                        {item.paymentStatus === "order_creation_unknown" && (
                          <div className="mt-1 text-xs text-amber-700">
                            Check provider receipt: rider_cod_{item._id}
                          </div>
                        )}
                        {item.providerPaymentId && (
                          <div className="text-xs text-gray-400">
                            Payment {item.providerPaymentId}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold">
                        {formatCurrency(item.amountPaise)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {formatCurrency(rider.cashOutstandingPaise)}
                      </td>
                      <td className="px-5 py-3 capitalize">
                        {item.status === "confirmed"
                          ? item.settlementMethod === "razorpay"
                            ? "Settled online"
                            : "Verified cash"
                          : item.settlementMethod === "razorpay" &&
                              item.paymentStatus === "order_created"
                            ? "Payment pending"
                            : item.status}
                      </td>
                      <td className="px-5 py-3 text-xs">
                        {item.settlementMethod === "razorpay" &&
                        item.status === "confirmed" ? (
                          <div>
                            <div>Razorpay confirmed</div>
                            <div className="text-gray-500">
                              {formatDate(item.processedAt)}
                            </div>
                          </div>
                        ) : item.processedBy ? (
                          <>
                            <div>
                              {item.processedBy.firstName}{" "}
                              {item.processedBy.lastName}
                            </div>
                            <div className="text-gray-500">
                              {formatDate(item.processedAt)}
                            </div>
                          </>
                        ) : (
                          <span className="text-gray-400">Awaiting review</span>
                        )}
                        {item.failureReason && (
                          <div className="mt-1 text-red-600">
                            {item.failureReason}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {item.status === "pending" &&
                        (item.settlementMethod || "cash") === "cash" ? (
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => handleConfirmRemittance(item._id)}
                              className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Verify
                            </button>
                            <button
                              onClick={() => handleRejectRemittance(item._id)}
                              className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                            >
                              Reject
                            </button>
                          </div>
                        ) : item.settlementMethod === "razorpay" &&
                          item.status === "pending" ? (
                          <span className="text-xs text-gray-500">
                            Awaiting provider
                          </span>
                        ) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {depositPagination?.pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-sm">
            <span>
              Page {depositPagination.page} of {depositPagination.pages} ·{" "}
              {depositPagination.total} deposits
            </span>
            <div className="flex gap-2">
              <button
                disabled={depositPage <= 1}
                onClick={() => setDepositPage((current) => current - 1)}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={depositPage >= depositPagination.pages}
                onClick={() => setDepositPage((current) => current + 1)}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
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
          if (payoutConfirm?.type === "remittance") confirmRemittance(reason);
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
        requireInput={
          payoutConfirm?.type === "reject-remittance" ||
          payoutConfirm?.type === "remittance"
        }
        inputLabel={
          payoutConfirm?.type === "remittance"
            ? "Physically received amount (₹)"
            : "Rejection reason"
        }
        inputPlaceholder={
          payoutConfirm?.type === "remittance"
            ? "e.g. 2500.00"
            : "Enter a reason with at least five characters"
        }
      />
    </div>
  );
};

export default AdminRiderPayouts;
