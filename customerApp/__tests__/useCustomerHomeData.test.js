import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { getNearbyPopularFoods } from '../src/api/customerApi';
import {
  getNearbyTiffinHouses,
  getNearbyVendors,
} from '../src/api/vendorApi';
import useCustomerHomeData from '../src/hooks/useCustomerHomeData';

jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('../src/api/customerApi', () => ({
  getCustomerOrders: jest.fn(),
  getCustomerProfile: jest.fn(),
  getFoodCategories: jest.fn(),
  getNearbyPopularFoods: jest.fn(),
  getOrderDetails: jest.fn(),
}));

jest.mock('../src/api/vendorApi', () => ({
  getNearbyTiffinHouses: jest.fn(),
  getNearbyVendors: jest.fn(),
  TIFFIN_HOUSE_SEARCH_RADIUS_KM: 10,
}));

function HomeDataHookProbe({
  onChange,
  locationCoords = { lat: 37.5, lng: -122.2 },
  selectedAddress = {
    latitude: 37.5,
    longitude: -122.2,
    pincode: '94016',
    locality: 'Oceanview',
  },
}) {
  const state = useCustomerHomeData(locationCoords, selectedAddress);

  useEffect(() => {
    onChange(state);
  }, [onChange, state]);

  return null;
}

