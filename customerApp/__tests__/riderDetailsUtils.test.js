import {
  getDialablePhone,
  getRiderAssignmentKey,
  getRiderDisplayName,
} from '../src/utils/riderDetailsUtils';

test('validates and normalizes authorized rider phone numbers', () => {
  expect(getDialablePhone('+91 98765 43210')).toBe('+919876543210');
  expect(getDialablePhone('9876543210')).toBe('9876543210');
  expect(getDialablePhone('call me')).toBeNull();
  expect(getDialablePhone('12')).toBeNull();
});

test('uses rider names only from actual rider objects', () => {
  expect(getRiderDisplayName({ firstName: 'Amit', lastName: 'Kumar' })).toBe(
    'Amit Kumar',
  );
  expect(getRiderDisplayName({ name: '  Priya Singh  ' })).toBe(
    'Priya Singh',
  );
  expect(getRiderDisplayName(null)).toBe('Delivery partner');
});

test('deduplicates assignment events by event or order and rider identity', () => {
  expect(
    getRiderAssignmentKey({
      eventId: 'assignment-event-1',
      rider: { id: 'rider-1' },
    }),
  ).toBe('assignment-event-1');
  expect(
    getRiderAssignmentKey({
      parentOrderId: 'parent-1',
      rider: { id: 'rider-2' },
    }),
  ).toBe('rider-assignment:parent-1:rider-2');
  expect(getRiderAssignmentKey({})).toBeNull();
});
