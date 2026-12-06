import {getApps} from '@react-native-firebase/app';
import messaging from '@react-native-firebase/messaging';

let warnedMissingDefaultApp = false;

export const getFirebaseMessaging = () => {
  try {
    const hasDefaultApp = getApps().some(app => app.name === '[DEFAULT]');
    if (!hasDefaultApp) {
      if (!warnedMissingDefaultApp) {
        console.warn(
          'Firebase Messaging is disabled: native default Firebase app is not configured.',
        );
        warnedMissingDefaultApp = true;
      }
      return null;
    }

    return messaging();
  } catch (error) {
    if (!warnedMissingDefaultApp) {
      console.warn('Firebase Messaging is unavailable in this build.', error);
      warnedMissingDefaultApp = true;
    }
    return null;
  }
};
