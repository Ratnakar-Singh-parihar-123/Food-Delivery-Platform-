import React from 'react';
import { expect, jest, test } from '@jest/globals';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { AppUIProvider, useAppUI } from '../src/context/AppUIContext';
import { getAddresses, getCustomerProfile } from '../src/api/customerApi';
import {
  removeCustomerToken,
  setCustomerToken,
} from '../src/utils/authStorage';

jest.mock('../src/api/customerApi', () => ({
  getAddresses: jest.fn(),
  getCustomerProfile: jest.fn(),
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
  const { isReady, favourites, toggleFavourite, isFavourite } = useAppUI();

  React.useEffect(() => {
    if (isReady) {
      toggleFavourite({
        id: 'dish-1',
        vendorId: 'vendor-b',
        vendorType: 'vendor',
      });
    }
  }, [isReady, toggleFavourite]);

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

test('hydrates favourites without stored orders and scopes identical IDs by vendor', async () => {
  mockStorage.delete('@khaoji/orders');
  mockStorage.set(
    '@foodmitra/favourites',
    JSON.stringify([
      {
        id: 'dish-1',
        vendorId: 'vendor-a',
        vendorType: 'vendor',
      },
      {
        id: 'dish-1',
        vendorId: 'vendor-a',
        vendorType: 'vendor',
      },
    ]),
  );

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
  await ReactTestRenderer.act(async () => renderer.unmount());
});

function AddressIsolationProbe() {
  const { customerId, selectedAddress, locationCoords } = useAppUI();
  return (
    <Text testID="address-state">
      {JSON.stringify({ customerId, selectedAddress, locationCoords })}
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

  await ReactTestRenderer.act(async () => {
    await setCustomerToken('token-a');
    await waitForSession();
  });
  expect(readState().selectedAddress._id).toBe('address-a');

  await ReactTestRenderer.act(async () => {
    await removeCustomerToken();
    await waitForSession();
  });
  expect(readState()).toMatchObject({
    customerId: null,
    selectedAddress: null,
    locationCoords: null,
  });

  await ReactTestRenderer.act(async () => {
    renderer.unmount();
  });
});
