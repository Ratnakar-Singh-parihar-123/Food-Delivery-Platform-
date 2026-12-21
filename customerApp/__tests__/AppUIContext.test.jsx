import React from 'react';
import { expect, jest, test } from '@jest/globals';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { AppUIProvider, useAppUI } from '../src/context/AppUIContext';
import {
  addFavorite,
  getAddresses,
  getCustomerProfile,
  getFavorites,
} from '../src/api/customerApi';
import {
  removeCustomerToken,
  setCustomerToken,
} from '../src/utils/authStorage';

jest.mock('../src/api/customerApi', () => ({
  getAddresses: jest.fn(),
  getCustomerProfile: jest.fn(),
  getFavorites: jest.fn().mockResolvedValue({
    success: true,
    data: { favourites: [] },
  }),
  addFavorite: jest.fn().mockResolvedValue({
    success: true,
    data: { favourites: [] },
  }),
  removeFavorite: jest.fn().mockResolvedValue({
    success: true,
    data: { favourites: [] },
  }),
}));

const mockStorage = new Map();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(key => Promise.resolve(mockStorage.get(key) || null)),
    setItem: jest.fn((key, value) => {
      mockStorage.set(key, value);
      return Promise.resolve();
    }),
    removeItem: jest.fn(key => {
      mockStorage.delete(key);
      return Promise.resolve();
    }),
  },
}));

function PaymentMethodsProbe() {
  const { isReady, savedPayments } = useAppUI();
  return (
    <Text testID="saved-payments">
      {isReady ? JSON.stringify(savedPayments) : ''}
    </Text>
  );
}

test('migrates legacy card details without retaining full card data', async () => {
  mockStorage.set(
    '@khaoji/saved-payments',
    JSON.stringify([
      {
        id: 'legacy-card',
        type: 'card',
        fullCardNumber: '4111111111111111',
        cardNumber: '4111111111111111',
        cvv: '123',
      },
    ]),
  );

  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AppUIProvider>
        <PaymentMethodsProbe />
      </AppUIProvider>,
    );
    await Promise.resolve();
    await Promise.resolve();
  });

  const persistedPayments = mockStorage.get('@khaoji/saved-payments');
  const savedPayments = JSON.parse(
    renderer.root.findByProps({ testID: 'saved-payments' }).props.children,
  );

  expect(savedPayments[0].cardNumber).toBe('1111');
  expect(persistedPayments).not.toContain('4111111111111111');
  expect(persistedPayments).not.toContain('"cvv"');
  await ReactTestRenderer.act(async () => renderer.unmount());
});

function CartIdentityProbe() {
  const { isReady, cartItems, addToCart } = useAppUI();

  React.useEffect(() => {
    if (!isReady) return;
    addToCart({
      id: 'dish-1',
      vendorId: 'vendor-a',
      vendorType: 'vendor',
      price: 100,
      quantity: 1,
    });
    addToCart({
      id: 'dish-1',
      vendorId: 'vendor-b',
      vendorType: 'vendor',
      price: 120,
      quantity: 1,
    });
  }, [addToCart, isReady]);

  return <Text testID="cart-items">{isReady ? JSON.stringify(cartItems) : ''}</Text>;
}

test('keeps identical product IDs from different vendors separate in cart', async () => {
  mockStorage.delete('@khaoji/cart');

  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AppUIProvider>
        <CartIdentityProbe />
      </AppUIProvider>,
    );
    await Promise.resolve();
    await Promise.resolve();
  });

  const cartItems = JSON.parse(
    renderer.root.findByProps({ testID: 'cart-items' }).props.children,
  );
  expect(cartItems).toHaveLength(2);
  expect(cartItems.map(item => item.vendorId)).toEqual([
    'vendor-a',
    'vendor-b',
  ]);
  await ReactTestRenderer.act(async () => renderer.unmount());
});

