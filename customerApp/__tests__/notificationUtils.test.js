import {
  getNotificationNavigationTarget,
  normalizeCustomerNotification,
} from '../src/utils/notificationUtils';

describe('normalizeCustomerNotification', () => {
  it('uses the server id and trims display fields', () => {
    expect(
      normalizeCustomerNotification({
        id: ' notification-1 ',
        title: '  Order update  ',
        message: '  Your order is confirmed.  ',
        isRead: false,
      }),
    ).toEqual({
      id: ' notification-1 ',
      _id: 'notification-1',
      title: 'Order update',
      message: 'Your order is confirmed.',
      isRead: false,
    });
  });

  it.each([
    null,
    [],
    {},
    { _id: 'id-1', title: 'Title' },
    { _id: 'id-1', title: ' ', message: 'Message' },
    { _id: 'id-1', title: 'Title', message: 42 },
  ])('rejects malformed notification payloads: %p', payload => {
    expect(normalizeCustomerNotification(payload)).toBeNull();
  });
});

describe('getNotificationNavigationTarget', () => {
  it('opens the matching order tracking screen for order notifications', () => {
    expect(
      getNotificationNavigationTarget({
        relatedEntityType: 'order',
        relatedEntityId: 'order-1',
      }),
    ).toEqual({
      name: 'TrackOrder',
      params: { order: { _id: 'order-1' } },
    });
  });

  it('opens the notification inbox for other notifications', () => {
    expect(getNotificationNavigationTarget({ type: 'promotion' })).toEqual({
      name: 'Notifications',
      params: undefined,
    });
  });
});
