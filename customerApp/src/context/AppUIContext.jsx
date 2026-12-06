import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAddresses, getCustomerProfile } from '../api/customerApi';
import {
  getCustomerToken,
  subscribeToCustomerSession,
} from '../utils/authStorage';

const CART_VISIBILITY_KEY = '@khaoji/show-floating-cart';
const CART_KEY = '@khaoji/cart'; // new
const SAVED_PAYMENTS_KEY = '@khaoji/saved-payments';
const ORDERS_KEY = '@khaoji/orders';
const FAVOURITES_KEY = '@foodmitra/favourites';
const SELECTED_ADDRESS_KEY = '@foodmitra/selected-delivery-address';
const LOCATION_COORDS_KEY = '@foodmitra/location-coordinates';
const getUserStorageKey = (key, customerId) => `${key}:${customerId}`;

const getAddressCoordinates = address => {
  const latitude = Number(
    address?.latitude ??
      address?.lat ??
      address?.coordinates?.latitude ??
      address?.location?.coordinates?.[1],
  );
  const longitude = Number(
    address?.longitude ??
      address?.lng ??
      address?.coordinates?.longitude ??
      address?.location?.coordinates?.[0],
  );
  return Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    !(latitude === 0 && longitude === 0)
    ? { lat: latitude, lng: longitude }
    : null;
};

export const normalizeDeliveryAddress = address => {
  if (!address || typeof address !== 'object') return null;
  const coordinates = getAddressCoordinates(address);
  return {
    ...address,
    _id: address._id || address.id || '',
    id: address.id || address._id || '',
    label: address.label || 'Home',
    fullName:
      address.fullName || address.name || address.customerName || '',
    name: address.name || address.fullName || address.customerName || '',
    phone: address.phone || address.phoneNumber || '',
    addressLine:
      address.addressLine ||
      address.address ||
      address.house ||
      address.line1 ||
      '',
    landmark: address.landmark || address.area || '',
    city: address.city || '',
    state: address.state || '',
    pincode: address.pincode || address.postalCode || '',
    latitude: coordinates?.lat ?? null,
    longitude: coordinates?.lng ?? null,
    location: coordinates
      ? {
          type: 'Point',
          coordinates: [coordinates.lng, coordinates.lat],
        }
      : address.location,
  };
};

const sanitizePayment = payment => {
  if (!payment || typeof payment !== 'object') {
    return null;
  }

  const safePayment = { ...payment };
  const fullCardNumber = safePayment.fullCardNumber;
  delete safePayment.fullCardNumber;
  delete safePayment.cvv;
  if (safePayment.type !== 'card') {
    return safePayment;
  }

  const cardNumber = String(
    safePayment.cardNumber || fullCardNumber || '',
  ).replace(/\D/g, '');

  return {
    ...safePayment,
    cardNumber: cardNumber.slice(-4),
  };
};

export const getCartItemIdentity = item => {
  const itemId = item?.id || item?._id;
  if (!itemId) return '';
  const vendorType =
    item.vendorType || item.vendor?.vendorType || (item.tiffinHouse ? 'tiffinHouse' : 'vendor');
  const vendorId =
    item.vendorId ||
    (typeof item.vendor === 'object'
      ? item.vendor?._id || item.vendor?.id
      : item.vendor) ||
    (typeof item.tiffinHouse === 'object'
      ? item.tiffinHouse?._id || item.tiffinHouse?.id
      : item.tiffinHouse) ||
    '';
  const addons = Array.isArray(item?.addons)
    ? item.addons
        .map(addon => `${addon.addonId || addon.id || addon.name}:${Number(addon.quantity || 1)}`)
        .sort()
        .join(',')
    : '';
  const customMessage = String(item?.customMessage || '').trim();
  return `${vendorType}:${String(vendorId)}:${String(itemId)}:${addons}:${customMessage}`;
};

export const getFavouriteItemIdentity = item => getCartItemIdentity(item);

