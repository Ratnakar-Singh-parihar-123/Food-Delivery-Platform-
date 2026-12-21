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
import {
  addFavorite,
  getAddresses,
  getCustomerProfile,
  getFavorites,
  removeFavorite,
} from '../api/customerApi';
import {
  getCustomerToken,
  subscribeToCustomerSession,
} from '../utils/authStorage';
import { getAddressCoordinates } from '../utils/locationUtils';
import { useFeedback } from './FeedbackContext';

const CART_VISIBILITY_KEY = '@khaoji/show-floating-cart';
const CART_KEY = '@khaoji/cart'; // new
const SAVED_PAYMENTS_KEY = '@khaoji/saved-payments';
const ORDERS_KEY = '@khaoji/orders';
const FAVOURITES_KEY = '@foodmitra/favourites';
const SELECTED_ADDRESS_KEY = '@foodmitra/selected-delivery-address';
const LOCATION_COORDS_KEY = '@foodmitra/location-coordinates';
const LOCATION_LABEL_KEY = '@foodmitra/location-label';
const getUserStorageKey = (key, customerId) => `${key}:${customerId}`;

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

export const getFavouriteItemIdentity = item => {
  const itemId = item?.id || item?._id || item?.itemId;
  if (!itemId) return '';
  const favoriteType = item.favoriteType || 'dish';
  const vendorType =
    item.vendorType ||
    item.vendor?.vendorType ||
    (item.tiffinHouse ? 'tiffinHouse' : 'vendor');
  const vendorId =
    favoriteType === 'restaurant'
      ? item.vendorId || itemId
      : item.vendorId ||
        (typeof item.vendor === 'object'
          ? item.vendor?._id || item.vendor?.id
          : item.vendor) ||
        (typeof item.tiffinHouse === 'object'
          ? item.tiffinHouse?._id || item.tiffinHouse?.id
          : item.tiffinHouse) ||
        '';
  return `${favoriteType}:${vendorType}:${String(vendorId)}:${String(itemId)}`;
};

