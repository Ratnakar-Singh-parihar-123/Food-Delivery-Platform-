import { useState } from "react";
import {
  AlertCircle,
  CheckCircle,
  CircleHelp,
  LoaderCircle,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  getVendorLinkedAccountApi,
  updateVendorLinkedAccountApi,
} from "../../../src/api/adminApi";
import { AdminPageHeader } from "../../components/ui/AdminUI";

export default function AdminVendorAccounts() {
  const [entityType, setEntityType] = useState("vendor");
  const [vendorId, setVendorId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [clearAccount, setClearAccount] = useState(false);
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refreshAccount = async () => {
    setError("");
    setLoading(true);
    try {
      const response = await getVendorLinkedAccountApi(
        vendorId.trim(),
        entityType,
      );
      const data = response?.data;
      setStatus(data);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Could not load the vendor payment account.",
      );
    } finally {
      setLoading(false);
    }
  };

  const loadAccount = async (event) => {
    event.preventDefault();
    setSuccess("");
    setStatus(null);
    setAccountId("");
    setClearAccount(false);
    await refreshAccount();
  };

  const saveAccount = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!clearAccount && !accountId.trim()) {
      setError("Enter the Razorpay Route linked-account ID to verify.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        accountId: clearAccount ? "" : accountId.trim(),
        clearAccount,
        reason: reason.trim(),
      };
      const response = await updateVendorLinkedAccountApi(
        vendorId.trim(),
        payload,
        entityType,
      );
      setSuccess(response?.message || "Linked-account configuration updated.");
      setReason("");
      await refreshAccount();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Could not update the vendor payment account.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1200px] space-y-5">
      <AdminPageHeader
        badge="Marketplace Finance"
        icon={ShieldCheck}
        title="Payout Accounts"
        subtitle="Configure linked-account IDs only after provider onboarding and KYC review."
      />

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          <CheckCircle className="h-5 w-5 shrink-0" />
          {success}
        </div>
      )}

      <form
        onSubmit={loadAccount}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row"
      >
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
          <span>Account type</span>
          <select
            value={entityType}
            onChange={(event) => {
              setEntityType(event.target.value);
              setStatus(null);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
          >
            <option value="vendor">Vendor</option>
            <option value="tiffinHouse">Tiffin House</option>
          </select>
        </label>
        <label className="min-w-0 flex-1 space-y-1.5 text-sm font-medium text-slate-700">
          <span>{entityType === "tiffinHouse" ? "Tiffin House ID" : "Vendor ID"}</span>
          <input
            required
            value={vendorId}
            onChange={(event) => setVendorId(event.target.value)}
            placeholder="Paste the vendor ID"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
          />
        </label>
        <button
          type="submit"
          disabled={loading || !vendorId.trim()}
          className="inline-flex items-center justify-center gap-2 self-end rounded-xl bg-slate-900 px-4 py-2.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {loading ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          Load account
        </button>
      </form>

      {status && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {status.vendorName}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Account: {status.accountConfigured ? "Configured" : "Not configured"}{" "}
              · Provider verification:{" "}
              {status.providerVerified ? "Verified" : "Not verified"} · Route:{" "}
              {status.routeStatus || "not submitted"} · Bank details:{" "}
              {status.bankVerified ? "Verified" : "Not verified"}
            </p>
            {status.routeStatusReason && (
              <p className="mt-2 text-sm text-slate-600">
                {status.routeStatusReason}
              </p>
            )}
          </div>
          <form onSubmit={saveAccount} className="space-y-5">
            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              <span>Razorpay Route linked-account ID</span>
              <input
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
                placeholder="acc_..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
            <label className="flex items-start gap-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={clearAccount}
                onChange={(event) => {
                  setClearAccount(event.target.checked);
                  if (event.target.checked) {
                    setAccountId("");
                  }
                }}
                className="mt-0.5 h-4 w-4 accent-red-600"
              />
              Remove the configured linked account and block future settlements
            </label>
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              Saving an account ID fetches it from Razorpay and checks its
              vendor reference, Route activation, settlement-account
              verification, and creation time. Provider KYC onboarding must be
              completed through Razorpay; this panel cannot mark it verified
              manually.
            </p>
            <label className="block space-y-1.5 text-sm font-medium text-slate-700">
              <span>Audit reason</span>
              <input
                required
                minLength={5}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Document the provider verification or account change"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
            {!status.bankVerified && (
              <p className="flex items-start gap-2 text-sm text-slate-600">
                <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" />
                Settlements remain blocked until the account bank details are
                separately verified.
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {saving
                ? "Verifying…"
                : clearAccount
                  ? "Remove payout account"
                  : "Verify & save payout account"}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
