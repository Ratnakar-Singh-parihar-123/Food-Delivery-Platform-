import { useCallback, useEffect, useState } from 'react';

import { search } from '../api/customerApi';
import { getAddressServiceabilityParams } from '../utils/locationUtils';

const isCanceled = error =>
  error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError';

export default function useCustomerHomeSearch(
  foodType,
  locationCoords,
  selectedAddress,
) {
  const [searchValue, setSearchValue] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  const performSearch = useCallback(
    async (query, signal) => {
      if (!locationCoords) {
        setSearchResults(null);
        setSearchError('Choose a delivery location to find nearby food.');
        setSearchLoading(false);
        return;
      }

      try {
        setSearchLoading(true);
        setSearchError('');
        const serviceabilityParams = getAddressServiceabilityParams(
          selectedAddress,
          locationCoords,
        );
        const response = await search(
          {
            q: query,
            foodType:
              foodType === 'all'
                ? 'both'
                : foodType === 'nonveg'
                ? 'non-veg'
                : foodType,
            lat: locationCoords.lat,
            lng: locationCoords.lng,
            radius: 10,
            limit: 30,
            ...serviceabilityParams,
          },
          { signal },
        );
        if (signal.aborted) return;
        if (response?.success) {
          const data = response.data || {};
          setSearchResults(data);
          const total = (data.vendors?.length || 0) + (data.items?.length || 0);
          if (total === 0 && !data.categories?.length) {
            setSearchError('No matching dishes or kitchens found.');
          }
        } else {
          setSearchResults(null);
          setSearchError(
            response?.message || 'Search failed. Please try again.',
          );
        }
      } catch (error) {
        if (signal.aborted || isCanceled(error)) return;
        console.error('Search error:', error);
        setSearchError('Search failed. Please try again.');
      } finally {
        if (!signal.aborted) setSearchLoading(false);
      }
    },
    [foodType, locationCoords, selectedAddress],
  );

  useEffect(() => {
    const query = searchValue.trim();
    const controller = new AbortController();
    if (!query) {
      setSearchResults(null);
      setSearchError('');
      setSearchLoading(false);
      return () => controller.abort();
    }

    const timeout = setTimeout(
      () => performSearch(query, controller.signal),
      450,
    );
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [foodType, locationCoords, performSearch, searchValue]);

  const clearSearch = useCallback(() => {
    setSearchValue('');
    setSearchResults(null);
    setSearchError('');
    setSearchLoading(false);
  }, []);

  return {
    clearSearch,
    isSearchActive: Boolean(searchValue.trim() || searchResults),
    searchError,
    searchLoading,
    searchResults,
    searchValue,
    setSearchValue,
  };
}
