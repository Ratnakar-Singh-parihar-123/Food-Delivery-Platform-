import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {getStoredVendorProfile, getVendorToken, storeVendorSession, clearVendorSession} from '../services/storage';
import {setUnauthorizedHandler, vendorAuthApi} from '../api/vendorApi';

type AuthContextValue = {
  loading: boolean;
  token: string | null;
  vendor: any;
  login: (email: string, password: string) => Promise<void>;
  acceptSession: (token: string, vendor: any) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  replaceToken: (nextToken: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [vendor, setVendor] = useState<any>(null);

  const logout = useCallback(async () => {
    await clearVendorSession();
    setToken(null);
    setVendor(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    (async () => {
      try {
        const [storedToken, storedVendor] = await Promise.all([
          getVendorToken(),
          getStoredVendorProfile(),
        ]);
        setToken(storedToken);
        setVendor(storedVendor);
      } finally {
        setLoading(false);
      }
    })();
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await vendorAuthApi.login(email, password);
    const nextToken = result?.token;
    const nextVendor = result?.vendor;
    if (!nextToken) throw new Error('Login response did not contain a session token');
    await storeVendorSession(nextToken, nextVendor);
    setToken(nextToken);
    setVendor(nextVendor);
  }, []);

  const acceptSession = useCallback(async (nextToken: string, nextVendor: any) => {
    await storeVendorSession(nextToken, nextVendor);
    setToken(nextToken);
    setVendor(nextVendor);
  }, []);

  const refreshProfile = useCallback(async () => {
    const result = await vendorAuthApi.profile();
    const nextVendor = result?.vendor ?? result;
    if (nextVendor) {
      setVendor(nextVendor);
      if (token) await storeVendorSession(token, nextVendor);
    }
  }, [token]);

  const replaceToken = useCallback(async (nextToken: string) => {
    await storeVendorSession(nextToken, vendor);
    setToken(nextToken);
  }, [vendor]);

  const value = useMemo(
    () => ({loading, token, vendor, login, acceptSession, logout, refreshProfile, replaceToken}),
    [loading, token, vendor, login, acceptSession, logout, refreshProfile, replaceToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
