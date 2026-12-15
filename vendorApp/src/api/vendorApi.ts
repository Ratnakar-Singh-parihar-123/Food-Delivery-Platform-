import axios, {AxiosError} from 'axios';
import {API_BASE_URL} from '../config/environment';
import {
  clearVendorSession,
  getStoredVendorProfile,
  getVendorToken,
  storeVendorSession,
} from '../services/storage';

export type VendorApiError = {
  message: string;
  status?: number;
  code?: string;
};

export const vendorApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {'Content-Type': 'application/json'},
});

let unauthorizedHandler: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  unauthorizedHandler = handler;
};

vendorApi.interceptors.request.use(async config => {
  config.headers['X-Client-Platform'] = 'mobile';
  const token = await getVendorToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

vendorApi.interceptors.response.use(
  response => response,
  async (error: AxiosError<any>) => {
    const status = error.response?.status;
    const isInvalidCurrentPassword =
      error.config?.url?.includes('/vendors/change/password') &&
      error.response?.data?.message === 'Current password incorrect';
    if (status === 401 && !isInvalidCurrentPassword) {
      await clearVendorSession();
      unauthorizedHandler?.();
    }
    const normalized: VendorApiError = {
      status,
      code: error.code,
      message:
        error.response?.data?.message ||
        error.message ||
        'Unable to reach the FoodMitra server',
    };
    return Promise.reject(normalized);
  },
);

const data = (response: any) => response.data?.data ?? response.data;

export const vendorAuthApi = {
  register: async (form: FormData) =>
    data(
      await vendorApi.post('/vendors/register', form, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'X-Client-Platform': 'mobile',
        },
        timeout: 60000,
      }),
    ),
  verifyRegistrationEmail: async (email: string, otp: string) =>
    data(
      await vendorApi.post(
        '/vendors/verify/email',
        {email, otp},
        {headers: {'X-Client-Platform': 'mobile'}},
      ),
    ),
  resendRegistrationOtp: async (email: string) =>
    data(await vendorApi.post('/vendors/resend/otp', {email})),
  login: async (email: string, password: string) => {
    const response = await vendorApi.post(
      '/vendors/login',
      {email, password},
      {headers: {'X-Client-Platform': 'mobile'}},
    );
    return data(response);
  },
  requestPasswordReset: async (email: string) =>
    data(await vendorApi.post('/vendors/forgot/password', {email})),
  verifyPasswordResetOtp: async (email: string, otp: string) =>
    data(await vendorApi.post('/vendors/verify/reset-otp', {email, otp})),
  resetPassword: async (email: string, password: string, confirmPassword: string) =>
    data(await vendorApi.patch('/vendors/reset/password', {email, password, confirmPassword})),
  logout: async () => {
    try {
      await vendorApi.post('/vendors/logout');
    } finally {
      await clearVendorSession();
    }
  },
  profile: async () => data(await vendorApi.get('/vendors/profile')),
  revokeOtherSessions: async () =>
    data(await vendorApi.post('/vendors/panel/sessions/revoke-others')),
  revokeAllSessions: async () =>
    data(await vendorApi.post('/vendors/panel/sessions/revoke-all')),
};

export const vendorDashboardApi = {
  get: async () => data(await vendorApi.get('/vendors/panel/dashboard')),
  settlements: async () => data(await vendorApi.get('/vendors/panel/settlements')),
  eventSettlements: async () =>
    data(await vendorApi.get('/vendors/panel/settlements/events')),
  operationsPreferences: async () =>
    data(await vendorApi.get('/vendors/panel/operations/preferences')),
  updateSettlementPreference: async (frequency: 'inherit' | 'weekly' | 'per_order') =>
    data(
      await vendorApi.patch('/vendors/panel/operations/settlement-preference', {
        frequency,
      }),
    ),
};

export const vendorOrdersApi = {
  list: async (params: Record<string, string | number>) =>
    data(await vendorApi.get('/vendors/panel/orders', {params})),
  live: async () => data(await vendorApi.get('/vendors/panel/orders/live')),
  detail: async (orderId: string) =>
    data(await vendorApi.get(`/vendors/panel/orders/${orderId}`)),
  accept: async (orderId: string) =>
    data(await vendorApi.patch(`/vendors/panel/orders/${orderId}/accept`)),
  reject: async (orderId: string, reason?: string) =>
    data(await vendorApi.patch(`/vendors/panel/orders/${orderId}/reject`, {reason})),
  status: async (orderId: string, status: string) =>
    data(await vendorApi.patch(`/vendors/panel/orders/${orderId}/status`, {status})),
};

