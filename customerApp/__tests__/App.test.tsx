/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-firebase/app', () => ({}));
jest.mock('../src/services/firebaseMessaging', () => ({
  initializeCustomerMessaging: jest.fn().mockResolvedValue(jest.fn()),
  refreshCustomerPushTokenRegistration: jest.fn().mockResolvedValue(undefined),
  unregisterCustomerMessaging: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(() => ({})),
  signInWithPhoneNumber: jest.fn(),
}));
jest.mock('@react-native-community/geolocation', () => ({
  getCurrentPosition: jest.fn(),
  watchPosition: jest.fn(),
  clearWatch: jest.fn(),
}));
jest.mock('react-native-permissions', () => ({
  PERMISSIONS: { ANDROID: {}, IOS: {} },
  RESULTS: {},
  check: jest.fn(),
  request: jest.fn(),
}));
jest.mock('react-native-maps', () => {
  const MockReact = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: props => MockReact.createElement(View, props),
    Marker: props => MockReact.createElement(View, props),
    PROVIDER_GOOGLE: 'google',
  };
});
jest.mock('react-native-config', () => ({
  RAZORPAY_KEY_ID: 'test_key',
}));
jest.mock('react-native-razorpay', () => ({
  open: jest.fn(),
}));
jest.mock('react-native-sound', () => {
  function MockSound() {
    this.play = jest.fn();
    this.release = jest.fn();
  }
  MockSound.setCategory = jest.fn();
  return MockSound;
});

import App from '../App';

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
