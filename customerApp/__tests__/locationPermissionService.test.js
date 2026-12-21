import { Alert } from 'react-native';
import {
  checkMultiple,
  PERMISSIONS,
  requestMultiple,
  RESULTS,
} from 'react-native-permissions';
import {
  getForegroundLocationPermissionStatus,
  requestForegroundLocationPermission,
} from '../src/services/locationPermissionService';

jest.mock('react-native-permissions', () => ({
  PERMISSIONS: {
    IOS: { LOCATION_WHEN_IN_USE: 'ios.location.whenInUse' },
    ANDROID: {
      ACCESS_FINE_LOCATION: 'android.location.fine',
      ACCESS_COARSE_LOCATION: 'android.location.coarse',
    },
  },
  RESULTS: {
    GRANTED: 'granted',
    DENIED: 'denied',
    BLOCKED: 'blocked',
    UNAVAILABLE: 'unavailable',
  },
  checkMultiple: jest.fn(),
  requestMultiple: jest.fn(),
}));

describe('foreground location permissions', () => {
  let alertSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it('accepts an existing Android coarse grant without requesting again', async () => {
    checkMultiple.mockResolvedValue({
      [PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION]: RESULTS.DENIED,
      [PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION]: RESULTS.GRANTED,
    });

    await expect(getForegroundLocationPermissionStatus('android')).resolves.toBe(
      RESULTS.GRANTED,
    );
    await expect(requestForegroundLocationPermission('android')).resolves.toBe(
      true,
    );
    expect(requestMultiple).not.toHaveBeenCalled();
  });

  it('requests denied foreground permissions and accepts approximate location', async () => {
    checkMultiple.mockResolvedValue({
      [PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION]: RESULTS.DENIED,
      [PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION]: RESULTS.DENIED,
    });
    requestMultiple.mockResolvedValue({
      [PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION]: RESULTS.GRANTED,
    });

    await expect(requestForegroundLocationPermission('android')).resolves.toBe(
      true,
    );
    expect(requestMultiple).toHaveBeenCalledWith([
      PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION,
      PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION,
    ]);
  });

  it('does not request again after the permission is permanently blocked', async () => {
    checkMultiple.mockResolvedValue({
      [PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION]: RESULTS.BLOCKED,
      [PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION]: RESULTS.BLOCKED,
    });

    await expect(requestForegroundLocationPermission('android')).resolves.toBe(
      false,
    );
    expect(requestMultiple).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith(
      'Location Permission',
      expect.any(String),
      expect.arrayContaining([
        expect.objectContaining({ text: 'Open Settings' }),
      ]),
    );
  });
});
