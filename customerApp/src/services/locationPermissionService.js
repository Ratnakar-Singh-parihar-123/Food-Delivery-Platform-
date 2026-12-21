import { Alert, Linking, Platform } from 'react-native';
import {
  checkMultiple,
  PERMISSIONS,
  requestMultiple,
  RESULTS,
} from 'react-native-permissions';

const getForegroundPermissions = platform =>
  platform === 'ios'
    ? [PERMISSIONS.IOS.LOCATION_WHEN_IN_USE]
    : [
        PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION,
        PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION,
      ];

export async function getForegroundLocationPermissionStatus(
  platform = Platform.OS,
) {
  const foregroundPermissions = getForegroundPermissions(platform);
  const statuses = await checkMultiple(foregroundPermissions);
  const values = Object.values(statuses);
  if (values.includes(RESULTS.GRANTED)) return RESULTS.GRANTED;
  if (values.includes(RESULTS.DENIED)) return RESULTS.DENIED;
  if (values.includes(RESULTS.BLOCKED)) return RESULTS.BLOCKED;
  return RESULTS.UNAVAILABLE;
}

export async function requestForegroundLocationPermission(
  platform = Platform.OS,
) {
  const foregroundPermissions = getForegroundPermissions(platform);
  const statuses = await checkMultiple(foregroundPermissions);
  if (Object.values(statuses).includes(RESULTS.GRANTED)) return true;

  const requestable = foregroundPermissions.filter(
    permission => statuses[permission] === RESULTS.DENIED,
  );
  if (requestable.length) {
    const requested = await requestMultiple(requestable);
    if (Object.values(requested).includes(RESULTS.GRANTED)) return true;
  }

  const finalStatuses = await checkMultiple(foregroundPermissions);
  if (Object.values(finalStatuses).includes(RESULTS.BLOCKED)) {
    Alert.alert(
      'Location Permission',
      'Please enable location from settings to discover kitchens near you.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ],
    );
  }
  return Object.values(finalStatuses).includes(RESULTS.GRANTED);
}
