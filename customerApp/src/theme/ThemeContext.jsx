import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DARK_THEME, LIGHT_THEME } from './theme';

const THEME_PREFERENCE_KEY = '@foodmitra/theme-preference';
const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const systemScheme = useColorScheme();
  const [preference, setPreference] = useState('system');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_PREFERENCE_KEY)
      .then(value => {
        if (active && ['light', 'dark', 'system'].includes(value)) {
          setPreference(value);
        }
      })
      .catch(error => {
        console.warn('Unable to load theme preference:', error);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const updatePreference = useCallback(async value => {
    if (!['light', 'dark', 'system'].includes(value)) {
      throw new Error('Unsupported theme preference.');
    }
    await AsyncStorage.setItem(THEME_PREFERENCE_KEY, value);
    setPreference(value);
  }, []);

  const isDark = preference === 'system' ? systemScheme === 'dark' : preference === 'dark';
  const theme = isDark ? DARK_THEME : LIGHT_THEME;
  const value = useMemo(
    () => ({
      preference,
      setPreference: updatePreference,
      isDark,
      ready,
      ...theme,
    }),
    [isDark, preference, ready, theme, updatePreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useAppTheme must be used inside ThemeProvider.');
  }
  return context;
}
