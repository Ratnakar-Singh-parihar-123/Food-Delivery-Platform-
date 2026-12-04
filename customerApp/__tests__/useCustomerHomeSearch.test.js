import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { search } from '../src/api/customerApi';
import useCustomerHomeSearch from '../src/hooks/useCustomerHomeSearch';

jest.mock('../src/api/customerApi', () => ({
  search: jest.fn(),
}));

function SearchHookProbe({ onChange }) {
  const state = useCustomerHomeSearch('all', { lat: 37, lng: -122 });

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
    expect(onChange.mock.calls.at(-1)[0].searchError).toBe(
      'Search service is unavailable.',
    );
    expect(onChange.mock.calls.at(-1)[0].searchResults).toBeNull();

    await act(async () => renderer.unmount());
  });
});
