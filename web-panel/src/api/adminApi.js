import api from "./axios";

/* =====================================================
   ADMIN REGISTER
===================================================== */

export const registerAdmin = async (data) => {
  const response = await api.post("/admin/register", data);
  return response.data;
};

/* =====================================================
   ADMIN LOGIN
===================================================== */

export const loginAdmin = async (data) => {
  const response = await api.post("/admin/login", data);
  return response.data;
};

/* =====================================================
   ADMIN LOGOUT
===================================================== */

export const logoutAdmin = async () => {
  const response = await api.post("/admin/logout");
  return response.data;
};

/* =====================================================
   GET ADMIN PROFILE
===================================================== */

export const getAdminProfile = async () => {
  const response = await api.get("/admin/profile");
  return response.data;
};

/* =====================================================
   UPDATE ADMIN PROFILE
===================================================== */

export const updateAdminProfile = async (data) => {
  const response = await api.patch("/admin/profile", data);
  return response.data;
};

/* =====================================================
   UPDATE EMAIL
===================================================== */

export const updateAdminEmail = async (data) => {
  const response = await api.patch("/admin/email", data);
  return response.data;
};

/* =====================================================
   CHANGE PASSWORD
===================================================== */

export const changeAdminPassword = async (data) => {
  const response = await api.patch("/admin/change/password", data);
  return response.data;
};

/* =====================================================
   FORGOT PASSWORD
===================================================== */

export const forgotAdminPassword = async (email) => {
  const response = await api.post("/admin/forgot/password", { email });
  return response.data;
};

/* =====================================================
   RESET PASSWORD
===================================================== */

export const resetAdminPassword = async (token, data) => {
  const response = await api.patch(`/admin/reset/password/${token}`, data);
  return response.data;
};

/* =====================================================
   UPDATE PROFILE IMAGE
===================================================== */

export const updateAdminProfileImage = async (file) => {
  if (!(file instanceof File)) {
    throw new Error("Valid image file is required");
  }
  const formData = new FormData();
  formData.append("profileImage", file, file.name);
  const response = await api.patch("/admin/profile/image", formData);
  return response.data;
};

/* =====================================================
   DELETE PROFILE IMAGE
===================================================== */

export const deleteAdminProfileImage = async () => {
  const response = await api.delete("/admin/profile/image");
  return response.data;
};

/* ============================================
   CREATE NOTIFICATION
============================================ */

export const createAdminNotification = async (data) => {
  const response = await api.post("/admin/notifications", data);
  return response.data;
};

/* ============================================
   NOTIFICATION HISTORY
============================================ */

export const getAdminNotificationHistory = async ({
  page = 1,
  limit = 20,
} = {}) => {
  const response = await api.get("/admin/notifications", {
    params: { page, limit },
  });
  return response.data;
};

export const getAdminNotificationInbox = async ({
  page = 1,
  limit = 20,
} = {}) => {
  const response = await api.get("/admin/notifications/inbox", {
    params: { page, limit },
  });
  return response.data;
};

export const getAdminUnreadCountsApi = async () => {
  const response = await api.get("/admin/notifications/unread-count");
  return response.data;
};

export const markAdminNotificationReadApi = async (notificationId) => {
  const response = await api.patch(
    `/admin/notifications/${notificationId}/read`,
  );
  return response.data;
};

export const markAdminNotificationsReadApi = async (type) => {
  const response = await api.patch(
    "/admin/notifications/read-all",
    undefined,
    { params: type ? { type } : {} },
  );
  return response.data;
};

export const getAllTiffinHousesApi = async (params = {}) => {
  const response = await api.get("/admin/vendors/tiffin-houses", { params });
  return response.data;
};

export const getTiffinHouseApi = async (tiffinHouseId) => {
  const response = await api.get(
    `/admin/vendors/tiffin-houses/${tiffinHouseId}`,
  );
  return response.data;
};

export const getTiffinHouseKycDocumentApi = async (tiffinHouseId, field) => {
  const response = await api.get(
    `/admin/vendors/tiffin-houses/${tiffinHouseId}/kyc-documents/${field}`,
    { responseType: "blob" },
  );
  return response.data;
};

export const updateTiffinHouseStatusApi = async (tiffinHouseId, isActive) => {
  const response = await api.patch(
    `/admin/vendors/tiffin-houses/${tiffinHouseId}/status`,
    { isActive },
  );
  return response.data;
};

