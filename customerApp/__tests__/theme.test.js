import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider, useAppTheme } from '../src/theme/ThemeContext';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
  },
}));

let currentTheme;
function ThemeConsumer() {
  currentTheme = useAppTheme();
  return null;
}

describe('theme preference', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AsyncStorage.getItem.mockResolvedValue(null);
    AsyncStorage.setItem.mockResolvedValue(undefined);
  });

  it('restores a saved dark preference and persists changes', async () => {
    AsyncStorage.getItem.mockResolvedValue('dark');
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <ThemeConsumer />
        </ThemeProvider>,
      );
      await Promise.resolve();
    });

    expect(currentTheme.preference).toBe('dark');
    expect(currentTheme.isDark).toBe(true);
    expect(currentTheme.colors.background).toBe('#121212');
    expect(currentTheme.colors.primary).toBe('#FF8A32');

    await act(async () => {
      await currentTheme.setPreference('light');
    });

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      '@foodmitra/theme-preference',
      'light',
    );
    expect(currentTheme.isDark).toBe(false);
    expect(currentTheme.colors.background).toBe('#FFFAF5');
    expect(currentTheme.colors.primary).toBe('#FF6B00');
    await act(async () => {
      renderer.unmount();
    });
  });

  it('defaults to light and does not follow the device scheme', async () => {
    jest.spyOn(require('react-native'), 'useColorScheme').mockReturnValue('dark');
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <ThemeConsumer />
        </ThemeProvider>,
      );
      await Promise.resolve();
    });

    expect(currentTheme.preference).toBe('light');
    expect(currentTheme.isDark).toBe(false);
    expect(currentTheme.colors.background).toBe('#FFFAF5');

    await act(async () => {
      renderer.unmount();
    });
    jest.restoreAllMocks();
  });
});
