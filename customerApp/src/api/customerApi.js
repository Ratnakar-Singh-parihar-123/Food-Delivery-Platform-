// src/api/customerApi.js
import api from './axios';
import { setCustomerToken } from '../utils/authStorage';
import { connectCustomerSocket } from '../services/socket';

export const MAX_PROFILE_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const PROFILE_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

const favoriteDiagnosticsEnabled =
  typeof __DEV__ !== 'undefined' &&
  __DEV__ &&
  !(typeof process !== 'undefined' && process.env?.NODE_ENV === 'test');

const logFavoriteDiagnostic = (event, details) => {
  if (favoriteDiagnosticsEnabled) {
    console.info('[Favorites]', event, details);
  }
};

const getFavoriteResponseSummary = data => ({
  success: data?.success === true,
  hasMessage: typeof data?.message === 'string',
  favoriteCount: Array.isArray(data?.data?.favourites)
    ? data.data.favourites.length
    : null,
});

const logFavoriteFailure = (method, endpoint, error) => {
  logFavoriteDiagnostic('request failed', {
    method,
    endpoint,
    status: error?.response?.status || null,
    response: getFavoriteResponseSummary(error?.response?.data),
  });
};

// ─── Phone Login ──────────────────────────────────────────
export const phoneLogin = async idToken => {
  try {
    const res = await api.post('/customers/phone/login', { idToken });

    // ✅ Save token across all storage keys
    const token = res.data?.data?.token || res.data?.token;
    if (!token) {
      throw new Error('Customer login response did not include an authentication token.');
    }

    await setCustomerToken(token);
    await connectCustomerSocket(token);

    return res.data;
  } catch (error) {
    console.error('Phone login error:', error.response?.data || error.message);
    throw error;
  }
};

// ─── Get Customer Profile ─────────────────────────────────
export const getCustomerProfile = async config => {
  const { data } = await api.get('/customers/profile', config);
  return data;
};

// ─── Update Customer Profile ─────────────────────────────
export const updateCustomerProfile = async payload => {
  const { data } = await api.patch('/customers/profile', payload);
  return data;
};

// ─── Upload Customer Image ──────────────────────────────
export const uploadCustomerImage = async (formData, config = {}) => {
  const { data } = await api.patch('/customers/profile/image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    ...config,
  });
  return data;
};

// ─── Delete Customer Image ──────────────────────────────
export const deleteCustomerImage = async () => {
  const { data } = await api.delete('/customers/profile/image');
  return data;
};

// ─── Skip Customer Profile ──────────────────────────────
export const skipCustomerProfile = async () => {
  const { data } = await api.patch('/customers/profile/skip');
  return data;
};

// ─── Banners ──────────────────────────────────────────────
export const getBanners = async (target = 'customer') => {
  const { data } = await api.get(`/banners/${target}`);
  return data;
};

// ─── Customer Orders ──────────────────────────────────────
export const getCustomerOrders = async (params = {}, config = {}) => {
  const response = await api.get('/orders/customer', { params, ...config });
  return response.data;
};

// ─── Order Details ────────────────────────────────────────
export const getOrderDetails = async (orderId, config = {}) => {
  const response = await api.get(`/orders/${orderId}`, config);
  return response.data;
};

// ─── Reorder ──────────────────────────────────────────────
export const reorder = async orderId => {
  const response = await api.post(`/orders/${orderId}/reorder`);
  return response.data;
};

// ─── Cancel Order ─────────────────────────────────────────
export const cancelOrder = async (orderId, reason) => {
  const response = await api.put(`/orders/${orderId}/cancel`, { reason });
  return response.data;
};

// ─── Addresses ─────────────────────────────────────────────
export const getAddresses = async config => {
  const response = await api.get('/customers/addresses', config);
  return response.data;
};

export const addAddress = async payload => {
  const response = await api.post('/customers/addresses', payload);
  return response.data;
};

export const updateAddress = async (id, payload) => {
  const response = await api.patch(`/customers/addresses/${id}`, payload);
  return response.data;
};

export const deleteAddress = async id => {
  const response = await api.delete(`/customers/addresses/${id}`);
  return response.data;
};

export const setDefaultAddress = async id => {
  const response = await api.patch(`/customers/addresses/${id}/default`);
  return response.data;
};

export const getFavorites = async () => {
  const endpoint = '/customers/favorites';
  logFavoriteDiagnostic('request', { method: 'GET', endpoint });
  try {
    const response = await api.get(endpoint);
    logFavoriteDiagnostic('response', {
      method: 'GET',
      endpoint,
      status: response.status,
      ...getFavoriteResponseSummary(response.data),
    });
    return response.data;
  } catch (error) {
    logFavoriteFailure('GET', endpoint, error);
    throw error;
  }
};

export const addFavorite = async payload => {
  const endpoint = '/customers/favorites';
  const itemId = String(payload?.itemId || '');
  const vendorType = payload?.vendorType || 'vendor';
  const favoriteType = payload?.favoriteType || 'dish';
  logFavoriteDiagnostic('request', {
    method: 'POST',
    endpoint,
    itemId,
    vendorType,
    favoriteType,
  });
  try {
    const response = await api.post(endpoint, payload);
    logFavoriteDiagnostic('response', {
      method: 'POST',
      endpoint,
      itemId,
      vendorType,
      favoriteType,
      status: response.status,
      ...getFavoriteResponseSummary(response.data),
    });
    return response.data;
  } catch (error) {
    logFavoriteFailure('POST', endpoint, error);
    throw error;
  }
};

