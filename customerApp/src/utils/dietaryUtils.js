const VEGETARIAN_TYPES = new Set(['veg', 'pure_veg', 'vegetarian']);
const NON_VEGETARIAN_TYPES = new Set(['nonveg', 'non-veg', 'non_veg']);

export const getFoodIsVegetarian = item => {
  if (typeof item?.isVeg === 'boolean') return item.isVeg;
  if (typeof item?.vegetarian === 'boolean') return item.vegetarian;
  if (typeof item?.isVegetarian === 'boolean') return item.isVegetarian;

  const foodType = [
    item?.foodType,
    item?.dietary,
    item?.dietaryType,
    item?.category,
  ]
    .filter(value => typeof value === 'string')
    .map(value => value.toLowerCase().replace(/[\s-]+/g, '_'))
    .find(Boolean);
  if (VEGETARIAN_TYPES.has(foodType)) return true;
  if (NON_VEGETARIAN_TYPES.has(foodType)) return false;
  return null;
};
