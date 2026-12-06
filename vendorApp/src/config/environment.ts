import {Platform} from 'react-native';
import Config from 'react-native-config';

const fromEnv = (key: string, fallback: string) =>
  (Config as any)?.[key] || fallback;

export const API_BASE_URL =
  fromEnv(
    'API_BASE_URL',
    Platform.OS === 'android'
      ? 'http://10.234.209.211:9000/api/2026'
      : 'http://localhost:9000/api/2026',
  ).replace(/\/$/, '');

export const SOCKET_URL =
  fromEnv(
    'SOCKET_URL',
    Platform.OS === 'android'
      ? 'http://10.234.209.211:9000'
      : 'http://localhost:9000',
  ).replace(/\/$/, '');