export const removeFavorite = async (
  itemId,
  { vendorType = 'vendor', favoriteType = 'dish' } = {},
) => {
  const endpoint = `/customers/favorites/${itemId}`;
  logFavoriteDiagnostic('request', {
    method: 'DELETE',
    endpoint,
    itemId: String(itemId),
    vendorType,
    favoriteType,
  });
  try {
    const response = await api.delete(endpoint, {
      params: { vendorType, favoriteType },
    });
    logFavoriteDiagnostic('response', {
      method: 'DELETE',
      endpoint,
      itemId: String(itemId),
      vendorType,
      favoriteType,
      status: response.status,
      ...getFavoriteResponseSummary(response.data),
    });
    return response.data;
  } catch (error) {
    logFavoriteFailure('DELETE', endpoint, error);
    throw error;
  }
};

export const registerCustomerPushToken = async token => {
  const response = await api.put('/customers/push-token', { token });
  return response.data;
};

export const removeCustomerPushToken = async token => {
  const response = await api.delete('/customers/push-token', {
    data: { token },
  });
  return response.data;
};

export const getTableBookingOptions = async (vendorId, date, config = {}) => {
  const response = await api.get(
    `/table-bookings/vendors/${vendorId}/options`,
    { params: { date }, ...config },
  );
  return response.data;
};

export const createTableBooking = async payload => {
  const response = await api.post('/table-bookings', payload);
  return response.data;
};

export const getMyTableBookings = async (params = {}, config = {}) => {
  const response = await api.get('/table-bookings/mine', { params, ...config });
  return response.data;
};

export const cancelTableBooking = async bookingId => {
  const response = await api.patch(
    `/table-bookings/${bookingId}/cancel`,
  );
  return response.data;
};

export const getRoomAvailability = async (vendorId, params = {}) => {
  const response = await api.get(
    `/room-reservations/vendors/${vendorId}/availability`,
    { params },
  );
  return response.data;
};

export const createRoomReservation = async (payload, idempotencyKey) => {
  const response = await api.post('/room-reservations', payload, {
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
  });
  return response.data;
};

export const createRoomReservationPaymentOrder = async reservationId => {
  const response = await api.post(
    `/room-reservations/${reservationId}/payment-order`,
  );
  return response.data;
};

export const verifyRoomReservationPayment = async (reservationId, payload) => {
  const response = await api.post(
    `/room-reservations/${reservationId}/verify-payment`,
    payload,
  );
  return response.data;
};

export const getMyRoomReservations = async params => {
  const response = await api.get('/room-reservations/mine', { params });
  return response.data;
};

export const cancelRoomReservation = async reservationId => {
  const response = await api.patch(
    `/room-reservations/${reservationId}/cancel`,
  );
  return response.data;
};

export const getEventBookingOptions = async (vendorId, config = {}) => {
  const response = await api.get(
    `/event-bookings/vendors/${vendorId}/options`,
    config,
  );
  return response.data;
};

export const createEventBooking = async payload => {
  const response = await api.post('/event-bookings', payload);
  return response.data;
};

export const getMyEventBookings = async (config = {}) => {
  const response = await api.get('/event-bookings/mine', config);
  return response.data;
};

export const approveEventBookingQuote = async bookingId => {
  const response = await api.patch(
    `/event-bookings/${bookingId}/quote/approve`,
  );
  return response.data;
};

export const createEventBookingPaymentOrder = async bookingId => {
  const response = await api.post(
    `/event-bookings/${bookingId}/payment/order`,
  );
  return response.data;
};

export const verifyEventBookingPayment = async (bookingId, payload) => {
  const response = await api.post(
    `/event-bookings/${bookingId}/payment/verify`,
    payload,
  );
  return response.data;
};

export const cancelEventBooking = async (bookingId, reason) => {
  const response = await api.patch(
    `/event-bookings/${bookingId}/cancel`,
    { reason },
  );
  return response.data;
};

// ─── Checkout & Payments ────────────────────────────────────
export const quoteOrder = async (orderData, config = {}) => {
  const response = await api.post('/orders/quote', orderData, config);
  return response.data;
};

export const placeOrder = async (orderData, idempotencyKey) => {
  const response = await api.post('/orders', orderData, {
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
  });
  return response.data;
};

export const createPaymentOrder = async orderId => {
  const response = await api.post('/payments/create-order', { orderId });
  return response.data;
};

export const verifyPayment = async payload => {
  const response = await api.post('/payments/verify', payload);
  return response.data;
};

export const search = async (params, config = {}) => {
  const response = await api.get('/customers/search', { params, ...config });
  return response.data;
};
export const getNearbyPopularFoods = async (params, config = {}) => {
  const response = await api.get('/customers/popular/foods/nearby', {
    params,
    ...config,
  });
  return response.data;
};

export const getExploreCategories = async config => {
  const response = await api.get('/customers/explore', config);
  return response.data;
};

export const getExploreCategoryById = async (categoryId, config) => {
  const response = await api.get(`/customers/explore/${categoryId}`, config);
  return response.data;
};
export const getFoodCategories = async config => {
  const response = await api.get('/customers/categories', config);
  return response.data;
};

// ─── Fast Delivery Vendors ───────────────────────────
export const getFastDeliveryVendors = async (limit = 10) => {
  const response = await api.get(`/customers/fast/delivery?limit=${limit}`);
  return response.data;
};

// ─── Vendors with Filters ────────────────────────────
export const getVendorsWithFilters = async params => {
  const response = await api.get('/customers/vendors', { params });
  return response.data;
};
export const getDishesByCategory = async (
  categoryId,
  { page = 1, limit = 24, ...config } = {},
) => {
  const res = await api.get('/customers/dishes', {
    params: { category: categoryId, page, limit },
    ...config,
  });
  return res.data;
};
