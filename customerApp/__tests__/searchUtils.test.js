import { deduplicateSearchCategories } from '../src/utils/searchUtils';

describe('deduplicateSearchCategories', () => {
  it('keeps the first category with each normalized name', () => {
    const biryani = { _id: 'category-1', name: 'Biryani' };
    const categories = [
      biryani,
      { _id: 'category-2', name: ' biryani ' },
      { _id: 'category-3', name: 'Pizza' },
    ];

    expect(deduplicateSearchCategories(categories)).toEqual([
      biryani,
      { _id: 'category-3', name: 'Pizza' },
    ]);
  });

  it('returns an empty list for invalid input and unnamed categories', () => {
    expect(deduplicateSearchCategories(null)).toEqual([]);
    expect(
      deduplicateSearchCategories([{ _id: 'missing-name' }, { name: '  ' }]),
    ).toEqual([]);
  });
});
