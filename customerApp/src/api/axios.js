// src/api/axios.js
import axios from 'axios';
import { API_BASE } from '../config/api';
import { getCustomerToken, removeCustomerToken } from '../utils/authStorage';
import { disconnectCustomerSocket } from '../services/socket';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ─── Request Interceptor: Attach Token ──────────────────
api.interceptors.request.use(
  async config => {
    try {
      const token = await getCustomerToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      return Promise.reject(error);
    }
    return config;
  },
  error => {
    console.error('❌ Request interceptor error:', error);
    return Promise.reject(error);
  },
);

// ─── Response Interceptor: Handle 401 ────────────────────
api.interceptors.response.use(
  response => response,
  async error => {
    if (error.response?.status === 401) {
      await removeCustomerToken();
      disconnectCustomerSocket();
    }
    return Promise.reject(error);
  },
);

export default api;
