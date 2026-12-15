import React from 'react';
import { expect, jest, test } from '@jest/globals';
import ReactTestRenderer from 'react-test-renderer';
import { Pressable, Text } from 'react-native';
import { getCustomerNotifications } from '../src/api/notificationsApi';
import { NotificationBadgeProvider, useNotificationBadge } from '../src/context/NotificationBadgeContext';
import { getCustomerToken } from '../src/utils/authStorage';

const mockSocketHandlers = new Map();

jest.mock('../src/api/notificationsApi', () => ({
  getCustomerNotifications: jest.fn(),
}));

jest.mock('../src/utils/authStorage', () => ({
  getCustomerToken: jest.fn(),
  subscribeToCustomerSession: jest.fn(() => jest.fn()),
}));

jest.mock('../src/services/firebaseMessaging', () => ({
  initializeCustomerMessaging: jest.fn().mockResolvedValue(jest.fn()),
  refreshCustomerPushTokenRegistration: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/services/socket', () => ({
  socket: {
    on: jest.fn((event, handler) => mockSocketHandlers.set(event, handler)),
    off: jest.fn(event => mockSocketHandlers.delete(event)),
  },
}));

function NotificationBadgeProbe() {
  const { unreadCount, markNotificationRead } = useNotificationBadge();
  return (
    <>
      <Text testID="unread-count">{unreadCount}</Text>
      <Pressable
        testID="mark-read"
        onPress={() => markNotificationRead('notification-1')}
      />
    </>
  );
}

test('keeps unread count in sync with paginated data and live notification events', async () => {
  getCustomerToken.mockResolvedValue('customer-token');
  getCustomerNotifications
    .mockResolvedValueOnce({
      data: {
        notifications: [
          {
            _id: 'notification-1',
            title: 'Order update',
            message: 'Your order is confirmed.',
            isRead: false,
          },
          {
            _id: 'notification-2',
            title: 'Offer',
            message: 'An offer is available.',
            isRead: true,
          },
        ],
        pagination: { pages: 2, total: 3 },
      },
    })
    .mockResolvedValueOnce({
      data: {
        notifications: [
          {
            _id: 'notification-3',
            title: 'Delivery update',
            message: 'Your order is on the way.',
            isRead: false,
          },
        ],
        pagination: { pages: 2, total: 3 },
      },
    });

  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <NotificationBadgeProvider>
        <NotificationBadgeProbe />
      </NotificationBadgeProvider>,
    );
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

  const getCount = () =>
    Number(renderer.root.findByProps({ testID: 'unread-count' }).props.children);
  expect(getCount()).toBe(2);
  expect(getCustomerNotifications).toHaveBeenCalledTimes(2);

  await ReactTestRenderer.act(async () => {
    mockSocketHandlers.get('notification:new')({
      _id: 'notification-4',
      title: 'New order update',
      message: 'Your order is ready.',
      isRead: false,
    });
  });
  expect(getCount()).toBe(3);

  await ReactTestRenderer.act(async () => {
    mockSocketHandlers.get('notification:new')({
      _id: 'notification-4',
      title: 'New order update',
      message: 'Your order is ready.',
      isRead: false,
    });
  });
  expect(getCount()).toBe(3);

  await ReactTestRenderer.act(async () => {
    renderer.root.findByProps({ testID: 'mark-read' }).props.onPress();
  });
  expect(getCount()).toBe(2);
  await ReactTestRenderer.act(async () => {
    renderer.unmount();
  });
});
