jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('../src/api/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

import api from '../src/api/axios';
import { getVendorById } from '../src/api/vendorApi';

describe('vendor details API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requests the public detail endpoint with the listing ID and options', async () => {
    const signal = new AbortController().signal;
    const responseBody = {
      success: true,
      data: { vendor: { _id: '64b7f4b783a3f6b122123456' } },
    };
    api.get.mockResolvedValue({ data: responseBody });

    await expect(
      getVendorById('64b7f4b783a3f6b122123456', {
        params: { includeMenuItems: 'false' },
        signal,
      }),
    ).resolves.toEqual(responseBody);

    expect(api.get).toHaveBeenCalledWith(
      '/vendors/64b7f4b783a3f6b122123456',
      {
        params: { includeMenuItems: 'false' },
        signal,
      },
    );
  });

  it('does not send an API request for an invalid vendor ID', async () => {
    await expect(getVendorById(undefined)).rejects.toThrow(
      'A valid vendor ID is required',
    );
    expect(api.get).not.toHaveBeenCalled();
  });
});
