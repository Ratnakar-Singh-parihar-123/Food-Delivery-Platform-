import {
  calculateItemSubtotal,
  getOrderCardSummary,
  getOrderItemKey,
  getOrderItemName,
  getOrderItemOptions,
  getOrderItemTotal,
  getOrderItems,
} from '../src/utils/orderSummary';

describe('calculateItemSubtotal', () => {
  it('calculates only item prices and quantities', () => {
    expect(
      calculateItemSubtotal([
        { price: '12.5', quantity: 2 },
        { price: 7, quantity: 1 },
      ]),
    ).toBe(32);
  });

  it('does not present a total when prices or quantities are unavailable', () => {
    expect(calculateItemSubtotal([{ price: null, quantity: 1 }])).toBeNull();
    expect(calculateItemSubtotal([{ price: 10, quantity: 0 }])).toBeNull();
    expect(calculateItemSubtotal([])).toBeNull();
  });
});

describe('getOrderCardSummary', () => {
  it('uses the parent order total and directs customers to nested details', () => {
    expect(
      getOrderCardSummary({
        vendors: [{ vendorId: 'vendor-1', businessName: 'Kitchen One' }],
        items: [],
        pricing: { grandTotal: 114 },
      }),
    ).toEqual({
      items: [],
      vendorName: 'Kitchen One',
      primaryDishName: 'Order details',
      extraItemsCount: 0,
      itemsSummary: 'Open details to view the ordered items.',
      totalAmount: 114,
    });
  });

  describe('order tracking item details', () => {
    it('resolves items from either order shape and product-populated fields', () => {
      const items = getOrderItems({
        orderItems: [
          {
            product: { _id: 'dish-1', name: 'Paneer wrap' },
            quantity: 2,
            unitPrice: 145,
          },
        ],
      });

      expect(getOrderItemName(items[0])).toBe('Paneer wrap');
      expect(getOrderItemTotal(items[0])).toBe(290);
      expect(getOrderItemKey(items[0], 0)).toBe('dish-1');
    });

    it('prefers the server-calculated line total when available', () => {
      expect(
        getOrderItemTotal({ totalPrice: 225, unitPrice: 100, quantity: 2 }),
      ).toBe(225);
    });

    it('shows saved variant and add-on snapshots', () => {
      expect(
        getOrderItemOptions({
          variant: { name: 'Size', value: 'Large' },
          addons: [
            { name: 'Cheese', quantity: 2 },
            { name: 'Sauce' },
          ],
        }),
      ).toBe('Size: Large · Cheese x 2 · Sauce');
    });
  });

  it('keeps item summaries and totals when the parent order includes items', () => {
    expect(
      getOrderCardSummary({
        items: [
          { name: 'Aloo Tikki Burger', quantity: 2, vendorName: 'Kitchen Two' },
          { name: 'Fries', quantity: 1 },
        ],
        pricing: { grandTotal: 300 },
      }),
    ).toMatchObject({
      vendorName: 'Kitchen Two',
      primaryDishName: 'Aloo Tikki Burger',
      extraItemsCount: 1,
      itemsSummary: '2x Aloo Tikki Burger • 1x Fries',
      totalAmount: 300,
    });
  });
});
