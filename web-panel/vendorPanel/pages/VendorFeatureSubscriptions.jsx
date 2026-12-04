import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, CreditCard, LoaderCircle, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import {
  createVendorFeaturePaymentOrderApi,
  getVendorFeatureSubscriptionsApi,
  verifyVendorFeaturePaymentApi,
} from "../../src/api/vendorApi";

const money = paise =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const loadCheckout = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Unable to load Razorpay Checkout"));
    document.body.appendChild(script);
  });

export default function VendorFeatureSubscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await getVendorFeatureSubscriptionsApi();
      setSubscriptions(response?.data?.subscriptions || []);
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

  const pay = async subscription => {
    try {
      setPayingId(String(subscription._id));
      await loadCheckout();
      const response = await createVendorFeaturePaymentOrderApi(subscription._id);
      const order = response?.data;
      if (!order?.razorpayOrderId || !order?.keyId) {
        throw new Error("The server returned incomplete payment details");
      }
      const checkout = new window.Razorpay({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: order.amount,
        currency: order.currency,
        name: "FoodMitra",
        description: `${subscription.featureKey.replaceAll("_", " ")} feature access`,
        handler: async result => {
          try {
            await verifyVendorFeaturePaymentApi(subscription._id, {
              razorpayOrderId: result.razorpay_order_id,
              razorpayPaymentId: result.razorpay_payment_id,
              razorpaySignature: result.razorpay_signature,
            });
            toast.success("Payment verified and feature activated");
            await loadData();
          } catch (error) {
            toast.error(error?.response?.data?.message || "Payment verification failed");
          } finally {
            setPayingId("");
          }
        },
        modal: {
          ondismiss: () => setPayingId(""),
        },
      });
      checkout.on("payment.failed", failure => {
        toast.error(failure?.error?.description || "Payment was not completed");
        setPayingId("");
      });
      checkout.open();
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message || "Unable to start payment");
      setPayingId("");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  const active = subscriptions.filter(item => item.status === "active");
  const inactive = subscriptions.filter(item => item.status !== "active");

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-orange-600">
            Vendor account
          </p>
          <h1 className="mt-1 text-2xl font-black text-slate-900">
            Feature access & plans
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review activations, payment status, validity and renewal history configured by FoodMitra Admin.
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

      <section>
        <h2 className="mb-3 text-lg font-black text-slate-900">Active features</h2>
        {active.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {active.map(item => (
              <article key={item._id} className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-black capitalize text-slate-900">{item.featureKey.replaceAll("_", " ")}</p>
                    <p className="mt-1 text-xs capitalize text-slate-500">
                      {item.planType.replaceAll("_", " ")} · {money(item.amountPaise)} · {item.payment?.status}
                    </p>
                  </div>
                  <BadgeCheck className="h-5 w-5 shrink-0 text-emerald-600" />
                </div>
                <p className="mt-4 text-xs text-slate-600">
                  Valid through {item.expiresAt ? new Date(item.expiresAt).toLocaleDateString() : "not set"}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm text-slate-500">
            No active feature subscriptions. Contact Admin for feature access.
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-black text-slate-900">Plans and renewal history</h2>
        </div>
        {inactive.length ? (
          <div className="divide-y divide-slate-100">
            {inactive.map(item => {
              const busy = payingId === String(item._id);
              return (
                <article key={item._id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-black capitalize text-slate-900">{item.featureKey.replaceAll("_", " ")}</p>
                    <p className="mt-1 text-xs capitalize text-slate-500">
                      {item.planType.replaceAll("_", " ")} · {item.validityDays} days · {money(item.amountPaise)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.startsAt
                        ? `${new Date(item.startsAt).toLocaleDateString()} – ${new Date(item.expiresAt).toLocaleDateString()}`
                        : "Validity starts after successful payment"}
                      {" · Payment: "}
                      {item.payment?.status || "not_required"} · {item.status.replaceAll("_", " ")}
                    </p>
                  </div>
                  {item.status === "pending_payment" ? (
                    <button
                      type="button"
                      disabled={Boolean(payingId)}
                      onClick={() => pay(item)}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-xs font-black text-white disabled:opacity-50"
                    >
                      {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                      {busy ? "Waiting for payment" : "Pay securely"}
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="p-5 text-sm text-slate-500">No pending or past subscription records.</p>
        )}
      </section>
    </div>
  );
}