export const vendorMenuApi = {
  categories: async () => data(await vendorApi.get('/vendors/my-categories')),
  globalCategories: async () =>
    data(await vendorApi.get('/vendors/global-categories')),
  list: async (vendorId: string) =>
    data(await vendorApi.get(`/vendors/${vendorId}/items`)),
  add: async (vendorId: string, form: FormData) =>
    data(
      await vendorApi.post(`/vendors/${vendorId}/menu/items`, form, {
        headers: {'Content-Type': 'multipart/form-data'},
      }),
    ),
  update: async (vendorId: string, itemId: string, form: FormData) =>
    data(
      await vendorApi.put(`/vendors/${vendorId}/menu/items/${itemId}`, form, {
        headers: {'Content-Type': 'multipart/form-data'},
      }),
    ),
  remove: async (vendorId: string, itemId: string) =>
    data(await vendorApi.delete(`/vendors/${vendorId}/menu/items/${itemId}`)),
};

export const vendorImportApi = {
  history: async () => data(await vendorApi.get('/vendors/panel/menu-imports')),
  createManualDraft: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/panel/menu-imports/manual', payload)),
  detail: async (importId: string) =>
    data(await vendorApi.get(`/vendors/panel/menu-imports/${importId}`)),
  upload: async (form: FormData) =>
    data(
      await vendorApi.post('/vendors/panel/menu-imports', form, {
        headers: {'Content-Type': null},
        timeout: 60000,
      }),
    ),
  uploadItemImage: async (
    importId: string,
    itemId: string,
    form: FormData,
    onUploadProgress?: (progress: number) => void,
  ) =>
    data(
      await vendorApi.put(
        `/vendors/panel/menu-imports/${importId}/items/${itemId}/image`,
        form,
        {
          headers: {'Content-Type': null},
          timeout: 60000,
          onUploadProgress: event => {
            if (event.total) onUploadProgress?.(event.loaded / event.total);
          },
        },
      ),
    ),
  updateItem: async (
    importId: string,
    itemId: string,
    payload: Record<string, unknown>,
  ) =>
    data(
      await vendorApi.patch(
        `/vendors/panel/menu-imports/${importId}/items/${itemId}`,
        payload,
      ),
    ),
  bulkUpdate: async (importId: string, payload: Record<string, unknown>) =>
    data(await vendorApi.patch(`/vendors/panel/menu-imports/${importId}/items`, payload)),
  deleteItem: async (importId: string, itemId: string) =>
    data(await vendorApi.delete(`/vendors/panel/menu-imports/${importId}/items/${itemId}`)),
  createCategory: async (payload: Record<string, string>) =>
    data(await vendorApi.post('/vendors/panel/menu-imports/categories', payload)),
  retry: async (importId: string) =>
    data(await vendorApi.post(`/vendors/panel/menu-imports/${importId}/retry`)),
  commit: async (importId: string, itemIds: string[]) =>
    data(await vendorApi.post(`/vendors/panel/menu-imports/${importId}/commit`, {itemIds})),
};

export const vendorBookingApi = {
  tables: async () => data(await vendorApi.get('/table-bookings/vendor/bookings')),
  tableSchedule: async () => data(await vendorApi.get('/table-bookings/vendor/schedule')),
  updateTableSchedule: async (payload: Record<string, unknown>) =>
    data(await vendorApi.patch('/table-bookings/vendor/schedule', payload)),
  updateTableStatus: async (bookingId: string, status: string, note = '') =>
    data(
      await vendorApi.patch(
        `/table-bookings/vendor/bookings/${bookingId}/status`,
        {status, note},
      ),
    ),
  rooms: async () => data(await vendorApi.get('/room-reservations/vendor/rooms')),
  createRoom: async (payload: FormData) =>
    data(await vendorApi.post('/room-reservations/vendor/rooms', payload, {
      headers: {'Content-Type': 'multipart/form-data'},
    })),
  updateRoom: async (roomId: string, payload: FormData) =>
    data(await vendorApi.patch(`/room-reservations/vendor/rooms/${roomId}`, payload, {
      headers: {'Content-Type': 'multipart/form-data'},
    })),
  roomReservations: async () =>
    data(await vendorApi.get('/room-reservations/vendor/reservations')),
  roomSettlements: async () =>
    data(await vendorApi.get('/room-reservations/vendor/settlements')),
  updateRoomStatus: async (reservationId: string, status: string, note = '') =>
    data(
      await vendorApi.patch(
        `/room-reservations/vendor/reservations/${reservationId}/status`,
        {status, note},
      ),
    ),
};

