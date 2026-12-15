import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  IndianRupee,
  Building2,
  Edit2,
  X,
  LoaderCircle,
  AlertCircle,
  CreditCard,
  RefreshCw,
  Check,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import toast from "react-hot-toast";

import {
  getVendorDashboardApi,
  getVendorEventSettlementsApi,
  getVendorProfileApi,
  getVendorSettlementSummaryApi,
  getVendorOperationsPreferencesApi,
  updateVendorSettlementPreferenceApi,
  updateVendorBankApi,
} from "../../src/api/vendorApi";
import {
  VendorPageHeader,
  vendorSecondaryButton,
} from "../components/VendorUI";

// ─── Bank Account Edit Modal ──────────────────────────────
function BankAccountModal({ account, onClose, onSave }) {
  const [formData, setFormData] = useState({
    accountHolderName: account?.accountHolderName || "",
    bankName: account?.bankName || "",
    accountNumber: account?.accountNumber || "",
    ifscCode: account?.ifscCode || "",
    upiId: account?.upiId || "",
  });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (
      !formData.accountHolderName.trim() ||
      !formData.bankName.trim() ||
      !formData.accountNumber.trim() ||
      !formData.ifscCode.trim()
    ) {
      setFormError("Please fill all required bank fields.");
      return;
    }

    setLoading(true);
    try {
      await onSave(formData);
      onClose();
    } catch (err) {
      setFormError(err?.response?.data?.message || "Failed to save bank details.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-md p-6 bg-white border border-slate-100 rounded-3xl shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-orange-50 text-orange-600 rounded-xl">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">Payout Bank Details</h3>
              <p className="text-xs text-slate-400">Where FoodMitra transfers your earnings</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {formError && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Account Holder Name *
            </label>
            <input
              type="text"
              name="accountHolderName"
              value={formData.accountHolderName}
              onChange={handleChange}
              placeholder="e.g. Rahul Sharma"
              required
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
            />

            {operations?.settlement && (
              <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Payment preference</p>
                    <p className="mt-1 text-sm font-black text-slate-900">
                      Effective: {operations.settlement.frequency === "weekly" ? "Weekly settlement" : "Per-order settlement"}
                    </p>
                    {settlementData?.expectedSettlementDate && (
                      <p className="mt-1 text-xs text-slate-500">
                        Next expected cycle: {new Date(settlementData.expectedSettlementDate).toLocaleString()}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-400">
                      Payout timing depends on payment confirmation, reconciliation and provider availability.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {operations.settlement.options?.weekly && (
                      <button type="button" onClick={() => handleSettlementPreference("weekly")} className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold hover:border-orange-300">
                        Weekly
                      </button>
                    )}
                    {operations.settlement.options?.perOrder && (
                      <button type="button" onClick={() => handleSettlementPreference("per_order")} className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold hover:border-orange-300">
                        Per order
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Bank Name *
            </label>
            <input
              type="text"
              name="bankName"
              value={formData.bankName}
              onChange={handleChange}
              placeholder="e.g. HDFC Bank, State Bank of India"
              required
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Account Number *
            </label>
            <input
              type="text"
              name="accountNumber"
              value={formData.accountNumber}
              onChange={handleChange}
              placeholder="Enter full account number"
              required
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              IFSC Code *
            </label>
            <input
              type="text"
              name="ifscCode"
              value={formData.ifscCode}
              onChange={handleChange}
              placeholder="e.g. HDFC0001234"
              required
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition uppercase font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              UPI ID (Optional)
            </label>
            <input
              type="text"
              name="upiId"
              value={formData.upiId}
              onChange={handleChange}
              placeholder="e.g. merchant@okhdfcbank"
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
            >
              {loading ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Save Bank Account
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export default function VendorEarnings() {
  const [dashboardData, setDashboardData] = useState(null);
  const [settlementData, setSettlementData] = useState(null);
  const [eventSettlements, setEventSettlements] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [operations, setOperations] = useState(null);

  const fetchEarningsData = async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const [dashRes, setRes, eventSetRes, profRes, operationsRes] = await Promise.all([
        getVendorDashboardApi().catch(() => null),
        getVendorSettlementSummaryApi().catch(() => null),
        getVendorEventSettlementsApi().catch(() => null),
        getVendorProfileApi().catch(() => null),
        getVendorOperationsPreferencesApi().catch(() => null),
      ]);

      if (dashRes?.data) setDashboardData(dashRes.data);
      if (setRes?.data) setSettlementData(setRes.data);
      if (eventSetRes?.data) {
        setEventSettlements(eventSetRes.data.settlements || []);
      }
      if (profRes?.data?.vendor) setProfile(profRes.data.vendor);
      if (operationsRes?.data) setOperations(operationsRes.data);
    } catch (err) {
      console.error("Failed to load earnings:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => fetchEarningsData(true));
  }, []);

  const handleSaveBank = async (bankFormData) => {
    await updateVendorBankApi(bankFormData);
    toast.success("Bank details updated successfully!");
    await fetchEarningsData(false);
  };

  const handleSettlementPreference = async (frequency) => {
    try {
      const response = await updateVendorSettlementPreferenceApi(frequency);
      setOperations((current) => ({
        ...(current || {}),
        settlement: response?.data?.settlement,
      }));
      toast.success("Settlement preference saved");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not update settlement preference");
    }
  };

  const stats = dashboardData?.stats || {};
  const orderTrends = dashboardData?.orderTrends || [];
  const bankDetails = profile?.bankDetails || {};
  const settlementMetrics = settlementData?.metrics || {};
  const formatSettlementCurrency = (value) =>
    `₹${Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading payout records...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Header ─── */}
      <VendorPageHeader
        eyebrow="Finance"
        icon={IndianRupee}
        title="Earnings & Settlements"
        subtitle="Track customer payments, net merchant earnings, bank payouts, and settlement performance."
        actions={
        <button
          onClick={() => fetchEarningsData(false)}
          className={`${vendorSecondaryButton} px-3`}
          title="Refresh earnings"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
        }
      />

      {/* ─── Financial KPI Cards ─── */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Net Earnings
          </p>
          <h3 className="mt-1 text-2xl font-black text-slate-900">
            ₹{stats.totalVendorEarnings || stats.vendorEarning || 0}
          </h3>
          <p className="mt-1 text-xs text-emerald-600 font-semibold">Net credited amount</p>
        </div>

        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Gross Sales
          </p>
          <h3 className="mt-1 text-2xl font-black text-slate-900">
            ₹{stats.totalRevenue || 0}
          </h3>
          <p className="mt-1 text-xs text-slate-400 font-semibold">Total customer payments</p>
        </div>

        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Today's Earning
          </p>
          <h3 className="mt-1 text-2xl font-black text-orange-600">
            ₹{stats.vendorEarning || 0}
          </h3>
          <p className="mt-1 text-xs text-slate-400 font-semibold">From today's orders</p>
        </div>

        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Avg Order Value
          </p>
          <h3 className="mt-1 text-2xl font-black text-slate-900">
            ₹{stats.averageOrderValue || 0}
          </h3>
          <p className="mt-1 text-xs text-blue-600 font-semibold">Per delivered order</p>
        </div>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-base font-black text-slate-900">
            Settlement ledger
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Gateway fees are recorded separately and are absorbed by FoodMitra, not deducted from vendor payable.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {[
            ["Gross sales", settlementMetrics.grossSales],
            ["Platform commission", settlementMetrics.platformCommission],
            ["Refund deductions", settlementMetrics.refundDeductions],
            ["Gateway / Route fees paid by FoodMitra", settlementMetrics.gatewayFees],
            ["Pending settlement", settlementMetrics.pending],
            ["Paid settlements", settlementMetrics.paid],
          ].map(([label, amount]) => (
            <article
              key={label}
              className="rounded-2xl border border-slate-100 bg-white p-4 shadow-xs"
            >
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                {label}
              </p>
              <p className="mt-2 truncate text-lg font-black text-slate-900">
                {formatSettlementCurrency(amount)}
              </p>
            </article>
          ))}
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-800">
              Recent settlements
            </h3>
          </div>
          {settlementData?.recent?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3 text-right">Gross</th>
                    <th className="px-4 py-3 text-right">Commission</th>
                    <th className="px-4 py-3 text-right">Refund deduction</th>
                    <th className="px-4 py-3 text-right">Payment gateway fee</th>
                    <th className="px-4 py-3 text-right">Route transfer fee</th>
                    <th className="px-4 py-3 text-right">Net payable</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {settlementData.recent.map((settlement) => (
                    <tr key={settlement._id}>
                      <td className="px-4 py-3 font-semibold text-slate-700">
                        {settlement.orderId?.orderNumber ||
                          String(settlement.orderId?._id || settlement.orderId || "").slice(-8) ||
                          "Order"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatSettlementCurrency(settlement.grossAmount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatSettlementCurrency(settlement.commission)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatSettlementCurrency(settlement.vendorRefundAmount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {settlement.gatewayFeePaise == null
                          ? "Not recorded"
                          : formatSettlementCurrency(
                              settlement.gatewayFeePaise / 100,
                            )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatSettlementCurrency(
                          Number(settlement.routeFeePaise || 0) / 100,
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatSettlementCurrency(settlement.netPayable)}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600">
                        {settlement.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-4 py-8 text-center text-xs text-slate-400">
              No settlement transactions are available yet.
            </p>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-black text-slate-900">
            Event advance settlements
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            This list is scoped to your account. Amounts are shown in rupees from stored paise values.
          </p>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-xs">
          {eventSettlements.length ? (
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3 text-right">Advance gross</th>
                  <th className="px-4 py-3 text-right">Commission</th>
                  <th className="px-4 py-3 text-right">Refund deduction</th>
                  <th className="px-4 py-3 text-right">Settled</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {eventSettlements.map((settlement) => (
                  <tr key={settlement._id}>
                    <td className="px-4 py-3 font-semibold text-slate-700">
                      {settlement.eventBookingId?.customEventType ||
                        settlement.eventBookingId?.eventType ||
                        `Event ${String(settlement.eventBookingId?._id || "").slice(-8)}`}
                      <span className="block text-[10px] font-normal text-slate-400">
                        {settlement.eventBookingId?.dateKey || "Date unavailable"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatSettlementCurrency(settlement.grossAmountPaise / 100)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatSettlementCurrency(settlement.commissionPaise / 100)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatSettlementCurrency(settlement.vendorRefundAmountPaise / 100)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatSettlementCurrency(settlement.settledAmountPaise / 100)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatSettlementCurrency(settlement.remainingSettlementPaise / 100)}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600">
                      {settlement.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-4 py-8 text-center text-xs text-slate-400">
              No event advance settlements are available.
            </p>
          )}
        </div>
      </section>

      {/* ─── Chart & Bank Account Grid ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: 7-Day Revenue Trend Chart */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl lg:col-span-2">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-black text-slate-900">7-Day Earning Trends</h3>
              <p className="text-xs text-slate-400">Daily gross revenue and net merchant earnings</p>
            </div>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              Live DB Aggregation
            </span>
          </div>

          <div className="h-[280px] w-full">
            {orderTrends.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={orderTrends}>
                  <defs>
                    <linearGradient id="earnGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: "#94a3b8", fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: "#e2e8f0" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#94a3b8", fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val) => `₹${val}`}
                  />
                  <Tooltip
                    formatter={(val) => [`₹${val}`, "Earnings"]}
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      color: "#fff",
                      borderRadius: "12px",
                      border: "none",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="earnings"
                    name="Net Earnings"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#earnGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No orders recorded in the past 7 days.
              </div>
            )}
          </div>
        </div>

        {/* Right: Bank Details Card */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-orange-500" />
                <h3 className="text-base font-black text-slate-900">Settlement Bank</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(true)}
                className="text-xs font-bold text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
              >
                <Edit2 className="w-3.5 h-3.5" /> Edit
              </button>
            </div>

            {bankDetails.accountNumber ? (
              <div className="space-y-3.5 text-xs">
                <div className="p-4 bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl shadow-md">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">
                        Primary Account
                      </p>
                      <h4 className="font-bold text-sm tracking-wide mt-0.5">
                        {bankDetails.bankName || "Bank"}
                      </h4>
                    </div>
                    <Building2 className="w-5 h-5 text-slate-400" />
                  </div>

                  <p className="font-mono text-base tracking-widest my-3 font-black">
                    •••• •••• •••• {String(bankDetails.accountNumber).slice(-4)}
                  </p>

                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>{bankDetails.accountHolderName}</span>
                    <span className="uppercase font-mono">{bankDetails.ifscCode}</span>
                  </div>
                </div>

                {bankDetails.upiId && (
                  <div className="flex justify-between p-3 bg-slate-50 rounded-xl text-xs">
                    <span className="text-slate-500">UPI ID</span>
                    <span className="font-bold text-slate-800">{bankDetails.upiId}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center bg-slate-50 rounded-2xl">
                <Building2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-700">No bank account linked</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Add your bank account to receive automated weekly payouts.
                </p>
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="mt-4 px-4 py-2 text-xs font-bold text-white bg-orange-500 rounded-xl hover:bg-orange-600 transition"
                >
                  Link Bank Account
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>Payout Cycle: Weekly</span>
            <span className="font-bold text-emerald-600">Direct Deposit</span>
          </div>
        </div>
      </div>

      {/* ─── Modal ─── */}
      <AnimatePresence>
        {isModalOpen && (
          <BankAccountModal
            account={bankDetails}
            onClose={() => setIsModalOpen(false)}
            onSave={handleSaveBank}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
