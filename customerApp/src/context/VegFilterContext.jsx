// src/context/VegFilterContext.jsx
// ─── Global Veg Filter — shared across the entire app ───────────────────────
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFoodIsVegetarian } from '../utils/dietaryUtils';

const VEG_FILTER_KEY = '@foodmitra/veg-filter';

const VegFilterContext = createContext(null);

export function VegFilterProvider({ children }) {
  const [vegFilterEnabled, setVegFilterEnabled] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  // ── Persist & rehydrate ─────────────────────────────────────────────────
  useEffect(() => {
    AsyncStorage.getItem(VEG_FILTER_KEY)
      .then(value => {
        if (value !== null) {
          setVegFilterEnabled(value === 'true');
        }
      })
      .catch(err => console.warn('VegFilter hydrate error:', err))
      .finally(() => setIsHydrated(true));
  }, []);

  const toggleVegFilter = useCallback(() => {
    setVegFilterEnabled(prev => {
      const next = !prev;
      AsyncStorage.setItem(VEG_FILTER_KEY, String(next)).catch(err =>
        console.warn('VegFilter save error:', err),
      );
      return next;
    });
  }, []);

  const setVegFilter = useCallback(value => {
    setVegFilterEnabled(value);
    AsyncStorage.setItem(VEG_FILTER_KEY, String(value)).catch(err =>
      console.warn('VegFilter save error:', err),
    );
  }, []);

  /**
   * applyVegFilter(items) — pass any food/vendor array.
   * Returns the same array when filter is off, or only veg items when on.
   * Never silently marks unknown items as veg.
   */
  const applyVegFilter = useCallback(
    items => {
      if (!vegFilterEnabled || !Array.isArray(items)) return items;
      return items.filter(item => {
        const isVeg = getFoodIsVegetarian(item);
        // isVeg === null means unknown — exclude when filter is active
        return isVeg === true;
      });
    },
    [vegFilterEnabled],
  );

  const value = useMemo(
    () => ({
      vegFilterEnabled,
      isHydrated,
      toggleVegFilter,
      setVegFilter,
      applyVegFilter,
    }),
    [vegFilterEnabled, isHydrated, toggleVegFilter, setVegFilter, applyVegFilter],
  );

  return (
    <VegFilterContext.Provider value={value}>
      {children}
    </VegFilterContext.Provider>
  );
}

export function useVegFilter() {
  const context = useContext(VegFilterContext);
  if (!context) {
    throw new Error('useVegFilter must be used inside VegFilterProvider.');
  }
  return context;
}
