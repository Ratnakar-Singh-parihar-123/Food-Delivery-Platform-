// pages/Home/Hero.jsx
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Sparkles,
  ChevronRight,
  Download,
  Smartphone,
  Bike,
  UtensilsCrossed,
  Star,
  ArrowDown,
  X,
  ShieldCheck,
} from "lucide-react";

/* ═══════════════════════════════════════════════════════
   🎬 VIDEO IMPORTS
   ═══════════════════════════════════════════════════════ */
import heroVideo1 from "../../assets/video/Chefs_preparing_food_in_kitchen_f413e5ff.mp4";
import heroVideo2 from "../../assets/video/Double_cheeseburger_rotating_wit…_66938064.mp4";
import heroVideo3 from "../../assets/video/Food_commercial_featuring_variou…_d54314da.mp4";
import heroVideo4 from "../../assets/video/Rider_delivering_food_on_motorcycle_13b9a19c.mp4";
import heroVideo5 from "../../assets/video/Chefs_preparing_homemade_tiffin_…_f385d0d0.mp4";

/* ─── Springs ─────────────────────────────────────────── */
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };

const heroVideos = [
  {
    src: heroVideo1,
    poster:
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=2200&q=88",
  },
  {
    src: heroVideo2,
    poster:
      "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=2200&q=88",
  },
  {
    src: heroVideo3,
    poster:
      "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=2200&q=88",
  },
  {
    src: heroVideo4,
    poster:
      "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=2200&q=88",
  },
  {
    src: heroVideo5,
    poster:
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=2200&q=88",
  },
];

const ROTATION_INTERVAL = 8000;
const VIDEO_OPACITY = 0.88;

// ✅ APK URLs
const customerApk = "/foodmitra-customer.apk";
const deliveryApk = "/foodmitra-delivery.apk";

const appDownloads = [
  {
    id: "customer",
    title: "FoodMitra App",
    subtitle: "Order food & more",
    icon: Smartphone,
    apk: customerApk,
    available: true,
    accent: "from-orange-500 to-amber-500",
  },
  {
    id: "delivery",
    title: "FoodMitra Delivery Partner",
    subtitle: "Deliver & earn",
    icon: Bike,
    apk: deliveryApk,
    available: true,
    accent: "from-blue-500 to-indigo-500",
  },
  {
    id: "tiffin",
    title: "FoodMitra Tiffin House",
    subtitle: "Home-style meals",
    icon: UtensilsCrossed,
    apk: null,
    available: false,
    accent: "from-slate-400 to-slate-500",
  },
];

/* ─── Animation variants ─────────────────────────────── */
const containerVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.1, delayChildren: 0.15 },
  },
};

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 220, damping: 26 },
  },
};

const brandReveal = {
  hidden: { opacity: 0, scale: 0.94, y: 20 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: "spring", stiffness: 180, damping: 24, delay: 0.2 },
  },
};

const trustStats = [
  { value: "Explore", label: "Nearby restaurants", icon: UtensilsCrossed },
  { value: "Discover", label: "Menus & favourites", icon: Star },
  { value: "Track", label: "Live order status", icon: Bike },
];

const categoryChips = [
  { emoji: "🍕", label: "Pizza" },
  { emoji: "🍔", label: "Burgers" },
  { emoji: "🍛", label: "Biryani" },
  { emoji: "🍜", label: "Noodles" },
  { emoji: "☕", label: "Coffee" },
  { emoji: "🧁", label: "Desserts" },
];

