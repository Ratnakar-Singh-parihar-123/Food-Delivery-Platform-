import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOrderRoomAuthorized } from '../utils/orderRoomAuthorization.js';

test('customers may join their own parent and vendor order rooms only', () => {
  assert.equal(
    isOrderRoomAuthorized({
      userType: 'customer',
      userId: 'customer-1',
      order: { customer: 'customer-1' },
    }),
    true,
  );
  assert.equal(
    isOrderRoomAuthorized({
      userType: 'customer',
      userId: 'customer-1',
      parentOrder: { customer: 'customer-2' },
    }),
    false,
  );
});

test('vendor, tiffin-house, rider, and admin access is bound to the order', () => {
  assert.equal(
    isOrderRoomAuthorized({
      userType: 'vendor',
      userId: 'vendor-1',
      order: { vendor: 'vendor-1' },
    }),
    true,
  );
  assert.equal(
    isOrderRoomAuthorized({
      userType: 'houseTiffin',
      userId: 'house-1',
      order: { vendor: 'house-1' },
    }),
    true,
  );
  assert.equal(
    isOrderRoomAuthorized({
      userType: 'rider',
      userId: 'rider-1',
      order: { rider: 'rider-2' },
    }),
    false,
  );
  assert.equal(
    isOrderRoomAuthorized({
      userType: 'admin',
      userId: 'admin-1',
      order: { _id: 'order-1' },
    }),
    true,
  );
  assert.equal(
    isOrderRoomAuthorized({
      userType: 'customer',
      userId: 'customer-1',
      order: null,
      parentOrder: null,
    }),
    false,
  );
});
