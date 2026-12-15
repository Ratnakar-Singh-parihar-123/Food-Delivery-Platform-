import api from './axios';
import { normalizeVendorId } from '../utils/vendorNavigation';

export {
  TIFFIN_SEARCH_RADIUS_KM as TIFFIN_HOUSE_SEARCH_RADIUS_KM,
  TIFFIN_SEARCH_RADIUS_KM,
} from './houseTiffin';

export const getNearbyVendors = async (params, config = {}) => {
  const response = await api.get('/vendors/nearby', { params, ...config });
  return response.data;
};

export const getVendorById = async (vendorId, config = {}) => {
  const normalizedVendorId = normalizeVendorId(vendorId);
  if (!normalizedVendorId) {
    throw new Error('A valid vendor ID is required to load vendor details.');
  }
  const response = await api.get(
    `/vendors/${encodeURIComponent(normalizedVendorId)}`,
    config,
  );
  return response.data;
};
export const addVendorItem = async (vendorId, formData) => {
  const res = await api.post(`/vendors/${vendorId}/menu/items`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

export const updateVendorItem = async (vendorId, itemId, formData) => {
  const res = await api.put(
    `/vendors/${vendorId}/menu/items/${itemId}`,
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
    },
  );
  return res.data;
};
export const getVendorItems = async (vendorId, params = {}, config = {}) => {
  const response = await api.get(`/vendors/${vendorId}/menu/items`, {
    params,
    ...config,
  });
  return response.data;
};
// api/vendorApi.js
export {
  getNearbyTiffinHouses,
  getPublicTiffinHouseById,
  formatTiffinHouse,
  formatTiffinMeal,
} from './houseTiffin';
