import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { expect, jest, test } from '@jest/globals';
import EmptyState from '../src/components/EmptyState';

jest.mock('../src/theme/ThemeContext', () => ({
  useAppTheme: () => ({
    isDark: false,
    colors: {
      elevatedSurface: '#FFFDFB',
      muted: '#82766E',
      onPrimary: '#FFFFFF',
      primary: '#FF6B00',
      primaryBorder: '#FFD6C2',
      primaryLight: '#FFF5EB',
      title: '#24201D',
    },
  }),
}));

jest.mock('@react-native-vector-icons/ionicons', () => 'Ionicons');

test('renders and handles the legacy action props used by existing screens', () => {
  const onAction = jest.fn();
  let renderer;

  act(() => {
    renderer = TestRenderer.create(
      <EmptyState actionLabel="Try again" onAction={onAction} />,
    );
  });

  const button = renderer.root.findByProps({ accessibilityRole: 'button' });
  act(() => button.props.onPress());

  expect(onAction).toHaveBeenCalledTimes(1);
});
