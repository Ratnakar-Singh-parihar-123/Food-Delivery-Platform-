import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { search } from '../src/api/customerApi';
import useCustomerHomeSearch from '../src/hooks/useCustomerHomeSearch';

jest.mock('../src/api/customerApi', () => ({
  search: jest.fn(),
}));

const HOME_COORDS = { lat: 37, lng: -122 };
const HOME_ADDRESS = {
  latitude: 37,
  longitude: -122,
  pincode: '94016',
  locality: 'Oceanview',
};

function SearchHookProbe({
  onChange,
  locationCoords = HOME_COORDS,
  selectedAddress = HOME_ADDRESS,
}) {
  const state = useCustomerHomeSearch(
    'all',
    locationCoords,
    selectedAddress,
  );

  useEffect(() => {
    onChange(state);
  }, [onChange, state]);

  return null;
}

describe('useCustomerHomeSearch', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    search.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('surfaces unsuccessful API responses instead of leaving results blank', async () => {
    search.mockResolvedValue({
      success: false,
      message: 'Search service is unavailable.',
    });
    const onChange = jest.fn();
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(<SearchHookProbe onChange={onChange} />);
    });

    await act(async () => {
      onChange.mock.calls[0][0].setSearchValue('noodles');
    });

    await act(async () => {
      await jest.advanceTimersByTimeAsync(450);
    });

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(
      expect.objectContaining({
        pinCode: '94016',
        locality: 'Oceanview',
      }),
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(onChange.mock.calls.at(-1)[0].searchError).toBe(
      'Search service is unavailable.',
    );
    expect(onChange.mock.calls.at(-1)[0].searchResults).toBeNull();

    await act(async () => renderer.unmount());
  });

  it('reissues an active search for the selected Work address', async () => {
    search.mockResolvedValue({
      success: true,
      data: { vendors: [], items: [], categories: [] },
    });
    const onChange = jest.fn();
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(<SearchHookProbe onChange={onChange} />);
    });
    await act(async () => {
      onChange.mock.calls[0][0].setSearchValue('noodles');
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(450);
    });

    await act(async () => {
      renderer.update(
        <SearchHookProbe
          onChange={onChange}
          locationCoords={{ lat: 37.6, lng: -122.3 }}
          selectedAddress={{
            latitude: 37.6,
            longitude: -122.3,
            postalCode: '94105',
            locality: 'Financial District',
          }}
        />,
      );
    });
    expect(onChange.mock.calls.at(-1)[0].searchValue).toBe('noodles');
    expect(jest.getTimerCount()).toBeGreaterThan(0);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(450);
    });

    expect(search).toHaveBeenCalledTimes(2);
    expect(search).toHaveBeenLastCalledWith(
      expect.objectContaining({
        q: 'noodles',
        lat: 37.6,
        lng: -122.3,
        pinCode: '94105',
        locality: 'Financial District',
      }),
      expect.objectContaining({ signal: expect.anything() }),
    );

    await act(async () => renderer.unmount());
  });
});
