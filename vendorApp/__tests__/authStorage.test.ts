jest.mock('react-native-keychain', () => ({
  setGenericPassword: jest.fn(),
  getGenericPassword: jest.fn(),
  resetGenericPassword: jest.fn(),
}));

import * as storage from '../src/services/storage';

test('stores and clears a vendor session through secure storage', async () => {
  await storage.storeVendorSession('token-123', {id: 'vendor-123'});
  expect(require('react-native-keychain').setGenericPassword).toHaveBeenCalled();
  await storage.clearVendorSession();
  expect(require('react-native-keychain').resetGenericPassword).toHaveBeenCalled();
});
