import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Store,
  Clock,
  CheckCircle2,
  RefreshCw,
  Phone,
  Mail,
  ShieldCheck,
  LogOut,
  LoaderCircle,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";

import { getVendorProfileApi } from "../../src/api/vendorApi";
import { useVendor } from "../../src/context/VendorContext";

export default function VendorPending() {
  const navigate = useNavigate();
  const { logout, fetchVendor } = useVendor();

  const [vendorData, setVendorData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  const checkStatus = async (showToast = false) => {
    try {
      setChecking(true);
      const res = await getVendorProfileApi();
      const v = res?.data?.vendor || res?.vendor || res?.data;

      if (v) {
        setVendorData(v);
        if (v.approvalStatus === "approved") {
          toast.success("Congratulations! Your merchant account is approved!");
          await fetchVendor();
          navigate("/vendor/dashboard", { replace: true });
          return;
        }
      }

      if (showToast) {
        toast("Application is still under review by our onboarding team.", {
          icon: "⏳",
        });
      }
    } catch (err) {
      console.error("Error checking vendor status:", err);
      if (err?.response?.status === 401) {
        navigate("/vendor/login");
      }
    } finally {
      setLoading(false);
      setChecking(false);
    }
  };

  useEffect(() => {
    checkStatus(false);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/vendor/login");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Checking store approval status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      {/* Top Navbar */}
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between pb-4">
        <div className="flex items-center gap-2">
          <span className="text-xl font-black text-slate-900 tracking-tight">
            Food<span className="text-orange-500">Mitra</span>
          </span>
          <span className="text-[10px] font-bold text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full uppercase">
            Partner Onboarding
          </span>
        </div>

        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </header>

      {/* Main Review Card */}
      <main className="max-w-2xl w-full mx-auto my-auto py-8 space-y-6">
        <div className="p-6 sm:p-8 bg-white border border-slate-100 shadow-xl rounded-3xl text-center space-y-6">
          <div className="relative mx-auto w-20 h-20 rounded-3xl bg-amber-50 text-amber-500 flex items-center justify-center border border-amber-200 shadow-inner">
            <Clock className="w-10 h-10 animate-pulse" />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              Application Under Review
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {vendorData?.businessName || "Your Restaurant"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Thank you for registering with FoodMitra! Our merchant compliance team is verifying
              your business details and kitchen guidelines. We typically review within 2 to 4 business hours.
            </p>
          </div>

          {/* Onboarding Steps Progress */}
          <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl text-left space-y-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-[11px]">
                ✓
              </div>
              <div>
                <p className="font-bold text-slate-900">Partner Account Registered</p>
                <p className="text-[11px] text-slate-400">Email and phone successfully verified</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold text-[11px] animate-pulse">
                2
              </div>
              <div>
                <p className="font-bold text-amber-900">Document & KYC Verification</p>
                <p className="text-[11px] text-slate-500">Currently being reviewed by FoodMitra team</p>
              </div>
            </div>

            <div className="flex items-center gap-3 opacity-60">
              <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-[11px]">
                3
              </div>
              <div>
                <p className="font-bold text-slate-700">Kitchen Go-Live</p>
                <p className="text-[11px] text-slate-400">Add dishes and accept incoming live orders</p>
              </div>
            </div>
          </div>

          {/* Store Details Snapshot */}
          <div className="grid grid-cols-2 gap-3 text-left p-3.5 bg-slate-50/70 rounded-2xl text-xs">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase">Contact Email</span>
              <p className="font-semibold text-slate-800 truncate">{vendorData?.email || "—"}</p>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase">Registered Phone</span>
              <p className="font-semibold text-slate-800">{vendorData?.phone || "—"}</p>
            </div>
          </div>

          {/* Refresh / Check Action */}
          <div className="pt-2">
            <button
              onClick={() => checkStatus(true)}
              disabled={checking}
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-8 py-3 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-lg shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
              {checking ? "Checking Status..." : "Check Approval Status Now"}
            </button>
          </div>
        </div>

        {/* Contact help prompt */}
        <div className="p-4 bg-white border border-slate-100 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 text-center sm:text-left">
          <div>
            <p className="font-bold text-slate-900">Need urgent verification assistance?</p>
            <p className="text-[11px] text-slate-400">Reach out directly to partner onboarding desk</p>
          </div>
          <div className="flex items-center gap-3 font-bold text-orange-600">
            <a href="mailto:partners@foodmitra.com" className="hover:underline">
              partners@foodmitra.com
            </a>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-4xl w-full mx-auto text-center py-4 text-xs text-slate-400">
        © 2026 FoodMitra Partner Network. All rights reserved.
      </footer>
    </div>
  );
}
