import axios from 'axios';
import { getToken } from '../utils/storage';

const DEFAULT_BASE_URL =
  'https://food-delivery-platform-ypx6.onrender.com/api/2026';
export const API_BASE_URL =
  (typeof process !== 'undefined' && process.env && process.env.API_BASE_URL) ||
  DEFAULT_BASE_URL;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  async config => {
    try {
      const token = await getToken();
      if (token) {
        config.headers = {
          ...config.headers,
          Authorization: `Bearer ${token}`,
        };
      }
    } catch (error) {
      return Promise.reject(error);
    }
    return config;
  },
  error => Promise.reject(error),
);

api.interceptors.response.use(
  response => response,
  error => {
    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Something went wrong';
    return Promise.reject(new Error(message));
  },
);

export const tiffinHouseApi = {
  getBanners: () => api.get('/banners/tiffin'),
  sendOtp: phone => api.post('/house/tiffin/send-otp', { phone }),
  resendOtp: phone => api.post('/house/tiffin/resend-otp', { phone }),
  verifyOtp: (phone, otp) =>
    api.post('/house/tiffin/verify-otp', { phone, otp }),
  getProfile: () => api.get('/house/tiffin/profile'),
  createProfile: payload => api.post('/house/tiffin/profile', payload),
  updateProfile: payload => api.put('/house/tiffin/profile', payload),
  getLocation: () => api.get('/house/tiffin/location'),
  updateLocation: payload => api.put('/house/tiffin/location', payload),
  getAddress: () => api.get('/house/tiffin/address'),
  updateAddress: payload => api.put('/house/tiffin/address', payload),
  getDashboard: () => api.get('/house/tiffin/dashboard'),
  getTiffins: () => api.get('/house/tiffin/tiffins'),
  createTiffin: payload => api.post('/house/tiffin/tiffins', payload),
  updateTiffin: (id, payload) =>
    api.put(`/house/tiffin/tiffins/${id}`, payload),
  deleteTiffin: id => api.delete(`/house/tiffin/tiffins/${id}`),
  toggleTiffinAvailability: id =>
    api.patch(`/house/tiffin/tiffins/${id}/toggle`),
  updateOnlineStatus: isOnline =>
    api.patch('/house/tiffin/online-status', { isOnline }),
  getOrders: query => api.get('/house/tiffin/orders', { params: query }),
  getOrder: orderId => api.get(`/house/tiffin/orders/${orderId}`),
  acceptOrder: orderId => api.patch(`/house/tiffin/orders/${orderId}/accept`),
  rejectOrder: (orderId, reason) =>
    api.patch(`/house/tiffin/orders/${orderId}/reject`, { reason }),
  cancelOrder: (orderId, reason) =>
    api.patch(`/house/tiffin/orders/${orderId}/cancel`, { reason }),
  updateOrderStatus: (orderId, status) =>
    api.patch(`/house/tiffin/orders/${orderId}/status`, { status }),
  getSubscriptionPlans: () => api.get('/house/tiffin/subscription-plans'),
  createSubscriptionPlan: payload =>
    api.post('/house/tiffin/subscription-plans', payload),
  updateSubscriptionPlan: (id, payload) =>
    api.put(`/house/tiffin/subscription-plans/${id}`, payload),
  deleteSubscriptionPlan: id =>
    api.delete(`/house/tiffin/subscription-plans/${id}`),
  getMealTimings: () => api.get('/house/tiffin/profile'),
  updateMealTimings: payload => api.put('/house/tiffin/meal-timings', payload),
  updateWeeklyAvailability: payload =>
    api.put('/house/tiffin/weekly-availability', payload),
  getBankDetails: () => api.get('/house/tiffin/bank-details'),
  saveBankDetails: (payload, exists) =>
    api[exists ? 'put' : 'post']('/house/tiffin/bank-details', payload),
  getEarnings: () =>
    Promise.all([
      api.get('/house/tiffin/earnings/today'),
      api.get('/house/tiffin/earnings/weekly'),
      api.get('/house/tiffin/earnings/monthly'),
      api.get('/house/tiffin/earnings/total'),
    ]),
  getTransactions: query =>
    api.get('/house/tiffin/transactions', { params: query }),
  getPayouts: () => api.get('/house/tiffin/payouts'),
  getPendingPayout: () => api.get('/house/tiffin/payouts/pending'),
  requestPayout: amountPaise =>
    api.post('/house/tiffin/payouts', { amountPaise }),
  getSettlements: () => api.get('/house/tiffin/settlements'),
  getNotifications: () => api.get('/house/tiffin/notifications'),
  markNotificationRead: id =>
    api.patch(`/house/tiffin/notifications/${id}/read`),
  markAllNotificationsRead: () =>
    api.patch('/house/tiffin/notifications/read-all'),
};

export default api;