export const updateTiffinHouseLocationApi = async (
  tiffinHouseId,
  payload,
) => {
  const response = await api.patch(
    `/admin/vendors/tiffin-houses/${tiffinHouseId}/location`,
    payload,
  );
  return response.data;
};

export const reverseGeocodeTiffinHouseLocationApi = async (lat, lng) => {
  const response = await api.post(
    "/admin/vendors/tiffin-houses/location/reverse-geocode",
    { lat, lng },
  );
  return response.data;
};

export const getAdminEventBookingsApi = async (params = {}) => {
  const response = await api.get("/event-bookings/admin", { params });
  return response.data;
};

export const processEventCancellationRefund = async (bookingId) => {
  const response = await api.post(
    `/event-bookings/admin/${bookingId}/refund/process`,
  );
  return response.data;
};

export const updateAdminEventBookingFeatureApi = async (vendorId, data) => {
  const response = await api.patch(
    `/event-bookings/admin/vendors/${vendorId}/feature`,
    data,
  );
  return response.data;
};

export const updateAdminEventBookingApi = async (bookingId, data) => {
  const response = await api.patch(
    `/event-bookings/admin/${bookingId}`,
    data,
  );
  return response.data;
};

export const getAdminFeatureSubscriptionsApi = async (params = {}) => {
  const response = await api.get("/feature-subscriptions/admin", { params });
  return response.data;
};

export const createAdminFeatureSubscriptionApi = async (vendorId, data) => {
  const response = await api.post(
    `/feature-subscriptions/admin/vendors/${vendorId}`,
    data,
  );
  return response.data;
};

/* =====================================================
   BANNERS
===================================================== */

export const getAdminBanners = async (params = {}) => {
  const response = await api.get("/admin/banners", { params });
  return response.data;
};

export const createAdminBanner = async (data) => {
  const response = await api.post("/admin/banners", data);
  return response.data;
};

export const updateAdminBanner = async (bannerId, data) => {
  const response = await api.patch(`/admin/banners/${bannerId}`, data);
  return response.data;
};

export const toggleAdminBanner = async (bannerId) => {
  const response = await api.patch(`/admin/banners/${bannerId}/toggle`);
  return response.data;
};

export const deleteAdminBanner = async (bannerId) => {
  const response = await api.delete(`/admin/banners/${bannerId}`);
  return response.data;
};

/* =====================================================
   COUPONS
===================================================== */

export const getAdminCoupons = async (params = {}) => {
  const response = await api.get("/admin/coupons", { params });
  return response.data;
};

export const createAdminCoupon = async (data) => {
  const response = await api.post("/admin/coupons", data);
  return response.data;
};

export const updateAdminCoupon = async (couponId, data) => {
  const response = await api.patch(`/admin/coupons/${couponId}`, data);
  return response.data;
};

export const toggleAdminCoupon = async (couponId) => {
  const response = await api.patch(`/admin/coupons/${couponId}/toggle`);
  return response.data;
};

export const deleteAdminCoupon = async (couponId) => {
  const response = await api.delete(`/admin/coupons/${couponId}`);
  return response.data;
};

/* =====================================================
   AUDIT LOGS
===================================================== */

export const getAuditLogs = async (params = {}) => {
  const response = await api.get("/admin/audit/logs", { params });
  return response.data;
};

export const getAuditLogById = async (logId) => {
  const response = await api.get(`/admin/audit/logs/${logId}`);
  return response.data;
};

export const getAuditLogStats = async () => {
  const response = await api.get("/admin/audit/logs/stats");
  return response.data;
};

/* =====================================================
   APPROVAL CENTER
===================================================== */

export const getPendingVendorsApi = async () => {
  const response = await api.get("/admin/vendors/pending");
  return response.data;
};

export const getVendorRegistrationDocumentApi = async (vendorId, field) => {
  const response = await api.get(
    `/admin/vendors/${vendorId}/registration-documents/${field}`,
    { responseType: "blob" },
  );
  return response.data;
};

export const approveVendorApi = async (vendorId, entityType) => {
  const response = await api.patch(
    `/admin/vendors/${vendorId}/approve`,
    {},
    entityType ? { params: { entityType } } : undefined,
  );
  return response.data;
};

export const rejectVendorApi = async (vendorId, reason, entityType) => {
  const response = await api.patch(`/admin/vendors/${vendorId}/reject`, {
    reason,
  }, entityType ? { params: { entityType } } : undefined);
  return response.data;
};

export const getPendingRidersApi = async () => {
  const response = await api.get("/admin/riders/pending");
  return response.data;
};