function FavouritesProbe() {
  const { isReady, customerId, favourites, toggleFavourite, isFavourite } =
    useAppUI();

  React.useEffect(() => {
    if (isReady && customerId) {
      toggleFavourite({
        id: 'dish-1',
        vendorId: 'vendor-b',
        vendorType: 'vendor',
      });
    }
  }, [customerId, isReady, toggleFavourite]);

  return (
    <Text testID="favourites">
      {isReady
        ? JSON.stringify({
            favourites,
            vendorA: isFavourite({
              id: 'dish-1',
              vendorId: 'vendor-a',
              vendorType: 'vendor',
            }),
            vendorB: isFavourite({
              id: 'dish-1',
              vendorId: 'vendor-b',
              vendorType: 'vendor',
            }),
          })
        : ''}
    </Text>
  );
}

function FavoritesSnapshotProbe() {
  const { customerId, favourites } = useAppUI();
  return (
    <Text testID="favorites-snapshot">
      {JSON.stringify({ customerId, favourites })}
    </Text>
  );
}

test('hydrates server favorites and scopes identical IDs by vendor', async () => {
  mockStorage.clear();
  mockStorage.delete('@khaoji/orders');
  mockStorage.set('customerToken', 'favorites-token');
  mockStorage.set(
    '@foodmitra/favourites',
    JSON.stringify([
      {
        id: 'legacy-local-only-item',
        vendorId: 'vendor-legacy',
        vendorType: 'vendor',
      },
    ]),
  );
  getCustomerProfile.mockResolvedValue({
    data: { customer: { _id: 'favorites-user' } },
  });
  getFavorites.mockResolvedValue({
    success: true,
    data: {
      favourites: [
        {
          itemId: 'dish-1',
          vendorId: 'vendor-a',
          vendorType: 'vendor',
          favoriteType: 'dish',
        },
      ],
    },
  });
  const serverFavorites = [
    {
      itemId: 'dish-1',
      vendorId: 'vendor-a',
      vendorType: 'vendor',
      favoriteType: 'dish',
    },
    {
      itemId: 'dish-1',
      vendorId: 'vendor-b',
      vendorType: 'vendor',
      favoriteType: 'dish',
    },
  ];
  addFavorite.mockResolvedValue({
    success: true,
    data: { favourites: serverFavorites },
  });

  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AppUIProvider>
        <FavouritesProbe />
      </AppUIProvider>,
    );
    await Promise.resolve();
    await Promise.resolve();
  });

  const state = JSON.parse(
    renderer.root.findByProps({ testID: 'favourites' }).props.children,
  );
  expect(state.favourites).toHaveLength(2);
  expect(state.vendorA).toBe(true);
  expect(state.vendorB).toBe(true);
  expect(
    state.favourites.some(item => item.id === 'legacy-local-only-item'),
  ).toBe(false);
  await ReactTestRenderer.act(async () => renderer.unmount());

  getFavorites.mockResolvedValue({
    success: true,
    data: { favourites: serverFavorites },
  });
  let restoredRenderer;
  await ReactTestRenderer.act(async () => {
    restoredRenderer = ReactTestRenderer.create(
      <AppUIProvider>
        <FavoritesSnapshotProbe />
      </AppUIProvider>,
    );
    await new Promise(resolve => setTimeout(resolve, 15));
  });
  const restored = JSON.parse(
    restoredRenderer.root.findByProps({ testID: 'favorites-snapshot' }).props
      .children,
  );
  expect(restored.customerId).toBe('favorites-user');
  expect(restored.favourites).toHaveLength(2);
  expect(restored.favourites.some(item => item.vendorId === 'vendor-b')).toBe(
    true,
  );
  await ReactTestRenderer.act(async () => restoredRenderer.unmount());
});

function AddressIsolationProbe() {
  const { customerId, selectedAddress, locationCoords, favourites } = useAppUI();
  return (
    <Text testID="address-state">
      {JSON.stringify({ customerId, selectedAddress, locationCoords, favourites })}
    </Text>
  );
}

