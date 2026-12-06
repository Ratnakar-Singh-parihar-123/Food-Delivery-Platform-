jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {
    API_BASE_URL: 'https://api.example.test/api/2026',
    SOCKET_URL: 'https://socket.example.test:9000',
  },
}));

import {
  buildImageUrl,
  getFoodItemImageUri,
} from '../src/utils/foodImageHelper';

test('resolves relative food image paths from restaurant and tiffin item shapes', () => {
  const restaurantImage = getFoodItemImageUri({
    menuItem: { image: '/uploads/vendors/menu/dal.jpg' },
  });
  const tiffinImage = getFoodItemImageUri({
    food_image: '/uploads/tiffin/meals/thali.jpg',
  });

  expect(restaurantImage).toMatch(/\/uploads\/vendors\/menu\/dal\.jpg$/);
  expect(tiffinImage).toMatch(/\/uploads\/tiffin\/meals\/thali\.jpg$/);
  expect(restaurantImage).toBe(
    'https://api.example.test/uploads/vendors/menu/dal.jpg',
  );
});

test('resolves images from populated products in multi-vendor order items', () => {
  const image = getFoodItemImageUri({
    product: { image: { url: '/uploads/vendors/menu/wrap.jpg' } },
  });

  expect(image).toMatch(/\/uploads\/vendors\/menu\/wrap\.jpg$/);
});

test('preserves absolute image URLs and normalizes relative paths', () => {
  expect(buildImageUrl('https://cdn.example.test/dish.jpg')).toBe(
    'https://cdn.example.test/dish.jpg',
  );
  expect(buildImageUrl('uploads/menu/dish.jpg')).toBe(
    'https://api.example.test/uploads/menu/dish.jpg',
  );
  expect(buildImageUrl('file:///tmp/dish.jpg')).toBeNull();
  expect(buildImageUrl(null)).toBeNull();
  expect(buildImageUrl('  ')).toBeNull();
});

test('does not invent a food photo when a saved item has no image', () => {
  expect(getFoodItemImageUri({ id: 'dish-1', name: 'Dal' })).toBeNull();
});
