import { useEffect, useState } from "react";
import {
  AlertCircle,
  LoaderCircle,
  Package,
  RefreshCw,
  Store,
} from "lucide-react";
import {
  getAllSubscriptionPlans,
  getAllSubscriptions,
} from "../../../src/api/adminApi";

export default function TiffinSubscriptions() {
  const [activeTab, setActiveTab] = useState("plans");
  const [plans, setPlans] = useState([]);
  const [houseAccounts, setHouseAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const request =
      activeTab === "plans"
        ? getAllSubscriptionPlans()
        : getAllSubscriptions();
    request
      .then((response) => {
        if (!active) return;
        const result = response?.data?.data || {};
        if (activeTab === "plans") setPlans(result.plans || []);
        else setHouseAccounts(result.houseAccounts || []);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError?.response?.data?.message ||
              "Could not load tiffin subscription data.",
          );
        }
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [activeTab, reloadKey]);

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">
          Tiffin subscription records
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Meal-plan catalog and tiffin-house account status are shown from the
          database. Customer subscription invoices and recurring billing are
          not currently recorded by the backend.
        </p>
      </header>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <TabButton
          selected={activeTab === "plans"}
          onClick={() => setActiveTab("plans")}
          icon={Package}
        >
          Meal plans
        </TabButton>
        <TabButton
          selected={activeTab === "subscriptions"}
          onClick={() => setActiveTab("subscriptions")}
          icon={Store}
        >
          Tiffin house account status
        </TabButton>
        <button
          type="button"
          onClick={() => setReloadKey((current) => current + 1)}
          disabled={loading}
          aria-label="Refresh current tab"
          className="ml-auto inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 disabled:opacity-50"
        >
          {loading && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {!loading && <RefreshCw className="h-4 w-4" />}
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-48 items-center justify-center text-slate-500">
          <LoaderCircle className="mr-2 h-5 w-5 animate-spin" />
          Loading tiffin subscription data…
        </div>
      ) : activeTab === "plans" ? (
        plans.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <article
                key={plan._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-slate-900">{plan.name}</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {plan.description || "No description"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      plan.isActive
                        ? "bg-green-100 text-green-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {plan.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <p className="mt-4 text-2xl font-bold text-slate-900">
                  ₹{Number(plan.price || 0).toLocaleString("en-IN")}
                </p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <Info label="Duration" value={`${plan.duration} days`} />
                  <Info label="Meals per day" value={plan.mealsPerDay || 1} />
                  <Info
                    label="Tiffin house"
                    value={plan.tiffinHouse?.businessName || "Unknown"}
                  />
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState message="No meal subscription plans have been created." />
        )
      ) : houseAccounts.length ? (
        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Tiffin house</th>
                <th className="px-5 py-3">Account status</th>
                <th className="px-5 py-3">Paused until</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {houseAccounts.map((house) => (
                <tr key={house._id}>
                  <td className="px-5 py-4 font-medium text-slate-900">
                    {house.businessName}
                    <p className="text-xs font-normal text-slate-500">
                      {house.ownerFirstName} {house.ownerLastName}
                    </p>
                  </td>
                  <td className="px-5 py-4 capitalize">
                    {house.subscriptionStatus || "unknown"}
                  </td>
                  <td className="px-5 py-4 text-slate-600">
                    {house.subscriptionPausedUntil
                      ? new Date(house.subscriptionPausedUntil).toLocaleString()
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <EmptyState message="No tiffin house account records found." />
      )}
    </main>
  );
}

function TabButton({ selected, onClick, icon: Icon, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
        selected
          ? "border-orange-500 text-orange-700"
          : "border-transparent text-slate-500 hover:text-slate-800"
      }`}
    >
      <Icon className="h-4 w-4" />
      {children}
    </button>
  );
}

function Info({ label, value }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-slate-800">{value}</dd>
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
      {message}
    </div>
  );
}