export const approveRiderApi = async (riderId) => {
  const response = await api.patch(`/admin/riders/${riderId}/approve`);
  return response.data;
};

export const rejectRiderApi = async (riderId, reason) => {
  const response = await api.patch(`/admin/riders/${riderId}/reject`, {
    reason,
  });
  return response.data;
};

/* =====================================================
   VENDORS
===================================================== */

export const getAllVendorsApi = async (params = {}) => {
  const response = await api.get("/admin/vendors", { params });
  return response.data;
};

export const getVendorByIdApi = async (vendorId) => {
  const response = await api.get(`/admin/vendors/${vendorId}`);
  return response.data;
};

export const updateVendorTableBookingFeatureApi = async (vendorId, data) => {
  const response = await api.patch(
    `/table-bookings/admin/vendors/${vendorId}/feature`,
    data,
  );
  return response.data;
};

export const getAdminTableBookingsApi = async (params = {}) => {
  const response = await api.get("/table-bookings/admin", { params });
  return response.data;
};

export const blockVendorApi = async (vendorId, reason) => {
  const response = await api.patch(`/admin/vendors/${vendorId}/block`, {
    reason,
  });
  return response.data;
};

export const unblockVendorApi = async (vendorId) => {
  const response = await api.patch(`/admin/vendors/${vendorId}/unblock`);
  return response.data;
};

export const updateVendorStatusApi = async (vendorId, isActive) => {
  const response = await api.patch(`/admin/vendors/${vendorId}/status`, {
    isActive,
  });
  return response.data;
};

export const updateVendorCommissionApi = async (
  vendorId,
  commissionPercentage,
) => {
  const response = await api.patch(`/admin/vendors/${vendorId}/commission`, {
    commissionPercentage,
  });
  return response.data;
};

export const updateVendorCommissionRulesApi = async (
  vendorId,
  commissionOverrides,
) => {
  const response = await api.patch(
    `/admin/vendors/${vendorId}/commission-rules`,
    { commissionOverrides },
  );
  return response.data;
};

export const updateTiffinHouseCommissionRuleApi = async (
  tiffinHouseId,
  foodOrders,
) => {
  const response = await api.patch(
    `/admin/vendors/tiffin-houses/${tiffinHouseId}/commission-rules`,
    { commissionOverrides: { foodOrders } },
  );
  return response.data;
};

export const getVendorGalleryReviewsApi = async (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.status) params.append("status", filters.status);
  if (filters.page) params.append("page", String(filters.page));
  if (filters.limit) params.append("limit", String(filters.limit));
  const response = await api.get(`/admin/vendors/gallery/review?${params}`);
  return response.data;
};

export const moderateVendorGalleryImageApi = async (
  vendorId,
  imageId,
  data,
) => {
  const response = await api.patch(
    `/admin/vendors/${vendorId}/gallery/${imageId}/moderation`,
    data,
  );
  return response.data;
};

export const verifyVendorBankDetailsApi = async (
  vendorId,
  status,
  remarks = "",
) => {
  const response = await api.patch(
    `/admin/vendors/${vendorId}/bank/verification`,
    { status, remarks },
  );
  return response.data;
};

export const updateVendorLinkedAccountApi = async (
  vendorId,
  data,
  entityType = "vendor",
) => {
  const response = await api.patch(
    `/admin/vendors/${vendorId}/linked-account`,
    data,
    { params: { entityType } },
  );
  return response.data;
};

export const getVendorLinkedAccountApi = async (
  vendorId,
  entityType = "vendor",
) => {
  const response = await api.get(`/admin/vendors/${vendorId}/linked-account`, {
    params: { entityType },
  });
  return response.data;
};

/* =====================================================
   RIDERS
===================================================== */

export const getAllRidersApi = async (params = {}) => {
  const response = await api.get("/admin/riders", { params });
  return response.data;
};

export const getRiderStatsApi = async () => {
  const response = await api.get("/admin/riders/stats");
  return response.data;
};

export const getRiderByIdApi = async (riderId) => {
  const response = await api.get(`/admin/riders/${riderId}`);
  return response.data;
};

export const verifyRiderDocumentApi = async (riderId, documentId) => {
  const response = await api.patch(
    `/admin/riders/${riderId}/documents/${documentId}/verify`,
  );
  return response.data;
};

export const rejectRiderDocumentApi = async (riderId, documentId, reason) => {
  const response = await api.patch(
    `/admin/riders/${riderId}/documents/${documentId}/reject`,
    { reason },
  );
  return response.data;
};