export const vendorStoreApi = {
  updateProfile: async (payload: Record<string, unknown>) =>
    data(await vendorApi.patch('/vendors/profile', payload)),
  updateBusiness: async (payload: Record<string, unknown>) =>
    data(await vendorApi.patch('/vendors/business', payload)),
  updateAddress: async (payload: Record<string, unknown>) =>
    data(await vendorApi.patch('/vendors/address', payload)),
  updateTimings: async (timings: unknown[]) =>
    data(await vendorApi.patch('/vendors/timings', {timings})),
  reverseGeocode: async (lat: number, lng: number) =>
    data(await vendorApi.post('/vendors/reverse/geocode', {lat, lng})),
  updateProfileImage: async (form: FormData) =>
    data(await vendorApi.patch('/vendors/profile/image', form, {
      headers: {'Content-Type': 'multipart/form-data'},
    })),
  updateGallery: async (form: FormData, onUploadProgress?: (progress: number) => void) =>
    data(await vendorApi.patch('/vendors/profile/gallery', form, {
      headers: {'Content-Type': 'multipart/form-data'},
      onUploadProgress: event => {
        if (event.total) onUploadProgress?.(Math.round((event.loaded / event.total) * 100));
      },
    })),
  updateBank: async (payload: Record<string, unknown>) =>
    data(await vendorApi.patch('/vendors/bank', payload)),
  updatePassword: async (payload: Record<string, string>) =>
    (async () => {
      const result = data(await vendorApi.patch('/vendors/change/password', payload));
      if (result?.token) {
        await storeVendorSession(result.token, await getStoredVendorProfile());
      }
      return result;
    })(),
};

export const vendorEngagementApi = {
  popular: async () => data(await vendorApi.get('/vendors/popular/foods')),
  addPopular: async (menuItemId: string) =>
    data(await vendorApi.post('/vendors/popular/foods', {menuItemId})),
  removePopular: async (id: string) =>
    data(await vendorApi.delete(`/vendors/popular/foods/${id}`)),
  customers: async (params: Record<string, string | number> = {}) =>
    data(await vendorApi.get('/vendors/panel/customers', {params})),
  notifications: async () => data(await vendorApi.get('/vendors/notifications')),
  sendNotification: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/notifications', payload)),
};

export const vendorCatalogApi = {
  categories: async () => data(await vendorApi.get('/vendors/my-categories')),
  globalCategories: async () => data(await vendorApi.get('/vendors/global-categories')),
  addCategory: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/my-categories', payload)),
  updateCategoryStatus: async (id: string, isActive: boolean) =>
    data(await vendorApi.patch(`/vendors/my-categories/${id}/status`, {isActive})),
  reorderCategories: async (categoryIds: string[]) =>
    data(await vendorApi.put('/vendors/my-categories/reorder', {categoryIds})),
  deleteCategory: async (id: string) =>
    data(await vendorApi.delete(`/vendors/my-categories/${id}`)),
};

export const vendorRegistrationFeeApi = {
  status: async () =>
    data(await vendorApi.get('/vendors/registration-fee/status')),
  createPaymentOrder: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/registration-fee/payment/order', payload)),
  verifyPayment: async (paymentId: string, payload: Record<string, string>) =>
    data(await vendorApi.post(`/vendors/registration-fee/payment/${paymentId}/verify`, payload)),
};

export const vendorCodApi = {
  ledger: async (params: Record<string, string | number> = {}) =>
    data(await vendorApi.get('/vendors/cod', {params})),
};

export const vendorServiceAreaApi = {
  list: async () => data(await vendorApi.get('/vendors/service-areas')),
  submit: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/service-areas', payload)),
};

export const vendorEventApi = {
  config: async () => data(await vendorApi.get('/event-bookings/vendor/config')),
  saveConfig: async (payload: Record<string, unknown>) =>
    data(await vendorApi.patch('/event-bookings/vendor/config', payload)),
  list: async () => data(await vendorApi.get('/event-bookings/vendor/bookings')),
  update: async (id: string, payload: Record<string, unknown>) =>
    data(await vendorApi.patch(`/event-bookings/vendor/bookings/${id}`, payload)),
};

export const vendorSubscriptionApi = {
  list: async () => data(await vendorApi.get('/feature-subscriptions/vendor')),
  createPaymentOrder: async (subscriptionId: string) =>
    data(await vendorApi.post(`/feature-subscriptions/vendor/${subscriptionId}/payment/order`)),
  verifyPayment: async (subscriptionId: string, payload: Record<string, string>) =>
    data(await vendorApi.post(`/feature-subscriptions/vendor/${subscriptionId}/payment/verify`, payload)),
};

export const vendorBakeryApi = {
  list: async () => data(await vendorApi.get('/vendors/bakery')),
  create: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/bakery', payload)),
  update: async (id: string, payload: Record<string, unknown>) =>
    data(await vendorApi.put(`/vendors/bakery/${id}`, payload)),
  remove: async (id: string) => data(await vendorApi.delete(`/vendors/bakery/${id}`)),
};

export const vendorTiffinApi = {
  plans: async () => data(await vendorApi.get('/vendors/tiffin/plans')),
  addPlan: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/tiffin/plans', payload)),
  updatePlan: async (id: string, payload: Record<string, unknown>) =>
    data(await vendorApi.put(`/vendors/tiffin/plans/${id}`, payload)),
  removePlan: async (id: string) => data(await vendorApi.delete(`/vendors/tiffin/plans/${id}`)),
  dailyMenu: async (params: Record<string, string> = {}) =>
    data(await vendorApi.get('/vendors/tiffin/daily', {params})),
  saveDailyMenu: async (payload: Record<string, unknown>) =>
    data(await vendorApi.post('/vendors/tiffin/daily', payload)),
};
