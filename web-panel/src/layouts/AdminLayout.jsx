// import { useCallback, useEffect, useRef, useState } from "react";
// import { Outlet, useLocation, useNavigate } from "react-router-dom";
// import { AnimatePresence, motion } from "framer-motion";
// import Sidebar from "../components/layout/Sidebar";
// import TopNavbar from "../components/layout/TopNavbar";
// import { Toaster } from "react-hot-toast";
// import { useAdmin } from "../../src/context/AdminContext";
// import { LoaderCircle } from "lucide-react";
// import { socket } from "../socket/socket";
// import {
//   getAdminUnreadCountsApi,
//   markAdminNotificationsReadApi,
// } from "../api/adminApi";

// export default function AdminLayout() {
//   const navigate = useNavigate();
//   const location = useLocation();
//   const pathnameRef = useRef(location.pathname);
//   const { admin, adminLoading } = useAdmin();
//   const adminId = admin?._id || admin?.id;
//   const [notificationCounts, setNotificationCounts] = useState({
//     newOrdersCount: 0,
//     pendingTiffinHouseCount: 0,
//     unreadNotificationCount: 0,
//   });

//   const refreshNotificationCounts = useCallback(async () => {
//     try {
//       const response = await getAdminUnreadCountsApi();
//       setNotificationCounts(
//         response?.data || {
//           newOrdersCount: 0,
//           pendingTiffinHouseCount: 0,
//           unreadNotificationCount: 0,
//         },
//       );
//     } catch (error) {
//       console.error("Unable to refresh admin notification counts:", error);
//     }
//   }, []);

//   useEffect(() => {
//     pathnameRef.current = location.pathname;
//   }, [location.pathname]);

//   const [sidebarOpen, setSidebarOpen] = useState(
//     () => window.innerWidth >= 768,
//   );
//   const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

//   // ✅ Redirect to login if admin becomes null (e.g., after logout)
//   useEffect(() => {
//     if (!adminLoading && !admin) {
//       navigate("/admin/login", { replace: true });
//     }
//   }, [admin, adminLoading, navigate]);

//   useEffect(() => {
//     const token = localStorage.getItem("adminToken");
//     if (!adminId || !token) return undefined;

//     socket.auth = { token };
//     const refresh = () => refreshNotificationCounts();
//     const handleNewNotification = (notification) => {
//       refresh();
//       const isOrdersPage = ["/admin/live/orders", "/admin/all/orders"].includes(
//         pathnameRef.current,
//       );
//       if (notification?.type === "order" && isOrdersPage) {
//         markAdminNotificationsReadApi("order")
//           .then(refreshNotificationCounts)
//           .catch((error) =>
//             console.error("Unable to mark order notifications as read:", error),
//           );
//       }
//     };
//     socket.on("connect", refresh);
//     socket.on("notification:new", handleNewNotification);
//     socket.on("notification:read", refresh);
//     socket.on("notification:read-all", refresh);
//     socket.on("admin:counts:updated", refresh);
//     socket.connect();
//     refresh();

//     return () => {
//       socket.off("connect", refresh);
//       socket.off("notification:new", handleNewNotification);
//       socket.off("notification:read", refresh);
//       socket.off("notification:read-all", refresh);
//       socket.off("admin:counts:updated", refresh);
//       socket.disconnect();
//     };
//   }, [adminId, refreshNotificationCounts]);

//   useEffect(() => {
//     const isOrdersPage = ["/admin/live/orders", "/admin/all/orders"].includes(
//       location.pathname,
//     );
//     if (!adminId || !isOrdersPage) return;
//     markAdminNotificationsReadApi("order")
//       .then(refreshNotificationCounts)
//       .catch((error) =>
//         console.error("Unable to mark order notifications as read:", error),
//       );
//   }, [adminId, location.pathname, refreshNotificationCounts]);

//   // Resize handler
//   useEffect(() => {
//     const handleResize = () => {
//       const mobile = window.innerWidth < 768;
//       setIsMobile(mobile);
//       setSidebarOpen(!mobile);
//     };

