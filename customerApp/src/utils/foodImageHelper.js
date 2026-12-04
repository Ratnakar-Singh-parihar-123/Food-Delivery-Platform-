// src/utils/foodImageHelper.js
import { SOCKET_BASE } from '../config/api';

const STATIC_BASE = SOCKET_BASE || 'http://192.168.1.10:9000';

export const buildImageUrl = path => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${STATIC_BASE}${cleanPath}`;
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

export const getFoodFallbackImage = (foodName = '') => {
  const name = String(foodName || '').toLowerCase();

  // Biryani & Rice dishes
  if (
    name.includes('biryani') ||
    name.includes('pulao') ||
    name.includes('fried rice')
  ) {
    return 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=600&fit=crop';
  }

  // Pizza
  if (name.includes('pizza')) {
    return 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600&fit=crop';
  }

  // Burger
  if (name.includes('burger')) {
    return 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&fit=crop';
  }

  // Paneer dishes (Paneer Butter Masala, Shahi Paneer, Paneer Tikka)
  if (name.includes('paneer') || name.includes('cottage cheese')) {
    return 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600&fit=crop';
  }

  // Dal & Lentils (Dal Makhani, Dal Tadka)
  if (
    name.includes('dal') ||
    name.includes('makhani') ||
    name.includes('lentil') ||
    name.includes('tadka')
  ) {
    return 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600&fit=crop';
  }

  // Thali, Tiffin, Meals
  if (
    name.includes('thali') ||
    name.includes('tiffin') ||
    name.includes('meal') ||
    name.includes('roti') ||
    name.includes('naan') ||
    name.includes('chapati') ||
    name.includes('combo')
  ) {
    return 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=600&fit=crop';
  }

  // Dosa, Idli, South Indian
  if (
    name.includes('dosa') ||
    name.includes('idli') ||
    name.includes('vada') ||
    name.includes('sambar') ||
    name.includes('uttapam')
  ) {
    return 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600&fit=crop';
  }

  // Chole Bhature / Poori
  if (
    name.includes('chole') ||
    name.includes('bhature') ||
    name.includes('poori') ||
    name.includes('puri')
  ) {
    return 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=600&fit=crop';
  }

  // Rolls & Wraps
  if (
    name.includes('roll') ||
    name.includes('wrap') ||
    name.includes('frankie') ||
    name.includes('shawarma')
  ) {
    return 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=600&fit=crop';
  }

  // Momos & Dumplings
  if (
    name.includes('momo') ||
    name.includes('dimsum') ||
    name.includes('dumpling')
  ) {
    return 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=600&fit=crop';
  }

  // Noodles & Pasta
  if (
    name.includes('noodle') ||
    name.includes('chowmein') ||
    name.includes('pasta') ||
    name.includes('macaroni') ||
    name.includes('maggi')
  ) {
    return 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600&fit=crop';
  }

  // Sandwich
  if (
    name.includes('sandwich') ||
    name.includes('toast') ||
    name.includes('sub')
  ) {
    return 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600&fit=crop';
  }

  // Chicken & Non-Veg curries
  if (
    name.includes('chicken') ||
    name.includes('mutton') ||
    name.includes('fish') ||
    name.includes('kebab') ||
    name.includes('egg')
  ) {
    return 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600&fit=crop';
  }

  // Sweets, Desserts & Beverages
  if (
    name.includes('sweet') ||
    name.includes('dessert') ||
    name.includes('cake') ||
    name.includes('gulab') ||
    name.includes('ice cream') ||
    name.includes('shake') ||
    name.includes('beverage') ||
    name.includes('juice')
  ) {
    return 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=600&fit=crop';
  }

  // Generic appetizing food dish fallback
  return 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&fit=crop';
};

export const resolveFoodItemImage = item => {
  if (!item) return getFoodFallbackImage();
  const resolved = getFoodItemImageUri(item);
  if (resolved) return resolved;

  const itemName = item.name || item.menuItem?.name || item.title || '';
  return getFoodFallbackImage(itemName);
};
