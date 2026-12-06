const mockGetApps = jest.fn();
const mockMessaging = jest.fn();

jest.mock('@react-native-firebase/app', () => ({
  getApps: () => mockGetApps(),
}));

jest.mock('@react-native-firebase/messaging', () => ({
  __esModule: true,
  default: () => mockMessaging(),
}));

import {getFirebaseMessaging} from '../src/services/firebaseMessaging';

describe('optional Firebase Messaging setup', () => {
  beforeEach(() => {
    mockGetApps.mockReset();
    mockMessaging.mockReset();
  });

  test('does not invoke Messaging when the native default app is missing', () => {
    mockGetApps.mockReturnValue([]);
    expect(getFirebaseMessaging()).toBeNull();
    expect(mockMessaging).not.toHaveBeenCalled();
  });

  test('returns Messaging when a native default app is configured', () => {
    const firebaseMessaging = {getToken: jest.fn()};
    mockGetApps.mockReturnValue([{name: '[DEFAULT]'}]);
    mockMessaging.mockReturnValue(firebaseMessaging);
    expect(getFirebaseMessaging()).toBe(firebaseMessaging);
    expect(mockMessaging).toHaveBeenCalledTimes(1);
  });
});