export default function Hero() {
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [toast, setToast] = useState("");
  const videoRefs = useRef([]);
  const reduceMotion = useReducedMotion();
  const [videoIndex, setVideoIndex] = useState(0);

  /* ─── Video rotation ─────────────────────────────── */
  useEffect(() => {
    if (reduceMotion) return undefined;
    const timer = window.setInterval(
      () => setVideoIndex((current) => (current + 1) % heroVideos.length),
      ROTATION_INTERVAL,
    );
    return () => window.clearInterval(timer);
  }, [reduceMotion]);

  /* ─── Play only active video ─────────────────────── */
  useEffect(() => {
    videoRefs.current.forEach((video, idx) => {
      if (!video) return;
      if (idx === videoIndex && !reduceMotion) {
        const p = video.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else {
        try {
          video.pause();
        } catch {
          /* noop */
        }
      }
    });
  }, [videoIndex, reduceMotion]);

  /* ─── Toast auto-hide ────────────────────────────── */
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  /* ─── Escape key closes download modal ───────────── */
  useEffect(() => {
    if (!downloadOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setDownloadOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [downloadOpen]);

  /* ─── Body scroll lock while modal open ──────────── */
  useEffect(() => {
    if (!downloadOpen) return undefined;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [downloadOpen]);

  const handleDownload = (app) => {
    if (!app.available || !app.apk) {
      setToast(
        "🚧 Coming soon! We're working hard to bring you this app. Stay tuned!",
      );
      setDownloadOpen(false);
      return;
    }
    const link = document.createElement("a");
    link.href = app.apk;
    link.download = `${app.title.replace(/\s+/g, "-").toLowerCase()}.apk`;
    link.setAttribute("target", "_blank");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadOpen(false);
  };

  const handleExploreRestaurants = () => {
    document
      .getElementById("restaurants")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <section
        id="home"
        className="relative min-h-screen overflow-hidden bg-[#100f0e]"
      >
        {/* ═══════════════════════════════════════════════════
            🎬 BACKGROUND — Videos + minimal overlays
        ═══════════════════════════════════════════════════ */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {heroVideos.map((video, idx) => (
            <motion.video
              key={idx}
              ref={(el) => {
                if (el) videoRefs.current[idx] = el;
              }}
              initial={false}
              animate={{
                opacity: idx === videoIndex ? VIDEO_OPACITY : 0,
                scale: idx === videoIndex ? 1.05 : 1,
              }}
              transition={{
                opacity: { duration: reduceMotion ? 0 : 1.6, ease: "easeOut" },
                scale: { duration: 10, ease: "linear" },
              }}
              src={video.src}
              poster={video.poster}
              autoPlay={idx === 0 && !reduceMotion}
              muted
              loop
              playsInline
              webkit-playsinline="true"
              preload={idx <= 1 ? "auto" : "metadata"}
              disablePictureInPicture
              aria-hidden="true"
              onCanPlay={(e) => {
                if (idx === videoIndex && !reduceMotion) {
                  const p = e.target.play();
                  if (p && typeof p.catch === "function") p.catch(() => {});
                }
              }}
              style={{ willChange: "opacity, transform" }}
              className="absolute inset-0 object-cover object-center w-full h-full min-w-full min-h-full"
            />
          ))}

          {/* Essential overlays */}
          <div className="absolute inset-0 bg-[#100f0e]/42" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_center,transparent_30%,rgba(16,15,14,.72)_100%)]" />
          <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#100f0e]/85 via-[#100f0e]/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#100f0e] via-[#100f0e]/60 to-transparent" />
          <div className="absolute left-1/2 top-1/2 h-[70vh] w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,15,14,.35)_0%,transparent_70%)] blur-2xl" />
        </div>

        {/* ═══════════════════════════════════════════════════
            🎯 CENTERED CONTENT
        ═══════════════════════════════════════════════════ */}
        <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-4 pb-20 pt-28 sm:px-6 lg:px-8 lg:pt-32">
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="w-full max-w-4xl mx-auto text-center"
          >
            {/* Launch Badge */}
            <motion.div variants={fadeUp} className="flex justify-center">
              <motion.div
                whileHover={{ y: -2, scale: 1.02 }}
                transition={springSnappy}
                className="inline-flex items-center gap-2 rounded-full border border-orange-200/40 bg-white/95 px-4 py-2 text-sm font-semibold text-slate-800 shadow-[0_8px_30px_-8px_rgba(249,115,22,0.4)] backdrop-blur-xl"
              >
                <span className="flex items-center justify-center w-6 h-6 text-white rounded-full shadow-sm bg-gradient-to-br from-orange-400 to-amber-400">
                  <Sparkles className="w-3 h-3" />
                </span>
                <span className="tracking-wide">
                  Now serving in{" "}
                  <strong className="text-orange-600">your city</strong>
                </span>
                <span className="relative ml-0.5 flex h-2 w-2">
                  <span className="absolute inline-flex w-full h-full bg-green-500 rounded-full animate-ping opacity-70" />
                  <span className="relative inline-flex w-2 h-2 bg-green-500 rounded-full" />
                </span>
              </motion.div>
            </motion.div>

            {/* Brand Wordmark */}
            <motion.div variants={brandReveal} className="relative mt-10">
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="h-40 w-[80%] rounded-full bg-gradient-to-r from-transparent via-orange-500/30 to-transparent blur-[90px]" />
              </div>

              <h1 className="relative font-black leading-[0.85] tracking-[-0.04em]">
                <span className="block bg-gradient-to-r from-orange-300 via-orange-400 to-amber-300 bg-clip-text text-6xl text-transparent drop-shadow-[0_10px_40px_rgba(249,115,22,0.55)] sm:text-7xl md:text-8xl lg:text-[140px] xl:text-[160px]">
                  Food
                </span>
                <span className="block text-6xl text-white drop-shadow-[0_10px_50px_rgba(0,0,0,0.85)] sm:text-7xl md:text-8xl lg:text-[140px] xl:text-[160px]">
                  Mitra
                </span>
              </h1>

              <motion.p
                variants={fadeUp}
                className="mx-auto mt-5 max-w-2xl text-[10px] font-bold tracking-[0.35em] text-white/70 uppercase sm:text-xs sm:tracking-[0.45em]"
              >
                Local food, connected
              </motion.p>
            </motion.div>

            {/* Tagline */}
            <motion.p
              variants={fadeUp}
              className="mx-auto mt-7 max-w-2xl text-xl font-bold leading-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)] sm:text-2xl md:text-3xl"
            >
              Your city&apos;s favourite food,{" "}
              <span className="text-transparent bg-gradient-to-r from-orange-300 to-amber-300 bg-clip-text">
                delivered fast
              </span>
              .
            </motion.p>

            {/* Subtitle */}
            <motion.p
              variants={fadeUp}
              className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-white/85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)] sm:text-base sm:leading-7"
            >
              Restaurants, groceries, tiffins, and train meals — everything
              fresh, fast, and delivered right to your door.
            </motion.p>

            {/* Category chips */}
            <motion.div
              variants={fadeUp}
              className="flex flex-wrap items-center justify-center gap-2 mt-8"
            >
              {categoryChips.map((chip, idx) => (
                <motion.button
                  key={chip.label}
                  type="button"
                  whileHover={{ y: -2, scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  transition={springSnappy}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{ transitionDelay: `${idx * 60}ms` }}
                  onClick={handleExploreRestaurants}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600"
                >
                  <span className="text-sm leading-none">{chip.emoji}</span>
                  {chip.label}
                </motion.button>
              ))}
            </motion.div>

            {/* ═══════════════════════════════════════════════
                CTA Buttons — Download now OPENS MODAL
            ═══════════════════════════════════════════════ */}
            <motion.div
              variants={fadeUp}
              className="flex flex-col items-center gap-3 mt-9 sm:flex-row sm:justify-center"
            >
              {/* Download → opens modal */}
              <motion.div
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={springSnappy}
                className="w-full sm:w-auto"
              >
                <button
                  type="button"
                  onClick={() => setDownloadOpen(true)}
                  className="group relative inline-flex min-h-14 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-orange-500 via-orange-600 to-amber-500 px-8 text-base font-semibold text-white shadow-[0_20px_45px_-12px_rgba(249,115,22,0.7)] transition-shadow hover:shadow-[0_25px_55px_-12px_rgba(249,115,22,0.8)] sm:w-auto"
                >
                  <span className="absolute inset-0 transition-transform duration-700 -translate-x-full pointer-events-none bg-gradient-to-r from-transparent via-white/30 to-transparent group-hover:translate-x-full" />
                  <Download className="h-5 w-5 transition-transform duration-300 group-hover:translate-y-0.5" />
                  Download App
                  <ChevronRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                </button>
              </motion.div>

              {/* Explore */}
              <motion.button
                type="button"
                onClick={handleExploreRestaurants}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={springSnappy}
                className="inline-flex items-center justify-center w-full gap-1 px-8 text-base font-semibold text-white transition-colors border-2 shadow-sm group min-h-14 rounded-2xl border-white/40 bg-white/15 backdrop-blur-md hover:border-white/60 hover:bg-white/25 hover:shadow-lg sm:w-auto"
              >
                Explore Restaurants
                <ChevronRight className="w-5 h-5 text-orange-300 transition-all group-hover:translate-x-1 group-hover:text-orange-200" />
              </motion.button>
            </motion.div>

            {/* Trust Stats */}
            <motion.div
              variants={fadeUp}
              className="mt-10 inline-flex flex-wrap items-center justify-center gap-x-5 gap-y-3 rounded-2xl border border-white/15 bg-black/45 px-5 py-3.5 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.7)] backdrop-blur-md sm:gap-x-6"
            >
              {trustStats.map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6 + idx * 0.08, ...springSoft }}
                    className="flex items-center gap-2.5"
                  >
                    <span className="flex items-center justify-center w-8 h-8 text-orange-300 rounded-lg bg-orange-500/25">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="text-left">
                      <p className="text-sm font-black leading-none text-white">
                        {stat.value}
                      </p>
                      <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/55">
                        {stat.label}
                      </p>
                    </div>
                    {idx < trustStats.length - 1 && (
                      <span className="hidden w-px ml-3 h-7 bg-white/15 sm:block" />
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          </motion.div>
        </div>

        {/* Video indicator dots */}
        <div className="pointer-events-none absolute bottom-6 right-6 z-20 hidden items-center gap-1.5 sm:flex">
          {heroVideos.map((_, idx) => (
            <motion.div
              key={idx}
              animate={{
                width: idx === videoIndex ? 24 : 6,
                backgroundColor:
                  idx === videoIndex
                    ? "rgba(251,146,60,1)"
                    : "rgba(255,255,255,0.35)",
              }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="h-1.5 rounded-full"
            />
          ))}
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════
          📥 DOWNLOAD APP MODAL — Premium centered popup
      ═══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {downloadOpen && (
          <motion.div
            key="download-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setDownloadOpen(false)}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          >
            <motion.div
              key="download-card"
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={springSnappy}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md overflow-hidden bg-white border border-orange-100 shadow-2xl rounded-3xl"
            >
              {/* Subtle warm gradient accent at top */}
              <div className="w-full h-1 bg-gradient-to-r from-orange-400 via-amber-400 to-orange-400" />

              {/* Close button */}
              <motion.button
                type="button"
                onClick={() => setDownloadOpen(false)}
                whileHover={{ scale: 1.1, rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                transition={springSnappy}
                aria-label="Close download dialog"
                className="absolute z-10 flex items-center justify-center transition-colors rounded-full right-4 top-5 h-9 w-9 bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </motion.button>

              <div className="p-6 sm:p-7">
                {/* Header */}
                <div className="text-center">
                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ ...springSnappy, delay: 0.1 }}
                    className="flex items-center justify-center w-16 h-16 mx-auto text-white shadow-lg rounded-2xl bg-gradient-to-br from-orange-500 via-orange-600 to-amber-500 shadow-orange-500/40"
                  >
                    <Download className="h-7 w-7" />
                  </motion.div>

                  <motion.h2
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15, ...springSoft }}
                    className="mt-4 text-2xl font-black tracking-tight text-slate-900"
                  >
                    Download FoodMitra
                  </motion.h2>

                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2, ...springSoft }}
                    className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-slate-500"
                  >
                    Choose the app that fits you. Available for Android.
                  </motion.p>
                </div>

                {/* App cards */}
                <div className="mt-6 space-y-2.5">
                  {appDownloads.map((app, idx) => {
                    const Icon = app.icon;
                    return (
                      <motion.button
                        key={app.id}
                        type="button"
                        onClick={() => handleDownload(app)}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.25 + idx * 0.06, ...springSoft }}
                        whileHover={{ y: -2, scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-orange-200 hover:bg-orange-50/50"
                      >
                        <span
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${app.accent} text-white shadow-sm`}
                        >
                          <Icon className="w-5 h-5" />
                        </span>

                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-bold ${
                              app.available
                                ? "text-slate-900"
                                : "text-slate-500"
                            }`}
                          >
                            {app.title}
                          </p>
                          <p className="text-xs truncate text-slate-500">
                            {app.subtitle}
                          </p>
                        </div>

                        {app.available ? (
                          <span className="flex shrink-0 items-center gap-1 rounded-full bg-orange-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm transition-colors group-hover:bg-orange-600">
                            <Download className="w-3 h-3" />
                            APK
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-slate-300 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                            Soon
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>

                {/* Footer trust line */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.5 }}
                  className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-green-500" />
                  Safe &amp; verified APKs · Android only
                </motion.div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={springSnappy}
            className="fixed bottom-6 left-1/2 z-[100] -translate-x-1/2 px-4"
          >
            <div className="flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gray-900 shadow-2xl rounded-2xl">
              {toast}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
