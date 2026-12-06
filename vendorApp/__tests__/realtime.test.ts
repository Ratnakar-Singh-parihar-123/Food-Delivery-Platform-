jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({
    on: jest.fn(),
    off: jest.fn(),
    disconnect: jest.fn(),
  })),
}));
jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: {AUTHORIZED: 1, PROVISIONAL: 2},
}));
jest.mock('../src/config/environment', () => ({
  SOCKET_URL: 'https://socket.foodmitra.test',
}));
jest.mock('../src/services/firebaseMessaging', () => ({
  getFirebaseMessaging: jest.fn(),
}));
jest.mock('../src/services/storage', () => ({
  getVendorToken: jest.fn(),
}));
jest.mock('../src/api/vendorApi', () => ({
  vendorApi: {patch: jest.fn()},
}));

import {io} from 'socket.io-client';
import {AuthorizationStatus} from '@react-native-firebase/messaging';
import {vendorApi} from '../src/api/vendorApi';
import {getVendorToken} from '../src/services/storage';
import {getFirebaseMessaging} from '../src/services/firebaseMessaging';
import {connectVendorRealtime, registerVendorPushToken, stopVendorPushTokenRefresh} from '../src/services/realtime';

const mockIo = io as jest.MockedFunction<typeof io>;
const mockGetToken = getVendorToken as jest.MockedFunction<typeof getVendorToken>;
const mockMessaging = getFirebaseMessaging as jest.MockedFunction<typeof getFirebaseMessaging>;
const mockVendorApi = vendorApi as jest.Mocked<typeof vendorApi>;

beforeEach(() => {
  jest.clearAllMocks();
});

test('connects with the vendor token and subscribes only to existing vendor events', async () => {
  mockGetToken.mockResolvedValue('vendor-session-token');
  const onOrder = jest.fn();
  const onNotification = jest.fn();

  const cleanup = await connectVendorRealtime(onOrder, onNotification);
  const socket = mockIo.mock.results[0].value;

  expect(mockIo).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({auth: {token: 'vendor-session-token'}}),
  );
  expect(socket.on).toHaveBeenCalledWith('order:new', onOrder);
  expect(socket.on).toHaveBeenCalledWith('order:updated', onOrder);
  expect(socket.on).toHaveBeenCalledWith('notification:new', onNotification);
  expect(socket.on).toHaveBeenCalledWith('connect', expect.any(Function));

  cleanup();
  expect(socket.off).toHaveBeenCalledWith('connect', expect.any(Function));
  expect(socket.off).toHaveBeenCalledWith('order:new', onOrder);
  expect(socket.off).toHaveBeenCalledWith('order:updated', onOrder);
  expect(socket.off).toHaveBeenCalledWith('notification:new', onNotification);
  expect(socket.disconnect).toHaveBeenCalledTimes(1);
});

test('does not open a socket without a stored vendor token', async () => {
  mockGetToken.mockResolvedValue(null);
  await connectVendorRealtime(jest.fn(), jest.fn());
  expect(mockIo).not.toHaveBeenCalled();
});

test('registers refreshed device tokens and stops listening when signed out', async () => {
  let refreshCallback: ((token: string) => void) | undefined;
  const unsubscribe = jest.fn();
  const onTokenRefresh = jest.fn((callback: (token: string) => void) => {
    refreshCallback = callback;
    return unsubscribe;
  });
  const messaging = {
    requestPermission: jest.fn().mockResolvedValue(AuthorizationStatus.AUTHORIZED),
    getToken: jest.fn().mockResolvedValue('push-token'),
    onTokenRefresh,
  };
  mockMessaging.mockReturnValue(messaging as any);
  mockVendorApi.patch.mockResolvedValue({} as any);

  await registerVendorPushToken();
  expect(mockVendorApi.patch).toHaveBeenCalledWith('/vendors/panel/device-token', {token: 'push-token'});
  refreshCallback?.('refreshed-token');
  expect(mockVendorApi.patch).toHaveBeenLastCalledWith('/vendors/panel/device-token', {token: 'refreshed-token'});

  stopVendorPushTokenRefresh();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});
