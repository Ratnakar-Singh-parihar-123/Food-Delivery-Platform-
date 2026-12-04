import { SOCKET_BASE } from '../config/api';

const STATIC_BASE = SOCKET_BASE || 'http://192.168.1.10:9000';
const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80';

export const buildImageUrl = path => {
  if (!path) return DEFAULT_AVATAR;
  if (path.startsWith('http')) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${STATIC_BASE}${cleanPath}`;
};
