import {io, Socket} from 'socket.io-client';
import {AuthorizationStatus} from '@react-native-firebase/messaging';
import {SOCKET_URL} from '../config/environment';
import {getVendorToken} from './storage';
import {vendorApi} from '../api/vendorApi';
import {getFirebaseMessaging} from './firebaseMessaging';

let socket: Socket | null = null;
let unsubscribeTokenRefresh: (() => void) | null = null;

export const connectVendorRealtime = async (
  onOrder: (payload: any) => void,
  onNotification: (payload: any) => void,
) => {
  const token = await getVendorToken();
  if (!token) return () => {};
  socket?.disconnect();
  const activeSocket = io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
    auth: {token},
  });
  const refreshAfterConnect = () => onOrder(undefined);
  socket = activeSocket;
  activeSocket.on('connect', refreshAfterConnect);
  activeSocket.on('order:new', onOrder);
  activeSocket.on('order:updated', onOrder);
  activeSocket.on('notification:new', onNotification);
  return () => {
    activeSocket.off('connect', refreshAfterConnect);
    activeSocket.off('order:new', onOrder);
    activeSocket.off('order:updated', onOrder);
    activeSocket.off('notification:new', onNotification);
    activeSocket.disconnect();
    if (socket === activeSocket) socket = null;
  };
};

export const registerVendorPushToken = async () => {
  const firebaseMessaging = getFirebaseMessaging();
  if (!firebaseMessaging) return null;

  const permission = await firebaseMessaging.requestPermission();
  if (
    permission !== AuthorizationStatus.AUTHORIZED &&
    permission !== AuthorizationStatus.PROVISIONAL
  ) {
    return null;
  }
  const token = await firebaseMessaging.getToken();
  if (!token) return null;
  await vendorApi.patch('/vendors/panel/device-token', {token});
  unsubscribeTokenRefresh?.();
  unsubscribeTokenRefresh = firebaseMessaging.onTokenRefresh(nextToken => {
    vendorApi.patch('/vendors/panel/device-token', {token: nextToken}).catch(error => {
      console.warn('Unable to register refreshed vendor push token.', error);
    });
  });
  return token;
};

export const stopVendorPushTokenRefresh = () => {
  unsubscribeTokenRefresh?.();
  unsubscribeTokenRefresh = null;
};

export const removeVendorPushToken = async () => {
  stopVendorPushTokenRefresh();
  const firebaseMessaging = getFirebaseMessaging();
  if (!firebaseMessaging) return;

  const token = await firebaseMessaging.getToken();
  if (token) {
    await vendorApi.patch('/vendors/panel/device-token', {
      token: null,
      removeToken: token,
    });
  }
};
