jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCustomerToken, setCustomerToken } from '../src/utils/authStorage';

describe('customer authentication storage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('surfaces storage failures instead of treating a failed write as success', async () => {
    const storageError = new Error('storage unavailable');
    AsyncStorage.setItem.mockRejectedValue(storageError);

    await expect(setCustomerToken('customer-token')).rejects.toBe(storageError);
  });

  it('surfaces storage failures when checking a saved session', async () => {
    const storageError = new Error('storage unavailable');
    AsyncStorage.getItem.mockRejectedValue(storageError);

    await expect(getCustomerToken()).rejects.toBe(storageError);
  });
});
