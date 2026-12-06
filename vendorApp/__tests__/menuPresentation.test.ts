import {filterVendorMenuItems, getMenuCategoryReference} from '../src/utils/menuPresentation';

const items = [
  {name: 'Paneer Curry', description: 'Spicy paneer', isAvailable: true, categoryId: {_id: 'main', name: 'Main course'}},
  {name: 'Butter Naan', description: 'Tandoor bread', isAvailable: false, categoryId: 'bread'},
  {name: 'French Fries', description: 'Crispy potato', category: {id: 'snacks', title: 'Snacks'}},
];

test('filters menu items by search, category, and availability together', () => {
  expect(filterVendorMenuItems(items, {
    search: 'paneer',
    categoryId: 'main',
    availability: 'available',
  })).toEqual([items[0]]);
  expect(filterVendorMenuItems(items, {
    search: '',
    categoryId: '',
    availability: 'unavailable',
  })).toEqual([items[1]]);
});

test('resolves category names from backend category references', () => {
  expect(getMenuCategoryReference(items[2])).toEqual({id: 'snacks', name: 'Snacks'});
});
