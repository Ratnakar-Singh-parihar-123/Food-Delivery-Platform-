import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { useEffect, useLayoutEffect } from "react";

import AnnouncementBar from "./components/layout/AnnouncementBar";
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";

import Hero from "./pages/home/Hero";
import CategoryMarquee from "./pages/home/CategoryMarquee";
import FoodDiscovery from "./pages/home/FoodDiscovery";
import HowItWorks from "./pages/home/HowItWorks";
import RestaurantShowcase from "./pages/home/RestaurantShowcase";
import AppExperience from "./pages/home/AppExperience";
import DeliveryJourney from "./pages/home/DeliveryJourney";
import LiveTracking from "./pages/home/LiveTracking";
import WhyChooseUs from "./pages/home/WhyChooseUs";
import Offers from "./pages/home/Offers";
import Riders from "./pages/home/Riders";
import Testimonials from "./pages/home/Testimonials";
import ServiceAreas from "./pages/home/ServiceAreas";
import FAQ from "./pages/home/FAQ";
import FinalCTA from "./pages/home/FinalCTA";
import "./pages/home/landing.css";
import VendorForgotPassword from "../vendorPanel/pages/VendorForgotPassword";
import AdminLogin from "./pages/auth/AdminLogin";
import VendorLogin from "./pages/auth/VendorLogin";
import VendorRegister from "./pages/auth/VendorRegister";
import AdminLayout from "./layouts/AdminLayout";
import Dashboard from "../adminPanel/components/Dashboard";
import AdminProfile from "../adminPanel/pages/AdminProfile";
import AdminSettings from "../adminPanel/pages/AdminSettings";
import AdminNotifications from "../adminPanel/pages/AdminNotifications";
import AdminBanners from "../adminPanel/pages/AdminBanners";
import AdminCoupons from "../adminPanel/pages/AdminCoupons";
import AdminAuditLogs from "../adminPanel/pages/AdminAuditLogs";
import AdminApprovals from "../adminPanel/pages/AdminApprovals";
import AdminVendors from "../adminPanel/pages/AdminVendors";
import AdminTableBookings from "../adminPanel/pages/AdminTableBookings";
import AdminEventBookings from "../adminPanel/pages/AdminEventBookings";
import AdminRoomReservations from "../adminPanel/pages/AdminRoomReservations";
import AdminFeatureSubscriptions from "../adminPanel/pages/AdminFeatureSubscriptions";
import AdminRiders from "../adminPanel/pages/AdminRiders";
import AdminCustomers from "../adminPanel/pages/AdminCustomers";
import Placeholder from "../adminPanel/components/Placeholder";
import AdminCategories from "../adminPanel/pages/AdminCategories";
import VendorLayout from "./layouts/VendorLayout";
import VendorDashboard from "../vendorPanel/pages/VendorDashboard";
import VendorTableBookings from "../vendorPanel/pages/VendorTableBookings";
import VendorRooms from "../vendorPanel/pages/VendorRooms";
import VendorEventBookings from "../vendorPanel/pages/VendorEventBookings";
import VendorFeatureSubscriptions from "../vendorPanel/pages/VendorFeatureSubscriptions";
import VendorNewOrders from "../vendorPanel/pages/VendorNewOrders";
import VendorVerifyEmail from "../vendorPanel/pages/VendorVerifyEmail";
import VendorPending from "../vendorPanel/pages/VendorPending";
import CompletedPickupOrders from "../vendorPanel/pages/CompletedPickupOrders";
import AllOrders from "../vendorPanel/pages/AllOrders";
import VendorOrderDetails from "../vendorPanel/pages/VendorOrderDetails";
import VendorMenu from "../vendorPanel/pages/VendorMenu";
import VendorMenuImport from "../vendorPanel/pages/VendorMenuImport";
import VendorNotifications from "../vendorPanel/pages/VendorNotifications";
import VendorProfile from "../vendorPanel/pages/VendorProfile";
import VendorSettings from "../vendorPanel/pages/VendorSettings";
import VendorEarnings from "../vendorPanel/pages/VendorEarnings";
import PreparingOrders from "../vendorPanel/pages/PreparingOrders";
import OrderHistory from "../vendorPanel/pages/OrderHistory";
import AddCategory from "../vendorPanel/pages/AddCategory";
import AdminOrders from "../adminPanel/pages/AdminOrders";
import AdminAllOrders from "../adminPanel/pages/AdminAllOrders";
import AdminLiveMap from "../adminPanel/pages/AdminLiveMap";
import AdminServiceAreas from "../adminPanel/pages/AdminServiceAreas";
import AdminPopularFoods from "../adminPanel/pages/AdminPopularFoods";
import VendorPopularFoods from "../vendorPanel/pages/VendorPopularFoods";
import AdminExplore from "../adminPanel/pages/AdminExplore";
import VendorBankDetails from "../vendorPanel/pages/VendorBankDetails";
import VendorCustomers from "../vendorPanel/pages/VendorCustomers";
import ReviewsPage from "../vendorPanel/pages/ReviewsPage";
import VendorSupport from "../vendorPanel/pages/VendorSupport";
import AdminTiffinApprovals from "../adminPanel/pages/tiffin/TiffinApprovals";
import TiffinEarnings from "../adminPanel/pages/tiffin/TiffinEarnings";
import TiffinSubscriptions from "../adminPanel/pages/tiffin/TiffinSubscriptions";
import RestaurantsList from "../adminPanel/pages/RestaurantsList";
import DhabasList from "../adminPanel/pages/DhabasList";
import BakeriesList from "../adminPanel/pages/BakeriesList";
import CafesList from "../adminPanel/pages/CafesList";
import TopVendors from "../adminPanel/pages/TopVendors";
import AdminAnalytics from "../adminPanel/pages/AdminAnalytics";
import AdminSalesAnalytics from "../adminPanel/pages/AdminSalesAnalytics";
import AdminOrderAnalytics from "../adminPanel/pages/AdminOrderAnalytics";
import AdminPayments from "../adminPanel/pages/Payments/AdminPayments";
import AdminFinanceCentre from "../adminPanel/pages/Payments/AdminFinanceCentre";
import AdminReceivingAccounts from "../adminPanel/pages/Payments/AdminReceivingAccounts";
import AdminEventSettlements from "../adminPanel/pages/Payments/AdminEventSettlements";
import AdminRoomReservationSettlements from "../adminPanel/pages/Payments/AdminRoomReservationSettlements";
import AdminVendorSettlements from "../adminPanel/pages/Payments/AdminVendorSettlements";
import AdminRiderPayouts from "../adminPanel/pages/Payments/AdminRiderPayouts";
import AdminFinancialSettings from "../adminPanel/pages/Payments/AdminFinancialSettings";
import AdminGalleryReview from "../adminPanel/pages/AdminGalleryReview";
import AdminVendorAccounts from "../adminPanel/pages/Payments/AdminVendorAccounts";
import AdminSupportTickets from "../adminPanel/pages/AdminSupportTickets";
import AllTiffinHouses from "../adminPanel/pages/tiffin/AllTiffinHouses";
import AdminNotificationCenter from "../adminPanel/pages/AdminNotificationCenter";
import AdminForgotPassword from "../adminPanel/pages/AdminForgotPassword";
import AdminRegistrationFees from "../adminPanel/pages/Payments/AdminRegistrationFees";
import AdminServiceAreaRequests from "../adminPanel/pages/AdminServiceAreaRequests";
import AdminEventCancellations from "../adminPanel/pages/AdminEventCancellations";

