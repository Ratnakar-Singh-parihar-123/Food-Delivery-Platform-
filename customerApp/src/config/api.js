import Config from 'react-native-config';

const DEFAULT_API_BASE_URL =
  'https://food-delivery-platform-ypx6.onrender.com/api/2026';
const configuredApiBaseUrl = Config.API_BASE_URL?.trim();
const configuredSocketUrl = Config.SOCKET_URL?.trim();

export const API_BASE = configuredApiBaseUrl || DEFAULT_API_BASE_URL;
export const SOCKET_BASE =
  configuredSocketUrl ||
  API_BASE.replace(/\/api\/2026\/?$/, '') ||
  DEFAULT_API_BASE_URL.replace(/\/api\/2026\/?$/, '');
