import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyMissingOrderItemImages } from '../utils/orderItemImages.js';

test('uses current menu image only when an order snapshot is absent', () => {
  const hydrated = applyMissingOrderItemImages(
    [
      {
        vendorType: 'vendor',
        items: [
          { product: 'menu-1', image: '' },
          { product: { _id: 'menu-2' }, image: '/snapshot/dish.jpg' },
        ],
      },
    ],
    new Map([['menu-1', '/uploads/vendors/menu/dish.jpg']]),
  );

  assert.equal(
    hydrated[0].items[0].image,
    '/uploads/vendors/menu/dish.jpg',
  );
  assert.equal(hydrated[0].items[1].image, '/snapshot/dish.jpg');
});

test('uses tiffin item images and leaves missing images empty', () => {
  const hydrated = applyMissingOrderItemImages(
    [
      {
        vendorType: 'tiffinHouse',
        items: [
          { product: 'tiffin-1', image: '' },
          { product: 'tiffin-2', image: '' },
        ],
      },
    ],
    new Map([['tiffin-1', '/uploads/vendors/menu/wrong-item.jpg']]),
    new Map([['tiffin-1', '/uploads/tiffin/meals/thali.jpg']]),
  );

  assert.equal(hydrated[0].items[0].image, '/uploads/tiffin/meals/thali.jpg');
  assert.equal(hydrated[0].items[1].image, '');
});
