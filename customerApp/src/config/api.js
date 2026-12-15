import Config from 'react-native-config';
import { Platform } from 'react-native';

const DEFAULT_API_BASE_URL =
  'https://food-delivery-platform-ypx6.onrender.com/api/2026';
const LOCAL_ANDROID_API_BASE_URL = 'http://10.0.2.2:9000/api/2026';
const LOCAL_LOOPBACK_API_BASE_URL = 'http://127.0.0.1:9000/api/2026';
const PRODUCTION_API_HOSTS = new Set([
  'food-delivery-platform-ypx6.onrender.com',
  'api.foodmitra.com',
]);

const getHostname = value =>
  typeof value === 'string'
    ? value.match(/^https?:\/\/(?:[^@/]+@)?([^:/?#]+)/i)?.[1]?.toLowerCase()
    : undefined;

const isProductionApiUrl = value =>
  PRODUCTION_API_HOSTS.has(getHostname(value));

export const resolveApiBaseUrl = (
  configuredUrl,
  isDevelopment,
  platform = 'android',
) => {
  const configured = typeof configuredUrl === 'string' ? configuredUrl.trim() : '';
  if (
    isDevelopment &&
    (!configured || isProductionApiUrl(configured))
  ) {
    return platform === 'android'
      ? LOCAL_ANDROID_API_BASE_URL
      : LOCAL_LOOPBACK_API_BASE_URL;
  }
  return configured || DEFAULT_API_BASE_URL;
};

export const resolveSocketBaseUrl = (
  configuredUrl,
  apiBaseUrl,
  isDevelopment,
) => {
  const configured = typeof configuredUrl === 'string' ? configuredUrl.trim() : '';
  if (configured && !(isDevelopment && isProductionApiUrl(configured))) {
    return configured.replace(/\/+$/, '');
  }
  return (
    apiBaseUrl.replace(/\/api\/2026\/?$/, '').replace(/\/+$/, '') ||
    DEFAULT_API_BASE_URL.replace(/\/api\/2026\/?$/, '')
  );
};

const isDevelopmentBuild = typeof __DEV__ !== 'undefined' && __DEV__;

export const API_BASE = resolveApiBaseUrl(
  Config.API_BASE_URL,
  isDevelopmentBuild,
  Platform.OS,
);
export const SOCKET_BASE = resolveSocketBaseUrl(
  Config.SOCKET_URL,
  API_BASE,
  isDevelopmentBuild,
);
