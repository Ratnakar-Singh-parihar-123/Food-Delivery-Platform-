import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

const CART_VISIBILITY_KEY = '@khaoji/show-floating-cart';
const CART_KEY = '@khaoji/cart'; // new
const SAVED_PAYMENTS_KEY = '@khaoji/saved-payments';
const ORDERS_KEY = '@khaoji/orders';
const FAVOURITES_KEY = '@foodmitra/favourites';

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
  return `${vendorType}:${String(vendorId)}:${String(itemId)}`;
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
  const [locationCoords, setLocationCoords] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [isStorageHydrated, setIsStorageHydrated] = useState(false);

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
      locationCoords,
      setLocationCoords,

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
      locationCoords,
      setLocationCoords,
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
