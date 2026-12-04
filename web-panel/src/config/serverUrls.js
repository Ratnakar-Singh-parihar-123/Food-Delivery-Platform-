const defaultServerOrigin = import.meta.env.DEV
  ? "http://localhost:9000"
  : "https://food-delivery-platform-ypx6.onrender.com";
const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL;
const configuredApiHost = configuredApiBaseUrl
  ? new URL(configuredApiBaseUrl, window.location.origin).hostname
  : null;
const isLoopbackHost = ["localhost", "127.0.0.1", "::1"].includes(
  configuredApiHost,
);
const apiBaseUrl =
  configuredApiBaseUrl && !(import.meta.env.PROD && isLoopbackHost)
    ? configuredApiBaseUrl
    : `${defaultServerOrigin}/api/2026`;

export const API_BASE_URL = apiBaseUrl;

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  new URL(API_BASE_URL, window.location.origin).origin;