//     window.addEventListener("resize", handleResize);
//     return () => window.removeEventListener("resize", handleResize);
//   }, []);

//   const toggleSidebar = () => {
//     setSidebarOpen((prev) => !prev);
//   };

//   if (adminLoading) {
//     return (
//       <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f8f7f5]">
//         <div className="flex items-center justify-center w-12 h-12 bg-white shadow-sm rounded-2xl ring-1 ring-slate-200/80">
//           <LoaderCircle className="h-6 w-6 animate-spin text-[#e85d3a]" />
//         </div>
//         <p className="text-xs font-medium tracking-wide text-slate-500">
//           Loading FoodMitra Admin...
//         </p>
//       </div>
//     );
//   }

//   if (!admin) {
//     return null; // redirect will happen via useEffect
//   }

//   const adminRouteTheme =
//     location.pathname.includes("/live/orders") ||
//     location.pathname.includes("/all/orders")
//       ? "orders"
//       : location.pathname.includes("/live/delivery/map")
//         ? "map"
//         : location.pathname.includes("/vendor") ||
//             location.pathname.includes("/restaurants") ||
//             location.pathname.includes("/dhabas") ||
//             location.pathname.includes("/bakeries") ||
//             location.pathname.includes("/cafes") ||
//             location.pathname.includes("/approvals")
//           ? "partners"
//           : location.pathname.includes("/rider")
//             ? "fleet"
//             : location.pathname.includes("/customer")
//               ? "customers"
//               : location.pathname.includes("/payment") ||
//                   location.pathname.includes("/settlement") ||
//                   location.pathname.includes("/payout") ||
//                   location.pathname.includes("/refund") ||
//                   location.pathname.includes("/financial")
//                 ? "finance"
//                 : location.pathname.includes("/analytics") ||
//                     location.pathname.includes("/sales") ||
//                     location.pathname.includes("/order/analytics") ||
//                     location.pathname.includes("/reports")
//                   ? "analytics"
//                   : location.pathname.includes("/categories") ||
//                       location.pathname.includes("/popular") ||
//                       location.pathname.includes("/explore") ||
//                       location.pathname.includes("/products")
//                     ? "catalog"
//                     : location.pathname.includes("/settings") ||
//                         location.pathname.includes("/profile") ||
//                         location.pathname.includes("/audit")
//                       ? "system"
//                       : "dashboard";

//   const routeContext = {
//     dashboard: ["Executive control", "Live platform health"],
//     orders: ["Dispatch workspace", "Queue and lifecycle control"],
//     map: ["Fleet geography", "Live delivery coverage"],
//     partners: ["Business directory", "Vendor and establishment management"],
//     fleet: ["Fleet operations", "Availability and rider performance"],
//     customers: ["Customer intelligence", "Accounts and relationship health"],
//     finance: ["Financial operations", "Transactions and settlements"],
//     analytics: ["Decision workspace", "Trends and platform intelligence"],
//     catalog: ["Catalog studio", "Products and taxonomy"],
//     system: ["System workspace", "Account, security and configuration"],
//   }[adminRouteTheme];

//   return (
//     <div
//       className={`min-h-screen bg-[#f8f7f5] text-slate-900 fm-admin-theme fm-theme-${adminRouteTheme}`}
//       data-admin-theme={adminRouteTheme}
//     >
//       <Toaster
//         position="top-right"
//         toastOptions={{
//           duration: 3500,
//           style: {
//             borderRadius: "12px",
//             background: "#1a1a2e",
//             color: "#fff",
//             fontSize: "13px",
//           },
//         }}
//       />

//       <Sidebar
//         open={sidebarOpen}
//         isMobile={isMobile}
//         setOpen={setSidebarOpen}
//         notificationCounts={notificationCounts}
//       />