test('hydrates delivery addresses only for the authenticated customer', async () => {
  mockStorage.clear();
  mockStorage.set('customerToken', 'token-a');
  mockStorage.set(
    '@foodmitra/selected-delivery-address',
    JSON.stringify({ _id: 'legacy-device-address', addressLine: 'Old address' }),
  );
  getCustomerProfile.mockImplementation(async () => ({
    data: {
      customer: {
        _id: mockStorage.get('customerToken') === 'token-a' ? 'user-a' : 'user-b',
      },
    },
  }));
  getAddresses.mockImplementation(async () => ({
    data:
      mockStorage.get('customerToken') === 'token-a'
        ? [
            {
              _id: 'address-a',
              addressLine: 'A street',
              isDefault: true,
              location: { type: 'Point', coordinates: [77.1, 28.6] },
            },
          ]
        : [],
  }));
  getFavorites.mockImplementation(async () => ({
    success: true,
    data: {
      favourites:
        mockStorage.get('customerToken') === 'token-a'
          ? [
              {
                itemId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
                vendorId: 'vendor-a',
                vendorType: 'vendor',
                favoriteType: 'dish',
              },
            ]
          : [
              {
                itemId: 'bbbbbbbbbbbbbbbbbbbbbbbb',
                vendorId: 'vendor-b',
                vendorType: 'vendor',
                favoriteType: 'dish',
              },
            ],
    },
  }));

  let renderer;
  const waitForSession = () => new Promise(resolve => setTimeout(resolve, 10));
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AppUIProvider>
        <AddressIsolationProbe />
      </AppUIProvider>,
    );
    await waitForSession();
  });

  const readState = () =>
    JSON.parse(
      renderer.root.findByProps({ testID: 'address-state' }).props.children,
    );
  expect(readState().customerId).toBe('user-a');
  expect(readState().selectedAddress._id).toBe('address-a');
  expect(readState().favourites[0].vendorId).toBe('vendor-a');
  expect(mockStorage.has('@foodmitra/selected-delivery-address:user-a')).toBe(
    true,
  );

  await ReactTestRenderer.act(async () => {
    await setCustomerToken('token-b');
    await waitForSession();
  });
  expect(readState()).toMatchObject({
    customerId: 'user-b',
    selectedAddress: null,
    locationCoords: null,
  });
  expect(readState().favourites[0].vendorId).toBe('vendor-b');

  await ReactTestRenderer.act(async () => {
    await setCustomerToken('token-a');
    await waitForSession();
  });
  expect(readState().selectedAddress._id).toBe('address-a');
  expect(readState().favourites[0].vendorId).toBe('vendor-a');

  await ReactTestRenderer.act(async () => {
    await removeCustomerToken();
    await waitForSession();
  });
  expect(readState()).toMatchObject({
    customerId: null,
    selectedAddress: null,
    locationCoords: null,
    favourites: [],
  });

  await ReactTestRenderer.act(async () => {
    renderer.unmount();
  });
});

test('restores a customer-scoped address while the server address request is pending', async () => {
  mockStorage.clear();
  mockStorage.set('customerToken', 'token-cache');
  mockStorage.set(
    '@foodmitra/selected-delivery-address:user-cache',
    JSON.stringify({
      _id: 'cached-address',
      label: 'Home',
      addressLine: 'Cached street',
      location: { type: 'Point', coordinates: [77.2, 28.7] },
    }),
  );
  mockStorage.set(
    '@foodmitra/location-coordinates:user-cache',
    JSON.stringify({ lat: 18.5, lng: 73.8 }),
  );
  getCustomerProfile.mockResolvedValue({
    data: { customer: { _id: 'user-cache' } },
  });

  let rejectAddresses;
  getAddresses.mockReturnValue(
    new Promise((_, reject) => {
      rejectAddresses = reject;
    }),
  );

  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  let renderer;
  const waitForSession = () => new Promise(resolve => setTimeout(resolve, 10));

  try {
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <AppUIProvider>
          <AddressIsolationProbe />
        </AppUIProvider>,
      );
      await waitForSession();
    });

    const readState = () =>
      JSON.parse(
        renderer.root.findByProps({ testID: 'address-state' }).props.children,
      );
    expect(readState()).toMatchObject({
      customerId: 'user-cache',
      selectedAddress: { _id: 'cached-address' },
      locationCoords: { lat: 28.7, lng: 77.2 },
    });
    expect(
      JSON.parse(
        mockStorage.get('@foodmitra/location-coordinates:user-cache'),
      ),
    ).toEqual({ lat: 28.7, lng: 77.2 });

    await ReactTestRenderer.act(async () => {
      rejectAddresses(new Error('offline'));
      await waitForSession();
    });

    expect(readState().selectedAddress._id).toBe('cached-address');
    await ReactTestRenderer.act(async () => renderer.unmount());
  } finally {
    warn.mockRestore();
  }
});