export const createRiderByAdminApi = async (formData) => {
  const response = await api.post("/admin/riders", formData);
  return response.data;
};

export const blockRiderApi = async (riderId, reason) => {
  const response = await api.patch(`/admin/riders/${riderId}/block`, {
    reason,
  });
  return response.data;
};

export const unblockRiderApi = async (riderId) => {
  const response = await api.patch(`/admin/riders/${riderId}/unblock`);
  return response.data;
};

export const updateRiderStatusApi = async (riderId, isActive) => {
  const response = await api.patch(`/admin/riders/${riderId}/status`, {
    isActive,
  });
  return response.data;
};

/* =====================================================
   ✅ ORDERS MANAGEMENT (NEW)
===================================================== */

/**
 * Get all orders with pagination and filters
 * @param {Object} params - { status, vendorId, riderId, page, limit, sort }
 */
export const getAdminOrders = async (params = {}) => {
  const response = await api.get("/admin/orders", { params });
  return response.data;
};

/**
 * Get live orders (active statuses)
 */
export const getAdminLiveOrders = async () => {
  const response = await api.get("/admin/orders/live");
  return response.data;
};

/**
 * Get single order details by ID
 */
export const getAdminOrderDetails = async (orderId) => {
  const response = await api.get(`/admin/orders/${orderId}`);
  return response.data;
};

/**
 * Update order status (admin action)
 * @param {string} orderId - Order ID
 * @param {string} status - New status
 * @param {string} note - Optional note
 */
export const updateAdminOrderStatus = async (orderId, status, note = "") => {
  const response = await api.put(`/admin/orders/${orderId}/status`, {
    status,
    note,
  });
  return response.data;
};

/**
 * Assign a rider to an order
 * @param {string} orderId - Order ID
 * @param {string} riderId - Rider ID
 */
export const assignAdminOrderRider = async (orderId, riderId) => {
  const response = await api.put(`/admin/orders/${orderId}/assign-rider`, {
    riderId,
  });
  return response.data;
};

/**
 * Cancel an order (admin action)
 * @param {string} orderId - Order ID
 * @param {string} reason - Cancellation reason
 */
export const cancelAdminOrder = async (orderId, reason) => {
  const response = await api.put(`/admin/orders/${orderId}/cancel`, { reason });
  return response.data;
};

/**
 * Get order statistics for dashboard
 */
export const getAdminOrderStats = async () => {
  const response = await api.get("/admin/orders/stats");
  return response.data;
};

export const getServiceAreas = async (params = {}) => {
  const response = await api.get("/admin/service/areas", { params });
  return response.data;
};

export const getServiceAreaById = async (id) => {
  const response = await api.get(`/admin/service/areas/${id}`);
  return response.data;
};

export const createServiceArea = async (data) => {
  const response = await api.post("/admin/service/areas", data);
  return response.data;
};

export const updateServiceArea = async (id, data) => {
  const response = await api.put(`/admin/service/areas/${id}`, data);
  return response.data;
};

export const deleteServiceArea = async (id) => {
  const response = await api.delete(`/admin/service/areas/${id}`);
  return response.data;
};

export const toggleServiceAreaStatus = async (id, isActive) => {
  const response = await api.patch(`/admin/service/areas/${id}/toggle`, {
    isActive,
  });
  return response.data;
};

export const checkServiceAreaCoverage = async (lat, lng) => {
  const response = await api.get(
    `/admin/service/areas/check-coverage?latitude=${lat}&longitude=${lng}`,
  );
  return response.data;
};
export const getAdminPopularFoods = async (params) => {
  const response = await api.get("/admin/popular/foods", { params });
  return response.data;
};
export const togglePopularFood = async (id, isActive) => {
  const response = await api.patch(`/admin/popular/foods/${id}/toggle`, {
    isActive,
  });
  return response.data;
};
export const deletePopularFood = async (id) => {
  const response = await api.delete(`/admin/popular/foods/${id}`);
  return response.data;
};
export const getSuggestions = async () => {
  const response = await api.get(`/admin/explore/suggestions`);
  return response.data;
};
export const getExploreCategories = async () => {
  const res = await api.get("/admin/explore");
  return res.data;
};

export const createExploreCategory = async (data) => {
  const res = await api.post("/admin/explore", data);
  return res.data;
};

export const updateExploreCategory = async (id, data) => {
  const res = await api.put(`/admin/explore/${id}`, data);
  return res.data;
};

export const deleteExploreCategory = async (id) => {
  const res = await api.delete(`/admin/explore/${id}`);
  return res.data;
};