const getUniqueFavourites = items => {
  const seen = new Set();
  return items.filter(item => {
    const identity = getFavouriteItemIdentity(item);
    if (!identity || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
};

const getConfirmedFavourites = response => {
  const list = response?.data?.favourites;
  if (response?.success !== true || !Array.isArray(list)) {
    throw new Error('Favorites service returned an invalid response.');
  }
  if (
    list.some(
      favourite => !(favourite.itemId || favourite.id || favourite._id),
    )
  ) {
    throw new Error('Favorites service returned an item without an ID.');
  }
  return getUniqueFavourites(
    list.map(favourite => ({
      ...favourite,
      id: String(favourite.itemId || favourite.id || favourite._id),
      _id: String(favourite.itemId || favourite.id || favourite._id),
      vendorId: favourite.vendorId ? String(favourite.vendorId) : undefined,
      vendorType: favourite.vendorType || 'vendor',
      favoriteType: favourite.favoriteType || 'dish',
    })),
  );
};

const getFavoriteErrorMessage = (error, operation = 'mutation') => {
  const status = error?.response?.status;
  if (status === 401) return 'Sign in again to access your favorites.';
  if (status === 404) {
    return operation === 'list'
      ? 'Your favorites could not be found for this account.'
      : 'This item is no longer available.';
  }
  if (status === 409) return 'This item is currently unavailable.';
  if (status === 400) {
    return error.response?.data?.message || 'This item could not be saved.';
  }
  if (!error?.response) {
    return 'Check your internet connection and try again.';
  }
  return error.response?.data?.message || 'Please try again in a moment.';
};

const favoriteDiagnosticsEnabled =
  typeof __DEV__ !== 'undefined' &&
  __DEV__ &&
  !(typeof process !== 'undefined' && process.env?.NODE_ENV === 'test');

const AppUIContext = createContext(null);

export function AppUIProvider({ children }) {
  const { showSuccess, showInfo, showError } = useFeedback();
  const [showFloatingCart, setShowFloatingCartState] = useState(true);
  const [cartItems, setCartItems] = useState([]);
  const [savedPayments, setSavedPaymentsState] = useState([]);
  const [orders, setOrdersState] = useState([]);
  const [favourites, setFavouritesState] = useState([]);
  const [isFavouritesLoading, setIsFavouritesLoading] = useState(false);
  const [favouritesError, setFavouritesError] = useState('');
  const [locationCoords, setLocationCoordsState] = useState(null);
  const [locationLabel, setLocationLabelState] = useState('');
  const [selectedAddress, setSelectedAddressState] = useState(null);
  const [customerId, setCustomerId] = useState(null);
  const [isAddressReady, setIsAddressReady] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isStorageHydrated, setIsStorageHydrated] = useState(false);
  const customerIdRef = useRef(null);
  const sessionRequestId = useRef(0);
  const favouritesRefreshRequestId = useRef(0);
  const pendingAddressRef = useRef(null);
  const favouritesRef = useRef([]);
  const favouriteDataVersionRef = useRef(0);
  const favouriteMutationQueueRef = useRef(Promise.resolve());
  const pendingFavouriteIdentitiesRef = useRef(new Set());
  const cartItemsRef = useRef([]);
  const isStorageHydratedRef = useRef(false);

  favouritesRef.current = favourites;
  cartItemsRef.current = cartItems;
  isStorageHydratedRef.current = isStorageHydrated;

  const replaceFavourites = useCallback(nextFavourites => {
    const uniqueFavourites = getUniqueFavourites(nextFavourites);
    favouritesRef.current = uniqueFavourites;
    setFavouritesState(uniqueFavourites);
    return uniqueFavourites;
  }, []);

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
        ] = await Promise.all([
          AsyncStorage.getItem(CART_VISIBILITY_KEY),
          AsyncStorage.getItem(CART_KEY),
          AsyncStorage.getItem(SAVED_PAYMENTS_KEY),
          AsyncStorage.getItem(ORDERS_KEY),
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
      favouriteDataVersionRef.current += 1;
      const sessionFavoriteVersion = favouriteDataVersionRef.current;
      const favoriteRefreshRequestId = ++favouritesRefreshRequestId.current;
      customerIdRef.current = null;
      setCustomerId(null);
      replaceFavourites([]);
      setIsFavouritesLoading(Boolean(token));
      setFavouritesError('');
      setSelectedAddressState(null);
      setLocationCoordsState(null);
      setLocationLabelState('');
      setIsAddressReady(!token);

      if (!token) {
        setIsFavouritesLoading(false);
        return;
      }

      try {
        const profileResponse = await getCustomerProfile();
        const customer =
          profileResponse?.data?.customer || profileResponse?.customer;
        const id = customer?._id || customer?.id;
        if (!id) {
          throw new Error('Authenticated customer profile has no customer ID.');
        }

        const [
          storedAddress,
          storedCoords,
          storedLocationLabel,
          currentToken,
        ] = await Promise.all([
          AsyncStorage.getItem(getUserStorageKey(SELECTED_ADDRESS_KEY, id)),
          AsyncStorage.getItem(getUserStorageKey(LOCATION_COORDS_KEY, id)),
          AsyncStorage.getItem(getUserStorageKey(LOCATION_LABEL_KEY, id)),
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

        try {
          const favoritesResponse = await getFavorites();
          if (
            mounted &&
            requestId === sessionRequestId.current &&
            favoriteRefreshRequestId === favouritesRefreshRequestId.current &&
            sessionFavoriteVersion === favouriteDataVersionRef.current
          ) {
            const persisted = getConfirmedFavourites(favoritesResponse);
            replaceFavourites(persisted);
            setFavouritesError('');
            AsyncStorage.setItem(
              getUserStorageKey(FAVOURITES_KEY, customerKey),
              JSON.stringify(persisted),
            ).catch(error =>
              console.warn('Unable to cache confirmed favorites:', error),
            );
          }
        } catch (error) {
          if (
            mounted &&
            requestId === sessionRequestId.current &&
            favoriteRefreshRequestId === favouritesRefreshRequestId.current
          ) {
            setFavouritesError(getFavoriteErrorMessage(error, 'list'));
            console.warn(
              'Unable to refresh persisted favorites:',
              error.response?.status || error.message,
            );
          }
        } finally {
          if (
            mounted &&
            requestId === sessionRequestId.current &&
            favoriteRefreshRequestId === favouritesRefreshRequestId.current
          ) {
            setIsFavouritesLoading(false);
          }
        }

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
        const restoredCurrentLocationLabel = cachedCoords
          ? storedLocationLabel || ''
          : '';
        if (storedLocationLabel && !cachedCoords) {
          AsyncStorage.removeItem(
            getUserStorageKey(LOCATION_LABEL_KEY, customerKey),
          ).catch(error =>
            console.warn('Unable to clear an invalid current-location label:', error),
          );
        }

        if (cachedAddress) {
          const cachedAddressCoordinates =
            getAddressCoordinates(cachedAddress);
          setSelectedAddressState(cachedAddress);
          setLocationCoordsState(cachedAddressCoordinates);
          setLocationLabelState('');
          AsyncStorage.removeItem(
            getUserStorageKey(LOCATION_LABEL_KEY, customerKey),
          ).catch(error =>
            console.warn('Unable to clear stale current-location label:', error),
          );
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
          setLocationLabelState(restoredCurrentLocationLabel);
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
            (restoredCurrentLocationLabel
              ? null
              : addresses.find(item => item.isDefault || item.default) ||
                addresses[0] ||
                null);
          pendingAddressRef.current = null;

          if (selected) {
            const normalizedAddress = normalizeDeliveryAddress(selected);
            const coords = getAddressCoordinates(normalizedAddress);
            setSelectedAddressState(normalizedAddress);
            setLocationCoordsState(coords);
            setLocationLabelState('');
            await AsyncStorage.removeItem(
              getUserStorageKey(LOCATION_LABEL_KEY, customerKey),
            );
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
            setLocationLabelState(restoredCurrentLocationLabel);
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
          if (favoriteRefreshRequestId === favouritesRefreshRequestId.current) {
            setIsFavouritesLoading(false);
            setFavouritesError(getFavoriteErrorMessage(error, 'list'));
          }
          console.warn(
            'Unable to load customer session data:',
            error.response?.status || error.message,
          );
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
        if (mounted) {
          setIsAddressReady(true);
          setIsFavouritesLoading(false);
          setFavouritesError(getFavoriteErrorMessage(error, 'list'));
        }
      });

    return () => {
      mounted = false;
      sessionRequestId.current += 1;
      unsubscribe();
    };
  }, [replaceFavourites]);

  // ─── Persist cart items whenever they change ──────────────
  useEffect(() => {
    if (!isStorageHydrated) return;
    AsyncStorage.setItem(CART_KEY, JSON.stringify(cartItems)).catch(error =>
      console.warn('Unable to save cart:', error),
    );
  }, [cartItems, isStorageHydrated]);

  useEffect(() => {
    if (!isStorageHydrated) return;
    const activeCustomerId = customerIdRef.current;
    if (!activeCustomerId) return;
    const key = getUserStorageKey(FAVOURITES_KEY, activeCustomerId);
    AsyncStorage.setItem(key, JSON.stringify(favourites)).catch(error =>
      console.warn('Unable to save favourites:', error),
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

  const setCurrentLocation = useCallback(value => {
    pendingAddressRef.current = null;
    setSelectedAddressState(null);
    setLocationCoordsState(value);

    const activeCustomerId = customerIdRef.current;
    if (!activeCustomerId) {
      setLocationLabelState(value?.label || '');
      return;
    }

    setLocationLabelState(value?.label || '');

    Promise.all([
      AsyncStorage.removeItem(
        getUserStorageKey(SELECTED_ADDRESS_KEY, activeCustomerId),
      ),
      value?.lat !== undefined && value?.lng !== undefined
        ? AsyncStorage.setItem(
            getUserStorageKey(LOCATION_COORDS_KEY, activeCustomerId),
            JSON.stringify({ lat: value.lat, lng: value.lng }),
          )
        : AsyncStorage.removeItem(
            getUserStorageKey(LOCATION_COORDS_KEY, activeCustomerId),
          ),
      value?.label
        ? AsyncStorage.setItem(
            getUserStorageKey(LOCATION_LABEL_KEY, activeCustomerId),
            value.label,
          )
        : AsyncStorage.removeItem(
            getUserStorageKey(LOCATION_LABEL_KEY, activeCustomerId),
          ),
    ]).catch(error =>
      console.warn('Unable to persist the current location:', error),
    );
  }, []);

  const setSelectedAddress = useCallback(address => {
    const normalizedAddress = normalizeDeliveryAddress(address);
    setSelectedAddressState(normalizedAddress);
    const activeCustomerId = customerIdRef.current;
    if (!activeCustomerId) {
      pendingAddressRef.current = normalizedAddress;
      setLocationCoordsState(getAddressCoordinates(normalizedAddress));
      setLocationLabelState('');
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
      setLocationLabelState('');
      AsyncStorage.setItem(
        addressStorageKey,
        JSON.stringify(normalizedAddress),
      ).catch(error =>
        console.warn('Unable to save selected address:', error),
      );
      AsyncStorage.removeItem(
        getUserStorageKey(LOCATION_LABEL_KEY, activeCustomerId),
      ).catch(error =>
        console.warn('Unable to clear current-location label:', error),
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
      setLocationLabelState('');
      setLocationCoordsState(null);
      AsyncStorage.removeItem(addressStorageKey).catch(error =>
        console.warn('Unable to clear selected address:', error),
      );
      AsyncStorage.removeItem(locationStorageKey).catch(error =>
        console.warn('Unable to clear saved location:', error),
      );
      AsyncStorage.removeItem(
        getUserStorageKey(LOCATION_LABEL_KEY, activeCustomerId),
      ).catch(error =>
        console.warn('Unable to clear current-location label:', error),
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

  const addToCart = useCallback(
    (item, options = {}) => {
      if (!item?.id) return;
      const itemName = item?.name || 'Item';
      const identity = getCartItemIdentity(item);
      const isNewItem = !cartItemsRef.current.some(
        cartItem => getCartItemIdentity(cartItem) === identity,
      );
      setCartItems(current => {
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
      if (!options?.silent) {
        showSuccess(
          isNewItem ? 'Added to cart' : 'Cart updated',
          itemName,
          {
            icon: 'bag-check',
            dedupeKey: `cart:${item.id}`,
            duration: 2000,
          },
        );
      }
    },
    [showSuccess],
  );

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

  const removeFromCart = useCallback(
    (itemOrId, options = {}) => {
      const identity =
        typeof itemOrId === 'object' ? getCartItemIdentity(itemOrId) : null;
      const itemName =
        typeof itemOrId === 'object' ? itemOrId?.name || 'Item' : 'Item';
      setCartItems(current =>
        current.filter(item =>
          identity
            ? getCartItemIdentity(item) !== identity
            : item.id !== itemOrId,
        ),
      );
      if (!options?.silent) {
        showInfo('Removed from cart', itemName, {
          icon: 'trash-outline',
          dedupeKey: `cart-remove:${identity || itemOrId}`,
          duration: 2000,
        });
      }
    },
    [showInfo],
  );

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const toggleFavourite = useCallback(
    (item, { suppressFeedback = false } = {}) => {
      if (!item?.id && !item?._id) {
        return Promise.resolve({ success: false });
      }
      const itemId = String(item.id || item._id);
      const identity = getFavouriteItemIdentity({ ...item, id: itemId });
      const itemName = item?.name || item?.title || 'Dish';
      if (pendingFavouriteIdentitiesRef.current.has(identity)) {
        return Promise.resolve({ success: false, duplicate: true });
      }

      const matchesItem = favourite => {
        return getFavouriteItemIdentity(favourite) === identity;
      };

      const vendorType =
        item.vendorType ||
        item.vendor?.vendorType ||
        (item.tiffinHouse ? 'tiffinHouse' : 'vendor');
      const vendorId =
        item.vendorId ||
        (typeof item.vendor === 'object'
          ? item.vendor?._id || item.vendor?.id
          : item.vendor) ||
        (typeof item.tiffinHouse === 'object'
          ? item.tiffinHouse?._id || item.tiffinHouse?.id
          : item.tiffinHouse);
      pendingFavouriteIdentitiesRef.current.add(identity);
      const mutate = async () => {
        try {
          const token = await getCustomerToken();
          if (!token) {
            const error = new Error('Authentication is required.');
            error.code = 'AUTH_REQUIRED';
            throw error;
          }

          const exists = favouritesRef.current.some(matchesItem);
          const favoriteType = item.favoriteType || 'dish';
          const action = exists ? 'remove' : 'add';
          if (favoriteDiagnosticsEnabled) {
            console.info('[Favorites] button action', {
              action,
              itemId,
              vendorId: vendorId ? String(vendorId) : undefined,
              vendorType,
              favoriteType,
            });
          }
          const response = exists
            ? await removeFavorite(itemId, { vendorType, favoriteType })
            : await addFavorite({
                itemId,
                vendorType,
                favoriteType,
                ...(vendorId ? { vendorId } : {}),
              });
          const confirmed = getConfirmedFavourites(response);
          const itemIsPresent = confirmed.some(matchesItem);
          if (exists === itemIsPresent) {
            throw new Error(
              exists
                ? 'Favorites service did not confirm removal.'
                : 'Favorites service did not confirm the saved item.',
            );
          }
          if ((await getCustomerToken()) !== token) {
            return { success: false, stale: true };
          }

          favouriteDataVersionRef.current += 1;
          favouritesRefreshRequestId.current += 1;
          replaceFavourites(confirmed);
          setFavouritesError('');
          const activeCustomerId = customerIdRef.current;
          if (isStorageHydratedRef.current && activeCustomerId) {
            AsyncStorage.setItem(
              getUserStorageKey(FAVOURITES_KEY, activeCustomerId),
              JSON.stringify(confirmed),
            ).catch(error =>
              console.warn('Unable to cache confirmed favorites:', error),
            );
          }

          if (!suppressFeedback) {
            if (exists) {
              showInfo('Removed from favorites', itemName, {
                icon: 'heart-dislike-outline',
                dedupeKey: `fav-rem:${identity}`,
                duration: 2200,
              });
            } else {
              showSuccess('Added to your favorites ❤️', itemName, {
                icon: 'heart',
                dedupeKey: `fav-add:${identity}`,
                duration: 2400,
              });
            }
          }
          return { success: true, added: !exists, itemName };
        } catch (error) {
          if (error.code !== 'AUTH_REQUIRED') {
            console.warn('Unable to update favorites:', error.response?.status || error.message);
          }
          showError(
            'Could not update favorites',
            error.code === 'AUTH_REQUIRED'
              ? 'Sign in to save or remove favorites.'
              : getFavoriteErrorMessage(error),
            { dedupeKey: `fav-err:${identity}` },
          );
          return { success: false, error };
        }
      };

      const queuedMutation = favouriteMutationQueueRef.current.then(
        mutate,
        mutate,
      );
      favouriteMutationQueueRef.current = queuedMutation.catch(() => {});
      return queuedMutation.finally(() => {
        pendingFavouriteIdentitiesRef.current.delete(identity);
      });
    },
    [replaceFavourites, showError, showInfo, showSuccess],
  );

  const refreshFavourites = useCallback(async () => {
    let token;
    try {
      token = await getCustomerToken();
    } catch (error) {
      setFavouritesError('Favorites could not be refreshed. Please try again.');
      console.warn(
        'Unable to read customer session for favorite refresh:',
        error.message,
      );
      return { success: false, error };
    }

    const activeCustomerId = customerIdRef.current;
    if (!token || !activeCustomerId) {
      setFavouritesError('Sign in to view your favorites.');
      return { success: false };
    }

    const requestId = ++favouritesRefreshRequestId.current;
    const dataVersion = favouriteDataVersionRef.current;
    setIsFavouritesLoading(true);
    setFavouritesError('');

    const isCurrentRequest = () =>
      requestId === favouritesRefreshRequestId.current &&
      dataVersion === favouriteDataVersionRef.current &&
      customerIdRef.current === activeCustomerId;

    try {
      const response = await getFavorites();
      if (!isCurrentRequest() || (await getCustomerToken()) !== token) {
        return { success: false, stale: true };
      }

      const confirmed = getConfirmedFavourites(response);
      replaceFavourites(confirmed);
      setFavouritesError('');
      AsyncStorage.setItem(
        getUserStorageKey(FAVOURITES_KEY, activeCustomerId),
        JSON.stringify(confirmed),
      ).catch(error =>
        console.warn('Unable to cache confirmed favorites:', error),
      );
      return { success: true };
    } catch (error) {
      const currentToken = await getCustomerToken().catch(() => null);
      if (isCurrentRequest() && currentToken === token) {
        setFavouritesError(getFavoriteErrorMessage(error, 'list'));
        console.warn(
          'Unable to refresh favorites:',
          error.response?.status || error.message,
        );
      }
      return { success: false, error };
    } finally {
      if (requestId === favouritesRefreshRequestId.current) {
        setIsFavouritesLoading(false);
      }
    }
  }, [replaceFavourites]);

  const clearFavourites = useCallback(async () => {
    let removedCount = 0;
    for (const favourite of [...favouritesRef.current]) {
      const result = await toggleFavourite(favourite, {
        suppressFeedback: true,
      });
      if (!result.success) {
        return { success: false, removedCount };
      }
      removedCount += 1;
    }
    if (removedCount > 0) {
      showInfo('Favourites cleared', 'All saved items were removed.');
    }
    return { success: true, removedCount };
  }, [showInfo, toggleFavourite]);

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
      setCurrentLocation,
      locationLabel,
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
      isFavouritesLoading,
      favouritesError,
      refreshFavourites,
      toggleFavourite,
      clearFavourites,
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
      setCurrentLocation,
      locationLabel,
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
      isFavouritesLoading,
      favouritesError,
      refreshFavourites,
      toggleFavourite,
      clearFavourites,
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
