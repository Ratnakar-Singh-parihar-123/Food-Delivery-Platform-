import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle,
  CircleHelp,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";
import {
  createPlatformReceivingAccountApi,
  getPlatformReceivingAccountsApi,
  getRazorpayProviderStatusApi,
  setPlatformReceivingAccountPrimaryApi,
  setPlatformReceivingAccountStatusApi,
  updatePlatformReceivingAccountApi,
} from "../../../src/api/adminApi";
import {
  AdminPageHeader,
  fmBtnPrimary,
} from "../../components/ui/AdminUI";

const PURPOSE_LABELS = {
  vendor_settlements: "Vendor settlements",
  rider_cod: "Rider COD settlements",
  subscriptions: "Vendor subscriptions",
  customer_orders: "Customer orders",
};

const EMPTY_FORM = {
  accountHolderName: "",
  bankName: "",
  accountNumber: "",
  ifscCode: "",
  branch: "",
  accountType: "current",
  purposes: [],
  reason: "",
};

export default function AdminReceivingAccounts() {
  const [accounts, setAccounts] = useState([]);
  const [purposes, setPurposes] = useState([]);
  const [primaryAccounts, setPrimaryAccounts] = useState({});
  const [provider, setProvider] = useState(null);
  const [encryptionConfigured, setEncryptionConfigured] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState("");
  const [primaryChoices, setPrimaryChoices] = useState({});
  const [primaryReasons, setPrimaryReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPurpose, setSavingPurpose] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [accountResponse, providerResponse] = await Promise.all([
        getPlatformReceivingAccountsApi(),
        getRazorpayProviderStatusApi(),
      ]);
      const data = accountResponse?.data || {};
      setAccounts(data.accounts || []);
      setPurposes(data.purposes || []);
      setPrimaryAccounts(data.primaryAccounts || {});
      setEncryptionConfigured(Boolean(data.encryptionConfigured));
      setProvider(providerResponse?.data || null);
      setPrimaryChoices(data.primaryAccounts || {});
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Unable to load payment account settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId("");
  };

  const submitAccount = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        ...form,
        accountHolderName: form.accountHolderName.trim(),
        bankName: form.bankName.trim(),
        accountNumber: form.accountNumber.trim(),
        ifscCode: form.ifscCode.trim().toUpperCase(),
        branch: form.branch.trim(),
        reason: form.reason.trim(),
      };
      if (editingId) {
        await updatePlatformReceivingAccountApi(editingId, payload);
        setSuccess("Receiving account updated.");
      } else {
        await createPlatformReceivingAccountApi(payload);
        setSuccess("Receiving account added.");
      }
      resetForm();
      await load();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Unable to save receiving account.",
      );
    } finally {
      setSaving(false);
    }
  };

  const editAccount = (account) => {
    setEditingId(account._id);
    setForm({
      accountHolderName: account.accountHolderName || "",
      bankName: account.bankName || "",
      accountNumber: "",
      ifscCode: account.ifscCode || "",
      branch: account.branch || "",
      accountType: account.accountType || "current",
      purposes: account.purposes || [],
      reason: "",
    });
    setError("");
    setSuccess("");
  };

  const togglePurpose = (purpose) => {
    setForm((current) => ({
      ...current,
      purposes: current.purposes.includes(purpose)
        ? current.purposes.filter((item) => item !== purpose)
        : [...current.purposes, purpose],
    }));
  };

  const savePrimary = async (purpose) => {
    const accountId = primaryChoices[purpose];
    const reason = (primaryReasons[purpose] || "").trim();
    if (!accountId || reason.length < 5) {
      setError("Choose an account and enter an audit reason of at least 5 characters.");
      return;
    }
    setSavingPurpose(purpose);
    setError("");
    setSuccess("");
    try {
      await setPlatformReceivingAccountPrimaryApi(accountId, purpose, reason);
      setSuccess(`${PURPOSE_LABELS[purpose]} primary account updated.`);
      setPrimaryReasons((current) => ({ ...current, [purpose]: "" }));
      await load();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Unable to update the primary receiving account.",
      );
    } finally {
      setSavingPurpose("");
    }
  };

  const toggleStatus = async (account) => {
    const status = account.status === "active" ? "inactive" : "active";
    const reason = window.prompt(
      `Audit reason for ${status === "active" ? "activating" : "deactivating"} this account`,
    );
    if (reason === null) return;
    setError("");
    setSuccess("");
    try {
      await setPlatformReceivingAccountStatusApi(account._id, {
        status,
        reason,
      });
      setSuccess(`Receiving account ${status}.`);
      await load();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Unable to update account status.",
      );
    }
  };

  const availableAccounts = (purpose) =>
    accounts.filter(
      (account) =>
        account.status === "active" && account.purposes?.includes(purpose),
    );

  return (
    <main className="mx-auto max-w-[1500px] space-y-5">
      <AdminPageHeader
        badge="Finance controls"
        icon={ShieldCheck}
        title="Receiving Accounts & Provider Status"
        subtitle="Manage encrypted FoodMitra account records and inspect server-side Razorpay configuration."
        actions={
          <button onClick={load} disabled={loading} className={fmBtnPrimary}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-bold text-slate-900">Razorpay configuration</h2>
            <p className="mt-1 text-sm text-slate-500">
              Credentials are read from server environment configuration and are never editable or returned as secrets here.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${provider?.credentialsConfigured ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
            {provider?.credentialsConfigured ? "Server credentials configured" : "Credentials not configured"}
          </span>
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-500">Key ID</dt>
            <dd className="mt-1 font-bold text-slate-800">{provider?.keyIdMasked || "Not set"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-500">Environment</dt>
            <dd className="mt-1 font-bold capitalize text-slate-800">{provider?.environment || "Unknown"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-500">Webhook secret</dt>
            <dd className="mt-1 font-bold text-slate-800">{provider?.webhookConfigured ? "Configured" : "Not configured"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-500">Razorpay Route</dt>
            <dd className="mt-1 font-bold text-slate-800">{provider?.routeTransfersEnabled ? "Enabled by server config" : "Disabled by server config"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-500">Merchant settlement account</dt>
            <dd className="mt-1 font-bold capitalize text-slate-800">{provider?.settlementAccountStatus?.replaceAll("_", " ") || "Not queried"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-500">Payment methods</dt>
            <dd className="mt-1 font-bold text-slate-800">Controlled by Razorpay</dd>
          </div>
        </dl>
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" />
          {provider?.verificationNote || "Settlement account and payment method availability are not verified by this server."} FoodMitra account records below do not change Razorpay settlement routing; verify the merchant bank account and enabled methods in Razorpay.
        </p>
      </section>

      {!encryptionConfigured && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Bank-account encryption is not configured. Provision <code>BANK_DETAILS_ENCRYPTION_KEY</code> securely on the server before adding or editing account numbers.
        </div>
      )}

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(340px,0.7fr)]">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-900">Primary account by purpose</h2>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {purposes.map((purpose) => {
              const choices = availableAccounts(purpose);
              const currentAccount = accounts.find(
                (account) => account._id === primaryAccounts[purpose],
              );
              return (
                <article key={purpose} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h3 className="font-bold text-slate-900">{PURPOSE_LABELS[purpose] || purpose}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Current: {currentAccount ? `${currentAccount.bankName} · ${currentAccount.accountNumberMasked}` : "No primary account"}
                  </p>
                  <div className="mt-3 grid gap-2">
                    <select
                      value={primaryChoices[purpose] || ""}
                      onChange={(event) => setPrimaryChoices((current) => ({ ...current, [purpose]: event.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="">Select an active account</option>
                      {choices.map((account) => (
                        <option key={account._id} value={account._id}>
                          {account.bankName} · {account.accountNumberMasked}
                        </option>
                      ))}
                    </select>
                    <input
                      value={primaryReasons[purpose] || ""}
                      onChange={(event) => setPrimaryReasons((current) => ({ ...current, [purpose]: event.target.value }))}
                      placeholder="Audit reason"
                      maxLength={500}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => savePrimary(purpose)}
                      disabled={savingPurpose === purpose || !choices.length}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {savingPurpose === purpose && <LoaderCircle className="h-4 w-4 animate-spin" />}
                      Set primary
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-bold text-slate-900">FoodMitra receiving accounts</h2>
            </div>
            {loading ? (
              <div className="flex min-h-32 items-center justify-center text-sm text-slate-500">
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Loading accounts…
              </div>
            ) : accounts.length ? (
              <div className="divide-y divide-slate-100">
                {accounts.map((account) => (
                  <article key={account._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">{account.bankName} · {account.accountNumberMasked}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {account.accountHolderName} · {account.ifscCode} · {account.accountType}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {account.purposes?.map((purpose) => (
                          <span key={purpose} className={`rounded-full px-2 py-1 text-[10px] font-bold ${account.primaryFor?.includes(purpose) ? "bg-orange-100 text-orange-800" : "bg-slate-100 text-slate-600"}`}>
                            {PURPOSE_LABELS[purpose] || purpose}{account.primaryFor?.includes(purpose) ? " · Primary" : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${account.status === "active" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
                        {account.status}
                      </span>
                      <button type="button" onClick={() => editAccount(account)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                        Edit
                      </button>
                      <button type="button" onClick={() => toggleStatus(account)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                        {account.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="p-5 text-sm text-slate-500">No receiving accounts have been configured.</p>
            )}
          </div>
        </div>

        <form onSubmit={submitAccount} className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            {editingId ? <Save className="h-5 w-5 text-orange-600" /> : <Plus className="h-5 w-5 text-orange-600" />}
            <h2 className="font-black text-slate-900">{editingId ? "Edit receiving account" : "Add receiving account"}</h2>
          </div>
          <label className="block text-xs font-bold text-slate-600">
            Account holder name
            <input required maxLength={120} value={form.accountHolderName} onChange={(event) => setForm({ ...form, accountHolderName: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Bank name
            <input required maxLength={120} value={form.bankName} onChange={(event) => setForm({ ...form, bankName: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Account number {editingId ? "(leave blank to keep current)" : ""}
            <input required={!editingId} inputMode="numeric" autoComplete="off" maxLength={22} value={form.accountNumber} onChange={(event) => setForm({ ...form, accountNumber: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-600">
              IFSC
              <input required maxLength={11} value={form.ifscCode} onChange={(event) => setForm({ ...form, ifscCode: event.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm uppercase" />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              Account type
              <select value={form.accountType} onChange={(event) => setForm({ ...form, accountType: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">
                <option value="current">Current</option>
                <option value="savings">Savings</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-bold text-slate-600">
            Branch (optional)
            <input maxLength={120} value={form.branch} onChange={(event) => setForm({ ...form, branch: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
          </label>
          <fieldset>
            <legend className="mb-2 text-xs font-bold text-slate-600">Account purposes</legend>
            <div className="grid gap-2">
              {purposes.map((purpose) => (
                <label key={purpose} className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={form.purposes.includes(purpose)} onChange={() => togglePurpose(purpose)} className="h-4 w-4 accent-orange-600" />
                  {PURPOSE_LABELS[purpose] || purpose}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-xs font-bold text-slate-600">
            Audit reason
            <input required minLength={5} maxLength={500} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saving || !encryptionConfigured} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-black text-white disabled:opacity-50">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {saving ? "Saving…" : editingId ? "Save account" : "Add account"}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className="rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700">
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