/* ================================
   LANDING PAGE
================================ */

function LandingPage() {
  useEffect(() => {
    document.body.classList.add("fm-public-home");
    return () => document.body.classList.remove("fm-public-home");
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="fm-landing">
        <AnnouncementBar />
        <Navbar />
        <main>
          <Hero />
          <CategoryMarquee />
          <FoodDiscovery />
          <HowItWorks />
          <RestaurantShowcase />
          <AppExperience />
          <DeliveryJourney />
          <LiveTracking />
          <WhyChooseUs />
          <Offers />
          <Riders />
          <Testimonials />
          <ServiceAreas />
          <FAQ />
          <FinalCTA />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}

function LoginPageBoundary({ children }) {
  useLayoutEffect(() => {
    document.body.classList.add("fm-login-page");
    return () => document.body.classList.remove("fm-login-page");
  }, []);

  return children;
}

/* ================================
   APP ROUTES
================================ */

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Landing Page */}
        <Route path="/" element={<LandingPage />} />

        {/* Admin Login */}
        <Route
          path="/admin/login"
          element={
            <LoginPageBoundary>
              <AdminLogin />
            </LoginPageBoundary>
          }
        />

        <Route
          path="/admin/forgot-password"
          element={<AdminForgotPassword />}
        />
        {/* Vendor Auth (outside layout) */}
        <Route
          path="/vendor/login"
          element={
            <LoginPageBoundary>
              <VendorLogin />
            </LoginPageBoundary>
          }
        />
        <Route
          path="/vendor/forgot-password"
          element={<VendorForgotPassword />}
        />
        <Route path="/vendor/register" element={<VendorRegister />} />
        <Route path="/vendor/verify/email" element={<VendorVerifyEmail />} />
        <Route path="/vendor/pending" element={<VendorPending />} />
        <Route path="/vendor/pending/approved" element={<VendorPending />} />

        {/* Admin Panel (with AdminLayout) */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="profile" element={<AdminProfile />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="push/notifications" element={<AdminNotifications />} />
          <Route path="notifications" element={<AdminNotificationCenter />} />
          <Route path="banners" element={<AdminBanners />} />
          <Route path="coupons" element={<AdminCoupons />} />
          <Route path="audit/logs" element={<AdminAuditLogs />} />
          <Route path="vendors" element={<AdminVendors />} />
          <Route path="table-bookings" element={<AdminTableBookings />} />
          <Route path="event-bookings" element={<AdminEventBookings />} />
          <Route path="room-reservations" element={<AdminRoomReservations />} />
          <Route path="feature-subscriptions" element={<AdminFeatureSubscriptions />} />
          <Route path="approvals" element={<AdminApprovals />} />
          <Route path="customers" element={<AdminCustomers />} />
          <Route path="riders" element={<AdminRiders />} />
          {/* <Route path="all/orders" element={<Orders />} /> */}
          <Route path="food/categories" element={<AdminCategories />} />
          <Route path="global-categories" element={<AdminCategories />} />
          {/* Placeholder routes – you can replace later */}
          <Route path="explore" element={<AdminExplore />} />
          <Route path="live/orders" element={<AdminOrders />} />
          <Route path="all/orders" element={<AdminAllOrders />} />
          <Route path="live/delivery/map" element={<AdminLiveMap />} />
          <Route path="popular/foods" element={<AdminPopularFoods />} />
          <Route path="tiffin/approvals" element={<AdminTiffinApprovals />} />
          <Route path="tiffin/houses" element={<AllTiffinHouses />} />
          <Route path="tiffin/earnings" element={<TiffinEarnings />} />
          <Route path="top/rated/vendors" element={<TopVendors />} />
          <Route
            path="tiffin/subscriptions"
            element={<TiffinSubscriptions />}
          />
          <Route
            path="tiffin/reviews"
            element={
              <Placeholder
                title="Tiffin House Reviews"
                description="The backend does not expose an Admin review moderation API."
              />
            }
          />
          <Route
            path="icons"
            element={
              <Placeholder
                title="Icon Management"
                description="Icon management is currently vendor-authenticated in the backend; an Admin API is not available."
              />
            }
          />
          <Route path="restaurants" element={<RestaurantsList />} />
          <Route path="gallery/review" element={<AdminGalleryReview />} />
          <Route path="service/areas" element={<AdminServiceAreas />} />
          <Route
            path="service-area-requests"
            element={<AdminServiceAreaRequests />}
          />
          <Route path="dhabas" element={<DhabasList />} />
          <Route path="bakeries" element={<BakeriesList />} />
          <Route path="cafes" element={<CafesList />} />
          <Route path="analytics/overview" element={<AdminAnalytics />} />
          <Route path="sales/analytics" element={<AdminSalesAnalytics />} />
          <Route path="order/analytics" element={<AdminOrderAnalytics />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="finance" element={<AdminFinanceCentre />} />
          <Route
            path="receiving-accounts"
            element={<AdminReceivingAccounts />}
          />
          <Route
            path="vendor/settlements"
            element={<AdminVendorSettlements />}
          />
          <Route
            path="event-settlements"
            element={<AdminEventSettlements />}
          />
          <Route
            path="room-reservation-settlements"
            element={<AdminRoomReservationSettlements />}
          />
          <Route path="rider/payouts" element={<AdminRiderPayouts />} />
          <Route
            path="financial-settings"
            element={<AdminFinancialSettings />}
          />
          <Route
            path="registration-fees"
            element={<AdminRegistrationFees />}
          />
          <Route
            path="vendor-payout-accounts"
            element={<AdminVendorAccounts />}
          />
          <Route path="support-tickets" element={<AdminSupportTickets />} />
          <Route path="tiffin-centers" element={<AdminTiffinApprovals />} />
          <Route
            path="add-vendor"
            element={<Placeholder title="Add Vendor" />}
          />
          <Route path="pending-kyc" element={<AdminApprovals />} />
          <Route
            path="online-riders"
            element={<AdminRiders initialWorkStatus="online" />}
          />
          <Route
            path="offline-riders"
            element={<AdminRiders initialWorkStatus="offline" />}
          />
          <Route
            path="blocked-riders"
            element={<AdminRiders initialWorkStatus="blocked" />}
          />
          <Route path="rider-payouts" element={<AdminRiderPayouts />} />
          <Route
            path="business-types"
            element={<Placeholder title="Business Types" />}
          />
          <Route path="categories" element={<AdminCategories />} />
          <Route path="cuisines" element={<AdminCategories />} />
          <Route path="products" element={<AdminPopularFoods />} />
          <Route path="service-areas" element={<AdminServiceAreas />} />
          <Route path="delivery-charges" element={<AdminFinancialSettings />} />
          <Route
            path="delivery-settings"
            element={<AdminFinancialSettings />}
          />
          <Route
            path="vendor-settlements"
            element={<AdminVendorSettlements />}
          />
          <Route
            path="refunds"
            element={<AdminPayments initialTab="refunds" />}
          />
          <Route
            path="reviews"
            element={
              <Placeholder
                title="Reviews"
                description="The backend does not expose an Admin review moderation API."
              />
            }
          />
          <Route
            path="analytics-overview"
            element={<Navigate to="/admin/analytics/overview" replace />}
          />
          <Route
            path="sales-analytics"
            element={<Navigate to="/admin/sales/analytics" replace />}
          />
          <Route
            path="order-analytics"
            element={<Navigate to="/admin/order/analytics" replace />}
          />
          <Route
            path="reports"
            element={<Navigate to="/admin/analytics/overview" replace />}
          />
          <Route
            path="admin-staff"
            element={<Placeholder title="Admin Staff" />}
          />
          <Route
            path="roles-permissions"
            element={<Placeholder title="Roles & Permissions" />}
          />
          <Route path="audit-logs" element={<AdminAuditLogs />} />
          <Route
            path="cancellations"
            element={<AdminEventCancellations />}
          />
        </Route>

        {/* Vendor Panel (with VendorLayout) */}
        <Route path="/vendor" element={<VendorLayout />}>
          <Route path="dashboard" element={<VendorDashboard />} />
          <Route path="table-bookings" element={<VendorTableBookings />} />
          <Route path="rooms" element={<VendorRooms />} />
          <Route path="event-bookings" element={<VendorEventBookings />} />
          <Route path="feature-subscriptions" element={<VendorFeatureSubscriptions />} />
          <Route path="new/orders" element={<VendorNewOrders />} />
          <Route path="all/orders" element={<AllOrders />} />
          <Route path="orders/:id" element={<VendorOrderDetails />} />
          <Route path="preparing" element={<PreparingOrders />} />
          <Route path="ready/and/pickup" element={<CompletedPickupOrders />} />
          <Route path="order/history" element={<OrderHistory />} />{" "}
          {/* ✅ fixed */}
          <Route path="bank/details" element={<VendorBankDetails />} />
          <Route path="customers" element={<VendorCustomers />} />
          <Route path="menu" element={<VendorMenu />} />
          <Route path="menu-import" element={<VendorMenuImport />} />
          <Route path="notifications" element={<VendorNotifications />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route path="profile" element={<VendorProfile />} />
          <Route path="settings" element={<VendorSettings />} />
          <Route path="earnings" element={<VendorEarnings />} />
          <Route path="support" element={<VendorSupport />} />
          <Route path="add/categories" element={<AddCategory />} />
          <Route path="categories" element={<AddCategory />} />
          <Route path="my-categories" element={<AddCategory />} />
          <Route path="popular/foods" element={<VendorPopularFoods />} />
        </Route>

        {/* 404 – Catch-all */}
        <Route
          path="*"
          element={
            <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#17191d] px-5 text-white">
              <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#e85d3a]/15 blur-[120px]" />
              <div className="relative w-full max-w-lg text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-[#f6a47d]">
                  <span className="text-2xl font-black">404</span>
                </div>
                <p className="mt-7 text-[11px] font-bold uppercase tracking-[0.22em] text-[#f6a47d]">
                  FoodMitra
                </p>
                <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
                  This page is not available
                </h1>
                <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-white/55">
                  The address may have changed or the page may no longer be part of this workspace.
                </p>
                <a
                  href="/"
                  className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#e85d3a] px-5 text-sm font-bold text-white shadow-[0_12px_32px_rgba(232,93,58,0.22)] transition hover:bg-[#d44d2b] active:scale-[0.985]"
                >
                  Back to Home
                </a>
              </div>
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
