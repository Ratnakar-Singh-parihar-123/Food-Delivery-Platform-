import AsyncStorage from '@react-native-async-storage/async-storage';

const PRIMARY_TOKEN_KEY = 'customerToken';
const LEGACY_TOKEN_KEY = 'token';
const sessionListeners = new Set();

const notifySessionChanged = token => {
  sessionListeners.forEach(listener => {
    try {
      listener(token);
    } catch (error) {
      console.error('Customer session listener failed:', error);
    }
  });
};

export const subscribeToCustomerSession = listener => {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
};

/**
 * Retrieves the stored customer authentication JWT token.
 * Checks both modern ('customerToken') and legacy ('token') keys.
 */
export const getCustomerToken = async () => {
  try {
    const token = await AsyncStorage.getItem(PRIMARY_TOKEN_KEY);
    if (token) return token;
    return await AsyncStorage.getItem(LEGACY_TOKEN_KEY);
  } catch (error) {
    console.error('Error reading customer token:', error);
    throw error;
  }
};

/**
 * Stores the customer JWT token in both keys for 100% interoperability across
 * Axios interceptors, Socket.IO client, splash check, and screen workflows.
 */
export const setCustomerToken = async (token) => {
  if (!token) return;
  try {
    await Promise.all([
      AsyncStorage.setItem(PRIMARY_TOKEN_KEY, token),
      AsyncStorage.setItem(LEGACY_TOKEN_KEY, token),
    ]);
    notifySessionChanged(token);
  } catch (error) {
    console.error('Error saving customer token:', error);
    throw error;
  }
};

/**
 * Clears the customer JWT token from all storage keys on logout / session expiry.
 */
export const removeCustomerToken = async () => {
  try {
    await Promise.all([
      AsyncStorage.removeItem(PRIMARY_TOKEN_KEY),
      AsyncStorage.removeItem(LEGACY_TOKEN_KEY),
    ]);
    notifySessionChanged(null);
  } catch (error) {
    console.error('Error clearing customer token:', error);
  }
};
