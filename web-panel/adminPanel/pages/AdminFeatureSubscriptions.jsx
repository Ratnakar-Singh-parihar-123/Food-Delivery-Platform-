import { useCallback, useEffect, useState } from "react";
import { BadgeDollarSign, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import {
  createAdminFeatureSubscriptionApi,
  getAdminFeatureSubscriptionsApi,
  getAllVendorsApi,
} from "../../src/api/adminApi";

const money = paise =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const initialForm = {
  vendorId: "",
  featureKey: "table_booking",
  planType: "monthly",
  amount: "",
  validityDays: "30",
  activationMode: "payment",
  startsAt: "",
};

export default function AdminFeatureSubscriptions() {
  const [vendors, setVendors] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [vendorResponse, subscriptionResponse] = await Promise.all([
        getAllVendorsApi({
          page: 1,
          limit: 100,
          businessType: "restaurant,dhaba,cafe",
        }),
        getAdminFeatureSubscriptionsApi(),
      ]);
      const nextVendors = vendorResponse?.data?.vendors || [];
      setVendors(nextVendors);
      setForm(current => ({
        ...current,
        vendorId: nextVendors.some(vendor => String(vendor._id) === current.vendorId)
          ? current.vendorId
          : String(nextVendors[0]?._id || ""),
      }));
      setSubscriptions(subscriptionResponse?.data?.subscriptions || []);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to load feature subscriptions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const submit = async event => {
    event.preventDefault();
    const amountRupees = Number(form.amount);
    const days = Number(form.validityDays);
    if (!form.vendorId || !Number.isFinite(amountRupees) || amountRupees < 0) {
      toast.error("Choose a vendor and enter a valid amount");
      return;
    }
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      toast.error("Validity must be from 1 to 3650 days");
      return;
    }
    try {
      setSaving(true);
      await createAdminFeatureSubscriptionApi(form.vendorId, {
        featureKey: form.featureKey,
        planType: form.planType,
        amountPaise: Math.round(amountRupees * 100),
        validityDays: days,
        activationMode: form.activationMode,
        ...(form.startsAt
          ? { startsAt: new Date(`${form.startsAt}T00:00:00`).toISOString() }
          : {}),
      });
      toast.success(
        form.activationMode === "manual"
          ? "Feature manually activated"
          : "Payment-based feature plan created",
      );
      await loadData();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to save the feature plan");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-orange-600">
            Admin-controlled access
          </p>
          <h1 className="mt-1 text-2xl font-black text-slate-900">
            Feature subscriptions
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Configure vendor-specific pricing and validity. Payment activation is completed only after backend Razorpay verification.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </header>

      <form
        onSubmit={submit}
        className="grid gap-4 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="text-xs font-bold text-slate-600">
          Vendor
          <select
            required
            value={form.vendorId}
            onChange={event => setForm({ ...form, vendorId: event.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
          >
            {vendors.map(vendor => (
              <option key={vendor._id} value={vendor._id}>
                {vendor.businessName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-600">
          Feature
          <select
            value={form.featureKey}
            onChange={event => setForm({ ...form, featureKey: event.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
          >
            <option value="table_booking">Table Booking</option>
            <option value="event_booking">Event Booking</option>
          </select>
        </label>
        <label className="text-xs font-bold text-slate-600">
          Plan
          <select
            value={form.planType}
            onChange={event => {
              const planType = event.target.value;
              const defaults = { monthly: "30", quarterly: "90", yearly: "365" };
              setForm({
                ...form,
                planType,
                validityDays: defaults[planType] || form.validityDays,
              });
            }}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
          >
            {["one_time", "monthly", "quarterly", "yearly", "custom"].map(plan => (
              <option key={plan} value={plan}>{plan.replaceAll("_", " ")}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-600">
          Amount (INR)
          <input
            required
            type="number"
            min="0"
            step="0.01"
            value={form.amount}
            onChange={event => setForm({ ...form, amount: event.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-xs font-bold text-slate-600">
          Validity (days)
          <input
            required
            type="number"
            min="1"
            max="3650"
            value={form.validityDays}
            onChange={event => setForm({ ...form, validityDays: event.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-xs font-bold text-slate-600">
          Activation
          <select
            value={form.activationMode}
            onChange={event => setForm({ ...form, activationMode: event.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
          >
            <option value="payment">Payment-based</option>
            <option value="manual">Manual activation</option>
          </select>
        </label>
        <label className="text-xs font-bold text-slate-600">
          Start date (optional)
          <input
            type="date"
            value={form.startsAt}
            onChange={event => setForm({ ...form, startsAt: event.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={saving || !vendors.length}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-black text-white disabled:opacity-50"
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Configure plan
          </button>
        </div>
      </form>

      <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 p-5">
          <BadgeDollarSign className="h-5 w-5 text-orange-500" />
          <h2 className="font-black text-slate-900">Subscription and renewal history</h2>
        </div>
        {subscriptions.length ? (
          <div className="divide-y divide-slate-100">
            {subscriptions.map(item => (
              <article
                key={item._id}
                className="grid gap-2 p-4 text-sm sm:grid-cols-[1.4fr_1fr_1fr_1fr]"
              >
                <div>
                  <p className="font-black text-slate-900">
                    {item.vendor?.businessName || "Vendor"} · {item.featureKey.replaceAll("_", " ")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.planType.replaceAll("_", " ")} · {item.validityDays} days
                  </p>
                </div>
                <p className="text-xs text-slate-600">{money(item.amountPaise)} · {item.payment?.status}</p>
                <p className="text-xs text-slate-600">
                  {item.startsAt ? new Date(item.startsAt).toLocaleDateString() : "Starts after payment"}
                  {" – "}
                  {item.expiresAt ? new Date(item.expiresAt).toLocaleDateString() : "—"}
                </p>
                <p className="text-xs font-bold capitalize text-slate-700">
                  {item.status.replaceAll("_", " ")} · {item.activationMode}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <p className="p-6 text-sm text-slate-500">No feature subscription history yet.</p>
        )}
      </section>
    </div>
  );
}
