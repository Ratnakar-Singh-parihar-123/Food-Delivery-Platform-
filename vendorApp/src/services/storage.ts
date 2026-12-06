import * as Keychain from 'react-native-keychain';

const TOKEN_SERVICE = 'com.foodmitra.vendor.auth';
const PROFILE_SERVICE = 'com.foodmitra.vendor.profile';

export const storeVendorSession = async (token: string, vendor: unknown) => {
  await Keychain.setGenericPassword('vendorToken', token, {
    service: TOKEN_SERVICE,
  });
  await Keychain.setGenericPassword('vendorProfile', JSON.stringify(vendor), {
    service: PROFILE_SERVICE,
  });
};

export const getVendorToken = async () => {
  const credentials = await Keychain.getGenericPassword({
    service: TOKEN_SERVICE,
  });
  return credentials ? credentials.password : null;
};

export const getStoredVendorProfile = async () => {
  const credentials = await Keychain.getGenericPassword({
    service: PROFILE_SERVICE,
  });
  return credentials ? JSON.parse(credentials.password) : null;
};

export const clearVendorSession = async () => {
  await Promise.all([
    Keychain.resetGenericPassword({service: TOKEN_SERVICE}),
    Keychain.resetGenericPassword({service: PROFILE_SERVICE}),
  ]);
};