// ─── Vendor & Menu Item lists (for dropdowns) ──────────
export const getAllVendors = async () => {
  const res = await api.get("/admin/vendors"); // adjust endpoint
  return res.data;
};

export const getAllMenuItems = async () => {
  const res = await api.get("/admin/menu/items"); // adjust endpoint
  return res.data;
};
// ─── Global Food Categories (Admin) ──────────────────────
export const getGlobalCategories = async (params = {}) => {
  const response = await api.get("/admin/global-categories", { params });
  return response.data;
};

export const getGlobalCategoryById = async (id) => {
  const response = await api.get(`/admin/global-categories/${id}`);
  return response.data;
};

export const createGlobalCategory = async (data) => {
  const response = await api.post("/admin/global-categories", data, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const updateGlobalCategory = async (id, data) => {
  const response = await api.put(`/admin/global-categories/${id}`, data, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const patchGlobalCategoryStatus = async (id, status) => {
  const response = await api.patch(`/admin/global-categories/${id}/status`, {
    status,
  });
  return response.data;
};

export const deleteGlobalCategory = async (id) => {
  const response = await api.delete(`/admin/global-categories/${id}`);
  return response.data;
};

// Aliases for backwards compatibility
export const getFoodCategories = getGlobalCategories;
export const createFoodCategory = createGlobalCategory;
export const updateFoodCategory = updateGlobalCategory;
export const deleteFoodCategory = deleteGlobalCategory;
// In adminApi.js

// ─── Get all rider locations (for admin map) ──────────────
// ─── Live Map & Tracking ──────────────────────────────────

/**
 * Get all online riders with their current location
 * Returns: { riders: [{ id, name, phone, lat, lng, isOnline }] }
 */
export const getRiderLocations = async () => {
  const response = await api.get("/admin/locations");
  return response.data;
};

/**
 * Get a single rider's current location
 */
export const getRiderLocation = async (riderId) => {
  const response = await api.get(`/admin/riders/${riderId}/location`);
  return response.data;
};

/**
 * Get a vendor's location
 */
export const getVendorLocation = async (vendorId) => {
  const response = await api.get(`/admin/vendors/${vendorId}/location`);
  return response.data;
};

/**
 * Get order tracking (vendor, rider, delivery locations)
 */
export const getOrderTracking = async (orderId) => {
  const response = await api.get(`/admin/orders/${orderId}/tracking`);
  return response.data;
};
export const getPendingTiffinHousesApi = () => {
  return api.get("/admin/vendors/pending", {
    params: { entityType: "tiffinHouse" },
  });
};

// export const approveVendorApi = (vendorId) => {
//   return api.put(`/admin/vendors/${vendorId}/approve`);
// };

// export const rejectVendorApi = (vendorId, reason) => {
//   return api.put(`/admin/vendors/${vendorId}/reject`, { reason });
// };
// Get all tiffin houses (vendors with businessType tiffin_center)
export const getTiffinHouses = (params) => {
  return api.get("/admin/vendors", {
    params: { ...params, businessType: "tiffin_center" },
  });
};

// Get aggregate earnings for all tiffin houses (optional)
export const getTiffinEarningsSummary = (params = {}) => {
  return api.get("/admin/tiffin/financials", { params });
};

export const getAllSubscriptionPlans = () => {
  return api.get("/admin/tiffin/subscription-data");
};

export const getAllSubscriptions = () => {
  return api.get("/admin/tiffin/subscription-data");
};

// Get all reviews (with filter for vendor type)
export const getAllReviews = (params) => {
  return api.get("/admin/reviews", { params });
};

// Hide/Delete review
export const hideReview = (reviewId) => {
  return api.patch(`/admin/reviews/${reviewId}/hide`);
};
export const deleteReview = (reviewId) => {
  return api.delete(`/admin/reviews/${reviewId}`);
};
// Get all vendors (admin)
// export const getAdminVendors = async (params = {}) => {
//   const query = new URLSearchParams(params).toString();
//   const response = await api.get(`/admin/vendors?${query}`);
//   return response.data;
// };

// Get only top vendors (admin) – uses the same endpoint with `onlyTop=true`
export const getTopVendors = async (params = {}) => {
  const response = await api.get("/admin/vendors", {
    params: { ...params, onlyTop: true },
  });
  return response.data;
};
// Toggle vendor active status
export const toggleVendorActive = async (vendorId, isActive) => {
  const response = await api.patch(`/admin/vendors/${vendorId}/status`, {
    isActive,
  });
  return response.data;
};

// Toggle vendor top status
export const toggleVendorTop = async (vendorId, isTop) => {
  const response = await api.patch(`/admin/vendors/${vendorId}/top`, {
    isTop,
  });
  return response.data;
};
// src/api/adminApi.js

// ─── ANALYTICS ────────────────────────────────────────────────

/**
 * Get overview analytics
 * @param {string} startDate - YYYY-MM-DD
 * @param {string} endDate - YYYY-MM-DD
 */
export const getOverviewAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/overview", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get revenue analytics
 */
export const getRevenueAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/revenue", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get order analytics
 */
export const getOrderAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/orders", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get vendor analytics
 */
export const getVendorAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/vendors", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get rider analytics
 */
export const getRiderAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/riders", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get customer analytics
 */
export const getCustomerAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/customers", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get payment analytics
 */
// export const getPaymentAnalytics = async (startDate, endDate) => {
//   const response = await api.get("/admin/analytics/payments", {
//     params: { startDate, endDate },
//   });
//   return response.data;
// };

/**
 * Get tiffin analytics
 */
export const getTiffinAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/tiffin", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get product analytics
 */
export const getProductAnalytics = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/products", {
    params: { startDate, endDate },
  });
  return response.data;
};

/**
 * Get revenue comparison (previous period)
 */
export const getRevenueComparison = async (startDate, endDate) => {
  const response = await api.get("/admin/analytics/revenue/comparison", {
    params: { startDate, endDate },
  });
  return response.data;
};
// ─── PAYMENT MANAGEMENT ──────────────────────────────────────

/**
 * Get payment overview
 */
export const getPaymentOverview = async () => {
  const response = await api.get("/admin/payments/overview");
  return response.data;
};

export const getFinanceDashboardApi = async (params = {}) => {
  const response = await api.get("/admin/payments/finance/overview", { params });
  return response.data;
};

export const getFinancePaymentsApi = async (params = {}) => {
  const response = await api.get("/admin/payments/finance/payments", { params });
  return response.data;
};

export const getFinanceLedgerApi = async (params = {}) => {
  const response = await api.get("/admin/payments/finance/ledger", { params });
  return response.data;
};

export const getFinanceCommissionApi = async (params = {}) => {
  const response = await api.get("/admin/payments/finance/commission", { params });
  return response.data;
};

export const getFinanceReconciliationApi = async (params = {}) => {
  const response = await api.get("/admin/payments/finance/reconciliation", {
    params,
  });
  return response.data;
};

export const getFinanceReportApi = async (params = {}) => {
  const response = await api.get("/admin/payments/finance/reports", {
    params: { format: "json", ...params },
  });
  return response.data;
};

export const downloadFinanceReportApi = async (params = {}) => {
  const response = await api.get("/admin/payments/finance/reports", {
    params,
    responseType: "blob",
  });
  return response;
};

export const getPlatformReceivingAccountsApi = async () => {
  const response = await api.get("/admin/receiving-accounts");
  return response.data;
};

export const createPlatformReceivingAccountApi = async (data) => {
  const response = await api.post("/admin/receiving-accounts", data);
  return response.data;
};

export const updatePlatformReceivingAccountApi = async (accountId, data) => {
  const response = await api.patch(
    `/admin/receiving-accounts/${accountId}`,
    data,
  );
  return response.data;
};

export const setPlatformReceivingAccountPrimaryApi = async (
  accountId,
  purpose,
  reason,
) => {
  const response = await api.post(
    `/admin/receiving-accounts/${accountId}/primary/${purpose}`,
    { reason },
  );
  return response.data;
};

export const setPlatformReceivingAccountStatusApi = async (accountId, data) => {
  const response = await api.patch(
    `/admin/receiving-accounts/${accountId}/status`,
    data,
  );
  return response.data;
};

export const getRazorpayProviderStatusApi = async () => {
  const response = await api.get("/admin/payments/gateway/status");
  return response.data;
};

export const getAdminEventSettlementsApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await api.get(`/admin/payments/event-settlements?${query}`);
  return response.data;
};