//       <div
//         className={`
//           flex min-h-screen flex-col
//           transition-[margin] duration-300 ease-in-out
//           ${
//             !isMobile && sidebarOpen
//               ? "md:ml-[272px]"
//               : !isMobile
//                 ? "md:ml-[76px]"
//                 : "ml-0"
//           }
//         `}
//       >
//         <TopNavbar
//           toggleSidebar={toggleSidebar}
//           sidebarOpen={sidebarOpen}
//           isMobile={isMobile}
//           notificationCount={notificationCounts.unreadNotificationCount}
//         />

//         <main className="flex-1 min-w-0 p-4 overflow-x-hidden admin-workspace sm:p-5 md:p-6">
//           <AnimatePresence mode="wait" initial={false}>
//             <motion.div
//               key={location.pathname}
//               initial={{ opacity: 0, y: 8 }}
//               animate={{ opacity: 1, y: 0 }}
//               exit={{ opacity: 0, y: -4 }}
//               transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
//               className="mx-auto w-full max-w-[1600px]"
//             >
//               <div className="items-center justify-between hidden pb-3 mb-4 border-b border-slate-200/70 lg:flex">
//                 <div className="flex items-center gap-2.5">
//                   <span className="h-2 w-2 rounded-full bg-[#e85d3a] shadow-[0_0_0_5px_rgba(232,93,58,0.07)]" />
//                   <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
//                     {routeContext?.[0]}
//                   </p>
//                 </div>
//                 <p className="text-xs font-medium text-slate-400">
//                   {routeContext?.[1]}
//                 </p>
//               </div>
//               <Outlet />
//             </motion.div>
//           </AnimatePresence>
//         </main>
//       </div>
//     </div>
//   );
// }
import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import Sidebar from "../components/layout/Sidebar";
import TopNavbar from "../components/layout/TopNavbar";
import { Toaster } from "react-hot-toast";
import { useAdmin } from "../../src/context/AdminContext";
import { LoaderCircle } from "lucide-react";
import { socket } from "../socket/socket";
import {
  getAdminUnreadCountsApi,
  markAdminNotificationsReadApi,
} from "../api/adminApi";

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  const { admin, adminLoading } = useAdmin();
  const adminId = admin?._id || admin?.id;
  const [notificationCounts, setNotificationCounts] = useState({
    newOrdersCount: 0,
    pendingTiffinHouseCount: 0,
    unreadNotificationCount: 0,
  });

  const refreshNotificationCounts = useCallback(async () => {
    try {
      const response = await getAdminUnreadCountsApi();
      setNotificationCounts(
        response?.data || {
          newOrdersCount: 0,
          pendingTiffinHouseCount: 0,
          unreadNotificationCount: 0,
        },
      );
    } catch (error) {
      console.error("Unable to refresh admin notification counts:", error);
    }
  }, []);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.innerWidth >= 768,
  );
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  // ✅ Redirect to login if admin becomes null (e.g., after logout)
  useEffect(() => {
    if (!adminLoading && !admin) {
      navigate("/admin/login", { replace: true });
    }
  }, [admin, adminLoading, navigate]);

  useEffect(() => {
    const token = localStorage.getItem("adminToken");
    if (!adminId || !token) return undefined;

    socket.auth = { token };
    const refresh = () => refreshNotificationCounts();
    const handleNewNotification = (notification) => {
      refresh();
      const isOrdersPage = ["/admin/live/orders", "/admin/all/orders"].includes(
        pathnameRef.current,
      );
      if (notification?.type === "order" && isOrdersPage) {
        markAdminNotificationsReadApi("order")
          .then(refreshNotificationCounts)
          .catch((error) =>
            console.error("Unable to mark order notifications as read:", error),
          );
      }
    };
    socket.on("connect", refresh);
    socket.on("notification:new", handleNewNotification);
    socket.on("notification:read", refresh);
    socket.on("notification:read-all", refresh);
    socket.on("admin:counts:updated", refresh);
    socket.connect();
    refresh();

    return () => {
      socket.off("connect", refresh);
      socket.off("notification:new", handleNewNotification);
      socket.off("notification:read", refresh);
      socket.off("notification:read-all", refresh);
      socket.off("admin:counts:updated", refresh);
      socket.disconnect();
    };
  }, [adminId, refreshNotificationCounts]);

  useEffect(() => {
    const isOrdersPage = ["/admin/live/orders", "/admin/all/orders"].includes(
      location.pathname,
    );
    if (!adminId || !isOrdersPage) return;
    markAdminNotificationsReadApi("order")
      .then(refreshNotificationCounts)
      .catch((error) =>
        console.error("Unable to mark order notifications as read:", error),
      );
  }, [adminId, location.pathname, refreshNotificationCounts]);

  // Resize handler
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      setSidebarOpen(!mobile);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => !prev);
  };

  /* ─── Loading state ─────────────────────────────── */
  if (adminLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f8f7f5]">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 32 }}
          className="flex items-center justify-center w-12 h-12 bg-white shadow-sm rounded-2xl ring-1 ring-slate-200/80"
        >
          <LoaderCircle className="h-6 w-6 animate-spin text-[#e85d3a]" />
        </motion.div>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.15 }}
          className="text-xs font-medium tracking-wide text-slate-500"
        >
          Loading FoodMitra Admin...
        </motion.p>
      </div>
    );
  }

  if (!admin) {
    return null; // redirect will happen via useEffect
  }

  /* ─── Route-aware theming (kept — used by CSS) ─── */
  const adminRouteTheme =
    location.pathname.includes("/live/orders") ||
    location.pathname.includes("/all/orders")
      ? "orders"
      : location.pathname.includes("/live/delivery/map")
        ? "map"
        : location.pathname.includes("/vendor") ||
            location.pathname.includes("/restaurants") ||
            location.pathname.includes("/dhabas") ||
            location.pathname.includes("/bakeries") ||
            location.pathname.includes("/cafes") ||
            location.pathname.includes("/approvals")
          ? "partners"
          : location.pathname.includes("/rider")
            ? "fleet"
            : location.pathname.includes("/customer")
              ? "customers"
              : location.pathname.includes("/payment") ||
                  location.pathname.includes("/settlement") ||
                  location.pathname.includes("/payout") ||
                  location.pathname.includes("/refund") ||
                  location.pathname.includes("/financial")
                ? "finance"
                : location.pathname.includes("/analytics") ||
                    location.pathname.includes("/sales") ||
                    location.pathname.includes("/order/analytics") ||
                    location.pathname.includes("/reports")
                  ? "analytics"
                  : location.pathname.includes("/categories") ||
                      location.pathname.includes("/popular") ||
                      location.pathname.includes("/explore") ||
                      location.pathname.includes("/products")
                    ? "catalog"
                    : location.pathname.includes("/settings") ||
                        location.pathname.includes("/profile") ||
                        location.pathname.includes("/audit")
                      ? "system"
                      : "dashboard";

  return (
    <div
      className={`min-h-screen bg-[#f8f7f5] text-slate-900 fm-admin-theme fm-theme-${adminRouteTheme}`}
      data-admin-theme={adminRouteTheme}
    >
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            borderRadius: "12px",
            background: "#1a1a2e",
            color: "#fff",
            fontSize: "13px",
          },
        }}
      />

      <Sidebar
        open={sidebarOpen}
        isMobile={isMobile}
        setOpen={setSidebarOpen}
        notificationCounts={notificationCounts}
      />

      <div
        className={`
          flex min-h-screen flex-col
          transition-[margin] duration-300 ease-in-out
          ${
            !isMobile && sidebarOpen
              ? "md:ml-[272px]"
              : !isMobile
                ? "md:ml-[76px]"
                : "ml-0"
          }
        `}
      >
        <TopNavbar
          toggleSidebar={toggleSidebar}
          sidebarOpen={sidebarOpen}
          isMobile={isMobile}
          notificationCount={notificationCounts.unreadNotificationCount}
        />

        <main className="flex-1 min-w-0 p-4 overflow-x-hidden admin-workspace sm:p-5 md:p-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-[1600px]"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
