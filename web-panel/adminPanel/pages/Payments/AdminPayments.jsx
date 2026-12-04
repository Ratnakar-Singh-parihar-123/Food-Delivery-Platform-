import { useEffect, useState, useCallback } from "react";
import {
  Calendar,
  RefreshCw,
  IndianRupee,
  Truck,
  CreditCard,
  CheckCircle,
  XCircle,
  Clock,
  TrendingUp,
  Store,
  FileText,
} from "lucide-react";
import {
  getPaymentOverview,
  getVendorSettlements,
  processVendorSettlement,
  getRiderEarnings,
  getRiderPayouts,
  getRefunds,
  approveRefund,
  rejectRefund,
  getReconciliation,
  getPaymentAnalytics,
} from "../../../src/api/adminApi";
import {
  AdminPageHeader,
  fmBtnPrimary,
  AdminConfirmDialog,
} from "../../components/ui/AdminUI";

const AdminPayments = ({ initialTab = "overview" }) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);

  // Date filter for analytics
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    return d.toISOString().split("T")[0];
  });
  const [analyticsVendorId, setAnalyticsVendorId] = useState("");
  const [analyticsStatus, setAnalyticsStatus] = useState("");

  // Data states
  const [overview, setOverview] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [riderEarnings, setRiderEarnings] = useState([]);
  const [riderPayouts, setRiderPayouts] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [reconciliation, setReconciliation] = useState(null);
  const [analytics, setAnalytics] = useState(null);

  // Settlement filter
  const [settlementFilter, setSettlementFilter] = useState("");

  // Load data based on active tab
  const loadData = useCallback(async ({ showRefreshMessage = true } = {}) => {
    try {
      setLoading(true);
      setError("");
      let promises = {};

      switch (activeTab) {
        case "overview":
          promises.overview = getPaymentOverview();
          promises.analytics = getPaymentAnalytics(startDate, endDate, {
            vendorId: analyticsVendorId.trim(),
            status: analyticsStatus,
          });
          break;
        case "settlements":
          promises.settlements = getVendorSettlements({
            status: settlementFilter || undefined,
          });
          break;
        case "rider-earnings":
          promises.riderEarnings = getRiderEarnings();
          break;
        case "rider-payouts":
          promises.riderPayouts = getRiderPayouts();
          break;
        case "refunds":
          promises.refunds = getRefunds();
          break;
        case "reconciliation":
          promises.reconciliation = getReconciliation();
          break;
        default:
          break;
      }

      const results = await Promise.allSettled(Object.values(promises));
      const keys = Object.keys(promises);
      let failedRequest = false;
      results.forEach((result, index) => {
        const key = keys[index];
        if (result.status === "fulfilled") {
          if (key === "overview") setOverview(result.value?.data);
          else if (key === "analytics") setAnalytics(result.value?.data);
          else if (key === "settlements")
            setSettlements(result.value?.data?.settlements || []);
          else if (key === "riderEarnings")
            setRiderEarnings(result.value?.data?.earnings || []);
          else if (key === "riderPayouts")
            setRiderPayouts(result.value?.data?.payouts || []);
          else if (key === "refunds")
            setRefunds(result.value?.data?.refunds || []);
          else if (key === "reconciliation")
            setReconciliation(result.value?.data);
        } else {
          failedRequest = true;
          console.error(`Failed to load ${key}:`, result.reason);
          setError(`Failed to load ${key} data`);
        }
      });

      if (!failedRequest && showRefreshMessage) {
        setSuccess("Data refreshed");
        setTimeout(() => setSuccess(""), 3000);
      }
    } catch (err) {
      setError(err?.message || "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    settlementFilter,
    startDate,
    endDate,
    analyticsVendorId,
    analyticsStatus,
  ]);

  useEffect(() => {
    Promise.resolve().then(() => loadData({ showRefreshMessage: false }));
  }, [loadData]);

  const handleRefresh = () => loadData();

  // Process settlement
  const handleProcessSettlement = async (settlementId) => {
    setConfirmAction({ type: "settlement", id: settlementId });
  };

  const confirmProcessSettlement = async (settlementId) => {
    setConfirmAction(null);
    try {
      const response = await processVendorSettlement(settlementId);
      setSuccess(
        response?.message ||
          "Settlement request accepted; check the provider status before treating it as paid.",
      );
      await loadData({ showRefreshMessage: false });
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to process settlement");
    }
  };

  const handleApproveRefund = async (refundId) => {
    setConfirmAction({ type: "refund", id: refundId });
  };

  const confirmApproveRefund = async (refundId) => {
    setConfirmAction(null);
    try {
      const response = await approveRefund(refundId);
      setSuccess(
        response?.message ||
          "Refund request submitted; provider confirmation is still required.",
      );
      await loadData({ showRefreshMessage: false });
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to submit refund");
    }
  };

  const handleRejectRefund = async (refundId) => {
    setConfirmAction({ type: "reject-refund", id: refundId });
  };

  const confirmRejectRefund = async (refundId, reason) => {
    setConfirmAction(null);
    try {
      await rejectRefund(refundId, reason.trim());
      setSuccess("Refund request rejected.");
      await loadData({ showRefreshMessage: false });
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to reject refund");
    }
  };

  const formatCurrency = (value) => {
    const amount = Number(value || 0);
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatNumber = (value) => {
    if (value === undefined || value === null) return "0";
    return Number(value).toLocaleString("en-IN");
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

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      {/* ─── HEADER ─────────────────────────────────────────── */}
      <AdminPageHeader
        badge="Payment Management"
        icon={CreditCard}
        title="Payments"
        subtitle="Manage payments, settlements, rider payouts, refunds, and reconciliation."
        actions={
          <button onClick={handleRefresh} className={fmBtnPrimary}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-[#252b33] text-white shadow-[0_14px_40px_rgba(15,23,42,0.10)]">
        <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Finance control</p>
            <p className="mt-1 text-lg font-bold capitalize">{activeTab.replace("-", " ")}</p>
          </div>
          <p className="max-w-xl text-sm leading-6 text-white/55">
            Review real provider-linked records, settlement eligibility, and refund decisions without replacing provider-confirmed status.
          </p>
        </div>
      </section>

      {/* ─── ALERTS ──────────────────────────────────────────── */}
      {success && (
        <div className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-green-700 border border-green-200 rounded-xl bg-green-50 animate-in fade-in slide-in-from-top-2">
          <span className="text-green-500">✓</span>
          {success}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-red-600 border border-red-200 rounded-xl bg-red-50 animate-in fade-in slide-in-from-top-2">
          <span className="text-red-500">✗</span>
          {error}
        </div>
      )}

      {/* ─── TABS ────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-1 p-1 bg-white border border-gray-200 shadow-sm rounded-xl">
        {[
          { id: "overview", label: "Overview", icon: CreditCard },
          { id: "settlements", label: "Vendor Settlements", icon: Store },
          { id: "rider-earnings", label: "Rider Earnings", icon: Truck },
          { id: "rider-payouts", label: "Rider Payouts", icon: FileText },
          { id: "refunds", label: "Refunds", icon: XCircle },
          { id: "reconciliation", label: "Reconciliation", icon: CheckCircle },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg transition ${
              activeTab === tab.id
                ? "bg-orange-500 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── LOADING ─────────────────────────────────────────── */}
      {loading && (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-orange-200 rounded-full animate-spin border-t-orange-500" />
            <div className="absolute inset-0 flex items-center justify-center">
              <CreditCard className="w-6 h-6 text-orange-500" />
            </div>
          </div>
        </div>
      )}

      {/* ─── CONTENT ────────────────────────────────────────── */}
      {!loading && (
        <>
          {activeTab === "overview" && (
            <OverviewTab
              overview={overview}
              analytics={analytics}
              startDate={startDate}
              endDate={endDate}
              setStartDate={setStartDate}
              setEndDate={setEndDate}
              analyticsVendorId={analyticsVendorId}
              setAnalyticsVendorId={setAnalyticsVendorId}
              analyticsStatus={analyticsStatus}
              setAnalyticsStatus={setAnalyticsStatus}
              formatCurrency={formatCurrency}
              formatNumber={formatNumber}
            />
          )}

          {activeTab === "settlements" && (
            <SettlementsTab
              settlements={settlements}
              filter={settlementFilter}
              setFilter={setSettlementFilter}
              onProcess={handleProcessSettlement}
              formatCurrency={formatCurrency}
            />
          )}

          {activeTab === "rider-earnings" && (
            <RiderEarningsTab
              earnings={riderEarnings}
              formatCurrency={formatCurrency}
              formatDate={formatDate}
            />
          )}

          {activeTab === "rider-payouts" && (
            <RiderPayoutsTab
              payouts={riderPayouts}
              formatCurrency={formatCurrency}
              formatDate={formatDate}
            />
          )}

          {activeTab === "refunds" && (
            <RefundsTab
              refunds={refunds}
              onApprove={handleApproveRefund}
              onReject={handleRejectRefund}
              formatCurrency={formatCurrency}
              formatDate={formatDate}
            />
          )}

          {activeTab === "reconciliation" && (
            <ReconciliationTab
              data={reconciliation}
              formatCurrency={formatCurrency}
            />
          )}
        </>
      )}
      <AdminConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={(value) => {
          if (confirmAction?.type === "settlement") confirmProcessSettlement(confirmAction.id);
          if (confirmAction?.type === "refund") confirmApproveRefund(confirmAction.id);
          if (confirmAction?.type === "reject-refund") confirmRejectRefund(confirmAction.id, value);
        }}
        title={
          confirmAction?.type === "reject-refund"
            ? "Reject refund"
            : confirmAction?.type === "refund"
              ? "Submit refund"
              : "Process settlement"
        }
        message={
          confirmAction?.type === "reject-refund"
            ? "Provide a clear operational reason for rejecting this refund."
            : confirmAction?.type === "refund"
              ? "Submit this refund to the payment provider for processing?"
              : "Submit this settlement for provider processing?"
        }
        confirmLabel={
          confirmAction?.type === "reject-refund"
            ? "Reject refund"
            : confirmAction?.type === "refund"
              ? "Submit refund"
              : "Process settlement"
        }
        tone="danger"
        requireInput={confirmAction?.type === "reject-refund"}
        inputLabel="Rejection reason"
        inputPlaceholder="Enter a reason with at least five characters"
      />
    </div>
  );
};

// ─── OVERVIEW TAB ─────────────────────────────────────────────

function OverviewTab({
  overview,
  analytics,
  startDate,
  endDate,
  setStartDate,
  setEndDate,
  analyticsVendorId,
  setAnalyticsVendorId,
  analyticsStatus,
  setAnalyticsStatus,
  formatCurrency,
  formatNumber,
}) {
  const data = overview || {};
  const analyticsData = {
    ...(analytics || {}),
    ...(analytics?.summary || {}),
  };

  return (
    <div className="space-y-6">
      {/* Date range filter */}
      <div className="flex flex-wrap items-center gap-4 p-4 bg-white border border-gray-200 shadow-sm rounded-2xl">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-gray-400" />
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-orange-400"
          />
          <span className="text-gray-400">—</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-orange-400"
          />
        </div>
        <input
          value={analyticsVendorId}
          onChange={(event) => setAnalyticsVendorId(event.target.value)}
          placeholder="Vendor ID"
          className="w-48 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-orange-400"
        />
        <select
          value={analyticsStatus}
          onChange={(event) => setAnalyticsStatus(event.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-orange-400"
        >
          <option value="">All payment statuses</option>
          <option value="captured">Captured</option>
          <option value="partially_refunded">Partially refunded</option>
          <option value="refunded">Refunded</option>
          <option value="failed">Failed</option>
          <option value="pending">Pending</option>
        </select>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <KpiCard
          title="Total Collected"
          value={formatCurrency(data.totalCollected)}
          icon={IndianRupee}
          color="orange"
        />
        <KpiCard
          title="Vendor Payable"
          value={formatCurrency(data.vendorPayable)}
          icon={Store}
          color="blue"
        />
        <KpiCard
          title="Rider Payable"
          value={formatCurrency(data.riderPayable)}
          icon={Truck}
          color="green"
        />
        <KpiCard
          title="Food Commission"
          value={formatCurrency(data.platformCommission)}
          icon={CreditCard}
          color="purple"
        />
        <KpiCard
          title="Event Commission"
          value={formatCurrency(data.eventBookings?.commission)}
          icon={CreditCard}
          color="orange"
        />
      </div>

      {/* Analytics (if available) */}
      {analyticsData && (
        <div className="p-6 bg-white border border-gray-100 shadow-sm rounded-2xl">
          <h3 className="mb-4 text-sm font-bold text-gray-700">
            Payment Analytics
          </h3>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <SummaryItem
              label="Total Payments"
              value={formatNumber(analyticsData.totalPayments)}
            />
            <SummaryItem
              label="Successful"
              value={formatNumber(analyticsData.successful)}
            />
            <SummaryItem
              label="Failed"
              value={formatNumber(analyticsData.failed)}
            />
            <SummaryItem
              label="Refunded"
              value={formatNumber(analyticsData.refunded)}
            />
            <SummaryItem
              label="Refund amount"
              value={formatCurrency(analyticsData.refunds)}
            />
            <SummaryItem
              label="Pending settlements"
              value={formatCurrency(analyticsData.pendingSettlements)}
            />
            <SummaryItem
              label="Completed settlements"
              value={formatCurrency(analyticsData.completedSettlements)}
            />
            <SummaryItem
              label="Failed settlements"
              value={formatCurrency(analyticsData.failedSettlements)}
            />
            <SummaryItem
              label="Platform fees"
              value={formatCurrency(analyticsData.platformFees)}
            />
            <SummaryItem
              label="Event booking gross"
              value={formatCurrency(analyticsData.eventBookings?.grossAmount)}
            />
            <SummaryItem
              label="Event vendor payable"
              value={formatCurrency(analyticsData.eventBookings?.vendorPayable)}
            />
            <SummaryItem
              label="Event settlement pending"
              value={formatCurrency(
                analyticsData.eventBookings?.pendingSettlement,
              )}
            />
          </div>
          {Number(analyticsData.legacyUnclassifiedPlatformAmount || 0) > 0 && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {formatCurrency(analyticsData.legacyUnclassifiedPlatformAmount)}{" "}
              from older records has no separate commission/fee breakdown and
              is excluded from commission totals.
            </p>
          )}
          {analyticsData.paymentMethodBreakdown &&
            analyticsData.paymentMethodBreakdown.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold tracking-wider text-gray-500 uppercase">
                  Payment Methods
                </p>
                <div className="flex flex-wrap gap-3">
                  {analyticsData.paymentMethodBreakdown.map((item, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-gray-700 rounded-full bg-gray-50"
                    >
                      {item._id}: {item.count}
                    </span>
                  ))}
                </div>
              </div>
            )}
        </div>
      )}
    </div>
  );
}

// ─── SETTLEMENTS TAB ─────────────────────────────────────────

function SettlementsTab({
  settlements,
  filter,
  setFilter,
  onProcess,
  formatCurrency,
}) {
  const statusColors = {
    pending: "bg-yellow-100 text-yellow-700",
    eligible: "bg-green-100 text-green-700",
    processing: "bg-blue-100 text-blue-700",
    paid: "bg-emerald-100 text-emerald-700",
    failed: "bg-red-100 text-red-700",
    held: "bg-gray-100 text-gray-700",
    reversed: "bg-purple-100 text-purple-700",
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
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
        </select>
      </div>

      {settlements.length === 0 ? (
        <div className="py-12 text-center text-gray-400">
          No settlements found
        </div>
      ) : (
        <div className="overflow-hidden bg-white border border-gray-200 shadow-sm rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Vendor
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Order
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Gross
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Commission
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Net Payable
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-center text-gray-600 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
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
                    <td className="px-4 py-3 font-medium text-gray-800">
                      {item.vendorId?.businessName || "N/A"}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {item.orderId?._id || "N/A"}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-800">
                      {formatCurrency(item.grossAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-800">
                      {formatCurrency(item.commission)}
                    </td>
                    <td className="px-4 py-3 font-bold text-right text-gray-900">
                      {formatCurrency(item.netPayable)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${statusColors[item.status] || "bg-gray-100"}`}
                      >
                        {item.status?.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.status === "eligible" && (
                        <button
                          onClick={() => onProcess(item._id)}
                          className="px-3 py-1.5 text-xs font-bold text-white bg-orange-500 rounded-lg hover:bg-orange-600 transition"
                        >
                          Process
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── RIDER EARNINGS TAB ─────────────────────────────────────

function RiderEarningsTab({ earnings, formatCurrency, formatDate }) {
  return (
    <div className="space-y-4">
      {earnings.length === 0 ? (
        <div className="py-12 text-center text-gray-400">
          No rider earnings found
        </div>
      ) : (
        <div className="overflow-hidden bg-white border border-gray-200 shadow-sm rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Rider
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Order
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-center text-gray-600 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Earned At
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {earnings.map((item) => (
                  <tr
                    key={item._id}
                    className="transition hover:bg-orange-50/30"
                  >
                    <td className="px-4 py-3 font-medium text-gray-800">
                      {item.riderId?.name || "N/A"}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {item.orderId?._id || "N/A"}
                    </td>
                    <td className="px-4 py-3 font-bold text-right text-gray-900">
                      {formatCurrency(item.amount)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          item.status === "eligible"
                            ? "bg-green-100 text-green-700"
                            : item.status === "paid"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {item.status?.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-right text-gray-500">
                      {formatDate(item.earnedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── RIDER PAYOUTS TAB ──────────────────────────────────────

function RiderPayoutsTab({ payouts, formatCurrency, formatDate }) {
  const statusColors = {
    pending: "bg-yellow-100 text-yellow-700",
    approved: "bg-blue-100 text-blue-700",
    processing: "bg-purple-100 text-purple-700",
    paid: "bg-emerald-100 text-emerald-700",
    failed: "bg-red-100 text-red-700",
    cancelled: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="space-y-4">
      {payouts.length === 0 ? (
        <div className="py-12 text-center text-gray-400">
          No rider payouts found
        </div>
      ) : (
        <div className="overflow-hidden bg-white border border-gray-200 shadow-sm rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Rider
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Period
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Gross
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Net Payable
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-center text-gray-600 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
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
                    <td className="px-4 py-3 font-medium text-gray-800">
                      {item.riderId?.name || "N/A"}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">
                      {item.periodStart && formatDate(item.periodStart)} —{" "}
                      {item.periodEnd && formatDate(item.periodEnd)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-800">
                      {formatCurrency(item.grossEarnings)}
                    </td>
                    <td className="px-4 py-3 font-bold text-right text-gray-900">
                      {formatCurrency(item.netPayable)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${statusColors[item.status] || "bg-gray-100"}`}
                      >
                        {item.status?.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-gray-500">
                      {item.status === "approved"
                        ? "Payout provider unavailable"
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── REFUNDS TAB ─────────────────────────────────────────────

function RefundsTab({
  refunds,
  onApprove,
  onReject,
  formatCurrency,
  formatDate,
}) {
  const statusColors = {
    requested: "bg-yellow-100 text-yellow-700",
    processing: "bg-blue-100 text-blue-700",
    completed: "bg-emerald-100 text-emerald-700",
    failed: "bg-red-100 text-red-700",
  };

  return (
    <div className="space-y-4">
      {refunds.length === 0 ? (
        <div className="py-12 text-center text-gray-400">No refunds found</div>
      ) : (
        <div className="overflow-hidden bg-white border border-gray-200 shadow-sm rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Order
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-left text-gray-600 uppercase">
                    Reason
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-center text-gray-600 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Created
                  </th>
                  <th className="px-4 py-3 text-xs font-bold tracking-wider text-right text-gray-600 uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {refunds.map((item) => (
                  <tr
                    key={item._id}
                    className="transition hover:bg-orange-50/30"
                  >
                    <td className="px-4 py-3 text-gray-600">
                      {item.orderId?._id || "N/A"}
                    </td>
                    <td className="px-4 py-3 font-bold text-right text-gray-900">
                      {formatCurrency(item.amount)}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {item.reason || "N/A"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${statusColors[item.status] || "bg-gray-100"}`}
                      >
                        {item.status?.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-right text-gray-500">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.status === "requested" ? (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onApprove(item._id)}
                            className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                          >
                            Submit
                          </button>
                          <button
                            type="button"
                            onClick={() => onReject(item._id)}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── RECONCILIATION TAB ──────────────────────────────────────

function ReconciliationTab({ data, formatCurrency }) {
  if (!data) {
    return (
      <div className="py-12 text-center text-gray-400">
        No reconciliation data
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <KpiCard
          title="Captured Amount"
          value={formatCurrency(data.capturedAmount)}
          icon={CheckCircle}
          color="green"
        />
        <KpiCard
          title="Refunded Amount"
          value={formatCurrency(data.refundedAmount)}
          icon={XCircle}
          color="red"
        />
        <KpiCard
          title="Transferred Amount"
          value={formatCurrency(data.transferredAmount)}
          icon={TrendingUp}
          color="blue"
        />
        <KpiCard
          title="Pending Amount"
          value={formatCurrency(data.pendingAmount)}
          icon={Clock}
          color="orange"
        />
      </div>
      <div className="p-6 bg-white border border-gray-100 shadow-sm rounded-2xl">
        <p className="text-sm text-gray-500">
          <strong>Reconciliation Summary:</strong> Total captured payments ={" "}
          {formatCurrency(data.capturedAmount)}, of which{" "}
          {formatCurrency(data.refundedAmount)} refunded,{" "}
          {formatCurrency(data.transferredAmount)} transferred to vendors, and{" "}
          {formatCurrency(data.pendingAmount)} pending settlement.
        </p>
      </div>
    </div>
  );
}

// ─── SUB-COMPONENTS ────────────────────────────────────────────

function KpiCard({ title, value, icon: Icon, color }) {
  const colorMap = {
    orange: "text-orange-500 bg-orange-50 border-orange-100",
    blue: "text-blue-500 bg-blue-50 border-blue-100",
    green: "text-green-500 bg-green-50 border-green-100",
    purple: "text-purple-500 bg-purple-50 border-purple-100",
    red: "text-red-500 bg-red-50 border-red-100",
    amber: "text-amber-500 bg-amber-50 border-amber-100",
    emerald: "text-emerald-500 bg-emerald-50 border-emerald-100",
  };

  return (
    <div className="p-4 transition-all duration-200 bg-white border border-gray-100 shadow-sm rounded-2xl hover:shadow-md hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium tracking-wider text-gray-400 uppercase">
            {title}
          </p>
          <p className="mt-1 text-2xl font-black text-gray-900">{value}</p>
        </div>
        <div
          className={`p-2 rounded-xl border ${colorMap[color] || "bg-gray-50 border-gray-200"}`}
        >
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

function SummaryItem({ label, value }) {
  return (
    <div className="p-3 border border-gray-100 bg-gray-50 rounded-xl">
      <p className="text-xs font-medium text-gray-400">{label}</p>
      <p className="text-lg font-black text-gray-900">{value}</p>
    </div>
  );
}

export default AdminPayments;