export const approveEventSettlementApi = async (settlementId) => {
  const response = await api.post(
    `/admin/payments/event-settlements/${settlementId}/approve`,
  );
  return response.data;
};

export const processEventSettlementApi = async (
  settlementId,
  amountPaise,
  idempotencyKey,
) => {
  const response = await api.post(
    `/admin/payments/event-settlements/${settlementId}/process`,
    { amountPaise, idempotencyKey },
  );
  return response.data;
};

export const cancelEventSettlementApi = async (settlementId) => {
  const response = await api.post(
    `/admin/payments/event-settlements/${settlementId}/cancel`,
  );
  return response.data;
};

export const getAdminRoomReservationsApi = async (params = {}) => {
  const response = await api.get("/room-reservations/admin", { params });
  return response.data;
};

export const getAdminRoomReservationSettlementsApi = async (params = {}) => {
  const response = await api.get("/admin/payments/room-reservation-settlements", { params });
  return response.data;
};

export const processAdminRoomReservationSettlementApi = async (
  settlementId,
  amountPaise,
  idempotencyKey,
) => {
  const response = await api.post(
    `/admin/payments/room-reservation-settlements/${settlementId}/process`,
    { amountPaise, idempotencyKey },
  );
  return response.data;
};

/**
 * Get vendor settlements
 * @param {Object} params - { status, vendorId, page, limit }
 */
