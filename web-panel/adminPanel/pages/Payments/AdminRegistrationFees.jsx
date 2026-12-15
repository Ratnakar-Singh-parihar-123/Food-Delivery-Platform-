import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  IndianRupee,
  RefreshCw,
  Search,
  Settings,
  UserCheck,
  WalletCards,
} from "lucide-react";
import {
  getRegistrationFeeConfiguration,
  getRegistrationFeePayments,
  getAllVendors,
  setVendorRegistrationFeeExemption,
  updateRegistrationFeeConfiguration,
  approveVendorApi,
} from "../../../src/api/adminApi";
import {
  AdminLoadingState,
  AdminErrorBanner,
  AdminPageHeader,
  AdminSurface,
  fmBtnPrimary,
  fmBtnSecondary,
  fmInputClass,
} from "../../components/ui/AdminUI";

const paiseToRupees = (value) =>
  (Number(value || 0) / 100).toFixed(2);

export default function AdminRegistrationFees() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [configuration, setConfiguration] = useState(null);
  const [payments, setPayments] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [form, setForm] = useState({
    enabled: false,
    amount: "",
    qrImageUrl: "",
    upiId: "",
    supportedPaymentMethods: ["razorpay"],
  });
  const [waiverTarget, setWaiverTarget] = useState(null);
  const [waiverReason, setWaiverReason] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [feeResponse, paymentResponse, vendorResponse] = await Promise.all([
        getRegistrationFeeConfiguration(),
        getRegistrationFeePayments(),
        getAllVendors(),
      ]);
      const fee = feeResponse?.data?.configuration || null;
      setConfiguration(fee);
      setPayments(paymentResponse?.data?.payments || []);
      setVendors(vendorResponse?.data?.vendors || []);
      setForm({
        enabled: Boolean(fee?.enabled),
        amount: fee?.amountPaise ? paiseToRupees(fee.amountPaise) : "",
        qrImageUrl: fee?.qrImageUrl || "",
        upiId: fee?.upiId || "",
        supportedPaymentMethods:
          fee?.supportedPaymentMethods?.length
            ? fee.supportedPaymentMethods
            : ["razorpay"],
      });
    } catch (loadError) {
      setError(loadError?.response?.data?.message || "Unable to load registration fee settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveConfiguration = async (event) => {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("Enter a valid fee amount.");
      return;
    }
    setSaving(true);
    try {
      await updateRegistrationFeeConfiguration({
        enabled: form.enabled,
        amountPaise: Math.round(amount * 100),
        qrImageUrl: form.qrImageUrl.trim(),
        upiId: form.upiId.trim(),
        supportedPaymentMethods: form.supportedPaymentMethods,
        reason: form.enabled
          ? "Updated registration fee configuration"
          : "Disabled registration fees",
      });
      toast.success("Registration fee settings saved.");
      await load();
    } catch (saveError) {
      toast.error(saveError?.response?.data?.message || "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const approveRegistration = async (vendor) => {
    try {
      await approveVendorApi(vendor._id, "vendor");
      toast.success("Eligible vendor registration approved.");
      await load();
    } catch (approvalError) {
      toast.error(
        approvalError?.response?.data?.message ||
          "Vendor is not eligible for approval yet.",
      );
    }
  };

  const waiveFee = async () => {
    if (!waiverTarget || waiverReason.trim().length < 5) {
      toast.error("Add a clear waiver reason.");
      return;
    }
    try {
      await setVendorRegistrationFeeExemption(
        waiverTarget._id,
        true,
        waiverReason.trim(),
      );
      toast.success("Vendor registration fee waived.");
      setWaiverTarget(null);
      setWaiverReason("");
      await load();
    } catch (waiverError) {
      toast.error(waiverError?.response?.data?.message || "Unable to waive fee.");
    }
  };

  const filteredPayments = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return payments.filter((payment) => {
      if (paymentFilter !== "all" && payment.status !== paymentFilter) return false;
      if (!needle) return true;
      return [
        payment.providerOrderId,
        payment.providerPaymentId,
        payment.idempotencyKey,
        String(payment.vendorId),
      ].some((value) => String(value || "").toLowerCase().includes(needle));
    });
  }, [payments, paymentFilter, search]);

  const pendingVendors = useMemo(
    () =>
      vendors.filter(
        (vendor) =>
          vendor.approvalStatus === "pending" &&
          ["pending", "verified", "exempt"].includes(
            vendor.registrationFeeStatus,
          ),
      ),
    [vendors],
  );

  if (loading) return <AdminLoadingState label="Loading registration fees..." />;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <AdminPageHeader
        badge="Vendor Onboarding"
        icon={WalletCards}
        title="Registration Fee"
        subtitle="Configure provider-verified vendor registration charges and fee exemptions."
        actions={
          <button type="button" className={fmBtnSecondary} onClick={load}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      <AdminErrorBanner message={error} onRetry={load} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(420px,1.1fr)]">
        <AdminSurface>
          <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
            <Settings className="h-5 w-5 text-orange-500" />
            <div>
              <h2 className="font-black text-slate-950">Global configuration</h2>
              <p className="text-xs text-slate-500">Changes apply to future registrations only.</p>
            </div>
          </div>
          <form onSubmit={saveConfiguration} className="space-y-4 p-5">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
              <div>
                <p className="text-sm font-bold text-slate-900">Registration fee</p>
                <p className="mt-1 text-xs text-slate-500">
                  {form.enabled ? "Pending vendors must pay or receive a waiver." : "Registration is free globally."}
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(event) =>
                  setForm((current) => ({ ...current, enabled: event.target.checked }))
                }
                className="h-5 w-5 accent-orange-500"
              />
            </label>

            <label className="block text-xs font-bold text-slate-600">
              Fee amount (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.amount}
                onChange={(event) =>
                  setForm((current) => ({ ...current, amount: event.target.value }))
                }
                className={fmInputClass}
              />
            </label>

            <label className="block text-xs font-bold text-slate-600">
              Admin UPI ID
              <input
                value={form.upiId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, upiId: event.target.value }))
                }
                className={fmInputClass}
                placeholder="foodmitra@bank"
              />
            </label>

            <label className="block text-xs font-bold text-slate-600">
              QR image URL
              <input
                value={form.qrImageUrl}
                onChange={(event) =>
                  setForm((current) => ({ ...current, qrImageUrl: event.target.value }))
                }
                className={fmInputClass}
                placeholder="/uploads/admin/registration-fee-qr.png"
              />
            </label>

            {form.qrImageUrl && (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3">
                <img
                  src={form.qrImageUrl}
                  alt="Registration fee QR"
                  className="mx-auto h-40 w-40 object-contain"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className={`${fmBtnPrimary} w-full`}
            >
              {saving ? "Saving…" : "Save fee settings"}
            </button>
          </form>
        </AdminSurface>

        <AdminSurface>
          <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
            <UserCheck className="h-5 w-5 text-orange-500" />
            <div>
              <h2 className="font-black text-slate-950">Pending registrations</h2>
              <p className="text-xs text-slate-500">{pendingVendors.length} vendors need review.</p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingVendors.length ? (
              pendingVendors.slice(0, 12).map((vendor) => (
                <div key={vendor._id} className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{vendor.businessName}</p>
                    <p className="mt-1 text-xs text-slate-500">{vendor.phone || vendor.email}</p>
                    <p className="mt-1 text-[11px] font-bold uppercase text-slate-400">
                      {vendor.registrationFeeStatus || "pending"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={fmBtnSecondary}
                      onClick={() => {
                        setWaiverTarget(vendor);
                        setWaiverReason("");
                      }}
                    >
                      Waive fee
                    </button>
                    {["verified", "exempt"].includes(vendor.registrationFeeStatus) && (
                      <button
                        type="button"
                        className={fmBtnPrimary}
                        onClick={() => approveRegistration(vendor)}
                      >
                        Approve
                      </button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                No pending fee registrations.
              </p>
            )}
          </div>
        </AdminSurface>
      </div>

      <AdminSurface>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3 flex-1">
            <IndianRupee className="h-5 w-5 text-orange-500" />
            <div>
              <h2 className="font-black text-slate-950">Payment history</h2>
              <p className="text-xs text-slate-500">{filteredPayments.length} matching payments</p>
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${fmInputClass} !mt-0 pl-9`}
              placeholder="Search provider reference"
            />
          </div>
          <select
            value={paymentFilter}
            onChange={(event) => setPaymentFilter(event.target.value)}
            className={`${fmInputClass} !mt-0`}
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Vendor</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-left">Provider order</th>
                <th className="px-5 py-3 text-left">Provider payment</th>
                <th className="px-5 py-3 text-left">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.map((payment) => (
                <tr key={payment._id}>
                  <td className="px-5 py-3 font-mono text-xs">{String(payment.vendorId)}</td>
                  <td className="px-5 py-3 text-right font-bold">
                    ₹{paiseToRupees(payment.amountPaise)}
                  </td>
                  <td className="px-5 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize">
                      {payment.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs">{payment.providerOrderId || "—"}</td>
                  <td className="px-5 py-3 font-mono text-xs">{payment.providerPaymentId || "—"}</td>
                  <td className="px-5 py-3 text-slate-500">
                    {payment.createdAt ? new Date(payment.createdAt).toLocaleString("en-IN") : "—"}
                  </td>
                </tr>
              ))}
              {!filteredPayments.length && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No registration fee payments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AdminSurface>

      {waiverTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-lg font-black text-slate-950">Waive registration fee</h3>
            <p className="mt-1 text-sm text-slate-500">{waiverTarget.businessName}</p>
            <label className="mt-4 block text-xs font-bold text-slate-600">
              Waiver reason
              <textarea
                value={waiverReason}
                onChange={(event) => setWaiverReason(event.target.value)}
                className={`${fmInputClass} min-h-24`}
                placeholder="Required for audit history"
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className={fmBtnSecondary}
                onClick={() => setWaiverTarget(null)}
              >
                Cancel
              </button>
              <button type="button" className={fmBtnPrimary} onClick={waiveFee}>
                Confirm waiver
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