describe('useCustomerHomeData', () => {
  beforeEach(() => {
    getNearbyPopularFoods.mockResolvedValue({
      data: { popularFoods: [] },
    });
    getNearbyTiffinHouses.mockResolvedValue({
      data: {
        vendors: [
          {
            _id: 'tiffin-house',
            businessName: 'Home Kitchen',
            availableMeals: 2,
            startingPrice: 75,
          },
        ],
      },
    });
    getNearbyVendors.mockResolvedValue({ data: { vendors: [] } });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('passes saved-address service-area fields and preserves real Tiffin pricing', async () => {
    const onChange = jest.fn();
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(<HomeDataHookProbe onChange={onChange} />);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getNearbyVendors).toHaveBeenCalledWith(
      expect.objectContaining({
        pinCode: '94016',
        locality: 'Oceanview',
      }),
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(getNearbyPopularFoods).toHaveBeenCalledWith(
      expect.objectContaining({
        pinCode: '94016',
        locality: 'Oceanview',
      }),
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(onChange.mock.calls.at(-1)[0].tiffinHouses[0]).toEqual(
      expect.objectContaining({
        id: 'tiffin-house',
        startingPrice: 75,
        availableMeals: 2,
      }),
    );

    await act(async () => renderer.unmount());
  });

  it('does not expose a starting price for houses with no available meals', async () => {
    getNearbyTiffinHouses.mockResolvedValue({
      data: {
        vendors: [
          {
            _id: 'empty-house',
            businessName: 'No Meals Kitchen',
            availableMeals: 0,
            startingPrice: 123,
          },
        ],
      },
    });
    const onChange = jest.fn();
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(<HomeDataHookProbe onChange={onChange} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onChange.mock.calls.at(-1)[0].tiffinHouses[0]).toEqual(
      expect.objectContaining({ availableMeals: 0, startingPrice: null }),
    );

    await act(async () => renderer.unmount());
  });

  it('loads admin-featured spots through location-aware serviceability discovery', async () => {
    getNearbyVendors.mockImplementation(async params => ({
      data: {
        vendors: params.onlyTop
          ? [{ _id: 'featured-vendor', businessName: 'Featured Kitchen' }]
          : [],
      },
    }));
    const onChange = jest.fn();
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(<HomeDataHookProbe onChange={onChange} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getNearbyVendors).toHaveBeenCalledWith(
      expect.objectContaining({
        lat: 37.5,
        lng: -122.2,
        radius: 10,
        onlyTop: true,
        pinCode: '94016',
        locality: 'Oceanview',
      }),
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(onChange.mock.calls.at(-1)[0].topFoodSpots).toEqual([
      expect.objectContaining({
        id: 'featured-vendor',
        name: 'Featured Kitchen',
      }),
    ]);

    await act(async () => renderer.unmount());
  });

  it('keeps nearby vendors without ratings and maps the backend top flag', async () => {
    getNearbyVendors.mockResolvedValue({
      data: {
        vendors: [
          {
            _id: 'top-without-rating',
            businessName: 'Local Kitchen',
            businessType: 'fast_food',
            isTop: true,
          },
        ],
      },
    });
    const onChange = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(<HomeDataHookProbe onChange={onChange} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onChange.mock.calls.at(-1)[0].nearbyVendors).toEqual([
      expect.objectContaining({
        id: 'top-without-rating',
        categoryLabel: 'Fast Food',
        rating: null,
        promoted: true,
      }),
    ]);
    expect(getNearbyVendors).toHaveBeenCalledWith(
      expect.objectContaining({ sortBy: 'rating' }),
      expect.objectContaining({ signal: expect.anything() }),
    );

    await act(async () => renderer.unmount());
  });

  it('only exposes available popular menu items with a real vendor and price', async () => {
    getNearbyPopularFoods.mockResolvedValue({
      data: {
        popularFoods: [
          {
            _id: 'popular-valid',
            menuItem: {
              _id: 'menu-valid',
              name: 'Dal Rice',
              price: 123,
              isAvailable: true,
            },
            vendor: { _id: 'vendor-valid', businessName: 'Local Kitchen' },
          },
          {
            _id: 'popular-unavailable',
            menuItem: {
              _id: 'menu-unavailable',
              name: 'Unavailable meal',
              price: 100,
              isAvailable: false,
            },
            vendor: { _id: 'vendor-valid', businessName: 'Local Kitchen' },
          },
          {
            _id: 'popular-orphan',
            menuItem: null,
            vendor: { _id: 'vendor-valid', businessName: 'Local Kitchen' },
          },
          {
            _id: 'popular-no-price',
            menuItem: {
              _id: 'menu-no-price',
              name: 'Unpriced meal',
              price: null,
              isAvailable: true,
            },
            vendor: { _id: 'vendor-valid', businessName: 'Local Kitchen' },
          },
        ],
      },
    });
    const onChange = jest.fn();
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(<HomeDataHookProbe onChange={onChange} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onChange.mock.calls.at(-1)[0].nearbyPopularFoods).toEqual([
      expect.objectContaining({
        _id: 'popular-valid',
        menuItem: expect.objectContaining({ _id: 'menu-valid', price: 123 }),
      }),
    ]);

    await act(async () => renderer.unmount());
  });

  it('refreshes discovery with the selected Work address and coordinates', async () => {
    const onChange = jest.fn();
    const homeAddress = {
      latitude: 37.5,
      longitude: -122.2,
      pincode: '94016',
      locality: 'Oceanview',
    };
    const workAddress = {
      latitude: 37.6,
      longitude: -122.3,
      postalCode: '94105',
      locality: 'Financial District',
    };
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(
        <HomeDataHookProbe
          onChange={onChange}
          locationCoords={{ lat: 37.5, lng: -122.2 }}
          selectedAddress={homeAddress}
        />,
      );
    });
    await act(async () => {
      renderer.update(
        <HomeDataHookProbe
          onChange={onChange}
          locationCoords={{ lat: 37.6, lng: -122.3 }}
          selectedAddress={workAddress}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const workVendorRequests = getNearbyVendors.mock.calls
      .map(([params]) => params)
      .filter(params => params.lat === 37.6 && params.lng === -122.3);
    expect(workVendorRequests).toHaveLength(3);
    expect(workVendorRequests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          pinCode: '94105',
          locality: 'Financial District',
        }),
      ]),
    );
    expect(getNearbyPopularFoods).toHaveBeenLastCalledWith(
      expect.objectContaining({
        lat: 37.6,
        lng: -122.3,
        pinCode: '94105',
        locality: 'Financial District',
      }),
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(getNearbyTiffinHouses).toHaveBeenLastCalledWith(
      expect.objectContaining({ lat: 37.6, lng: -122.3 }),
      expect.objectContaining({ signal: expect.anything() }),
    );

    await act(async () => renderer.unmount());
  });

  it('does not reuse saved-address service fields at a different browsing location', async () => {
    const staleResolvers = [];
    getNearbyVendors.mockImplementation(({ lat }) => {
      if (lat === 37.5) {
        return new Promise(resolve => staleResolvers.push(resolve));
      }
      return Promise.resolve({
        data: {
          vendors: [{ _id: 'new-location-vendor', businessName: 'Nearby' }],
        },
      });
    });

    const onChange = jest.fn();
    let renderer;
    const savedAddress = {
      latitude: 37.5,
      longitude: -122.2,
      pincode: '94016',
      locality: 'Oceanview',
    };

    await act(async () => {
      renderer = TestRenderer.create(
        <HomeDataHookProbe
          onChange={onChange}
          locationCoords={{ lat: 37.5, lng: -122.2 }}
          selectedAddress={savedAddress}
        />,
      );
    });

    await act(async () => {
      renderer.update(
        <HomeDataHookProbe
          onChange={onChange}
          locationCoords={{ lat: 37.6, lng: -122.3 }}
          selectedAddress={savedAddress}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const newNearbyRequest = getNearbyVendors.mock.calls.find(
      ([params]) => params.lat === 37.6,
    );
    const newPopularRequest = getNearbyPopularFoods.mock.calls.find(
      ([params]) => params.lat === 37.6,
    );
    expect(newNearbyRequest[0]).not.toHaveProperty('pinCode');
    expect(newNearbyRequest[0]).not.toHaveProperty('locality');
    expect(newPopularRequest[0]).not.toHaveProperty('pinCode');
    expect(newPopularRequest[0]).not.toHaveProperty('locality');
    expect(
      getNearbyTiffinHouses.mock.calls.some(
        ([params]) => params.lat === 37.6 && params.lng === -122.3,
      ),
    ).toBe(true);

    await act(async () => {
      staleResolvers.forEach(resolve =>
        resolve({
          data: {
            vendors: [{ _id: 'stale-vendor', businessName: 'Old location' }],
          },
        }),
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onChange.mock.calls.at(-1)[0].nearbyVendors).toEqual([
      expect.objectContaining({ id: 'new-location-vendor' }),
    ]);

    await act(async () => renderer.unmount());
  });

  it('clears discovery data when coordinates are missing', async () => {
    const onChange = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <HomeDataHookProbe
          onChange={onChange}
          locationCoords={null}
          selectedAddress={{ pincode: '94016', locality: 'Oceanview' }}
        />,
      );
    });

    expect(getNearbyVendors).not.toHaveBeenCalled();
    expect(getNearbyTiffinHouses).not.toHaveBeenCalled();
    expect(onChange.mock.calls.at(-1)[0].nearbyVendors).toEqual([]);
    expect(onChange.mock.calls.at(-1)[0].tiffinHouses).toEqual([]);
    await act(async () => renderer.unmount());
  });

  it('refreshes location-dependent discovery after app foregrounding', async () => {
    let handleAppStateChange;
    const listenerSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((event, listener) => {
        if (event === 'change') handleAppStateChange = listener;
        return { remove: jest.fn() };
      });
    const onChange = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(<HomeDataHookProbe onChange={onChange} />);
    });
    const vendorCallsBeforeResume = getNearbyVendors.mock.calls.length;
    const tiffinCallsBeforeResume = getNearbyTiffinHouses.mock.calls.length;

    await act(async () => {
      handleAppStateChange('background');
      handleAppStateChange('active');
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getNearbyVendors).toHaveBeenCalledTimes(vendorCallsBeforeResume + 3);
    expect(getNearbyTiffinHouses).toHaveBeenCalledTimes(
      tiffinCallsBeforeResume + 1,
    );
    await act(async () => renderer.unmount());
    listenerSpy.mockRestore();
  });
});