export const getVendorSettlements = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await api.get(`/admin/payments/vendor-settlements?${query}`);
  return response.data;
};

/**
 * Process a vendor settlement (admin action)
 * @param {string} settlementId
 */
export const processVendorSettlement = async (settlementId) => {
  const response = await api.post(
    `/admin/payments/vendor-settlements/${settlementId}/process`,
  );
  return response.data;
};

export const reconcileVendorSettlement = async (settlementId) => {
  const response = await api.post(
    `/admin/payments/vendor-settlements/${settlementId}/reconcile`,
  );
  return response.data;
};

export const getWeeklyVendorSettlements = async (params = {}) => {
  const response = await api.get("/admin/payments/weekly-vendor-settlements", {
    params,
  });
  return response.data;
};

export const getVendorSettlementPreferences = async () => {
  const response = await api.get(
    "/admin/payments/vendor-settlement-preferences",
  );
  return response.data;
};

export const updateAdminVendorSettlementPreference = async (
  vendorId,
  frequency,
  reason,
) => {
  const response = await api.patch(
    `/admin/payments/vendor-settlement-preferences/${vendorId}`,
    { frequency, reason },
  );
  return response.data;
};

export const generateWeeklyVendorSettlements = async () => {
  const response = await api.post(
    "/admin/payments/weekly-vendor-settlements/generate",
  );
  return response.data;
};

export const processWeeklyVendorSettlement = async (settlementId) => {
  const response = await api.post(
    `/admin/payments/weekly-vendor-settlements/${settlementId}/process`,
  );
  return response.data;
};

export const reconcileWeeklyVendorSettlement = async (settlementId) => {
  const response = await api.post(
    `/admin/payments/weekly-vendor-settlements/${settlementId}/reconcile`,
  );
  return response.data;
};

export const downloadWeeklyVendorSettlementReport = async (settlementId) => {
  const response = await api.get(
    `/admin/payments/weekly-vendor-settlements/${settlementId}/report`,
    { responseType: "blob" },
  );
  return response.data;
};

/**
 * Get rider earnings
 * @param {Object} params - { riderId, status }
 */
export const getRiderEarnings = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await api.get(`/admin/payments/rider-earnings?${query}`);
  return response.data;
};

/**
 * Get rider payouts
 * @param {Object} params - { riderId, status, page, limit }
 */
export const getRiderPayouts = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await api.get(`/admin/payments/rider-payouts?${query}`);
  return response.data;
};

/**
 * Process a rider payout (admin action)
 * @param {string} payoutId
 */
export const processRiderPayout = async (payoutId) => {
  const response = await api.post(
    `/admin/payments/rider-payouts/${payoutId}/process`,
  );
  return response.data;
};

export const approveRiderPayout = async (payoutId, data = {}) => {
  const response = await api.post(
    `/admin/payments/rider-payouts/${payoutId}/approve`,
    data,
  );
  return response.data;
};

export const rejectRiderPayout = async (payoutId, data = {}) => {
  const response = await api.post(
    `/admin/payments/rider-payouts/${payoutId}/reject`,
    data,
  );
  return response.data;
};

export const markRiderPayoutPaid = async (payoutId, data = {}) => {
  const response = await api.post(
    `/admin/payments/rider-payouts/${payoutId}/mark-paid`,
    data,
  );
  return response.data;
};

export const createRiderAdjustmentApi = async (data) => {
  const response = await api.post(`/admin/payments/rider-adjustments`, data);
  return response.data;
};

