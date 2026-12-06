import {
  getVendorCategoryId,
  getVendorCategoryItemCount,
  getVisibleVendorCategories,
} from '../src/utils/vendorMenuCategories';

test('preserves vendor category order and normalizes IDs', () => {
  const categories = [
    { _id: 'cat-1', name: 'Pizza', itemCount: 4 },
    { id: 'cat-2', name: 'Drinks', itemCount: 2 },
  ];
  expect(getVisibleVendorCategories(categories).map(category => category.id)).toEqual([
    'cat-1',
    'cat-2',
  ]);
});

test('hides empty categories and categories without names or IDs', () => {
  expect(
    getVisibleVendorCategories([
      { _id: 'empty', name: 'Empty', itemCount: 0 },
      { _id: 'unnamed', itemCount: 3 },
      { name: 'Missing ID', itemCount: 3 },
      { _id: 'valid', name: 'Biryani', items: [{ id: 'item-1' }] },
    ]),
  ).toEqual([
    expect.objectContaining({
      id: 'valid',
      name: 'Biryani',
      itemCount: 1,
    }),
  ]);
});

test('uses reliable itemCount before embedded item arrays', () => {
  expect(
    getVendorCategoryItemCount({
      itemCount: 8,
      items: [{ id: 'stale-item' }],
    }),
  ).toBe(8);
  expect(getVendorCategoryItemCount({ items: [{ id: 'a' }, { id: 'b' }] })).toBe(
    2,
  );
  expect(getVendorCategoryId({ id: 'id-value', _id: 'mongo-value' })).toBe(
    'id-value',
  );
});
