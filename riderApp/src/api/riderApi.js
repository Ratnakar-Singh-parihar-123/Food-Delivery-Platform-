import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// ─── Base URL ──────────────────────────────────────────────
const PRODUCTION_API_BASE =
  'https://food-delivery-platform-ypx6.onrender.com/api/2026';
const LOCAL_API_HOST = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
export const API_BASE = (
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  (__DEV__
    ? `http://${LOCAL_API_HOST}:9000/api/2026`
    : PRODUCTION_API_BASE)
).replace(/\/+$/, '');
export const SERVER_ORIGIN = API_BASE.replace(/\/api\/2026$/i, '');
export const SOCKET_URL = SERVER_ORIGIN;

// ─── Create Axios Instance ──────────────────────────────
const api = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Token Helpers (AsyncStorage) ──────────────────────
const STORAGE_KEY = 'riderToken';
const PUBLIC_AUTH_ENDPOINTS = new Set([
  '/rider/send/otp',
  '/rider/verify/otp',
  '/rider/register',
  '/rider/login',
]);

export const storeToken = async token => {
  try {
    console.log(
      '🟢 storeToken called with:',
      token ? 'token present' : 'no token',
    );
    if (token) {
      await AsyncStorage.setItem(STORAGE_KEY, token);
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      console.log('✅ Token stored successfully');
    } else {
      await AsyncStorage.removeItem(STORAGE_KEY);
      delete api.defaults.headers.common['Authorization'];
      console.log('🗑️ Token removed');
    }
  } catch (e) {
    console.error('❌ Error saving token', e);
  }
};

export const getToken = async () => {
  try {
    const token = await AsyncStorage.getItem(STORAGE_KEY);
    console.log('🔑 getToken retrieved:', token ? 'yes' : 'no');
    return token;
  } catch (e) {
    console.error('❌ Error fetching token', e);
    return null;
  }
};

export const clearToken = async () => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
    delete api.defaults.headers.common['Authorization'];
  } catch (e) {
    console.error('Error clearing token', e);
  }
};

// ─── Request Interceptor ──────────────────────────────
api.interceptors.request.use(
  async config => {
    const requestPath = config.url?.split('?')[0];
    const isPublicAuthRequest = PUBLIC_AUTH_ENDPOINTS.has(requestPath);
    if (isPublicAuthRequest) {
      config.headers.delete?.('Authorization');
      delete config.headers.Authorization;
      delete config.headers.authorization;
    } else if (!config.headers.Authorization) {
      const token = await getToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    if (__DEV__) {
      const authState = isPublicAuthRequest
        ? 'public endpoint; no token expected'
        : config.headers.Authorization
          ? 'token attached'
          : 'no token';
      console.log(
        `🚀 ${config.method.toUpperCase()} ${config.url} — ${authState}`,
      );
    }
    return config;
  },
  error => Promise.reject(error),
);

// ─── Response Interceptor ──────────────────────────────
api.interceptors.response.use(
  response => response,
  async error => {
    // Only clear token if we get a 401 and the request was not already a login/otp attempt
    if (error.response?.status === 401) {
      const url = error.config?.url || '';
      // Avoid clearing token during OTP verification or login (those are public)
      if (
        !url.includes('/send/otp') &&
        !url.includes('/verify/otp') &&
        !url.includes('/login')
      ) {
        console.warn('🔴 401 Unauthorized – clearing token');
        await clearToken();
      }
    }
    return Promise.reject(error);
  },
);

/* ===========================================================
   API FUNCTIONS
============================================================ */

export const riderSendOtp = async data => {
  const res = await api.post('/rider/send/otp', data);
  return res.data;
};

export const riderVerifyOtp = async data => {
  const res = await api.post('/rider/verify/otp', data);
  const token = res.data?.data?.token || res.data?.token;
  if (token) {
    await storeToken(token); // sets default header too
  } else {
    console.warn('⚠️ No token received in OTP response');
  }
  return res.data;
};

export const riderLogin = async data => {
  const res = await api.post('/rider/login', data);
  const token = res.data?.data?.token || res.data?.token;
  if (token) {
    await storeToken(token);
  }
  return res.data;
};

export const riderRegister = async data => {
  const res = await api.post('/rider/register', data);
  const token = res.data?.data?.token || res.data?.token;
  if (token) {
    await storeToken(token);
  }
  return res.data;
};

export const getRiderProfile = async () => {
  const res = await api.get('/rider/profile');
  return res.data;
};

export const riderCompleteProfile = async data => {
  const res = await api.post('/rider/profile/complete', data);
  return res.data;
};

// Document upload – note: multipart form-data
export const riderUploadDocument = async (formData, config = {}) => {
  const res = await api.post('/rider/documents/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: config.timeout || 10000,
  });
  return res.data;
};

export const riderSubmitDocuments = async data => {
  const res = await api.post('/rider/documents/submit', data);
  return res.data;
};

export const getRiderDocuments = async () => {
  const res = await api.get('/rider/documents');
  return res.data;
};

export const updateRiderLocation = async data => {
  const res = await api.put('/rider/location', data);
  return res.data;
};

