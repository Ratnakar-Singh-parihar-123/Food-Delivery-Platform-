import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { getVendorProfileApi, logoutVendorApi } from "../api/vendorApi";

const VendorContext = createContext(null);

const readStoredVendorSession = () => {
  const token = localStorage.getItem("vendorToken");
  if (!token) return { vendor: null, isAuthenticated: false, loading: false };

  try {
    const savedVendor = localStorage.getItem("vendor");
    return {
      vendor: savedVendor ? JSON.parse(savedVendor) : null,
      isAuthenticated: Boolean(savedVendor),
      loading: true,
    };
  } catch {
    return { vendor: null, isAuthenticated: false, loading: true };
  }
};

export function VendorProvider({ children }) {
  const [storedSession] = useState(readStoredVendorSession);
  const [vendor, setVendor] = useState(storedSession.vendor);
  const [loading, setLoading] = useState(storedSession.loading);
  const [error, setError] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(
    storedSession.isAuthenticated,
  );

  const fetchVendor = useCallback(async (showLoading = true) => {
    const token = localStorage.getItem("vendorToken");
    if (!token) {
      setVendor(null);
      setIsAuthenticated(false);
      setLoading(false);
      return null;
    }

    try {
      if (showLoading) setLoading(true);
      setError("");

      const response = await getVendorProfileApi();
      const vendorData = response?.data?.vendor;

      if (!vendorData) {
        // No vendor data – clear session
        setVendor(null);
        setIsAuthenticated(false);
        localStorage.removeItem("vendor");
        localStorage.removeItem("vendorToken");
        return null;
      }

      const finalVendor = {
        ...vendorData,
        approvalStatus:
          response?.data?.approvalStatus ||
          vendorData?.approvalStatus ||
          "pending",
      };

      setVendor(finalVendor);
      setIsAuthenticated(true);
      localStorage.setItem("vendor", JSON.stringify(finalVendor));
      return finalVendor;
    } catch (err) {
      console.error("VENDOR PROFILE ERROR:", err?.response?.data || err);
      // If 401 (unauthorized), clear session
      if (err?.response?.status === 401) {
        setVendor(null);
        setIsAuthenticated(false);
        localStorage.removeItem("vendor");
        localStorage.removeItem("vendorToken");
        setError("Session expired. Please login again.");
      } else if (err?.response?.status === 500) {
        // 500 error – keep existing vendor data (don't show error if we have vendor)
        const hasVendor = localStorage.getItem("vendor");
        if (!hasVendor) {
          setError("Server error. Please try again later.");
        }
        // Don't clear vendor on 500
      } else {
        // For other errors, keep existing vendor data (if any)
        const hasVendor = localStorage.getItem("vendor");
        if (!hasVendor) {
          setError(err?.response?.data?.message || "Failed to refresh profile");
        }
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("vendorToken")) {
      localStorage.removeItem("vendor");
      return;
    }
    void Promise.resolve().then(() => fetchVendor(false));
  }, [fetchVendor]);

  // ─── Login: stores vendor and token ──────────────────────────
  const login = (vendorData, token) => {
    if (typeof token !== "string" || !token.trim()) {
      throw new Error("Vendor authentication token was not received.");
    }

    const finalVendor = {
      ...vendorData,
      approvalStatus: vendorData.approvalStatus || "pending",
    };
    setVendor(finalVendor);
    setIsAuthenticated(true);
    setLoading(false);
    setError("");
    localStorage.setItem("vendor", JSON.stringify(finalVendor));
    localStorage.setItem("vendorToken", token.trim());
  };

  // ─── Logout: clears everything ──────────────────────────────
  const logout = async () => {
    try {
      await logoutVendorApi();
    } catch (err) {
      console.error("VENDOR LOGOUT ERROR:", err?.response?.data || err);
    } finally {
      setVendor(null);
      setIsAuthenticated(false);
      localStorage.removeItem("vendor");
      localStorage.removeItem("vendorToken");
    }
  };

  const value = {
    vendor,
    setVendor,
    login,
    loginVendor: login,
    loading,
    error,
    isAuthenticated,
    fetchVendor,
    logout,
  };

  return (
    <VendorContext.Provider value={value}>{children}</VendorContext.Provider>
  );
}

export const useVendor = () => {
  const context = useContext(VendorContext);
  if (!context) {
    throw new Error("useVendor must be used inside VendorProvider");
  }
  return context;
};
