import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  Download,
  FileText,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  downloadFinanceReportApi,
  getFinanceCommissionApi,
  getFinanceDashboardApi,
  getFinanceLedgerApi,
  getFinancePaymentsApi,
  getFinanceReconciliationApi,
} from "../../../src/api/adminApi";
import { AdminPageHeader, fmBtnPrimary } from "../../components/ui/AdminUI";

const today = new Date().toISOString().slice(0, 10);
const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);
const reportTypes = [
  ["daily", "Daily finance"],
  ["monthly", "Monthly finance"],
  ["payments", "Online payments"],
  ["ledger", "Financial ledger"],
  ["vendor-settlements", "Vendor settlements"],
  ["commission", "Platform commission"],
  ["rider-cod", "Rider COD"],
  ["refunds", "Refunds"],
  ["reconciliation", "Reconciliation"],
];
const tabs = [
  ["overview", "Overview"],
  ["ledger", "Transactions"],
  ["payments", "Online payments"],
  ["commission", "Commission"],
  ["reconciliation", "Reconciliation"],
  ["reports", "Reports"],
];

const money = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const number = (value) => Number(value || 0).toLocaleString("en-IN");

export default function AdminFinanceCentre() {
  const [tab, setTab] = useState("overview");
  const [startDate, setStartDate] = useState(monthAgo);
  const [endDate, setEndDate] = useState(today);
  const [status, setStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [vendorDraft, setVendorDraft] = useState("");
  const [orderDraft, setOrderDraft] = useState("");
  const [page, setPage] = useState(1);
  const [reportType, setReportType] = useState("daily");
  const [dashboard, setDashboard] = useState(null);
  const [payments, setPayments] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [ledgerFilters, setLedgerFilters] = useState({
    type: "",
    direction: "",
    vendorId: "",
    riderId: "",
    orderId: "",
  });
  const [ledgerFilterDraft, setLedgerFilterDraft] = useState(ledgerFilters);
  const [commission, setCommission] = useState(null);
  const [reconciliation, setReconciliation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState("");
  const [error, setError] = useState("");

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const dateFilters = { startDate, endDate };
      if (tab === "overview") {
        const [summary, issues] = await Promise.all([
          getFinanceDashboardApi(dateFilters),
          getFinanceReconciliationApi(dateFilters),
        ]);
        setDashboard(summary?.data);
        setReconciliation(issues?.data);
      } else if (tab === "payments") {
        const response = await getFinancePaymentsApi({
          ...dateFilters,
          status: status || undefined,
          paymentMethod: paymentMethod || undefined,
          vendorId: vendorId.trim() || undefined,
          orderId: orderId.trim() || undefined,
          page,
          limit: 25,
        });
        setPayments(response?.data);
      } else if (tab === "ledger") {
        const response = await getFinanceLedgerApi({
          ...dateFilters,
          ...Object.fromEntries(
            Object.entries(ledgerFilters).filter(([, value]) => value),
          ),
          page,
          limit: 25,
        });
        setLedger(response?.data);
      } else if (tab === "commission") {
        const response = await getFinanceCommissionApi({
          ...dateFilters,
          page,
          limit: 25,
        });
        setCommission(response?.data);
      } else if (tab === "reconciliation") {
        const response = await getFinanceReconciliationApi(dateFilters);
        setReconciliation(response?.data);
      }
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Unable to load finance data.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    tab,
    startDate,
    endDate,
    status,
    paymentMethod,
    vendorId,
    orderId,
    ledgerFilters,
    page,
  ]);

  useEffect(() => {
    Promise.resolve().then(loadTab);
  }, [loadTab]);

  const downloadReport = async (format) => {
    const key = `${reportType}-${format}`;
    setDownloading(key);
    setError("");
    try {
      const response = await downloadFinanceReportApi({
        startDate,
        endDate,
        type: reportType,
        format,
      });
      const objectUrl = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `foodmitra-${reportType}-${startDate}-${endDate}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Unable to download report.",
      );
    } finally {
      setDownloading("");
    }
  };

  const changeTab = (nextTab) => {
    setPage(1);
    setTab(nextTab);
  };

  return (
    <main className="mx-auto max-w-[1600px] space-y-5">
      <AdminPageHeader
        badge="Finance & Reconciliation"
        icon={BarChart3}
        title="Finance Centre"
        subtitle="Review captured payments, liabilities, platform revenue, cash flows, and read-only reconciliation findings."
        actions={
          <button onClick={loadTab} disabled={loading} className={fmBtnPrimary}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          From
          <input
            type="date"
            value={startDate}
            max={endDate}
            onChange={(event) => {
              setPage(1);
              setStartDate(event.target.value);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          To
          <input
            type="date"
            value={endDate}
            min={startDate}
            onChange={(event) => {
              setPage(1);
              setEndDate(event.target.value);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </label>
        <p className="ml-auto max-w-lg text-xs leading-5 text-slate-500">
          Report exports are capped at 5,000 rows. Reconciliation findings are
          diagnostic only and never alter financial records.
        </p>
      </div>

      <nav className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Finance views">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => changeTab(id)}
            className={`rounded-lg px-4 py-2.5 text-sm font-bold transition ${
              tab === id
                ? "bg-orange-500 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}
      {loading ? (
        <div className="grid min-h-56 place-items-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
          Loading finance data…
        </div>
      ) : (
        <>
          {tab === "overview" && (
            <Overview data={dashboard} reconciliation={reconciliation} />
          )}
          {tab === "ledger" && (
            <Ledger
              data={ledger}
              filters={ledgerFilterDraft}
              setFilters={setLedgerFilterDraft}
              applyFilters={() => {
                setPage(1);
                setLedgerFilters({
                  ...ledgerFilterDraft,
                  vendorId: ledgerFilterDraft.vendorId.trim(),
                  riderId: ledgerFilterDraft.riderId.trim(),
                  orderId: ledgerFilterDraft.orderId.trim(),
                });
              }}
              page={page}
              setPage={setPage}
            />
          )}
          {tab === "payments" && (
            <Payments
              data={payments}
              status={status}
              setStatus={(value) => {
                setPage(1);
                setStatus(value);
              }}
              paymentMethod={paymentMethod}
              setPaymentMethod={(value) => {
                setPage(1);
                setPaymentMethod(value);
              }}
              vendorDraft={vendorDraft}
              setVendorDraft={setVendorDraft}
              orderDraft={orderDraft}
              setOrderDraft={setOrderDraft}
              applyIdFilters={() => {
                setPage(1);
                setVendorId(vendorDraft.trim());
                setOrderId(orderDraft.trim());
              }}
              page={page}
              setPage={setPage}
            />
          )}
          {tab === "commission" && (
            <Commission data={commission} page={page} setPage={setPage} />
          )}
          {tab === "reconciliation" && (
            <Reconciliation data={reconciliation} />
          )}
          {tab === "reports" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">Export reports</h2>
              <p className="mt-1 text-sm text-slate-500">
                Exports use the selected date range and authorized backend data.
              </p>
              <div className="mt-5 flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-xs font-semibold text-slate-600">
                  Report
                  <select
                    value={reportType}
                    onChange={(event) => setReportType(event.target.value)}
                    className="min-w-56 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    {reportTypes.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                {["csv", "pdf"].map((format) => (
                  <button
                    key={format}
                    type="button"
                    disabled={Boolean(downloading)}
                    onClick={() => downloadReport(format)}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-bold capitalize text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {format === "csv" ? <Download size={16} /> : <FileText size={16} />}
                    {downloading === `${reportType}-${format}` ? "Preparing…" : format}
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

function Metric({ label, value, note }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-extrabold text-slate-900">{value}</p>
      {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
    </article>
  );
}

function Overview({ data, reconciliation }) {
  const online = data?.onlinePayments || {};
  const liabilities = data?.vendorLiabilities || {};
  const platform = data?.platform || {};
  const cod = data?.riderCod || {};
  const refunds = data?.refunds || {};
  const isMismatch = Number(data?.reconciliation?.paymentLedgerDifferencePaise || 0) !== 0;
  return (
    <div className="space-y-5">
      {isMismatch && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          Captured payment totals differ from customer-payment ledger totals.
          Review reconciliation details; no historical records were changed.
        </div>
      )}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Captured online" value={money(online.capturedPaise)} note={`${number(online.capturedCount)} captured transactions`} />
        <Metric label="Failed payments" value={number(online.failedCount)} note="Excluded from captured totals" />
        <Metric label="Vendor payable pending" value={money(liabilities.pendingPaise)} note={`${number(liabilities.pendingCount)} pending/held settlements`} />
        <Metric label="Settlements paid" value={money(liabilities.paidPaise)} note={`${number(liabilities.paidCount)} provider-confirmed`} />
        <Metric label="Platform commission (net)" value={money(platform.commissionNetPaise)} note={`Gross ${money(platform.commissionGrossPaise)}`} />
        <Metric label="Gateway fees" value={money(online.gatewayFeePaise)} note="Provider fee records; fee tax included" />
        <Metric label="Route fees + tax" value={money(Number(platform.routeFeePaise || 0) + Number(platform.routeTaxPaise || 0))} />
        <Metric label="Completed refunds" value={money(refunds.completedPaise)} />
        <Metric label="Rider COD outstanding" value={money(cod.currentOutstandingBalancePaise)} note="Current balance snapshot" />
        <Metric label="COD settlements pending" value={money(cod.pendingVerificationPaise)} note="Provider payment or physical-cash verification pending" />
        <Metric label="COD collected in period" value={money(cod.periodCollectionsPaise)} note="Cash collection flow" />
        <Metric label="Completed COD remittances" value={money(cod.verifiedDepositsPaise)} note="Cash and provider-confirmed flows" />
      </section>
      <div className="flex flex-wrap gap-3">
        <Link className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700" to="/admin/receiving-accounts">Receiving accounts & provider</Link>
        <Link className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white" to="/admin/rider/payouts">Open Rider COD & deposits</Link>
        <Link className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700" to="/admin/vendor/settlements">Vendor settlements</Link>
        <Link className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700" to="/admin/feature-subscriptions">Vendor feature subscriptions</Link>
        <Link className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700" to="/admin/refunds">Refund management</Link>
      </div>
      <div className="text-xs text-slate-500">
        {number(Object.values(reconciliation?.counts || {}).reduce((sum, count) => sum + Number(count || 0), 0))} sampled reconciliation findings are available. See the reconciliation tab for the 100-item sample cap.
      </div>
    </div>
  );
}

function Pagination({ pagination, page, setPage }) {
  const pages = Number(pagination?.pages || 0);
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
      <span className="text-slate-500">Page {page} of {pages} · {number(pagination.total)} records</span>
      <div className="flex gap-2">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-md border px-3 py-1.5 disabled:opacity-40">Previous</button>
        <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-md border px-3 py-1.5 disabled:opacity-40">Next</button>
      </div>
    </div>
  );
}

function Ledger({ data, filters, setFilters, applyFilters, page, setPage }) {
  const rows = data?.entries || [];
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="grid gap-2 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className="sr-only" htmlFor="ledger-entry-type">Entry type</label>
        <select
          id="ledger-entry-type"
          value={filters.type}
          onChange={(event) => setFilters({ ...filters, type: event.target.value })}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          <option value="">All ledger types</option>
          {(data?.entryTypes || []).map((type) => (
            <option key={type} value={type}>{type.replaceAll("_", " ")}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="ledger-direction">Direction</label>
        <select
          id="ledger-direction"
          value={filters.direction}
          onChange={(event) => setFilters({ ...filters, direction: event.target.value })}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          <option value="">Debit and credit</option>
          <option value="debit">Debit</option>
          <option value="credit">Credit</option>
        </select>
        <input
          aria-label="Filter ledger by vendor ID"
          placeholder="Vendor ID"
          value={filters.vendorId}
          onChange={(event) => setFilters({ ...filters, vendorId: event.target.value })}
          className="rounded-lg border px-3 py-2 text-sm"
        />
        <input
          aria-label="Filter ledger by rider ID"
          placeholder="Rider ID"
          value={filters.riderId}
          onChange={(event) => setFilters({ ...filters, riderId: event.target.value })}
          className="rounded-lg border px-3 py-2 text-sm"
        />
        <input
          aria-label="Filter ledger by order ID"
          placeholder="Order ID"
          value={filters.orderId}
          onChange={(event) => setFilters({ ...filters, orderId: event.target.value })}
          className="rounded-lg border px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={applyFilters}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white"
        >
          Apply
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {["Recorded", "Entry", "Related record", "Vendor / rider", "Direction", "Amount", "Provider reference", "Description"].map((label) => (
                <th key={label} className="px-4 py-3 font-semibold">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((entry) => {
              const order =
                entry.orderId?.orderNumber ||
                entry.parentOrderId?.orderNumber ||
                String(
                  entry.orderId?._id ||
                    entry.orderId ||
                    entry.parentOrderId?._id ||
                    entry.parentOrderId ||
                    "",
                );
              const relatedRecord =
                order ||
                String(
                  entry.cashRemittanceId ||
                    entry.roomReservationId ||
                    entry.refundId ||
                    "",
                );
              const riderName = entry.riderId
                ? `${entry.riderId.firstName || ""} ${entry.riderId.lastName || ""}`.trim()
                : "";
              return (
                <tr key={entry._id} className="text-slate-700">
                  <td className="whitespace-nowrap px-4 py-3">
                    {entry.recordedAt ? new Date(entry.recordedAt).toLocaleString("en-IN") : "—"}
                  </td>
                  <td className="px-4 py-3 capitalize">{entry.entryType?.replaceAll("_", " ") || "—"}</td>
                  <td className="px-4 py-3">{relatedRecord || "—"}</td>
                  <td className="px-4 py-3">{entry.vendorId ? entry.vendorName || "Vendor" : riderName || "—"}</td>
                  <td className="px-4 py-3 capitalize">{entry.direction || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{money(entry.amountPaise)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{entry.paymentId?.razorpayPaymentId || entry.providerReference || "—"}</td>
                  <td className="max-w-72 px-4 py-3 text-xs text-slate-500">{entry.description || "—"}</td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr><td colSpan="8" className="px-4 py-12 text-center text-slate-500">No ledger entries match these filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination pagination={data?.pagination} page={page} setPage={setPage} />
    </section>
  );
}

function Payments({ data, status, setStatus, paymentMethod, setPaymentMethod, vendorDraft, setVendorDraft, orderDraft, setOrderDraft, applyIdFilters, page, setPage }) {
  const rows = data?.payments || [];
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
        <label className="sr-only" htmlFor="finance-payment-status">Payment status</label>
        <select id="finance-payment-status" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border px-3 py-2 text-sm">
          <option value="">All statuses</option>
          {["created", "pending", "authorized", "processing", "captured", "failed", "refunded", "partially_refunded", "reversed"].map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <label className="sr-only" htmlFor="finance-payment-method">Payment method</label>
        <select id="finance-payment-method" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="rounded-lg border px-3 py-2 text-sm">
          <option value="">All methods</option>
          {["card", "upi", "netbanking", "wallet"].map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <input aria-label="Filter by vendor ID" placeholder="Vendor ID" value={vendorDraft} onChange={(event) => setVendorDraft(event.target.value)} className="w-44 rounded-lg border px-3 py-2 text-sm" />
        <div className="flex items-center gap-2 rounded-lg border px-3">
          <Search size={15} className="text-slate-400" />
          <input aria-label="Filter by order ID" placeholder="Order ID" value={orderDraft} onChange={(event) => setOrderDraft(event.target.value)} className="w-52 py-2 text-sm outline-none" />
        </div>
        <button type="button" onClick={applyIdFilters} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white">Apply filters</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{["Order", "Vendor", "Captured", "Method", "Status", "Gross", "Gateway fee", "Commission", "Vendor payable", "Provider ref"].map((label) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => <tr key={row._id} className="text-slate-700">
              <td className="px-4 py-3">{row.orderNumber || String(row.internalOrderId || "").slice(-8) || "—"}</td>
              <td className="px-4 py-3">{row.vendorName || "—"}</td>
              <td className="px-4 py-3">{row.capturedAt ? new Date(row.capturedAt).toLocaleDateString("en-IN") : "—"}</td>
              <td className="px-4 py-3 uppercase">{row.method || "—"}</td>
              <td className="px-4 py-3">{row.status}</td>
              <td className="px-4 py-3">{money(row.amountPaise)}</td>
              <td className="px-4 py-3">{row.gatewayFeePaise == null ? "Not recorded" : money(row.gatewayFeePaise)}</td>
              <td className="px-4 py-3">{money(row.commissionPaise)}</td>
              <td className="px-4 py-3">{money(row.vendorPayablePaise)}</td>
              <td className="px-4 py-3 font-mono text-xs">{row.paymentId || "Missing"}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan="10" className="px-4 py-12 text-center text-slate-500">No payment records match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination pagination={data?.pagination} page={page} setPage={setPage} />
    </section>
  );
}

function Commission({ data, page, setPage }) {
  const summary = data?.summary || {};
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Gross commission" value={money(summary.grossCommissionPaise)} />
        <Metric label="Net commission" value={money(summary.netCommissionPaise)} />
        <Metric label="Refund adjustments" value={money(summary.adjustmentPaise)} />
      </div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h2 className="px-4 pt-4 font-bold text-slate-900">Vendor-wise commission</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500"><tr>{["Vendor", "Orders", "Gross commission", "Net commission"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.byVendor || []).map((row) => <tr key={`${row._id.vendorType}-${row._id.vendorId}`}><td className="px-4 py-3">{row.vendorName}</td><td className="px-4 py-3">{number(row.orderCount)}</td><td className="px-4 py-3">{money(row.grossCommissionPaise)}</td><td className="px-4 py-3">{money(row.netCommissionPaise)}</td></tr>)}
              {!data?.byVendor?.length && <tr><td colSpan="4" className="px-4 py-8 text-center text-slate-500">No vendor commission totals found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h2 className="px-4 pt-4 font-bold text-slate-900">Date-wise commission</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500"><tr>{["Date", "Orders", "Net commission"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.byDay || []).map((row) => <tr key={row._id}><td className="px-4 py-3">{row._id}</td><td className="px-4 py-3">{number(row.orderCount)}</td><td className="px-4 py-3">{money(row.netCommissionPaise)}</td></tr>)}
              {!data?.byDay?.length && <tr><td colSpan="3" className="px-4 py-8 text-center text-slate-500">No date-wise commission totals found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{["Order", "Vendor", "Rate", "Gross commission", "Net commission", "Refund adjustment", "Refund"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.rows || []).map((row, index) => <tr key={`${row.orderId}-${index}`}><td className="px-4 py-3">{row.orderNumber || "—"}</td><td className="px-4 py-3">{row.vendorName || "—"}</td><td className="px-4 py-3">{(Number(row.commissionRateBps || 0) / 100).toFixed(2)}%</td><td className="px-4 py-3">{money(row.grossCommissionPaise)}</td><td className="px-4 py-3">{money(row.netCommissionPaise)}</td><td className="px-4 py-3">{money(row.refundAdjustmentPaise)}</td><td className="px-4 py-3">{money(row.refundPaise)}</td></tr>)}
            {!data?.rows?.length && <tr><td colSpan="7" className="px-4 py-10 text-center text-slate-500">No commission records found.</td></tr>}
          </tbody>
        </table></div>
        <Pagination pagination={data?.pagination} page={page} setPage={setPage} />
      </section>
    </div>
  );
}

function Reconciliation({ data }) {
  const issues = data?.issues || {};
  const sections = [
    ["Payment / ledger mismatches", issues.paymentLedgerMismatches || []],
    ["Missing provider references", issues.missingProviderReferences || []],
    ["Duplicate provider references", issues.duplicateProviderReferences || []],
    ["Unmatched ledger entries", issues.unmatchedLedgerEntries || []],
    ["Vendor transfer exceptions", issues.pendingOrUnreferencedTransfers || []],
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Diagnostic and read-only. Samples are capped at 100 per category and do not represent total issue counts.
      </div>
      {sections.map(([title, rows]) => <section key={title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-bold text-slate-900">{title} <span className="text-sm font-medium text-slate-500">({rows.length} sampled)</span></h2>
        {rows.length ? <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{JSON.stringify(rows, null, 2)}</pre> : <p className="mt-2 text-sm text-slate-500">No sampled findings.</p>}
      </section>)}
    </div>
  );
}
