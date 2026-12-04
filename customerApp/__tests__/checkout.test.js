const mockStorage = new Map();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async key => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key, value) => mockStorage.set(key, value)),
  removeItem: jest.fn(async key => mockStorage.delete(key)),
}));

const {
  buildOrderPayload,
  getOrCreateCheckoutAttempt,
  groupCartItemsByVendor,
  saveCheckoutAttempt,
} = require('../src/payments/checkout');

const deliveryAddress = {
  fullName: 'Customer',
  phone: '9999999999',
  addressLine: '1 Market Road',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
  latitude: 18.52,
  longitude: 73.85,
};

beforeEach(() => mockStorage.clear());

test('groups vendor and Tiffin House items without trusting client prices', () => {
  const payload = buildOrderPayload({
    items: [
      {
        id: 'vendor-product',
        vendorId: 'vendor-1',
        vendorType: 'vendor',
        price: 250,
        quantity: 2,
      },
      {
        id: 'tiffin-product',
        tiffinHouse: 'house-1',
        price: 90,
      },
    ],
    deliveryAddress,
    paymentMethod: 'upi',
  });

  expect(payload.vendors).toEqual([
    {
      vendorId: 'vendor-1',
      vendorType: 'vendor',
      items: [{ productId: 'vendor-product', quantity: 2 }],
    },
    {
      vendorId: 'house-1',
      vendorType: 'tiffinHouse',
      items: [{ productId: 'tiffin-product', quantity: 1 }],
    },
  ]);
  expect(JSON.stringify(payload)).not.toContain('"price"');
});

test('supports the legacy single-vendor fallback', () => {
  expect(
    groupCartItemsByVendor([{ id: 'item-1', quantity: 1 }], 'vendor-1'),
  ).toEqual([
    {
      vendorId: 'vendor-1',
      vendorType: 'vendor',
      items: [{ productId: 'item-1', quantity: 1 }],
    },
  ]);
});

test('includes an explicit coupon code in the backend payload', () => {
  const payload = buildOrderPayload({
    items: [{ id: 'item-1', vendorId: 'vendor-1' }],
    deliveryAddress,
    paymentMethod: 'upi',
    couponCode: ' welcome10 ',
  });

  expect(payload.couponCode).toBe('WELCOME10');
});

test('reuses an idempotency key and blocks a changed cart during an active checkout', async () => {
  const payload = buildOrderPayload({
    items: [{ id: 'item-1', vendorId: 'vendor-1' }],
    deliveryAddress,
    paymentMethod: 'cash',
  });
  const firstAttempt = await getOrCreateCheckoutAttempt(payload);
  const retryAttempt = await getOrCreateCheckoutAttempt(payload);
  expect(retryAttempt.idempotencyKey).toBe(firstAttempt.idempotencyKey);

  firstAttempt.orderCreationStarted = true;
  await saveCheckoutAttempt(firstAttempt);

  const changedPayload = buildOrderPayload({
    ...payload,
    items: [{ id: 'item-2', vendorId: 'vendor-1' }],
  });
  await expect(getOrCreateCheckoutAttempt(changedPayload)).rejects.toThrow(
    'A previous checkout still needs reconciliation.',
  );
});

test('generates valid COD payload and stores cash payment method', () => {
  const payload = buildOrderPayload({
    items: [
      { id: 'tiffin-1', tiffinHouse: 'house-1', price: 100, quantity: 1 },
      { id: 'tiffin-2', tiffinHouse: 'house-2', price: 120, quantity: 2 },
    ],
    deliveryAddress,
    paymentMethod: 'cash',
  });

  expect(payload.paymentMethod).toBe('cash');
  expect(payload.vendors).toHaveLength(2);
  expect(payload.vendors[0].vendorType).toBe('tiffinHouse');
  expect(payload.vendors[1].vendorType).toBe('tiffinHouse');
});

test('throws on missing or invalid delivery address', () => {
  expect(() =>
    buildOrderPayload({
      items: [{ id: 'item-1', vendorId: 'vendor-1' }],
      deliveryAddress: { ...deliveryAddress, phone: '' },
      paymentMethod: 'cash',
    }),
  ).toThrow('Delivery address must include contact details and a valid map location.');

  expect(() =>
    buildOrderPayload({
      items: [{ id: 'item-1', vendorId: 'vendor-1' }],
      deliveryAddress: { ...deliveryAddress, latitude: 0, longitude: 0 },
      paymentMethod: 'cash',
    }),
  ).toThrow('Delivery address must include contact details and a valid map location.');
});

test('automatically clears stale attempts after 15 minutes', async () => {
  const staleAttempt = {
    fingerprint: 'stale-fingerprint',
    idempotencyKey: 'stale-key',
    orderCreationStarted: true,
    createdAt: Date.now() - 16 * 60 * 1000, // 16 minutes old
  };
  mockStorage.set('@foodmitra/checkout-attempt', JSON.stringify(staleAttempt));

  const payload = buildOrderPayload({
    items: [{ id: 'item-new', vendorId: 'vendor-1' }],
    deliveryAddress,
    paymentMethod: 'cash',
  });

  // Does not throw because previous attempt was expired/stale!
  const newAttempt = await getOrCreateCheckoutAttempt(payload);
  expect(newAttempt.idempotencyKey).not.toBe('stale-key');
});
