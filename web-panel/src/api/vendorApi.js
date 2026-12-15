import axios from "axios";
import { API_BASE_URL, SOCKET_URL } from "../config/serverUrls";

// ─── Base URL ──────────────────────────────────────────────────
const API_BASE = API_BASE_URL;

export { SOCKET_URL };

// ─── Axios instance ──────────────────────────────────────────
const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

// ─── Request interceptor ─────────────────────────────────────
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("vendorToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    config.headers["X-Client-Platform"] = "web";
    return config;
  },
  (error) => Promise.reject(error),
);

// ─── Response interceptor ────────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || "";
    const isLoginRequest = requestUrl.includes("/vendors/login");
    const isInvalidCurrentPassword =
      requestUrl.includes("/vendors/change/password") &&
      error.response?.data?.message === "Current password incorrect";

    if (error.response?.status === 401 && !isLoginRequest && !isInvalidCurrentPassword) {
      localStorage.removeItem("vendorToken");
      localStorage.removeItem("vendor");

      if (window.location.pathname.includes("/vendor/")) {
        window.location.href = "/vendor/login";
      }
    }

    return Promise.reject(error);
  },
);

/* ============================================================
   AUTH
============================================================ */
export const registerVendorApi = async (data) => {
  const response = await api.post("/vendors/register", data);
  return response.data;
};

export const verifyVendorEmailApi = async (data) => {
  const response = await api.post("/vendors/verify/email", data);
  return response.data;
};

export const loginVendorApi = async (data) => {
  const response = await api.post("/vendors/login", data);
  return response.data;
};

export const logoutVendorApi = async () => {
  const response = await api.post("/vendors/logout");
  return response.data;
};

export const resendVendorOtpApi = async (data) => {
  const response = await api.post("/vendors/resend/otp", data);
  return response.data;
};

/* ============================================================
   PROFILE
============================================================ */
export const getVendorProfileApi = async () => {
  const response = await api.get("/vendors/profile");
  return response.data;
};

export const updateVendorProfileApi = async (data) => {
  const response = await api.patch("/vendors/profile", data);
  return response.data;
};

export const updateVendorBankApi = async (data) => {
  const response = await api.patch("/vendors/bank", data);
  return response.data;
};

export const updateVendorBusinessApi = async (data) => {
  const response = await api.patch("/vendors/business", data);
  return response.data;
};

export const updateVendorOnlineStatusApi = async (isOnline) => {
  const response = await api.patch("/vendors/online/status", { isOnline });
  return response.data;
};