export const getAdminRiderWalletApi = async (riderId) => {
  const response = await api.get(`/admin/payments/rider-wallets/${riderId}`);
  return response.data;
};

export const generateWeeklyRiderPayoutsApi = async () => {
  const response = await api.post(`/admin/payments/rider-payouts/generate`);
  return response.data;
};

export const downloadRiderPayoutReportApi = async (payoutId, format = "csv") => {
  const response = await api.get(
    `/admin/payments/rider-payouts/${payoutId}/report?format=${format}`,
    format === "csv" ? { responseType: "blob" } : {},
  );
  return response.data;
};

export const getRiderCashRemittances = async (params = {}) => {
  const response = await api.get("/admin/payments/rider-cash-remittances", {
    params,
  });
  return response.data;
};

export const getRiderCashReport = async (params = {}) => {
  const response = await api.get("/admin/payments/rider-cod/report", { params });
  return response.data;
};

export const confirmRiderCashRemittance = async (
  remittanceId,
  physicallyReceivedPaise,
) => {
  const response = await api.post(
    `/admin/payments/rider-cash-remittances/${remittanceId}/confirm`,
    physicallyReceivedPaise === undefined
      ? {}
      : { physicallyReceivedPaise },
  );
  return response.data;
};

export const rejectRiderCashRemittance = async (remittanceId, reason) => {
  const response = await api.post(
    `/admin/payments/rider-cash-remittances/${remittanceId}/reject`,
    { reason },
  );
  return response.data;
};

/**
 * Get refunds list
 * @param {Object} params - { status, page, limit }
 */
export const getRefunds = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await api.get(`/admin/payments/refunds?${query}`);
  return response.data;
};

export const approveRefund = async (refundId) => {
  const response = await api.post(
    `/admin/payments/refunds/${refundId}/approve`,
  );
  return response.data;
};

export const rejectRefund = async (refundId, reason) => {
  const response = await api.post(
    `/admin/payments/refunds/${refundId}/reject`,
    { reason },
  );
  return response.data;
};

/**
 * Get reconciliation summary
 */
export const getReconciliation = async () => {
  const response = await api.get("/admin/payments/reconciliation");
  return response.data;
};

/**
 * Get payment analytics with date range
 * @param {string} startDate - YYYY-MM-DD
 * @param {string} endDate - YYYY-MM-DD
 */
export const getPaymentAnalytics = async (startDate, endDate, filters = {}) => {
  const params = new URLSearchParams();
  if (startDate) params.append("startDate", startDate);
  if (endDate) params.append("endDate", endDate);
  if (filters.vendorId) params.append("vendorId", filters.vendorId);
  if (filters.status) params.append("status", filters.status);
  const response = await api.get(`/admin/payments/analytics?${params}`);
  return response.data;
};

export const getFinancialConfiguration = async () => {
  const response = await api.get("/admin/financial-config");
  return response.data;
};

export const updateFinancialConfiguration = async (data) => {
  const response = await api.put("/admin/financial-config", data);
  return response.data;
};

export const getPlatformConfiguration = async () => {
  const response = await api.get("/platform/admin");
  return response.data;
};

export const updatePlatformConfiguration = async (data) => {
  const response = await api.put("/platform/admin", data);
  return response.data;
};

export const getRegistrationFeeConfiguration = async () => {
  const response = await api.get("/admin/registration-fees/configuration");
  return response.data;
};

export const updateRegistrationFeeConfiguration = async (data) => {
  const response = await api.put("/admin/registration-fees/configuration", data);
  return response.data;
};

export const getRegistrationFeePayments = async (params = {}) => {
  const response = await api.get("/admin/registration-fees/payments", { params });
  return response.data;
};

export const getVendorRegistrationFeeStatus = async (vendorId) => {
  const response = await api.get(`/admin/registration-fees/vendors/${vendorId}/status`);
  return response.data;
};

export const setVendorRegistrationFeeExemption = async (
  vendorId,
  exempt,
  reason,
) => {
  const response = await api.patch(
    `/admin/registration-fees/vendors/${vendorId}/exemption`,
    { exempt, reason },
  );
  return response.data;
};

export const getVendorServiceAreaRequests = async (params = {}) => {
  const response = await api.get("/admin/service-area-requests", { params });
  return response.data;
};

export const reviewVendorServiceAreaRequest = async (
  requestId,
  status,
  rejectionReason,
) => {
  const response = await api.patch(
    `/admin/service-area-requests/${requestId}/review`,
    { status, rejectionReason },
  );
  return response.data;
};
