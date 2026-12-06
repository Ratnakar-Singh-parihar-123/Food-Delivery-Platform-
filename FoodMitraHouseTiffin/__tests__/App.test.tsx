/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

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

import App from '../App';

test('renders correctly', async () => {
  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(async () => {
    renderer?.unmount();
  });
});
