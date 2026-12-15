import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  hasPermission,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
} from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  registerCustomerPushToken,
  removeCustomerPushToken,
} from '../api/customerApi';
import { getCustomerToken } from '../utils/authStorage';
import { navigateFromNotification } from '../navigation/navigationService';

const requestNotificationPermission = async client => {
  if (Platform.OS === 'android') {
    if (Number(Platform.Version) < 33) return true;
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }

  const status = await requestPermission(client);
  return (
    status === AuthorizationStatus.AUTHORIZED ||
    status === AuthorizationStatus.PROVISIONAL
  );
};

const hasNotificationPermission = async client => {
  if (Platform.OS === 'android') {
    if (Number(Platform.Version) < 33) return true;
    return PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
  }
  const status = await hasPermission(client);
  return (
    status === AuthorizationStatus.AUTHORIZED ||
    status === AuthorizationStatus.PROVISIONAL
  );
};

const registerCurrentToken = async token => {
  if (!(await getCustomerToken())) return;
  try {
    await registerCustomerPushToken(token);
  } catch (error) {
    console.warn(
      'Unable to register customer push token:',
      error?.response?.status || 'network error',
    );
  }
};

export const initializeCustomerMessaging = async onForegroundMessage => {
  if (!(await getCustomerToken())) return () => {};
  let stage = 'notification permission request';
  let unsubscribeTokenRefresh;
  let unsubscribeMessage;
  let unsubscribeNotificationOpen;
  try {
    stage = 'Firebase Messaging module initialization';
    const client = getMessaging();
    stage = 'notification permission request';
    const permitted = await requestNotificationPermission(client);
    if (!permitted) return () => {};

    stage = 'FCM token retrieval';
    const token = await getToken(client);
    if (token) await registerCurrentToken(token);

    stage = 'message listener registration';
    unsubscribeTokenRefresh = onTokenRefresh(client, nextToken => {
      registerCurrentToken(nextToken).catch(error => {
        console.warn(
          'Unable to register refreshed push token:',
          error?.response?.status || 'network error',
        );
      });
    });
    unsubscribeMessage = onMessage(client, onForegroundMessage);
    unsubscribeNotificationOpen = onNotificationOpenedApp(
      client,
      remoteMessage => navigateFromNotification(remoteMessage?.data),
    );

    stage = 'initial notification lookup';
    const initialNotification = await getInitialNotification(client);
    if (initialNotification?.data) {
      navigateFromNotification(initialNotification.data);
    }
  } catch (error) {
    unsubscribeTokenRefresh?.();
    unsubscribeMessage?.();
    unsubscribeNotificationOpen?.();
    const detail = error?.message ? `: ${error.message}` : '';
    throw new Error(`Firebase Messaging ${stage} failed${detail}`);
  }

  return () => {
    unsubscribeTokenRefresh();
    unsubscribeMessage();
    unsubscribeNotificationOpen();
  };
};

export const refreshCustomerPushTokenRegistration = async () => {
  if (!(await getCustomerToken())) return;
  const client = getMessaging();
  if (!(await hasNotificationPermission(client))) return;
  const token = await getToken(client);
  if (token) await registerCurrentToken(token);
};

export const unregisterCustomerMessaging = async () => {
  try {
    const client = getMessaging();
    const token = await getToken(client);
    if (token && (await getCustomerToken())) {
      await removeCustomerPushToken(token);
    }
  } catch (error) {
    console.warn(
      'Unable to unregister customer push token:',
      error?.response?.status || 'network error',
    );
  }
  try {
    await deleteToken(getMessaging());
  } catch {
    console.warn('Unable to delete local customer push token.');
  }
};
