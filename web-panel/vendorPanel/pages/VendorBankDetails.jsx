import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  CreditCard,
  QrCode,
  User,
  LoaderCircle,
  AlertCircle,
  Edit2,
  Save,
  X,
  CheckCircle2,
  ShieldCheck,
  Check,
  RefreshCw,
  Copy,
} from "lucide-react";
import toast from "react-hot-toast";

import {
  getVendorProfileApi,
  updateVendorBankApi,
} from "../../src/api/vendorApi";

export default function VendorBankDetails() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bankDetails, setBankDetails] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  const [formData, setFormData] = useState({
    accountHolderName: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    upiId: "",
  });

  const fetchBankDetails = async () => {
    try {
      setLoading(true);
      const res = await getVendorProfileApi();
      const bank = res?.data?.vendor?.bankDetails || {};
      setBankDetails(bank);
      setFormData({
        accountHolderName: bank.accountHolderName || "",
        bankName: bank.bankName || "",
        accountNumber: bank.accountNumber || "",
        ifscCode: bank.ifscCode || "",
        upiId: bank.upiId || "",
      });
    } catch (err) {
      console.error("Bank details load error:", err);
      toast.error("Could not load bank details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBankDetails();
  }, []);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (
      !formData.accountHolderName.trim() ||
      !formData.bankName.trim() ||
      !formData.accountNumber.trim() ||
      !formData.ifscCode.trim()
    ) {
      toast.error("Please fill all mandatory bank account fields.");
      return;
    }

    try {
      setSaving(true);
      await updateVendorBankApi(formData);
      const accountNumberLast4 = formData.accountNumber.slice(-4);
      setBankDetails({
        ...formData,
        accountNumber: `****${accountNumberLast4}`,
        accountNumberLast4,
      });
      setFormData((previous) => ({ ...previous, accountNumber: "" }));
      setIsEditing(false);
      toast.success("Bank details saved successfully!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update bank details.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = (text, label) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Retrieving bank details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6 pb-12 mx-auto">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-2xl bg-orange-50 text-orange-600">
              <Building2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Bank Account & Payouts
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Configure your registered merchant account to receive direct deposits.
          </p>
        </div>

        {!isEditing && (
          <button
            onClick={() => {
              setFormData((previous) => ({
                ...previous,
                accountNumber: "",
              }));
              setIsEditing(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition self-start sm:self-center"
          >
            <Edit2 className="w-4 h-4" /> Edit Bank Details
          </button>
        )}
      </div>

      {/* ─── Main Content ─── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left (1 Col): Virtual Banking Card */}
        <div className="md:col-span-1 space-y-4">
          <div className="p-6 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-white rounded-3xl shadow-xl relative overflow-hidden flex flex-col justify-between min-h-[220px]">
            <div className="absolute right-0 top-0 w-32 h-32 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  FoodMitra Merchant
                </span>
                <h4 className="font-black text-base mt-0.5">
                  {bankDetails?.bankName || "Linked Bank"}
                </h4>
              </div>
              <Building2 className="w-6 h-6 text-orange-400" />
            </div>

            <div className="my-4">
              <p className="text-slate-400 text-[10px] uppercase tracking-wider font-semibold">
                Account Number
              </p>
              <p className="font-mono text-lg font-black tracking-widest text-white mt-0.5">
                {bankDetails?.accountNumberLast4
                  ? `•••• •••• ${bankDetails.accountNumberLast4}`
                  : "No bank account on file"}
              </p>
            </div>

            <div className="flex justify-between items-end text-xs text-slate-300">
              <div>
                <p className="text-[10px] text-slate-400 uppercase font-semibold">Holder</p>
                <p className="font-bold truncate max-w-[130px]">
                  {bankDetails?.accountHolderName || "Account Holder"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-slate-400 uppercase font-semibold">IFSC</p>
                <p className="font-mono font-bold uppercase">{bankDetails?.ifscCode || "IFSC"}</p>
              </div>
            </div>
          </div>

          {/* Verification Status */}
          {(() => {
            const status = bankDetails?.verificationStatus || "not_submitted";
            const styles = {
              verified: "border-emerald-200 bg-emerald-50/70 text-emerald-800",
              pending: "border-amber-200 bg-amber-50/70 text-amber-800",
              rejected: "border-red-200 bg-red-50/70 text-red-800",
              requires_correction: "border-orange-200 bg-orange-50/70 text-orange-800",
              not_submitted: "border-slate-200 bg-slate-50 text-slate-600",
            };
            return (
              <div className={`p-4 border rounded-2xl flex items-start gap-3 text-xs ${styles[status] || styles.not_submitted}`}>
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <div>
                  <p className="font-bold">
                    {status === "verified"
                      ? "Bank details verified"
                      : status === "pending"
                        ? "Verification pending"
                        : status === "rejected"
                          ? "Verification rejected"
                          : status === "requires_correction"
                            ? "Correction required"
                            : "Bank details not submitted"}
                  </p>
                  {bankDetails?.verificationRemarks ? (
                    <p className="mt-0.5 text-[11px]">
                      {bankDetails.verificationRemarks}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[11px] opacity-80">
                      Manual verification. Settlements remain gated until approved.
                    </p>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Right (2 Cols): Details or Edit Form */}
        <div className="md:col-span-2 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
          {isEditing ? (
            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-black text-slate-900">Edit Bank Information</h3>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="text-xs font-bold text-slate-400 hover:text-slate-600"
                >
                  Cancel
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Account Holder Name *
                </label>
                <input
                  type="text"
                  name="accountHolderName"
                  value={formData.accountHolderName}
                  onChange={handleChange}
                  placeholder="As registered in bank"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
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
                  placeholder="e.g. HDFC Bank, ICICI Bank, SBI"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Account Number *
                </label>
                <input
                  type="password"
                  name="accountNumber"
                  value={formData.accountNumber}
                  onChange={handleChange}
                  placeholder="Full bank account number"
                  autoComplete="new-password"
                  inputMode="numeric"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition font-mono"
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
                  placeholder="11-character IFSC code"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition uppercase font-mono"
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
                  placeholder="merchant@upi"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
                >
                  {saving ? (
                    <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save Changes
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <h3 className="text-base font-black text-slate-900 pb-3 border-b border-slate-100">
                Account Summary
              </h3>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                  <div>
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">
                      Account Holder
                    </span>
                    <span className="font-bold text-slate-900 text-sm">
                      {bankDetails?.accountHolderName || "Not configured"}
                    </span>
                  </div>
                  <button
                    onClick={() => handleCopy(bankDetails?.accountHolderName, "Account holder")}
                    className="p-1.5 text-slate-400 hover:text-slate-700 transition"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                  <div>
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">
                      Bank Name
                    </span>
                    <span className="font-bold text-slate-900 text-sm">
                      {bankDetails?.bankName || "Not configured"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                  <div>
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">
                      Account Number
                    </span>
                    <span className="font-mono font-bold text-slate-900 text-sm">
                      {bankDetails?.accountNumber || "Not configured"}
                    </span>
                  </div>
                  <button
                    onClick={() => handleCopy(bankDetails?.accountNumber, "Account number")}
                    className="p-1.5 text-slate-400 hover:text-slate-700 transition"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                  <div>
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">
                      IFSC Code
                    </span>
                    <span className="font-mono font-bold text-slate-900 text-sm uppercase">
                      {bankDetails?.ifscCode || "Not configured"}
                    </span>
                  </div>
                  <button
                    onClick={() => handleCopy(bankDetails?.ifscCode, "IFSC code")}
                    className="p-1.5 text-slate-400 hover:text-slate-700 transition"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>

                {bankDetails?.upiId && (
                  <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                    <div>
                      <span className="text-slate-400 font-semibold block text-[10px] uppercase">
                        UPI ID
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        {bankDetails.upiId}
                      </span>
                    </div>
                    <button
                      onClick={() => handleCopy(bankDetails.upiId, "UPI ID")}
                      className="p-1.5 text-slate-400 hover:text-slate-700 transition"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