export const updateVendorProfileImage = async (formData) => {
  const response = await api.patch("/vendors/profile/image", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const updateVendorGalleryApi = async (formData, onUploadProgress) => {
  const response = await api.patch("/vendors/profile/gallery", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });
  return response.data;
};

export const changeVendorPasswordApi = async (data) => {
  const response = await api.patch("/vendors/change/password", data);
  const token = response.data?.data?.token;
  if (token) localStorage.setItem("vendorToken", token);
  return response.data;
};

/* ============================================================
   DASHBOARD
============================================================ */
export const getVendorDashboardApi = async () => {
  const response = await api.get("/vendors/dashboard");
  return response.data;
};

export const getVendorSettlementSummaryApi = async () => {
  const response = await api.get("/vendors/panel/settlements");
  return response.data;
};

export const getVendorOperationsPreferencesApi = async () => {
  const response = await api.get("/vendors/panel/operations/preferences");
  return response.data;
};

export const updateVendorSettlementPreferenceApi = async (frequency) => {
  const response = await api.patch("/vendors/panel/operations/settlement-preference", { frequency });
  return response.data;
};

export const getVendorSupportTicketsApi = async () => {
  const response = await api.get("/vendors/panel/support/tickets");
  return response.data;
};

export const createVendorSupportTicketApi = async (payload) => {
  const response = await api.post("/vendors/panel/support/tickets", payload);
  return response.data;
};

export const getVendorCodLedgerApi = async (params = {}) => {
  const response = await api.get("/vendors/cod", { params });
  return response.data;
};

export const getVendorEventSettlementsApi = async () => {
  const response = await api.get("/vendors/panel/settlements/events");
  return response.data;
};

export const getVendorTableBookingScheduleApi = async () => {
  const response = await api.get("/table-bookings/vendor/schedule");
  return response.data;
};

export const saveVendorTableBookingScheduleApi = async (data) => {
  const response = await api.patch("/table-bookings/vendor/schedule", data);
  return response.data;
};

export const getVendorTableBookingsApi = async (params = {}) => {
  const response = await api.get("/table-bookings/vendor/bookings", { params });
  return response.data;
};

export const updateVendorTableBookingStatusApi = async (bookingId, status, note = "") => {
  const response = await api.patch(
    `/table-bookings/vendor/bookings/${bookingId}/status`,
    { status, note },
  );
  return response.data;
};

export const getVendorHotelRoomsApi = async () => {
  const response = await api.get("/room-reservations/vendor/rooms");
  return response.data;
};

export const createVendorHotelRoomApi = async (formData) => {
  const response = await api.post("/room-reservations/vendor/rooms", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const updateVendorHotelRoomApi = async (roomId, formData) => {
  const response = await api.patch(`/room-reservations/vendor/rooms/${roomId}`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const getVendorRoomReservationsApi = async (params = {}) => {
  const response = await api.get("/room-reservations/vendor/reservations", { params });
  return response.data;
};

export const getVendorRoomReservationSettlementsApi = async () => {
  const response = await api.get("/room-reservations/vendor/settlements");
  return response.data;
};

export const updateVendorRoomReservationStatusApi = async (reservationId, status, note = "") => {
  const response = await api.patch(
    `/room-reservations/vendor/reservations/${reservationId}/status`,
    { status, note },
  );
  return response.data;
};

export const getVendorEventBookingConfigurationApi = async () => {
  const response = await api.get("/event-bookings/vendor/config");
  return response.data;
};

export const updateVendorEventBookingConfigurationApi = async (data) => {
  const response = await api.patch("/event-bookings/vendor/config", data);
  return response.data;
};

export const getVendorEventBookingsApi = async () => {
  const response = await api.get("/event-bookings/vendor/bookings");
  return response.data;
};

export const updateVendorEventBookingApi = async (bookingId, data) => {
  const response = await api.patch(
    `/event-bookings/vendor/bookings/${bookingId}`,
    data,
  );
  return response.data;
};

export const getVendorFeatureSubscriptionsApi = async () => {
  const response = await api.get("/feature-subscriptions/vendor");
  return response.data;
};

export const createVendorFeaturePaymentOrderApi = async (subscriptionId) => {
  const response = await api.post(
    `/feature-subscriptions/vendor/${subscriptionId}/payment/order`,
  );
  return response.data;
};

export const verifyVendorFeaturePaymentApi = async (
  subscriptionId,
  paymentData,
) => {
  const response = await api.post(
    `/feature-subscriptions/vendor/${subscriptionId}/payment/verify`,
    paymentData,
  );
  return response.data;
};

/* ============================================================
   ORDERS (Vendor)
============================================================ */
export const getVendorOrdersApi = async (params = {}) => {
  const response = await api.get("/vendors/panel/orders", { params });
  return response.data;
};
export const getVendorOrders = getVendorOrdersApi;

export const getVendorLiveOrdersApi = async () => {
  const response = await api.get("/vendors/orders/live");
  return response.data;
};

export const getVendorOrderApi = async (orderId) => {
  const response = await api.get(`/vendors/orders/${orderId}`);
  return response.data;
};
export const getVendorOrderById = getVendorOrderApi;

export const acceptVendorOrderApi = async (orderId) => {
  const response = await api.patch(`/vendors/orders/${orderId}/accept`);
  return response.data;
};
export const acceptVendorOrder = acceptVendorOrderApi;

export const rejectVendorOrderApi = async (orderId, reason) => {
  const response = await api.patch(`/vendors/orders/${orderId}/reject`, {
    reason,
  });
  return response.data;
};
export const rejectVendorOrder = rejectVendorOrderApi;

// ✅ This is the missing export – now properly defined
export const updateVendorOrderStatusApi = async (orderId, status) => {
  const response = await api.patch(`/vendors/orders/${orderId}/status`, {
    status,
  });
  return response.data;
};
export const updateVendorOrderStatus = updateVendorOrderStatusApi;

/* ============================================================
   CUSTOMERS
============================================================ */
export const getVendorCustomersApi = async () => {
  const response = await api.get("/vendors/customers");
  return response.data;
};

/* ============================================================
   NOTIFICATIONS
============================================================ */
export const getVendorNotificationsApi = async () => {
  const response = await api.get("/vendors/notifications");
  return response.data;
};

export const createVendorNotificationApi = async (data) => {
  const response = await api.post("/vendors/notifications", data);
  return response.data;
};

/* ============================================================
   LOCATION
============================================================ */
export const reverseGeocodeVendorApi = async (lat, lng) => {
  const response = await api.post("/vendors/reverse/geocode", { lat, lng });
  return response.data;
};

export const updateVendorAddressApi = async (data) => {
  const response = await api.patch("/vendors/address", data);
  return response.data;
};

/* ============================================================
   MENU & CATEGORIES
============================================================ */
export const getVendorItems = async (vendorId, params = {}) => {
  const response = await api.get(`/vendors/${vendorId}/menu/items`, { params });
  const payload = response?.data ?? response;
  let items = [];
  if (Array.isArray(payload)) {
    items = payload;
  } else if (Array.isArray(payload?.data?.items)) {
    items = payload.data.items;
  } else if (Array.isArray(payload?.items)) {
    items = payload.items;
  } else if (Array.isArray(payload?.data)) {
    items = payload.data;
  }
  return {
    ...payload,
    data: {
      ...(typeof payload?.data === "object" && payload?.data !== null
        ? payload.data
        : {}),
      items,
    },
    items,
  };
};

export const getVendorMenuItems = getVendorItems;

export const addVendorItem = async (vendorId, formData) => {
  const response = await api.post(`/vendors/${vendorId}/menu/items`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const updateVendorItem = async (vendorId, itemId, formData) => {
  const response = await api.put(
    `/vendors/${vendorId}/menu/items/${itemId}`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
    },
  );
  return response.data;
};

export const deleteVendorItem = async (vendorId, itemId) => {
  const response = await api.delete(
    `/vendors/${vendorId}/menu/items/${itemId}`,
  );
  return response.data;
};

// ─── Global Categories for Vendor ─────────────────────────────
export const getVendorGlobalCategories = async (params = {}) => {
  const response = await api.get("/vendors/global-categories", { params });
  return response.data;
};

// ─── My Store Categories ──────────────────────────────────────
export const getVendorMyCategories = async (params = {}) => {
  const response = await api.get("/vendors/my-categories", { params });
  return response.data;
};

export const addVendorMyCategories = async (data) => {
  const response = await api.post("/vendors/my-categories", data);
  return response.data;
};

export const patchVendorMyCategoryStatus = async (id, isActive) => {
  const response = await api.patch(`/vendors/my-categories/${id}/status`, {
    isActive,
  });
  return response.data;
};

export const deleteVendorMyCategory = async (id) => {
  const response = await api.delete(`/vendors/my-categories/${id}`);
  return response.data;
};

export const reorderVendorMyCategories = async (categoryIds) => {
  const response = await api.put("/vendors/my-categories/reorder", {
    categoryIds,
  });
  return response.data;
};

// ─── Legacy / Existing Category Methods ──────────────────────
export const getVendorCategories = async (vendorId) => {
  const response = await api.get(`/vendors/${vendorId}/categories`);
  const payload = response?.data ?? response;
  let categories = [];
  if (Array.isArray(payload)) {
    categories = payload;
  } else if (Array.isArray(payload?.data?.categories)) {
    categories = payload.data.categories;
  } else if (Array.isArray(payload?.categories)) {
    categories = payload.categories;
  } else if (Array.isArray(payload?.data)) {
    categories = payload.data;
  }
  return {
    ...payload,
    data: {
      ...(typeof payload?.data === "object" && payload?.data !== null
        ? payload.data
        : {}),
      categories,
    },
    categories,
  };
};

export const addVendorCategory = async (vendorId, data) => {
  const response = await api.post(`/vendors/${vendorId}/categories`, data, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

export const updateVendorCategory = async (vendorId, categoryId, data) => {
  const response = await api.put(
    `/vendors/${vendorId}/categories/${categoryId}`,
    data,
    {
      headers: { "Content-Type": "multipart/form-data" },
    },
  );
  return response.data;
};

export const deleteVendorCategory = async (vendorId, categoryId) => {
  const response = await api.delete(
    `/vendors/${vendorId}/categories/${categoryId}`,
  );
  return response.data;
};

export const getGlobalCategories = async () => {
  try {
    const response = await api.get("/vendors/global-categories");
    const payload = response?.data ?? response;
    let list = [];
    if (Array.isArray(payload)) {
      list = payload;
    } else if (Array.isArray(payload?.data)) {
      list = payload.data;
    } else if (Array.isArray(payload?.categories)) {
      list = payload.categories;
    }
    return {
      ...payload,
      data: list,
      categories: list,
    };
  } catch {
    const fallbackRes = await api.get("/vendors/global/categories");
    const payload = fallbackRes?.data ?? fallbackRes;
    const list = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload)
        ? payload
        : [];
    return {
      ...payload,
      data: list,
      categories: list,
    };
  }
};

export const getCategoryIcons = async () => {
  const response = await api.get("/icons");
  return response.data;
};

/* ============================================================
   SMART MENU IMPORT
============================================================ */
export const uploadVendorMenuImportApi = async (formData, onUploadProgress) => {
  const response = await api.post("/vendors/panel/menu-imports", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });
  return response.data;
};

export const getVendorMenuImportHistoryApi = async () => {
  const response = await api.get("/vendors/panel/menu-imports");
  return response.data;
};

export const getVendorMenuImportApi = async (importId) => {
  const response = await api.get(`/vendors/panel/menu-imports/${importId}`);
  return response.data;
};

export const createVendorMenuImportCategoryApi = async (data) => {
  const response = await api.post(
    "/vendors/panel/menu-imports/categories",
    data,
  );
  return response.data;
};

export const updateVendorMenuImportItemApi = async (
  importId,
  itemId,
  data,
) => {
  const response = await api.patch(
    `/vendors/panel/menu-imports/${importId}/items/${itemId}`,
    data,
  );
  return response.data;
};

export const bulkUpdateVendorMenuImportItemsApi = async (
  importId,
  data,
) => {
  const response = await api.patch(
    `/vendors/panel/menu-imports/${importId}/items`,
    data,
  );
  return response.data;
};

export const deleteVendorMenuImportItemApi = async (importId, itemId) => {
  const response = await api.delete(
    `/vendors/panel/menu-imports/${importId}/items/${itemId}`,
  );
  return response.data;
};

export const commitVendorMenuImportApi = async (importId, itemIds) => {
  const response = await api.post(
    `/vendors/panel/menu-imports/${importId}/commit`,
    { itemIds },
  );
  return response.data;
};

export const retryVendorMenuImportApi = async (importId) => {
  const response = await api.post(
    `/vendors/panel/menu-imports/${importId}/retry`,
  );
  return response.data;
};

export const forgotVendorPasswordApi = async ({ identifier }) => {
  const res = await api.post("/vendor/forgot-password", { identifier });
  return res.data;
};

/* ============================================================
   POPULAR FOODS
============================================================ */
export const addPopularFood = async (menuItemId) => {
  const response = await api.post("/vendors/popular/foods", { menuItemId });
  return response.data;
};

export const removePopularFood = async (popularFoodId) => {
  const response = await api.delete(`/vendors/popular/foods/${popularFoodId}`);
  return response.data;
};

export const getVendorPopularFoods = async () => {
  const response = await api.get("/vendors/popular/foods");
  return response.data;
};

/* ============================================================
   RIDER ASSIGNMENT & HANDOVER
============================================================ */
export const assignRiderApi = async (orderId, riderData) => {
  const response = await api.post(
    `/vendors/orders/${orderId}/assign/rider`,
    riderData,
  );
  return response.data;
};

export const handoverOrderApi = async (orderId) => {
  const response = await api.post(`/vendors/orders/${orderId}/handover`);
  return response.data;
};

/* ============================================================
   ORDER DETAILS (common)
============================================================ */
export const getOrderDetails = async (orderId) => {
  const response = await api.get(`/orders/${orderId}`);
  return response.data;
};

/* ============================================================
   LEGACY (kept for backward compatibility)
============================================================ */
export const vendorRespondOrder = async (orderId, action, reason = "") => {
  if (action === "accept") {
    return acceptVendorOrderApi(orderId);
  } else if (action === "reject") {
    return rejectVendorOrderApi(orderId, reason);
  }
  throw new Error("Invalid action. Use 'accept' or 'reject'.");
};
export const getVendorBankDetailsApi = async () => {
  const response = await api.get("/vendors/profile");
  return response.data?.data?.vendor?.bankDetails || null;
};

export const updateVendorBankDetailsApi = async (data) => {
  const response = await api.patch("/vendors/bank", data);
  return response.data;
};

/* =====================================================
   GET VENDOR NOTIFICATION HISTORY
===================================================== */

export const getVendorNotificationHistory = async () => {
  const response = await api.get("/vendors/notifications");

  return response.data;
};

/* =====================================================
   CREATE VENDOR NOTIFICATION
===================================================== */

export const createVendorNotification = async (payload) => {
  const response = await api.post("/vendors/notifications", payload);

  return response.data;
};
