import { useState } from "react";
import { motion } from "framer-motion";
import {
  LogOut,
  Bell,
  AlertCircle,
  Settings,
  Lock,
  Volume2,
  VolumeX,
  KeyRound,
  LoaderCircle,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import { changeVendorPasswordApi } from "../../src/api/vendorApi";
import { useVendor } from "../../src/context/VendorContext";

export default function VendorSettings() {
  const navigate = useNavigate();
  const { vendor, logout } = useVendor();

  // Password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  // Local preferences (sound, auto-refresh, notification alert)
  const [soundAlerts, setSoundAlerts] = useState(() => {
    return localStorage.getItem("vendor_pref_sound") !== "false";
  });
  const [autoAccept, setAutoAccept] = useState(() => {
    return localStorage.getItem("vendor_pref_auto_accept") === "true";
  });
  const [kitchenDisplayMode, setKitchenDisplayMode] = useState(() => {
    return localStorage.getItem("vendor_pref_kitchen_mode") === "true";
  });

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPasswordError("");

    if (!passwordForm.currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    try {
      setPasswordLoading(true);
      await changeVendorPasswordApi(passwordForm);
      toast.success("Password changed successfully!");
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch (err) {
      setPasswordError(err?.response?.data?.message || "Failed to update password.");
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleToggleSound = () => {
    const next = !soundAlerts;
    setSoundAlerts(next);
    localStorage.setItem("vendor_pref_sound", String(next));
    toast.success(`Sound alerts ${next ? "enabled" : "muted"}`);
  };

  const handleToggleAutoAccept = () => {
    const next = !autoAccept;
    setAutoAccept(next);
    localStorage.setItem("vendor_pref_auto_accept", String(next));
    toast.success(`Auto-accept ${next ? "activated" : "disabled"}`);
  };

  const handleToggleKitchenMode = () => {
    const next = !kitchenDisplayMode;
    setKitchenDisplayMode(next);
    localStorage.setItem("vendor_pref_kitchen_mode", String(next));
    toast.success(`Kitchen display mode ${next ? "enabled" : "disabled"}`);
  };

  const handleLogout = async () => {
    try {
      toast.loading("Signing out...", { id: "vendor-logout" });
      await logout();
      toast.success("Logged out successfully", { id: "vendor-logout" });
      navigate("/vendor/login", { replace: true });
    } catch {
      navigate("/vendor/login", { replace: true });
    }
  };

  return (
    <div className="max-w-4xl space-y-6 pb-12 mx-auto">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-2xl bg-orange-50 text-orange-600">
              <Settings className="w-6 h-6" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Store & Security Settings
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Manage your account security, notification alerts, and kitchen preferences.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* ─── Card 1: Change Password ─── */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-3 mb-4 border-b border-slate-100">
              <div className="p-2 text-orange-500 rounded-xl bg-orange-50">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">Account Security</h3>
                <p className="text-xs text-slate-400">Update your merchant password</p>
              </div>
            </div>

            {passwordError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Current Password *
                </label>
                <input
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      currentPassword: e.target.value,
                    })
                  }
                  placeholder="••••••••"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  New Password *
                </label>
                <input
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      newPassword: e.target.value,
                    })
                  }
                  placeholder="Min. 8 characters"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Confirm New Password *
                </label>
                <input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      confirmPassword: e.target.value,
                    })
                  }
                  placeholder="••••••••"
                  required
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
              </div>

              <button
                type="submit"
                disabled={passwordLoading}
                className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
              >
                {passwordLoading ? (
                  <LoaderCircle className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                Update Password
              </button>
            </form>
          </div>
        </div>

        {/* ─── Card 2: Operational Preferences ─── */}
        <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-3 mb-4 border-b border-slate-100">
              <div className="p-2 text-blue-500 rounded-xl bg-blue-50">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">Alerts & Sound</h3>
                <p className="text-xs text-slate-400">Audio signals for new orders</p>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              {/* Sound Alerts */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                <div>
                  <p className="font-bold text-slate-800">Incoming Order Ringtone</p>
                  <p className="text-[11px] text-slate-400">
                    Play audio alert when a new order arrives
                  </p>
                </div>
                <button
                  onClick={handleToggleSound}
                  className={`p-2 rounded-xl transition ${
                    soundAlerts
                      ? "bg-orange-500 text-white shadow-xs"
                      : "bg-slate-200 text-slate-600"
                  }`}
                  title={soundAlerts ? "Sound Enabled" : "Sound Muted"}
                >
                  {soundAlerts ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Auto Accept */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                <div>
                  <p className="font-bold text-slate-800">Auto-Confirm Mode</p>
                  <p className="text-[11px] text-slate-400">
                    Automatically confirm incoming prepaid orders
                  </p>
                </div>
                <button
                  onClick={handleToggleAutoAccept}
                  className={`w-11 h-6 rounded-full transition-colors p-1 flex items-center ${
                    autoAccept ? "bg-emerald-500 justify-end" : "bg-slate-200 justify-start"
                  }`}
                >
                  <motion.div
                    layout
                    className="w-4 h-4 rounded-full bg-white shadow-xs"
                  />
                </button>
              </div>

              {/* Kitchen Display Mode */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                <div>
                  <p className="font-bold text-slate-800">Kitchen Display Fullscreen</p>
                  <p className="text-[11px] text-slate-400">
                    Optimized big-card interface for kitchen prep screens
                  </p>
                </div>
                <button
                  onClick={handleToggleKitchenMode}
                  className={`w-11 h-6 rounded-full transition-colors p-1 flex items-center ${
                    kitchenDisplayMode ? "bg-orange-500 justify-end" : "bg-slate-200 justify-start"
                  }`}
                >
                  <motion.div
                    layout
                    className="w-4 h-4 rounded-full bg-white shadow-xs"
                  />
                </button>
              </div>

              {/* Account Overview Box */}
              <div className="p-3.5 bg-slate-50 rounded-2xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">
                  Account Type
                </span>
                <p className="font-bold text-slate-900 text-sm">
                  {vendor?.businessName || "Restaurant Partner"}
                </p>
                <p className="text-[11px] text-slate-500">
                  Login ID: {vendor?.email}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ─── Card 3: Session & Logout ─── */}
        <div className="md:col-span-2 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h4 className="text-base font-black text-slate-900">Sign Out of Panel</h4>
            <p className="text-xs text-slate-400">
              End your active session on this device. You will need to log in again to receive orders.
            </p>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition self-stretch sm:self-center justify-center"
          >
            <LogOut className="w-4 h-4" /> Logout Session
          </button>
        </div>
      </div>
    </div>
  );
}
