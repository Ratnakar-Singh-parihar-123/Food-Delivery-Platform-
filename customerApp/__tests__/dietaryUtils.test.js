import { getFoodIsVegetarian } from '../src/utils/dietaryUtils';

describe('getFoodIsVegetarian', () => {
  it('uses explicit dish classification and leaves unknown dishes unclassified', () => {
    expect(getFoodIsVegetarian({ isVeg: false, foodType: 'veg' })).toBe(false);
    expect(getFoodIsVegetarian({ foodType: 'pure_veg' })).toBe(true);
    expect(getFoodIsVegetarian({ foodType: 'non-veg' })).toBe(false);
    expect(getFoodIsVegetarian({})).toBeNull();
    expect(getFoodIsVegetarian(null)).toBeNull();
  });
});