const getUniqueFavourites = items => {
  const seen = new Set();
  return items.filter(item => {
    const identity = getFavouriteItemIdentity(item);
    if (!identity || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
};

const AppUIContext = createContext(null);

export function AppUIProvider({ children }) {
  const [showFloatingCart, setShowFloatingCartState] = useState(true);
  const [cartItems, setCartItems] = useState([]);
  const [savedPayments, setSavedPaymentsState] = useState([]);
  const [orders, setOrdersState] = useState([]);
  const [favourites, setFavouritesState] = useState([]);
  const [locationCoords, setLocationCoordsState] = useState(null);
  const [selectedAddress, setSelectedAddressState] = useState(null);
  const [customerId, setCustomerId] = useState(null);
  const [isAddressReady, setIsAddressReady] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isStorageHydrated, setIsStorageHydrated] = useState(false);
  const customerIdRef = useRef(null);
  const sessionRequestId = useRef(0);
  const pendingAddressRef = useRef(null);

  // ─── Load all persisted data ──────────────────────────────
  useEffect(() => {
    let mounted = true;

    async function loadStoredData() {
      try {
        const [
          cartVisibilityValue,
          cartValue,
          savedPaymentsValue,
          ordersValue,
          favouritesValue,
        ] = await Promise.all([
          AsyncStorage.getItem(CART_VISIBILITY_KEY),
          AsyncStorage.getItem(CART_KEY),
          AsyncStorage.getItem(SAVED_PAYMENTS_KEY),
          AsyncStorage.getItem(ORDERS_KEY),
          AsyncStorage.getItem(FAVOURITES_KEY),
        ]);
        await Promise.all([
          AsyncStorage.removeItem(SELECTED_ADDRESS_KEY).catch(error =>
            console.warn('Unable to remove legacy selected address:', error),
          ),
          AsyncStorage.removeItem(LOCATION_COORDS_KEY).catch(error =>
            console.warn('Unable to remove legacy location:', error),
          ),
        ]);

        if (!mounted) return;

        if (cartVisibilityValue !== null) {
          setShowFloatingCartState(cartVisibilityValue === 'true');
        }

        if (cartValue) {
          const parsedCart = JSON.parse(cartValue);
          if (Array.isArray(parsedCart)) {
            setCartItems(parsedCart);
          }
        }

        if (savedPaymentsValue) {
          const parsedPayments = JSON.parse(savedPaymentsValue);
          if (Array.isArray(parsedPayments)) {
            const containsSensitiveData = parsedPayments.some(
              payment =>
                payment?.fullCardNumber !== undefined ||
                payment?.cvv !== undefined ||
                (payment?.type === 'card' &&
                  String(payment.cardNumber || '').replace(/\D/g, '').length >
                    4),
            );
            const safePayments = parsedPayments
              .map(sanitizePayment)
              .filter(Boolean);
            setSavedPaymentsState(safePayments);
            if (containsSensitiveData) {
              try {
                await AsyncStorage.setItem(
                  SAVED_PAYMENTS_KEY,
                  JSON.stringify(safePayments),
                );
              } catch (error) {
                console.warn(
                  'Unable to remove sensitive payment details from storage:',
                  error,
                );
              }
            }
          }
        }

        if (ordersValue) {
          const parsedOrders = JSON.parse(ordersValue);
          if (Array.isArray(parsedOrders)) {
            setOrdersState(parsedOrders);
          }
        }
        if (favouritesValue) {
          const parsedFavourites = JSON.parse(favouritesValue);
          if (Array.isArray(parsedFavourites)) {
            setFavouritesState(getUniqueFavourites(parsedFavourites));
          }
        }
        setIsStorageHydrated(true);
      } catch (error) {
        console.warn('Unable to load FoodMitra app data:', error);
      } finally {
        if (mounted) {
          setIsReady(true);
        }
      }
    }

    loadStoredData();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    const activateCustomer = async token => {
      const requestId = ++sessionRequestId.current;
      customerIdRef.current = null;
      setCustomerId(null);
      setSelectedAddressState(null);
      setLocationCoordsState(null);
      setIsAddressReady(!token);

      if (!token) return;

      try {
        const profileResponse = await getCustomerProfile();
        const customer =
          profileResponse?.data?.customer || profileResponse?.customer;
        const id = customer?._id || customer?.id;
        if (!id) {
          throw new Error('Authenticated customer profile has no customer ID.');
        }

        const [storedAddress, storedCoords, currentToken] = await Promise.all([
          AsyncStorage.getItem(getUserStorageKey(SELECTED_ADDRESS_KEY, id)),
          AsyncStorage.getItem(getUserStorageKey(LOCATION_COORDS_KEY, id)),
          getCustomerToken(),
        ]);
        if (
          !mounted ||
          requestId !== sessionRequestId.current ||
          currentToken !== token
        ) {
          return;
        }

        const customerKey = String(id);
        customerIdRef.current = customerKey;
        setCustomerId(customerKey);

        let cachedAddress = null;
        if (storedAddress) {
          try {
            cachedAddress = normalizeDeliveryAddress(
              JSON.parse(storedAddress),
            );
          } catch (error) {
            console.warn("Unable to parse this customer's saved address:", error);
          }
        }

        let cachedCoords = null;
        if (!cachedAddress && storedCoords) {
          try {
            cachedCoords = getAddressCoordinates(JSON.parse(storedCoords));
          } catch (error) {
            console.warn("Unable to parse this customer's saved location:", error);
          }
        }

        if (cachedAddress) {
          const cachedAddressCoordinates =
            getAddressCoordinates(cachedAddress);
          setSelectedAddressState(cachedAddress);
          setLocationCoordsState(cachedAddressCoordinates);
          const locationStorageKey = getUserStorageKey(
            LOCATION_COORDS_KEY,
            customerKey,
          );
          const saveCachedCoordinates = cachedAddressCoordinates
            ? AsyncStorage.setItem(
                locationStorageKey,
                JSON.stringify(cachedAddressCoordinates),
              )
            : AsyncStorage.removeItem(locationStorageKey);
          saveCachedCoordinates.catch(error =>
            console.warn('Unable to synchronize cached address coordinates:', error),
          );
        } else {
          setSelectedAddressState(null);
          setLocationCoordsState(cachedCoords);
        }

        try {
          const addressesResponse = await getAddresses();
          if (!mounted || requestId !== sessionRequestId.current) return;
          const addresses = Array.isArray(addressesResponse?.data)
            ? addressesResponse.data
            : [];
          const pendingAddress = pendingAddressRef.current;
          const pendingAddressId = pendingAddress?._id || pendingAddress?.id;
          const cachedAddressId = cachedAddress?._id || cachedAddress?.id;
          const addressId = pendingAddressId || cachedAddressId;
          const address = addressId
            ? addresses.find(
                item => String(item._id || item.id) === String(addressId),
              )
            : null;
          const selected =
            address ||
            addresses.find(item => item.isDefault || item.default) ||
            addresses[0] ||
            null;
          pendingAddressRef.current = null;

          if (selected) {
            const normalizedAddress = normalizeDeliveryAddress(selected);
            const coords = getAddressCoordinates(normalizedAddress);
            setSelectedAddressState(normalizedAddress);
            setLocationCoordsState(coords);
            await AsyncStorage.setItem(
              getUserStorageKey(SELECTED_ADDRESS_KEY, customerKey),
              JSON.stringify(normalizedAddress),
            );
            if (coords) {
              await AsyncStorage.setItem(
                getUserStorageKey(LOCATION_COORDS_KEY, customerKey),
                JSON.stringify(coords),
              );
            } else {
              await AsyncStorage.removeItem(
                getUserStorageKey(LOCATION_COORDS_KEY, customerKey),
              );
            }
          } else {
            setSelectedAddressState(null);
            const hasIndependentCachedLocation = !cachedAddress && cachedCoords;
            setLocationCoordsState(
              hasIndependentCachedLocation ? cachedCoords : null,
            );
            await AsyncStorage.removeItem(
              getUserStorageKey(SELECTED_ADDRESS_KEY, customerKey),
            );
            if (!hasIndependentCachedLocation) {
              await AsyncStorage.removeItem(
                getUserStorageKey(LOCATION_COORDS_KEY, customerKey),
              );
            }
          }
        } catch (error) {
          if (mounted && requestId === sessionRequestId.current) {
            console.warn(
              "Unable to refresh this customer's saved addresses; using the authenticated local selection:",
              error,
            );
          }
        }
      } catch (error) {
        if (mounted && requestId === sessionRequestId.current) {
          console.warn("Unable to load this customer's saved address:", error);
        }
      } finally {
        if (mounted && requestId === sessionRequestId.current) {
          setIsAddressReady(true);
        }
      }
    };

    const unsubscribe = subscribeToCustomerSession(token => {
      pendingAddressRef.current = null;
      activateCustomer(token);
    });
    getCustomerToken()
      .then(activateCustomer)
      .catch(error => {
        console.warn('Unable to read customer session for address loading:', error);
        if (mounted) setIsAddressReady(true);
      });

    return () => {
      mounted = false;
      sessionRequestId.current += 1;
      unsubscribe();
    };
  }, []);

  // ─── Persist cart items whenever they change ──────────────
  useEffect(() => {
    if (!isStorageHydrated) return;
    AsyncStorage.setItem(CART_KEY, JSON.stringify(cartItems)).catch(error =>
      console.warn('Unable to save cart:', error),
    );
  }, [cartItems, isStorageHydrated]);

  useEffect(() => {
    if (!isStorageHydrated) return;
    AsyncStorage.setItem(FAVOURITES_KEY, JSON.stringify(favourites)).catch(
      error => console.warn('Unable to save favourites:', error),
    );
  }, [favourites, isStorageHydrated]);

  const setLocationCoords = useCallback(value => {
    setLocationCoordsState(value);
    const activeCustomerId = customerIdRef.current;
    if (!activeCustomerId) return;
    const storageKey = getUserStorageKey(LOCATION_COORDS_KEY, activeCustomerId);
    if (value?.lat !== undefined && value?.lng !== undefined) {
      AsyncStorage.setItem(
        storageKey,
        JSON.stringify({ lat: value.lat, lng: value.lng }),
      ).catch(error => console.warn('Unable to save location:', error));
    } else {
      AsyncStorage.removeItem(storageKey).catch(error =>
        console.warn('Unable to clear saved location:', error),
      );
    }
  }, []);

  const setSelectedAddress = useCallback(address => {
    const normalizedAddress = normalizeDeliveryAddress(address);
    setSelectedAddressState(normalizedAddress);
    const activeCustomerId = customerIdRef.current;
    if (!activeCustomerId) {
      pendingAddressRef.current = normalizedAddress;
      setLocationCoordsState(getAddressCoordinates(normalizedAddress));
      return;
    }
    const addressStorageKey = getUserStorageKey(
      SELECTED_ADDRESS_KEY,
      activeCustomerId,
    );
    const locationStorageKey = getUserStorageKey(
      LOCATION_COORDS_KEY,
      activeCustomerId,
    );
    if (normalizedAddress) {
      AsyncStorage.setItem(
        addressStorageKey,
        JSON.stringify(normalizedAddress),
      ).catch(error =>
        console.warn('Unable to save selected address:', error),
      );
      const coordinates = getAddressCoordinates(normalizedAddress);
      setLocationCoordsState(coordinates);
      if (coordinates) {
        AsyncStorage.setItem(
          locationStorageKey,
          JSON.stringify(coordinates),
        ).catch(error => console.warn('Unable to save location:', error));
      } else {
        AsyncStorage.removeItem(locationStorageKey).catch(error =>
          console.warn('Unable to clear saved location:', error),
        );
      }
    } else {
      setLocationCoordsState(null);
      AsyncStorage.removeItem(addressStorageKey).catch(error =>
        console.warn('Unable to clear selected address:', error),
      );
      AsyncStorage.removeItem(locationStorageKey).catch(error =>
        console.warn('Unable to clear saved location:', error),
      );
    }
  }, []);

  // ─── Cart actions ──────────────────────────────────────────

  const setShowFloatingCart = useCallback(async value => {
    const nextValue = Boolean(value);
    setShowFloatingCartState(nextValue);
    try {
      await AsyncStorage.setItem(CART_VISIBILITY_KEY, String(nextValue));
    } catch (error) {
      console.warn('Unable to save floating cart preference:', error);
    }
  }, []);

  const addToCart = useCallback(item => {
    if (!item?.id) return;
    setCartItems(current => {
      const identity = getCartItemIdentity(item);
      const existing = current.find(
        cartItem => getCartItemIdentity(cartItem) === identity,
      );
      if (existing) {
        return current.map(cartItem =>
          getCartItemIdentity(cartItem) === identity
            ? { ...cartItem, quantity: Number(cartItem.quantity || 0) + 1 }
            : cartItem,
        );
      }
      return [...current, { ...item, quantity: Number(item.quantity || 1) }];
    });
  }, []);

  const decreaseCartItem = useCallback(itemOrId => {
    const identity =
      typeof itemOrId === 'object' ? getCartItemIdentity(itemOrId) : null;
    setCartItems(current =>
      current
        .map(item =>
          (identity
            ? getCartItemIdentity(item) === identity
            : item.id === itemOrId)
            ? { ...item, quantity: Number(item.quantity || 0) - 1 }
            : item,
        )
        .filter(item => Number(item.quantity || 0) > 0),
    );
  }, []);

  const removeFromCart = useCallback(itemOrId => {
    const identity =
      typeof itemOrId === 'object' ? getCartItemIdentity(itemOrId) : null;
    setCartItems(current =>
      current.filter(item =>
        identity
          ? getCartItemIdentity(item) !== identity
          : item.id !== itemOrId,
      ),
    );
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const setFavourites = useCallback(updater => {
    setFavouritesState(current => {
      const nextFavourites =
        typeof updater === 'function' ? updater(current) : updater;
      return Array.isArray(nextFavourites)
        ? getUniqueFavourites(nextFavourites)
        : current;
    });
  }, []);

  const toggleFavourite = useCallback(
    item => {
      if (!item?.id && !item?._id) return;
      const itemId = String(item.id || item._id);
      const identity = getFavouriteItemIdentity({ ...item, id: itemId });
      setFavourites(current => {
        const exists = current.some(
          favourite => {
            const favouriteId = String(favourite.id || favourite._id || '');
            const favouriteIdentity = getFavouriteItemIdentity(favourite);
            return (
              favouriteIdentity === identity ||
              (favouriteId === itemId &&
                !favourite.vendorId &&
                !favourite.vendor &&
                !favourite.tiffinHouse)
            );
          },
        );
        if (exists) {
          return current.filter(
            favourite => {
              const favouriteId = String(favourite.id || favourite._id || '');
              const favouriteIdentity = getFavouriteItemIdentity(favourite);
              return !(
                favouriteIdentity === identity ||
                (favouriteId === itemId &&
                  !favourite.vendorId &&
                !favourite.vendor &&
                !favourite.tiffinHouse)
              );
            },
          );
        }
        return [
          {
            ...item,
            id: itemId,
            savedAt: new Date().toISOString(),
          },
          ...current,
        ];
      });
    },
    [setFavourites],
  );

  const isFavourite = useCallback(
    itemOrId => {
      if (typeof itemOrId === 'object' && itemOrId) {
        const itemId = String(itemOrId.id || itemOrId._id || '');
        const identity = getFavouriteItemIdentity(itemOrId);
        return favourites.some(favourite => {
          const favouriteId = String(favourite.id || favourite._id || '');
          return (
            getFavouriteItemIdentity(favourite) === identity ||
            (favouriteId === itemId &&
              !favourite.vendorId &&
              !favourite.vendor &&
              !favourite.tiffinHouse)
          );
        });
      }
      const itemId = String(itemOrId || '');
      return favourites.some(
        favourite => String(favourite.id || favourite._id || '') === itemId,
      );
    },
    [favourites],
  );

  // ─── Payments and orders ──────────────────────────────────

  const setSavedPayments = useCallback(updater => {
    setSavedPaymentsState(current => {
      const nextPayments =
        typeof updater === 'function' ? updater(current) : updater;
      const safePayments = Array.isArray(nextPayments)
        ? nextPayments.map(sanitizePayment).filter(Boolean)
        : current;
      AsyncStorage.setItem(
        SAVED_PAYMENTS_KEY,
        JSON.stringify(safePayments),
      ).catch(error => console.warn('Unable to save payment methods:', error));
      return safePayments;
    });
  }, []);

  const addSavedPayment = useCallback(
    payment => {
      if (!payment?.id) return;
      setSavedPayments(current => {
        const paymentExists = current.some(item => item.id === payment.id);
        if (paymentExists) {
          return current.map(item =>
            item.id === payment.id ? { ...item, ...payment } : item,
          );
        }
        const nextPayment = {
          ...payment,
          isPrimary: payment.isPrimary || current.length === 0,
        };
        if (nextPayment.isPrimary) {
          return [
            ...current.map(item => ({ ...item, isPrimary: false })),
            nextPayment,
          ];
        }
        return [...current, nextPayment];
      });
    },
    [setSavedPayments],
  );

  const updateSavedPayment = useCallback(
    (paymentId, updates) => {
      setSavedPayments(current =>
        current.map(payment =>
          payment.id === paymentId ? { ...payment, ...updates } : payment,
        ),
      );
    },
    [setSavedPayments],
  );

  const removeSavedPayment = useCallback(
    paymentId => {
      setSavedPayments(current => {
        const removedPayment = current.find(
          payment => payment.id === paymentId,
        );
        const remainingPayments = current.filter(
          payment => payment.id !== paymentId,
        );
        if (removedPayment?.isPrimary && remainingPayments.length > 0) {
          return remainingPayments.map((payment, index) => ({
            ...payment,
            isPrimary: index === 0,
          }));
        }
        return remainingPayments;
      });
    },
    [setSavedPayments],
  );

  const setPrimaryPayment = useCallback(
    paymentId => {
      setSavedPayments(current =>
        current.map(payment => ({
          ...payment,
          isPrimary: payment.id === paymentId,
        })),
      );
    },
    [setSavedPayments],
  );

  const setOrders = useCallback(updater => {
    setOrdersState(current => {
      const nextOrders =
        typeof updater === 'function' ? updater(current) : updater;
      const safeOrders = Array.isArray(nextOrders) ? nextOrders : current;
      AsyncStorage.setItem(ORDERS_KEY, JSON.stringify(safeOrders)).catch(
        error => console.warn('Unable to save orders:', error),
      );
      return safeOrders;
    });
  }, []);

  const createOrder = useCallback(
    order => {
      if (!order?.id) return;
      setOrders(current => [
        { ...order, createdAt: order.createdAt || new Date().toISOString() },
        ...current,
      ]);
    },
    [setOrders],
  );

  const updateOrderStatus = useCallback(
    (orderId, status) => {
      setOrders(current =>
        current.map(order =>
          order.id === orderId
            ? { ...order, status, updatedAt: new Date().toISOString() }
            : order,
        ),
      );
    },
    [setOrders],
  );

  const removeOrder = useCallback(
    orderId => {
      setOrders(current => current.filter(order => order.id !== orderId));
    },
    [setOrders],
  );

  const clearOrders = useCallback(() => {
    setOrders([]);
  }, [setOrders]);

  const cartCount = useMemo(
    () =>
      cartItems.reduce((total, item) => total + Number(item.quantity || 0), 0),
    [cartItems],
  );

  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (total, item) =>
          total + Number(item.price || 0) * Number(item.quantity || 0),
        0,
      ),
    [cartItems],
  );

  const value = useMemo(
    () => ({
      isReady,
      isAddressReady,
      customerId,
      locationCoords,
      setLocationCoords,
      selectedAddress,
      setSelectedAddress,

      showFloatingCart,
      setShowFloatingCart,

      cartItems,
      cartCount,
      cartTotal,
      addToCart,
      decreaseCartItem,
      removeFromCart,
      clearCart,

      favourites,
      setFavourites,
      toggleFavourite,
      isFavourite,

      savedPayments,
      setSavedPayments,
      addSavedPayment,
      updateSavedPayment,
      removeSavedPayment,
      setPrimaryPayment,

      orders,
      setOrders,
      createOrder,
      updateOrderStatus,
      removeOrder,
      clearOrders,
    }),
    [
      isReady,
      isAddressReady,
      customerId,
      locationCoords,
      setLocationCoords,
      selectedAddress,
      setSelectedAddress,
      showFloatingCart,
      setShowFloatingCart,
      cartItems,
      cartCount,
      cartTotal,
      addToCart,
      decreaseCartItem,
      removeFromCart,
      clearCart,
      favourites,
      setFavourites,
      toggleFavourite,
      isFavourite,
      savedPayments,
      setSavedPayments,
      addSavedPayment,
      updateSavedPayment,
      removeSavedPayment,
      setPrimaryPayment,
      orders,
      setOrders,
      createOrder,
      updateOrderStatus,
      removeOrder,
      clearOrders,
    ],
  );

  return (
    <AppUIContext.Provider value={value}>{children}</AppUIContext.Provider>
  );
}

export function useAppUI() {
  const context = useContext(AppUIContext);
  if (!context) {
    throw new Error('useAppUI must be used inside AppUIProvider.');
  }
  return context;
}
