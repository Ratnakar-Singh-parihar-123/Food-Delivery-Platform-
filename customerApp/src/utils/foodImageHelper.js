// src/utils/foodImageHelper.js
import { API_BASE } from '../config/api';

const API_BASE_URL = typeof API_BASE === 'string' ? API_BASE : '';
const API_ORIGIN = API_BASE_URL.match(/^https?:\/\/[^/]+/i)?.[0] || '';

export const buildImageUrl = path => {
  if (typeof path !== 'string' || !path.trim()) return null;
  const imagePath = path.trim();
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  if (imagePath.startsWith('//')) {
    const protocol =
      API_BASE_URL.match(/^[a-z][a-z\d+.-]*:/i)?.[0] || 'https:';
    return `${protocol}${imagePath}`;
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(imagePath)) return null;
  if (!API_ORIGIN) return null;
  return `${API_ORIGIN}/${imagePath.replace(/^\/+/, '')}`;
};

export const getFoodItemImageUri = item => {
  if (!item || typeof item !== 'object') return null;

  const imageFrom = value => {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
      return value.url || value.uri || value.path || value.imageUrl || null;
    }
    return null;
  };
  const nested = [
    item.menuItem,
    item.menuItemId,
    item.product,
    item.dish,
    item.item,
    item.food,
  ].filter(value => value && typeof value === 'object');
  const candidates = [
    item.image,
    item.itemImage,
    item.imageUrl,
    item.image_url,
    item.foodImage,
    item.food_image,
    item.photo,
    ...nested.flatMap(value => [
      value.image,
      value.itemImage,
      value.imageUrl,
      value.image_url,
      value.foodImage,
      value.food_image,
      Array.isArray(value.images) ? value.images[0] : null,
    ]),
    Array.isArray(item.images) ? item.images[0] : null,
  ];
  const imagePath = candidates.map(imageFrom).find(value => value?.trim());
  return imagePath ? buildImageUrl(imagePath.trim()) : null;
};