export const toggleRiderOnline = async data => {
  const res = await api.put('/rider/online', data);
  return res.data;
};

export const getRiderOrders = async params => {
  const res = await api.get('/rider/orders', { params });
  return res.data;
};

export const getNearbyOrders = async () => {
  const res = await api.get('/rider/nearby/orders', {
    params: { _t: Date.now() },
  });
  return res.data;
};

export const riderAcceptOrder = async data => {
  const res = await api.post('/rider/orders/accept', data);
  return res.data;
};

export const riderUpdateOrderStatus = async (orderId, data) => {
  const res = await api.patch(`/rider/orders/${orderId}/status`, data);
  return res.data;
};

export const adminUpdateRiderStatus = async data => {
  const res = await api.put('/rider/admin/status', data);
  return res.data;
};

export const riderRejectOrder = async data => {
  const res = await api.post('/rider/orders/reject', data);
  return res.data;
};

// export const getRiderOrder = async orderId => {
//   const res = await api.get(`/rider/orderDetails/${orderId}`);
//   return res.data;
// };
export const getRiderOrder = async orderId => {
  const res = await api.get(`/rider/orderDetails/${orderId}`);
  return res.data;
};
export const updateRiderProfile = async data => {
  const res = await api.patch('/rider/profile', data);
  return res.data;
};

export const changeRiderPassword = async data => {
  const res = await api.patch('/rider/change-password', data);
  return res.data;
};

// export const getRiderEarnings = async () => {
//   const res = await api.get('/rider/earnings');
//   return res.data;
// };

export const requestWithdrawal = async data => {
  const res = await api.post('/rider/withdraw', data);
  return res.data;
};

export const getBankDetails = async () => {
  const res = await api.get('/rider/bank-details');
  return res.data;
};

export const addBankDetails = async data => {
  const res = await api.post('/rider/bank-details', data);
  return res.data;
};
export const getRiderEarnings = async () => {
  const res = await api.get('/rider/earnings');
  return res.data;
};
export const submitRiderCashDeposit = async data => {
  const res = await api.post('/rider/cash/remittances', data);
  return res.data;
};
export const createRiderCashSettlementPaymentOrder = async data => {
  const res = await api.post('/rider/cash/settlements/payment-order', data);
  return res.data;
};
export const verifyRiderCashSettlementPayment = async (remittanceId, data) => {
  const res = await api.post(
    `/rider/cash/settlements/${remittanceId}/verify`,
    data,
  );
  return res.data;
};
export const riderCompleteOrderWithOTP = async data => {
  const res = await api.post('/rider/orders/complete', data);
  return res.data;
};
export const resendDeliveryOtp = async orderId => {
  const res = await api.post(`/rider/orders/${orderId}/delivery-otp/resend`);
  return res.data;
};
export const reportDeliveryFailure = async (orderId, data) => {
  const res = await api.post(`/rider/orders/${orderId}/delivery-failed`, data);
  return res.data;
};
export const riderCancelOrder = async (orderId, data) => {
  const res = await api.post(`/rider/orders/${orderId}/cancel`, data);
  return res.data;
};
export const getRiderWalletTransactions = async params => {
  const res = await api.get('/rider/wallet/transactions', { params });
  return res.data;
};
export const getRiderPayouts = async params => {
  const res = await api.get('/rider/payouts', { params });
  return res.data;
};
export const getRiderBanners = async () => {
  const res = await api.get('/banners/rider');
  return res.data;
};
export const getRiderNotifications = async params => {
  const res = await api.get('/notifications/my', { params });
  return res.data;
};
export const registerRiderPushToken = async data => {
  const res = await api.post('/rider/fcm-token', data);
  return res.data;
};
export const removeRiderPushToken = async token => {
  const res = await api.delete('/rider/fcm-token', { data: { token } });
  return res.data;
};
// ─── Default export ──────────────────────────────────────
export default {
  API_BASE,
  SERVER_ORIGIN,
  SOCKET_URL,
  riderSendOtp,
  requestWithdrawal,
  addBankDetails,
  getBankDetails,
  changeRiderPassword,
  updateRiderProfile,
  riderVerifyOtp,
  riderLogin,
  getRiderOrder,
  riderRegister,
  getRiderProfile,
  riderCompleteProfile,
  riderUploadDocument,
  riderSubmitDocuments,
  getRiderDocuments,
  updateRiderLocation,
  toggleRiderOnline,
  getRiderOrders,
  getNearbyOrders,
  riderAcceptOrder,
  riderUpdateOrderStatus,
  adminUpdateRiderStatus,
  storeToken,
  getToken,
  clearToken,
  riderRejectOrder,
  getRiderEarnings,
  getRiderWalletTransactions,
  getRiderPayouts,
  getRiderBanners,
  getRiderNotifications,
  registerRiderPushToken,
  removeRiderPushToken,
  submitRiderCashDeposit,
  createRiderCashSettlementPaymentOrder,
  verifyRiderCashSettlementPayment,
  riderCompleteOrderWithOTP,
  resendDeliveryOtp,
  reportDeliveryFailure,
};
