import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Banknote,
  CircleDollarSign,
  LoaderCircle,
  RefreshCw,
  Store,
} from "lucide-react";
import { getTiffinEarningsSummary } from "../../../src/api/adminApi";

const formatRupees = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function TiffinEarnings() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getTiffinEarningsSummary({
        page,
        limit: 50,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setData(response?.data?.data || null);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Could not load tiffin ledger and payout data.",
      );
    } finally {
      setLoading(false);
    }
  }, [endDate, page, startDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const summary = data?.summary || {};
  const houses = data?.houses || [];
  const pagination = data?.pagination;

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Tiffin House earnings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ledger-backed credits, deductions, and payout activity for the
            selected period. Transfers are not treated as paid until their
            payout record is confirmed.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60"
        >
          {loading ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Refresh
        </button>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          icon={CircleDollarSign}
          label="Net vendor earnings"
          value={formatRupees(summary.earningsPaise)}
        />
        <StatCard
          icon={Banknote}
          label="Deductions"
          value={formatRupees(summary.deductionsPaise)}
        />
        <StatCard
          icon={Banknote}
          label="Paid out"
          value={formatRupees(summary.paidOutPaise)}
        />
        <StatCard
          icon={Banknote}
          label="Pending payouts"
          value={formatRupees(summary.pendingPayoutPaise)}
        />
        <StatCard
          icon={Banknote}
          label="Failed payouts"
          value={formatRupees(summary.failedPayoutPaise)}
        />
        <StatCard
          icon={Store}
          label="Net for selected period"
          value={formatRupees(summary.periodNetPaise)}
        />
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end">
        <label className="space-y-1 text-sm font-medium text-slate-700">
          <span>From</span>
          <input
            type="date"
            value={startDate}
            onChange={(event) => {
              setPage(1);
              setStartDate(event.target.value);
            }}
            className="block rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          <span>To</span>
          <input
            type="date"
            value={endDate}
            onChange={(event) => {
              setPage(1);
              setEndDate(event.target.value);
            }}
            className="block rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Tiffin house</th>
                <th className="px-5 py-3">Net earnings</th>
                <th className="px-5 py-3">Deductions</th>
                <th className="px-5 py-3">Paid out</th>
                <th className="px-5 py-3">Pending payout</th>
                <th className="px-5 py-3">Failed payout</th>
                <th className="px-5 py-3">Period net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    <LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />
                    Loading tiffin financials…
                  </td>
                </tr>
              ) : houses.length ? (
                houses.map((house) => (
                  <tr key={house._id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">
                        {house.businessName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {house.email || "No email"}
                      </p>
                    </td>
                    <td className="px-5 py-4">{formatRupees(house.earningsPaise)}</td>
                    <td className="px-5 py-4">{formatRupees(house.deductionsPaise)}</td>
                    <td className="px-5 py-4">{formatRupees(house.paidOutPaise)}</td>
                    <td className="px-5 py-4">{formatRupees(house.pendingPayoutPaise)}</td>
                    <td className="px-5 py-4">{formatRupees(house.failedPayoutPaise)}</td>
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      {formatRupees(house.periodNetPaise)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    No tiffin financial records match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {pagination?.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
            <span>
              Page {pagination.page} of {pagination.pages} · {pagination.total} houses
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.pages || loading}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="rounded-xl bg-orange-50 p-2 text-orange-700">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="text-lg font-bold text-slate-900">{value}</p>
        </div>
      </div>
    </article>
  );
}
