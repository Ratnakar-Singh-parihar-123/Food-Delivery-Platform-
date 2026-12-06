import {
  getMapFitKey,
  getOrderRiderLocations,
  getOrderTrackingMapData,
  getOrderUpdatePayloads,
  getParentOrderMapMarkers,
  getRiderLocationFromEvent,
  getValidCoordinatePair,
} from '../src/utils/orderTrackingUtils';

describe('order tracking map coordinates', () => {
  test('accepts GeoJSON longitude/latitude pairs and rejects invalid points', () => {
    expect(getValidCoordinatePair([-73.9, 40.7])).toEqual([-73.9, 40.7]);
    expect(getValidCoordinatePair([181, 40])).toBeNull();
    expect(getValidCoordinatePair(['', 40])).toBeNull();
    expect(getValidCoordinatePair([0, 0])).toBeNull();
  });

  test('uses available backend vendor, customer, and rider coordinates only', () => {
    const result = getOrderTrackingMapData({
      orderId: 'order-1',
      isActive: true,
      order: {
        vendor: {
          businessName: 'North Kitchen',
          address: { location: { coordinates: [77.1, 28.6] } },
        },
        deliveryAddress: { location: { coordinates: [77.2, 28.7] } },
        rider: { currentLocation: { coordinates: [77.15, 28.65] } },
      },
      riderLocations: {},
    });

    expect(result.markers.map(marker => marker.type)).toEqual([
      'restaurant',
      'customer',
      'rider',
    ]);
    expect(result.markers[2].coordinate).toEqual({
      longitude: 77.15,
      latitude: 28.65,
    });
  });

  test('keeps vendor and customer markers without inventing a rider location', () => {
    const result = getOrderTrackingMapData({
      orderId: 'order-1',
      isActive: true,
      order: {
        vendor: { location: { coordinates: [77.1, 28.6] } },
        deliveryAddress: { location: { coordinates: [77.2, 28.7] } },
      },
      riderLocations: {},
    });

    expect(result.markers.map(marker => marker.type)).toEqual([
      'restaurant',
      'customer',
    ]);
    expect(result.riderLocation).toBeNull();
  });

  test('supports parent-order sub-vendor locations without duplicate destinations', () => {
    const markers = getParentOrderMapMarkers({
      order: {
        deliveryAddress: { location: { coordinates: [77.2, 28.7] } },
      },
      subOrders: [
        {
          _id: 'sub-1',
          vendor: {
            businessName: 'Kitchen One',
            address: { location: { coordinates: [77.1, 28.6] } },
          },
          deliveryAddress: { location: { coordinates: [77.2, 28.7] } },
        },
      ],
      riderLocations: {},
    });

    expect(markers.map(marker => marker.type)).toEqual([
      'customer',
      'restaurant',
    ]);
  });

  test('accepts only valid rider location events for joined order rooms', () => {
    const roomIds = ['order-1', 'sub-1'];
    expect(
      getRiderLocationFromEvent(
        { orderId: 'sub-1', latitude: 28.6, longitude: 77.1 },
        roomIds,
      ),
    ).toEqual({
      orderId: 'sub-1',
      location: { longitude: 77.1, latitude: 28.6 },
    });

    expect(
      getRiderLocationFromEvent(
        { orderId: 'other-order', latitude: 28.6, longitude: 77.1 },
        roomIds,
      ),
    ).toBeNull();
    expect(
      getRiderLocationFromEvent(
        { orderId: 'sub-1', latitude: 200, longitude: 77.1 },
        roomIds,
      ),
    ).toBeNull();
  });

  test('unwraps parent and single-order socket payloads', () => {
    const subOrder = { _id: 'sub-1', status: 'on_the_way' };
    expect(
      getOrderUpdatePayloads({
        order: { _id: 'parent-1', status: 'confirmed' },
        subOrders: [subOrder],
      }),
    ).toEqual({
      order: { _id: 'parent-1', status: 'confirmed' },
      subOrders: [subOrder],
    });
    expect(getOrderUpdatePayloads(subOrder)).toEqual({
      order: subOrder,
      subOrders: [],
    });
  });

  test('retains backend rider coordinates and camera fit identity across live movement', () => {
    const locations = getOrderRiderLocations(
      null,
      [
        {
          _id: 'sub-1',
          rider: { currentLocation: { coordinates: [77.1, 28.6] } },
        },
      ],
    );
    const firstMarkers = [
      {
        id: 'customer',
        type: 'customer',
        coordinate: { longitude: 77.2, latitude: 28.7 },
      },
      {
        id: 'rider-sub-1',
        type: 'rider',
        coordinate: locations['sub-1'],
      },
    ];
    const movedMarkers = firstMarkers.map(marker =>
      marker.type === 'rider'
        ? {
            ...marker,
            coordinate: { longitude: 77.11, latitude: 28.61 },
          }
        : marker,
    );

    expect(locations['sub-1']).toEqual({ longitude: 77.1, latitude: 28.6 });
    expect(getMapFitKey(firstMarkers)).toBe(getMapFitKey(movedMarkers));
  });
});
