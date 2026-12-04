import { getCartBrowseTarget } from '../src/utils/cartNavigation';

describe('getCartBrowseTarget', () => {
  it('returns to the menu for the cart vendor without changing the cart item', () => {
    const cartItem = {
      id: 'dish-1',
      vendorId: 'vendor-1',
      vendorName: 'Local Kitchen',
      vendorType: 'tiffinHouse',
      quantity: 2,
    };

    expect(getCartBrowseTarget(cartItem)).toEqual({
      name: 'VendorMenuScreen',
      params: {
        vendorId: 'vendor-1',
        vendorName: 'Local Kitchen',
        vendorType: 'tiffinHouse',
      },
    });
    expect(cartItem).toEqual({
      id: 'dish-1',
      vendorId: 'vendor-1',
      vendorName: 'Local Kitchen',
      vendorType: 'tiffinHouse',
      quantity: 2,
    });
  });

  it('falls back to the nested Home tab when vendor context is missing', () => {
    expect(getCartBrowseTarget({ id: 'dish-1' })).toEqual({
      name: 'MainTabs',
      params: { screen: 'Home' },
    });
  });
});
