import { expect, test } from '@jest/globals';
import { getPaymentMethodLabel } from '../src/utils/paymentDisplay';

test('uses COD as the customer-facing cash payment label', () => {
  expect(getPaymentMethodLabel('cash')).toBe('COD');
  expect(getPaymentMethodLabel('upi')).toBe('UPI');
});