function AddressSelectionProbe() {
  const {
    customerId,
    isAddressReady,
    locationCoords,
    selectedAddress,
    setSelectedAddress,
  } = useAppUI();

  React.useEffect(() => {
    if (customerId && isAddressReady) {
      setSelectedAddress({
        _id: 'address-without-pin',
        label: 'Work',
        addressLine: 'Address without map pin',
      });
    }
  }, [customerId, isAddressReady, setSelectedAddress]);

  return (
    <Text testID="selected-address">
      {JSON.stringify({ locationCoords, selectedAddress })}
    </Text>
  );
}

test('clears stale coordinates when selecting an address without a map pin', async () => {
  mockStorage.clear();
  mockStorage.set('customerToken', 'token-with-pin');
  getCustomerProfile.mockResolvedValue({
    data: { customer: { _id: 'user-with-pin' } },
  });
  getAddresses.mockResolvedValue({
    data: [
      {
        _id: 'address-with-pin',
        isDefault: true,
        location: { type: 'Point', coordinates: [77.1, 28.6] },
      },
    ],
  });

  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AppUIProvider>
        <AddressSelectionProbe />
      </AppUIProvider>,
    );
    await new Promise(resolve => setTimeout(resolve, 15));
  });

  const state = JSON.parse(
    renderer.root.findByProps({ testID: 'selected-address' }).props.children,
  );
  expect(state.selectedAddress._id).toBe('address-without-pin');
  expect(state.locationCoords).toBeNull();
  expect(
    mockStorage.has('@foodmitra/location-coordinates:user-with-pin'),
  ).toBe(false);
  await ReactTestRenderer.act(async () => renderer.unmount());
});

function CurrentLocationProbe({ selectCurrentLocation }) {
  const {
    customerId,
    isAddressReady,
    locationCoords,
    locationLabel,
    selectedAddress,
    setCurrentLocation,
  } = useAppUI();
  const selectedRef = React.useRef(false);

  React.useEffect(() => {
    if (customerId && isAddressReady && selectCurrentLocation && !selectedRef.current) {
      selectedRef.current = true;
      setCurrentLocation({
        lat: 37.7749,
        lng: -122.4194,
        label: 'San Francisco',
      });
    }
  }, [customerId, isAddressReady, selectCurrentLocation, setCurrentLocation]);

  return (
    <Text testID="current-location-state">
      {JSON.stringify({ locationCoords, locationLabel, selectedAddress })}
    </Text>
  );
}

test('persists current-location selection and restores it without choosing a saved default', async () => {
  mockStorage.clear();
  mockStorage.set('customerToken', 'token-current-location');
  getCustomerProfile.mockResolvedValue({
    data: { customer: { _id: 'user-current-location' } },
  });
  getAddresses.mockResolvedValue({
    data: [
      {
        _id: 'default-address',
        isDefault: true,
        location: { type: 'Point', coordinates: [-122.4, 37.7] },
      },
    ],
  });

  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AppUIProvider>
        <CurrentLocationProbe selectCurrentLocation />
      </AppUIProvider>,
    );
    await new Promise(resolve => setTimeout(resolve, 15));
  });
  await ReactTestRenderer.act(async () => renderer.unmount());

  expect(
    mockStorage.get('@foodmitra/location-label:user-current-location'),
  ).toBe('San Francisco');
  expect(
    JSON.parse(
      mockStorage.get('@foodmitra/location-coordinates:user-current-location'),
    ),
  ).toEqual({ lat: 37.7749, lng: -122.4194 });

  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AppUIProvider>
        <CurrentLocationProbe selectCurrentLocation={false} />
      </AppUIProvider>,
    );
    await new Promise(resolve => setTimeout(resolve, 15));
  });
  const restored = JSON.parse(
    renderer.root.findByProps({ testID: 'current-location-state' }).props
      .children,
  );
  expect(restored).toMatchObject({
    locationCoords: { lat: 37.7749, lng: -122.4194 },
    locationLabel: 'San Francisco',
    selectedAddress: null,
  });
  await ReactTestRenderer.act(async () => renderer.unmount());
});
