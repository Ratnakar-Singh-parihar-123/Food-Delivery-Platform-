import {
  getActiveOrderSummary,
  getTrackableOrders,
  getOrderTrackingStatus,
  isTerminalOrderStatus,
} from '../src/utils/activeOrderUtils';

describe('active order tracking helpers', () => {
  test.each([
    ['placed', 'Order placed', 1],
    ['confirmed', 'Accepted', 2],
    ['preparing', 'Preparing', 3],
    ['ready_for_pickup', 'Ready for pickup', 4],
    ['rider_assigned', 'Rider assigned', 4],
    ['picked_up', 'Picked up', 4],
    ['on_the_way', 'Out for delivery', 4],
  ])('maps %s to its backend lifecycle label and progress', (status, label, progress) => {
    expect(getOrderTrackingStatus(status)).toMatchObject({ label, progress });
  });

  test('treats delivered orders as terminal and fully progressed', () => {
    expect(isTerminalOrderStatus('delivered')).toBe(true);
    expect(getOrderTrackingStatus('delivered')).toMatchObject({
      label: 'Delivered',
      progress: 4,
    });
  });

  test.each(['cancelled', 'rejected'])(
    'treats %s as terminal without active progress',
    status => {
      expect(isTerminalOrderStatus(status)).toBe(true);
      expect(getOrderTrackingStatus(status).progress).toBeNull();
    },
  );

  test('keeps multiple active orders and excludes terminal orders', () => {
    const orders = [
      { _id: 'placed', status: 'placed' },
      { _id: 'preparing', status: 'preparing' },
      { _id: 'cancelled', status: 'cancelled' },
      { _id: 'delivered', status: 'delivered' },
    ];

    expect(getTrackableOrders(orders).map(order => order._id)).toEqual([
      'placed',
      'preparing',
    ]);
    expect(getTrackableOrders([])).toEqual([]);
    expect(getTrackableOrders(null)).toEqual([]);
  });

  test('keeps partially-cancelled parent orders trackable without inventing progress', () => {
    expect(isTerminalOrderStatus('partially_cancelled')).toBe(false);
    expect(getOrderTrackingStatus('partially_cancelled')).toMatchObject({
      label: 'Partially cancelled',
      progress: null,
    });
  });

  test('summarizes parent order items and vendor names from its sub-orders', () => {
    expect(
      getActiveOrderSummary({
        vendors: [
          { businessName: 'North Kitchen' },
          { businessName: 'South Kitchen' },
        ],
        subOrders: [
          {
            items: [
              { name: 'Paneer Wrap', quantity: 2 },
              { name: 'Lassi', quantity: 1 },
              { name: 'Brownie', quantity: 3 },
            ],
          },
        ],
      }),
    ).toMatchObject({
      vendorName: 'North Kitchen + 1 more',
      itemsSummary: '2x Paneer Wrap, 1x Lassi + 1 more',
    });
  });

  test('uses available values and honest fallbacks when order details are missing', () => {
    expect(getActiveOrderSummary({ status: 'new_backend_state' })).toMatchObject({
      vendorName: 'Restaurant details unavailable',
      itemsSummary: 'Item details unavailable',
    });
    expect(getOrderTrackingStatus('new_backend_state')).toMatchObject({
      label: 'Status unavailable',
      progress: null,
    });
  });
});
