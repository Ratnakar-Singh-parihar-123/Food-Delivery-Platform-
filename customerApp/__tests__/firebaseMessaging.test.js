import { PermissionsAndroid } from 'react-native';
import {
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
} from '@react-native-firebase/messaging';
import {
  registerCustomerPushToken,
  removeCustomerPushToken,
} from '../src/api/customerApi';
import {
  getCustomerToken,
} from '../src/utils/authStorage';
import { navigateFromNotification } from '../src/navigation/navigationService';
import {
  initializeCustomerMessaging,
  refreshCustomerPushTokenRegistration,
  unregisterCustomerMessaging,
} from '../src/services/firebaseMessaging';

jest.mock('react-native', () => {
  return {
    Platform: { OS: 'android', Version: 36 },
    PermissionsAndroid: {
      PERMISSIONS: { POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS' },
      RESULTS: { GRANTED: 'granted' },
      check: jest.fn(),
      request: jest.fn(),
    },
  };
});

jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
  deleteToken: jest.fn(),
  getInitialNotification: jest.fn(),
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(),
  onMessage: jest.fn(() => jest.fn()),
  onNotificationOpenedApp: jest.fn(() => jest.fn()),
  onTokenRefresh: jest.fn(() => jest.fn()),
  requestPermission: jest.fn(),
}));

jest.mock('../src/api/customerApi', () => ({
  registerCustomerPushToken: jest.fn(),
  removeCustomerPushToken: jest.fn(),
}));

jest.mock('../src/utils/authStorage', () => ({
  getCustomerToken: jest.fn(),
}));

jest.mock('../src/navigation/navigationService', () => ({
  navigateFromNotification: jest.fn(),
}));

describe('customer Firebase Messaging lifecycle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getCustomerToken.mockResolvedValue('customer-auth-token');
    getToken.mockResolvedValue('test-fcm-registration-token');
    PermissionsAndroid.request.mockResolvedValue(
      PermissionsAndroid.RESULTS.GRANTED,
    );
    PermissionsAndroid.check.mockResolvedValue(true);
    getInitialNotification.mockResolvedValue(null);
    onMessage.mockReturnValue(jest.fn());
    onNotificationOpenedApp.mockReturnValue(jest.fn());
    onTokenRefresh.mockReturnValue(jest.fn());
  });

  it('registers tokens and handles foreground, refreshed, background-open and terminated-open messages', async () => {
    const foregroundCallback = jest.fn();
    getInitialNotification.mockResolvedValue({
      data: { relatedEntityType: 'order', relatedEntityId: 'order-1' },
    });

    const cleanup = await initializeCustomerMessaging(foregroundCallback);

    expect(PermissionsAndroid.request).toHaveBeenCalledWith(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    expect(getMessaging).toHaveBeenCalledTimes(1);
    expect(getToken).toHaveBeenCalledWith({});
    expect(registerCustomerPushToken).toHaveBeenCalledWith(
      'test-fcm-registration-token',
    );
    expect(navigateFromNotification).toHaveBeenCalledWith({
      relatedEntityType: 'order',
      relatedEntityId: 'order-1',
    });

    const foregroundHandler = onMessage.mock.calls[0][1];
    const foregroundMessage = { notification: { title: 'Order update' } };
    foregroundHandler(foregroundMessage);
    expect(foregroundCallback).toHaveBeenCalledWith(foregroundMessage);

    const openedHandler = onNotificationOpenedApp.mock.calls[0][1];
    openedHandler({ data: { type: 'promotion' } });
    expect(navigateFromNotification).toHaveBeenCalledWith({ type: 'promotion' });

    const tokenRefreshHandler = onTokenRefresh.mock.calls[0][1];
    tokenRefreshHandler('refreshed-fcm-registration-token');
    await Promise.resolve();
    expect(registerCustomerPushToken).toHaveBeenLastCalledWith(
      'refreshed-fcm-registration-token',
    );

    cleanup();
  });

  it('does not request permission or tokens without a customer session', async () => {
    getCustomerToken.mockResolvedValue(null);

    const cleanup = await initializeCustomerMessaging(jest.fn());

    expect(PermissionsAndroid.request).not.toHaveBeenCalled();
    expect(getToken).not.toHaveBeenCalled();
    expect(registerCustomerPushToken).not.toHaveBeenCalled();
    cleanup();
  });

  it('refreshes registered tokens and removes them on logout', async () => {
    await refreshCustomerPushTokenRegistration();
    expect(PermissionsAndroid.check).toHaveBeenCalledWith(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    expect(registerCustomerPushToken).toHaveBeenCalledWith(
      'test-fcm-registration-token',
    );

    await unregisterCustomerMessaging();
    expect(removeCustomerPushToken).toHaveBeenCalledWith(
      'test-fcm-registration-token',
    );
    expect(deleteToken).toHaveBeenCalledWith({});
  });
});
