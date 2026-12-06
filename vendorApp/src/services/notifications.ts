import {Alert} from 'react-native';
import type {FirebaseMessagingTypes} from '@react-native-firebase/messaging';

const presentedKeys = new Set<string>();

export const notifications = {
  presentForeground(remoteMessage: FirebaseMessagingTypes.RemoteMessage, navigationRef?: any) {
    const key =
      remoteMessage.messageId ||
      (remoteMessage.data?.dedupeKey as string) ||
      `${remoteMessage.sentTime || Date.now()}`;
    if (presentedKeys.has(key)) return;
    presentedKeys.add(key);
    if (presentedKeys.size > 100) {
      const oldest = presentedKeys.values().next().value;
      if (oldest) presentedKeys.delete(oldest);
    }
    const title =
      remoteMessage.notification?.title ||
      (remoteMessage.data?.title as string) ||
      'FoodMitra Vendor';
    const body =
      remoteMessage.notification?.body ||
      (remoteMessage.data?.body as string) ||
      'You have a new vendor update.';
    const hasOrder = Boolean(
      remoteMessage.data?.orderId ||
      remoteMessage.data?.order_id ||
      remoteMessage.data?.subOrderId,
    );
    Alert.alert(
      title,
      body,
      hasOrder && navigationRef
        ? [
            {text: 'Dismiss', style: 'cancel'},
            {text: 'Open order', onPress: () => notifications.navigateFromRemoteMessage(remoteMessage, navigationRef)},
          ]
        : [{text: 'OK'}],
    );
  },
  navigateFromRemoteMessage(
    remoteMessage: FirebaseMessagingTypes.RemoteMessage,
    navigationRef: any,
  ) {
    const orderId =
      remoteMessage.data?.orderId ||
      remoteMessage.data?.order_id ||
      remoteMessage.data?.subOrderId;
    if (orderId && navigationRef.isReady()) {
      navigationRef.navigate('OrderDetail', {orderId});
    }
  },
};
