import { Outlet, Navigate, useLocation } from "react-router-dom";
import { LoaderCircle, Utensils } from "lucide-react";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import VendorSidebar from "../../vendorPanel/components/VendorSidebar";
import VendorTopbar from "../../vendorPanel/components/VendorTopbar";
import { useVendor } from "../context/VendorContext";
import "../../vendorPanel/components/vendor-shell.css";

export default function VendorLayout() {
  const { vendor, loading } = useVendor();
  const location = useLocation();

  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleSidebar = () => setSidebarOpen((prev) => !prev);
  const toggleMobile = () => setMobileOpen((prev) => !prev);
  const handleMenuClick = () => {
    if (isMobile) toggleMobile();
    else toggleSidebar();
  };

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) setMobileOpen(false);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="flex flex-col items-center gap-3 p-8 text-center bg-white border shadow-sm border-slate-200/80 rounded-3xl">
          <div className="relative flex items-center justify-center text-orange-500 w-14 h-14 rounded-2xl bg-orange-50">
            <Utensils className="w-7 h-7" />
            <LoaderCircle className="absolute inset-0 text-orange-500 w-14 h-14 animate-spin opacity-80" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">
              FoodMitra Partner
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Loading vendor dashboard & session...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!vendor) {
    return <Navigate to="/vendor/login" replace />;
  }

  if (vendor.approvalStatus !== "approved") {
    return <Navigate to="/vendor/pending" replace />;
  }

  const vendorRouteTheme =
    location.pathname.includes("/new/orders") ||
    location.pathname.includes("/preparing") ||
    location.pathname.includes("/ready") ||
    location.pathname.includes("/all/orders") ||
    location.pathname.includes("/order/history")
      ? "operations"
      : location.pathname.includes("/menu") ||
          location.pathname.includes("/categories") ||
          location.pathname.includes("/popular")
        ? "catalog"
        : location.pathname.includes("/earning") ||
            location.pathname.includes("/bank") ||
            location.pathname.includes("/settlement")
          ? "finance"
          : location.pathname.includes("/profile") ||
              location.pathname.includes("/settings")
            ? "brand"
            : "dashboard";

  return (
    <div
      className={`vendor-workspace fm-vendor-theme fm-theme-${vendorRouteTheme} min-h-screen bg-[#f8f7f5] text-slate-900 antialiased font-sans`}
      data-vendor-theme={vendorRouteTheme}
    >
      {/* Responsive Collapsible Sidebar */}
      <VendorSidebar
        isOpen={sidebarOpen}
        onToggle={toggleSidebar}
        isMobile={isMobile}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      {/* Main Content Area */}
      <div
        className={`min-h-screen flex flex-col transition-all duration-300 ease-in-out ${
          isMobile ? "ml-0" : sidebarOpen ? "ml-[275px]" : "ml-[78px]"
        }`}
      >
        <VendorTopbar onMenuClick={handleMenuClick} />
        <main className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
