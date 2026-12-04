// src/pages/admin/AdminForgotPassword.jsx
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Home,
  LockKeyhole,
  Mail,
  MailCheck,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import brandLogo from "../../src/assets/logo/MainBrandLogo.png";

const COOLDOWN_SECONDS = 30;

export default function AdminForgotPassword() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [transition, setTransition] = useState(null); // { label }

  // 🔹 Cooldown timer for resend
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const goTo = (path, label) => {
    setTransition({ label });
    setTimeout(() => navigate(path), 900);
  };

  const validate = () => {
    const value = email.trim();
    if (!value) {
      setError("Email address is required.");
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(value)) {
      setError("Please enter a valid email address.");
      return false;
    }
    return true;
  };

  const sendResetLink = async () => {
    // Simulated API — replace with your endpoint
    await new Promise((r) => setTimeout(r, 900));
    return { success: true };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await sendResetLink(email.trim());
      if (res.success) {
        setSent(true);
        setCooldown(COOLDOWN_SECONDS);
      } else {
        setError(res.error || "Could not send reset link. Please try again.");
      }
    } catch (err) {
      setError(err?.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setLoading(true);
    try {
      await sendResetLink(email.trim());
      setCooldown(COOLDOWN_SECONDS);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#fffaf6]">
      {/* ─── Background ─────────────────────────────── */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -right-48 -top-48 h-[500px] w-[500px] rounded-full bg-orange-200/45 blur-[120px]" />
        <div className="absolute -bottom-52 -left-40 h-[500px] w-[500px] rounded-full bg-red-100/50 blur-[130px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(249,115,22,0.06)_1px,transparent_1px)] bg-[size:28px_28px]" />
      </div>

      <div className="relative flex flex-col max-w-6xl min-h-screen px-5 py-8 mx-auto sm:px-8 lg:px-12">
        {/* ─── TOP NAV ────────────────────────────── */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => goTo("/", "Loading FoodMitra Home...")}
            className="flex items-center gap-3 transition-opacity hover:opacity-80"
          >
            <div className="flex items-center gap-2.5 rounded-2xl border border-gray-200 bg-white/90 px-3 py-1.5 shadow-sm backdrop-blur">
              <img
                src={brandLogo}
                alt="FoodMitra Logo"
                className="object-contain w-auto h-8"
              />
              <span className="border-l border-slate-200 pl-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#e85d3a]">
                Admin Console
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goTo("/", "Loading FoodMitra Home...")}
              className="hidden items-center gap-2 rounded-full border border-gray-200 bg-white/80 px-4 py-2 text-xs font-bold text-gray-600 shadow-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:text-orange-600 hover:shadow-md sm:flex"
            >
              <Home className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              type="button"
              onClick={() => goTo("/admin/login", "Loading login screen...")}
              className="flex items-center gap-2 rounded-full border border-gray-200 bg-white/80 px-4 py-2 text-xs font-bold text-gray-600 shadow-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:text-orange-600 hover:shadow-md"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Login
            </button>
          </div>
        </div>

        {/* ─── CENTER CARD ────────────────────────── */}
        <div className="flex items-center justify-center flex-1 py-10">
          <motion.div
            initial={{ opacity: 0, y: 25, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[500px]"
          >
            {/* Icon + badge */}
            <div className="flex flex-col items-center text-center">
              <motion.div
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.1, type: "spring", stiffness: 160 }}
                className="relative flex items-center justify-center w-16 h-16"
              >
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-orange-500 to-red-500 opacity-20 blur-lg" />
                <div className="relative flex items-center justify-center w-16 h-16 text-white shadow-lg rounded-2xl bg-gradient-to-br from-orange-500 to-red-500 shadow-orange-500/30">
                  {sent ? (
                    <MailCheck className="h-7 w-7" />
                  ) : (
                    <LockKeyhole className="h-7 w-7" />
                  )}
                </div>
              </motion.div>

              <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-orange-600">
                <Sparkles className="h-3.5 w-3.5" />
                {sent ? "Reset link sent" : "Password recovery"}
              </span>

              <h1 className="mt-4 text-3xl font-black tracking-tight text-gray-950 sm:text-4xl">
                {sent ? "Check your inbox" : "Forgot password?"}
              </h1>
              <p className="max-w-sm mt-3 text-sm leading-6 text-gray-500 sm:text-base">
                {sent ? (
                  <>
                    We've sent a password reset link to{" "}
                    <span className="font-bold text-gray-800">{email}</span>.
                    The link will expire in 15 minutes.
                  </>
                ) : (
                  <>
                    No worries — enter the administrator email address linked to
                    your account and we'll send you a secure reset link.
                  </>
                )}
              </p>
            </div>

            {/* Card */}
            <div className="mt-8 rounded-3xl border border-gray-200 bg-white/90 p-6 shadow-[0_20px_50px_-20px_rgba(249,115,22,0.25)] backdrop-blur sm:p-8">
              <AnimatePresence mode="wait">
                {!sent ? (
                  /* ─── EMAIL FORM ─── */
                  <motion.form
                    key="form"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3 }}
                    onSubmit={handleSubmit}
                    className="space-y-5"
                  >
                    <div>
                      <label
                        htmlFor="reset-email"
                        className="block mb-2 text-sm font-bold text-gray-700"
                      >
                        Administrator email
                      </label>
                      <div className="relative group">
                        <Mail className="absolute w-5 h-5 text-gray-400 transition-colors -translate-y-1/2 left-4 top-1/2 group-focus-within:text-orange-500" />
                        <input
                          id="reset-email"
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (error) setError("");
                          }}
                          placeholder="admin@example.com"
                          autoComplete="email"
                          disabled={loading}
                          className="w-full pl-12 pr-4 text-sm text-gray-800 transition-all bg-white border border-gray-200 outline-none h-14 rounded-2xl placeholder:text-gray-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 disabled:cursor-not-allowed disabled:bg-gray-50"
                        />
                      </div>
                    </div>

                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="px-4 py-3 text-sm font-semibold text-red-600 border border-red-200 rounded-2xl bg-red-50"
                      >
                        {error}
                      </motion.div>
                    )}

                    <motion.button
                      type="submit"
                      disabled={loading || !!transition}
                      whileHover={loading ? {} : { y: -2, scale: 1.01 }}
                      whileTap={loading ? {} : { scale: 0.98 }}
                      className="group flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 font-bold text-white shadow-[0_15px_35px_rgba(249,115,22,0.3)] transition-all hover:shadow-[0_20px_45px_rgba(249,115,22,0.4)] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {loading ? (
                        <>
                          <span className="w-5 h-5 border-2 rounded-full animate-spin border-white/30 border-t-white" />
                          Sending link...
                        </>
                      ) : (
                        <>
                          Send reset link
                          <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                        </>
                      )}
                    </motion.button>

                    <div className="flex items-center justify-between pt-4 text-xs border-t border-gray-100">
                      <span className="text-gray-400">Remembered it?</span>
                      <button
                        type="button"
                        onClick={() =>
                          goTo("/admin/login", "Loading login screen...")
                        }
                        className="font-bold text-orange-600 transition-colors hover:text-orange-700"
                      >
                        Back to sign in
                      </button>
                    </div>
                  </motion.form>
                ) : (
                  /* ─── SUCCESS STATE ─── */
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-5"
                  >
                    {/* Tips */}
                    <div className="space-y-2.5 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                      {[
                        "Check your spam or junk folder",
                        "The reset link expires in 15 minutes",
                        "The link can only be used once",
                      ].map((tip) => (
                        <div
                          key={tip}
                          className="flex items-start gap-2.5 text-[13px] font-medium text-emerald-800"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                          {tip}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSent(false);
                        setEmail("");
                      }}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white font-bold text-gray-700 transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:text-orange-600 hover:shadow-md"
                    >
                      <Mail className="w-4 h-4" />
                      Use a different email
                    </button>

                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={loading || cooldown > 0}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 font-bold text-white shadow-[0_10px_25px_rgba(249,115,22,0.25)] transition-all hover:shadow-[0_15px_30px_rgba(249,115,22,0.35)] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
                    >
                      {loading ? (
                        <>
                          <span className="w-4 h-4 border-2 rounded-full animate-spin border-white/30 border-t-white" />
                          Resending...
                        </>
                      ) : cooldown > 0 ? (
                        <>
                          <RotateCcw className="w-4 h-4" />
                          Resend in {cooldown}s
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-4 h-4" />
                          Resend link
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-between pt-4 text-xs border-t border-gray-100">
                      <span className="text-gray-400">
                        Sent to the wrong inbox?
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          goTo("/admin/login", "Loading login screen...")
                        }
                        className="font-bold text-orange-600 transition-colors hover:text-orange-700"
                      >
                        Back to sign in
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Security notice */}
            <div className="flex items-start gap-3 p-4 mt-6 border border-orange-100 rounded-2xl bg-orange-50/70">
              <span className="flex items-center justify-center text-orange-500 bg-white shadow-sm h-9 w-9 shrink-0 rounded-xl">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-bold text-gray-700">
                  Secure recovery process
                </p>
                <p className="mt-1 text-[11px] leading-5 text-gray-500">
                  For your protection, reset links are single-use and expire
                  quickly. If you didn't request a reset, contact technical
                  support immediately.
                </p>
              </div>
            </div>

            <p className="mt-6 text-xs text-center text-gray-400">
              Still having trouble?{" "}
              <button
                type="button"
                className="font-bold text-orange-600 hover:text-orange-700"
              >
                Contact technical support
              </button>
            </p>
          </motion.div>
        </div>
      </div>

      {/* ─── FULL-SCREEN LOADING OVERLAY ─────────────── */}
      {transition && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#fffaf6]/90 backdrop-blur-xl"
        >
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="relative flex items-center justify-center w-20 h-20"
          >
            <div className="absolute inset-0 border-4 border-orange-100 rounded-full" />
            <div className="absolute inset-0 border-4 border-transparent rounded-full animate-spin border-t-orange-500 border-r-red-400" />
            <img
              src={brandLogo}
              alt="Loading"
              className="object-contain w-auto h-8"
            />
          </motion.div>
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mt-6 text-sm font-bold tracking-wide text-gray-700"
          >
            {transition.label}
          </motion.p>
          <p className="mt-1 text-xs text-gray-400">Please wait a moment...</p>
        </motion.div>
      )}
    </main>
  );
}
