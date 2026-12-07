// src/api/houseTiffin.js
import Config from 'react-native-config';

import api from './axios';
import { getFormattedDistance } from '../utils/distanceUtils';
import { buildImageUrl } from '../utils/foodImageHelper';

const DEFAULT_TIFFIN_SEARCH_RADIUS_KM = 10;
const MAX_TIFFIN_SEARCH_RADIUS_KM = 10;
const configuredSearchRadius = Config.TIFFIN_DISCOVERY_MAX_RADIUS_KM;
const parsedSearchRadius =
  configuredSearchRadius == null || String(configuredSearchRadius).trim() === ''
    ? DEFAULT_TIFFIN_SEARCH_RADIUS_KM
    : Number(configuredSearchRadius);

if (!Number.isFinite(parsedSearchRadius) || parsedSearchRadius <= 0) {
  throw new Error('TIFFIN_DISCOVERY_MAX_RADIUS_KM must be a positive number');
}

export const TIFFIN_SEARCH_RADIUS_KM = Math.min(
  parsedSearchRadius,
  MAX_TIFFIN_SEARCH_RADIUS_KM,
);
export const DEFAULT_TIFFIN_PAGE_SIZE = 20;

/**
 * Fetch nearby approved and active House Tiffin providers.
 *
 * @param {object} params - { lat, lng, radius, sortBy, page, limit, q }
 * @param {object} config - Axios request config
 * @returns {Promise<object>} API response { success, data: { vendors, pagination } }
 */
export const getNearbyTiffinHouses = async (params = {}, config = {}) => {
  const requestedRadius =
    params.radius === undefined
      ? TIFFIN_SEARCH_RADIUS_KM
      : Number(params.radius);
  if (!Number.isFinite(requestedRadius) || requestedRadius <= 0) {
    throw new Error('Tiffin search radius must be a positive number');
  }

  const queryParams = {
    sortBy: 'distance',
    page: 1,
    limit: DEFAULT_TIFFIN_PAGE_SIZE,
    ...params,
    radius: Math.min(requestedRadius, TIFFIN_SEARCH_RADIUS_KM),
  };

  const response = await api.get('/house/tiffin/nearby', {
    params: queryParams,
    ...config,
  });

  return response.data;
};

/**
 * Fetch House Tiffin provider public details and available tiffin meals.
 *
 * @param {string} houseId - Tiffin House MongoDB ID
 * @param {object} config - Axios request config
 * @returns {Promise<object>} API response { success, data: { house, meals } }
 */
export const getPublicTiffinHouseById = async (houseId, config = {}) => {
  if (!houseId) throw new Error('House ID is required');
  const response = await api.get(`/house/tiffin/public/${houseId}`, config);
  return response.data;
};

/**
 * Formats meal timings object into human readable string.
 * e.g. { lunch: { start: '12:00', end: '15:00' } } -> 'Lunch: 12:00–15:00'
 */
export const formatMealTimings = mealTimings => {
  if (!mealTimings || typeof mealTimings !== 'object') {
    return 'Timings available on request';
  }

  const parts = Object.entries(mealTimings)
    .filter(([, timing]) => timing && (timing.start || timing.end))
    .map(
      ([meal, timing]) =>
        `${meal.charAt(0).toUpperCase() + meal.slice(1)}: ${
          timing.start || '—'
        }–${timing.end || '—'}`,
    );

  return parts.length ? parts.join(' • ') : 'Daily fresh meals';
};

/**
 * Formats weekly availability object.
 */
export const formatWeeklyAvailability = weeklyAvailability => {
  if (!weeklyAvailability || typeof weeklyAvailability !== 'object') {
    return 'All 7 Days';
  }

  const days = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
  ];
  const activeDays = days.filter(day => weeklyAvailability[day] === true);

  if (activeDays.length === 7) return 'All 7 Days';
  if (activeDays.length === 6 && !weeklyAvailability.sunday) return 'Mon – Sat';
  if (
    activeDays.length === 5 &&
    !weeklyAvailability.saturday &&
    !weeklyAvailability.sunday
  ) {
    return 'Mon – Fri';
  }

  return activeDays.length
    ? `${activeDays.length} days/week`
    : 'Check schedule';
};

/**
 * Normalizes a Tiffin House vendor record from backend for UI presentation.
 */
export const formatTiffinHouse = (vendor, userCoords = null) => {
  if (!vendor) return null;
  const id = vendor._id || vendor.id;
  const ratingVal = Number(vendor.rating);
  const rating = Number.isFinite(ratingVal) && ratingVal > 0 ? ratingVal : null;
  const distance = getFormattedDistance(vendor, userCoords);

  return {
    id,
    _id: id,
    vendorId: id,
    vendorType: 'tiffinHouse',
    name: vendor.businessName || 'House Tiffin',
    businessName: vendor.businessName || 'House Tiffin',
    cuisine: vendor.businessType || 'Home-Style Tiffin',
    description:
      vendor.description ||
      'Fresh, authentic home-cooked meals prepared with love and hygiene.',
    image: vendor.profileImage ? buildImageUrl(vendor.profileImage) : null,
    profileImage: vendor.profileImage,
    rating,
    ratingCount: Number.isFinite(vendor.totalRatings) ? vendor.totalRatings : 0,
    distance,
    availableMeals: Number(vendor.availableMeals) || 0,
    mealTimings: vendor.mealTimings,
    mealTimingsFormatted: formatMealTimings(vendor.mealTimings),
    weeklyAvailability: vendor.weeklyAvailability,
    weeklyFormatted: formatWeeklyAvailability(vendor.weeklyAvailability),
    address: vendor.address,
    location: vendor.location,
    isOnline: vendor.isOnline !== false,
    approvalStatus: vendor.approvalStatus || 'approved',
  };
};

/**
 * Normalizes a tiffin meal object for cart and UI.
 */
export const formatTiffinMeal = (meal, house) => {
  if (!meal) return null;
  const mealId = meal._id || meal.id;
  const houseId = house?._id || house?.id || meal.tiffinHouse;
  const houseName = house?.businessName || house?.name || 'House Tiffin';

  return {
    ...meal,
    id: mealId,
    _id: mealId,
    productId: mealId,
    vendorId: houseId,
    vendorType: 'tiffinHouse',
    vendorName: houseName,
    name: meal.name || 'Tiffin Meal',
    description: meal.description || 'Delicious freshly prepared home meal.',
    price: Number(meal.price) || 0,
    image: meal.image ? buildImageUrl(meal.image) : null,
    isAvailable: meal.isAvailable !== false,
    mealType: meal.mealType || 'lunch',
    category: meal.category || 'veg',
    isVeg: meal.category === 'veg' || meal.isVeg === true,
    calories: meal.calories ? `${meal.calories} kcal` : null,
    preparationTime: meal.preparationTime
      ? `${meal.preparationTime} min`
      : null,
  };
};
