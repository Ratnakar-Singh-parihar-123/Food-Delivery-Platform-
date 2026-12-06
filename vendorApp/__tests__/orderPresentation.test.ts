import {getOrderItemPreview, getVendorOrderCustomerName, resolveOrderItemImage} from '../src/utils/orderPresentation';

jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {API_BASE_URL: 'https://api.foodmitra.test/api/2026'},
}));

test('resolves actual relative and absolute order item image URLs', () => {
  expect(resolveOrderItemImage({image: '/uploads/menu/paneer.jpg'})).toBe('https://api.foodmitra.test/uploads/menu/paneer.jpg');
  expect(resolveOrderItemImage({image: 'https://cdn.example.test/naan.jpg'})).toBe('https://cdn.example.test/naan.jpg');
  expect(resolveOrderItemImage({name: 'No image'})).toBeNull();
});

test('previews multiple order items and counts the remainder', () => {
  const items = [
    {name: 'Paneer Butter Masala', quantity: 1},
    {name: 'Butter Naan', quantity: 2},
    {name: 'French Fries', quantity: 1},
    {name: 'Lassi', quantity: 2},
  ];
  expect(getOrderItemPreview(items)).toEqual({
    visibleItems: items.slice(0, 3),
    remainingCount: 1,
    itemCount: 6,
  });
});

test('uses the authorized order customer or delivery name', () => {
  expect(getVendorOrderCustomerName({customer: {firstName: 'Asha', lastName: 'Rao'}})).toBe('Asha Rao');
  expect(getVendorOrderCustomerName({deliveryAddress: {name: 'Asha'}})).toBe('Asha');
});
