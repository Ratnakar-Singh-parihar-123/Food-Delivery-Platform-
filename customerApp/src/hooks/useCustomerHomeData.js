import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  getOrderDetails,
  getCustomerOrders,
  getCustomerProfile,
  getFoodCategories,
  getNearbyPopularFoods,
} from '../api/customerApi';
import {
  getNearbyTiffinHouses,
  getNearbyVendors,
  TIFFIN_HOUSE_SEARCH_RADIUS_KM,
} from '../api/vendorApi';
import {
  buildImageUrl,
  getFoodItemImageUri,
} from '../utils/foodImageHelper';
import { getFormattedDistance } from '../utils/distanceUtils';
import { getAddressServiceabilityParams } from '../utils/locationUtils';
import { isTerminalOrderStatus } from '../utils/activeOrderUtils';
import formatVendorTypeLabel from '../utils/vendorTypeLabel';

const isCanceled = error =>
  error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError';

const formatVendor = (vendor, userCoords = null) => ({
  id: vendor._id || vendor.id,
  name: vendor.businessName,
  categoryLabel: formatVendorTypeLabel(vendor.businessType),
  image: vendor.profileImage ? buildImageUrl(vendor.profileImage) : null,
  rating:
    Number.isFinite(vendor.rating) && vendor.rating > 0 ? vendor.rating : null,
  ratingCount: Number.isFinite(vendor.totalRatings)
    ? vendor.totalRatings
    : null,
  distance: getFormattedDistance(vendor, userCoords),
  address: vendor.address,
  location: vendor.location,
  minimumOrder:
    Number.isFinite(vendor.minimumOrderAmount) &&
    vendor.minimumOrderAmount > 0
      ? `₹${vendor.minimumOrderAmount}`
      : null,
  time:
    Number.isFinite(vendor.averagePreparationTime) &&
    vendor.averagePreparationTime > 0
      ? `${vendor.averagePreparationTime} min prep`
      : null,
  availability:
    typeof vendor.isOnline === 'boolean'
      ? vendor.isOnline
        ? 'Online'
        : 'Offline'
      : null,
  deliveryFee: vendor.deliveryFee != null ? String(vendor.deliveryFee) : null,
  promoted: vendor.isTop === true || vendor.isPromoted === true,
  badge: vendor.badge || null,
});

export default function useCustomerHomeData(locationCoords, selectedAddress) {
  const latitude = locationCoords?.lat;
  const longitude = locationCoords?.lng;
  const { pinCode, locality } = getAddressServiceabilityParams(
    selectedAddress,
    { lat: latitude, lng: longitude },
  );
  const serviceabilityParams = useMemo(
    () => ({
      ...(pinCode ? { pinCode } : {}),
      ...(locality ? { locality } : {}),
    }),
    [locality, pinCode],
  );

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ name: 'Customer', avatar: null });
  const [activeOrders, setActiveOrders] = useState([]);
  const [foodCategories, setFoodCategories] = useState([]);
  const [foodCategoriesError, setFoodCategoriesError] = useState('');
  const [nearbyVendors, setNearbyVendors] = useState([]);
  const [nearbyVendorsLoading, setNearbyVendorsLoading] = useState(false);
  const [nearbyVendorsError, setNearbyVendorsError] = useState('');
  const [topFoodSpots, setTopFoodSpots] = useState([]);
  const [topFoodSpotsLoading, setTopFoodSpotsLoading] = useState(false);
  const [topFoodSpotsError, setTopFoodSpotsError] = useState('');
  const [nearbyPopularFoods, setNearbyPopularFoods] = useState([]);
  const [popularFoodsLoading, setPopularFoodsLoading] = useState(false);
  const [popularFoodsError, setPopularFoodsError] = useState('');
  const [tiffinHouses, setTiffinHouses] = useState([]);
  const [tiffinLoading, setTiffinLoading] = useState(false);
  const [tiffinError, setTiffinError] = useState('');
  const [fastDeliveryVendors, setFastDeliveryVendors] = useState([]);
  const [fastDeliveryLoading, setFastDeliveryLoading] = useState(false);
  const [fastDeliveryError, setFastDeliveryError] = useState('');
  const [filteredVendors, setFilteredVendors] = useState([]);
  const [appliedFilter, setAppliedFilter] = useState(null);

  const mountedRef = useRef(true);
  const locationRequestId = useRef(0);
  const locationController = useRef(null);
  const filterController = useRef(null);
  const initialLoadController = useRef(null);
  const activeOrderController = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      locationRequestId.current += 1;
      locationController.current?.abort();
      filterController.current?.abort();
      initialLoadController.current?.abort();
      activeOrderController.current?.abort();
    };
  }, []);

  const fetchActiveOrder = useCallback(async () => {
    activeOrderController.current?.abort();
    const controller = new AbortController();
    activeOrderController.current = controller;

    try {
      const response = await getCustomerOrders(
        { type: 'current', page: 1, limit: 10 },
        { signal: controller.signal },
      );
      if (!mountedRef.current || controller.signal.aborted) return;
      const orderList = Array.isArray(response?.data?.orders)
        ? response.data.orders
        : [];
      const currentOrders = orderList.filter(
        order => !isTerminalOrderStatus(order?.status),
      );
      const ordersWithDetails = await Promise.all(
        currentOrders.map(async order => {
          const itemLists = [
            ...(Array.isArray(order?.items) ? [order.items] : []),
            ...(Array.isArray(order?.subOrders)
              ? order.subOrders.map(subOrder => subOrder?.items || [])
              : []),
          ];
          const hasMissingItemImage = itemLists.some(items =>
            items.some(item => !getFoodItemImageUri(item)),
          );
          const isParentOrder =
            Array.isArray(order?.vendors) && order.vendors.length > 0;
          if (!isParentOrder && !hasMissingItemImage) {
            return order;
          }

          const orderId = order._id || order.id;
          if (!orderId) return order;

          try {
            const details = await getOrderDetails(orderId, {
              signal: controller.signal,
            });
            return {
              ...order,
              ...(details?.data?.order || {}),
              ...(details?.data?.subOrders
                ? { subOrders: details.data.subOrders }
                : {}),
            };
          } catch (error) {
            if (!isCanceled(error) && !controller.signal.aborted) {
              console.warn(
                'Failed to load active order item details:',
                error,
              );
            }
            return order;
          }
        }),
      );
      if (!mountedRef.current || controller.signal.aborted) return;
      setActiveOrders(ordersWithDetails);
    } catch (error) {
      if (!isCanceled(error)) {
        console.warn('Failed to fetch active order on home screen:', error);
      }
    }
  }, []);

  const cancelActiveOrder = useCallback(() => {
    activeOrderController.current?.abort();
  }, []);

  const fetchFoodCategories = useCallback(async signal => {
    setFoodCategoriesError('');
    try {
      const response = await getFoodCategories({ signal });
      if (mountedRef.current && !signal?.aborted && response.success) {
        setFoodCategories(Array.isArray(response.data) ? response.data : []);
      } else if (mountedRef.current && !signal?.aborted) {
        setFoodCategoriesError('Could not load food categories.');
      }
    } catch (error) {
      if (!isCanceled(error)) {
        console.warn('Food categories error:', error);
        if (mountedRef.current && !signal?.aborted) {
          setFoodCategoriesError('Could not load food categories.');
        }
      }
    }
  }, []);

  const fetchNearbyVendors = useCallback(
    async (lat, lng, requestId, signal) => {
      if (requestId === locationRequestId.current && mountedRef.current) {
        setNearbyVendorsLoading(true);
        setNearbyVendorsError('');
      }
      try {
        const response = await getNearbyVendors(
          {
            lat,
            lng,
            radius: 10,
            sortBy: 'rating',
            limit: 10,
            ...serviceabilityParams,
          },
          { signal },
        );
        if (
          signal.aborted ||
          requestId !== locationRequestId.current ||
          !mountedRef.current
        ) {
          return;
        }
        const vendors =
          response.data?.vendors || response.data?.data?.vendors || [];
        const userCoords = { lat, lng };
        setNearbyVendors(vendors.map(v => formatVendor(v, userCoords)));
      } catch (error) {
        if (!isCanceled(error) && requestId === locationRequestId.current) {
          console.error('Nearby vendors error:', error);
          setNearbyVendorsError(
            error?.response
              ? 'Could not load kitchens for this location.'
              : 'Connection problem. Check your internet and try again.',
          );
        }
      } finally {
        if (requestId === locationRequestId.current && mountedRef.current) {
          setNearbyVendorsLoading(false);
        }
      }
    },
    [serviceabilityParams],
  );

  const fetchTopFoodSpots = useCallback(
    async (lat, lng, requestId, signal) => {
      if (requestId === locationRequestId.current && mountedRef.current) {
        setTopFoodSpotsLoading(true);
        setTopFoodSpotsError('');
      }
      try {
        const response = await getNearbyVendors(
          {
            lat,
            lng,
            radius: 10,
            sortBy: 'distance',
            onlyTop: true,
            limit: 10,
            ...serviceabilityParams,
          },
          { signal },
        );
        if (
          signal.aborted ||
          requestId !== locationRequestId.current ||
          !mountedRef.current
        ) {
          return;
        }
        const vendors =
          response.data?.vendors || response.data?.data?.vendors || [];
        const userCoords = { lat, lng };
        setTopFoodSpots(vendors.map(vendor => formatVendor(vendor, userCoords)));
      } catch (error) {
        if (!isCanceled(error) && requestId === locationRequestId.current) {
          console.error('Top food spots error:', error);
          setTopFoodSpotsError(
            error?.response
              ? 'Could not load featured kitchens for this location.'
              : 'Connection problem. Check your internet and try again.',
          );
        }
      } finally {
        if (requestId === locationRequestId.current && mountedRef.current) {
          setTopFoodSpotsLoading(false);
        }
      }
    },
    [serviceabilityParams],
  );

  const fetchNearbyPopularFood = useCallback(
    async (lat, lng, requestId, signal) => {
      if (requestId === locationRequestId.current && mountedRef.current) {
        setPopularFoodsLoading(true);
        setPopularFoodsError('');
      }
      try {
        const response = await getNearbyPopularFoods(
          {
            lat,
            lng,
            radius: 10,
            limit: 12,
            ...serviceabilityParams,
          },
          { signal },
        );
        if (
          signal.aborted ||
          requestId !== locationRequestId.current ||
          !mountedRef.current
        ) {
          return;
        }
        const foods =
          response.data?.popularFoods ||
          response.data?.data?.popularFoods ||
          response.data?.foods ||
          [];
        setNearbyPopularFoods(
          (Array.isArray(foods) ? foods : []).filter(item => {
            const food = item?.menuItem || item?.product;
            const vendor = item?.vendor || food?.vendor;
            const vendorId =
              vendor?._id ||
              vendor?.id ||
              (typeof vendor === 'string' ? vendor : null) ||
              food?.vendorId ||
              item?.vendorId;
            const foodId = food?._id || food?.id;
            const name = typeof food?.name === 'string' ? food.name.trim() : '';
            const vendorName =
              typeof vendor?.businessName === 'string'
                ? vendor.businessName.trim()
                : typeof food?.vendorName === 'string'
                ? food.vendorName.trim()
                : '';
            const rawPrice = food?.price;
            const price = Number(rawPrice);

            return Boolean(
              food &&
                foodId &&
                vendorId &&
                name &&
                vendorName &&
                food.isAvailable !== false &&
                rawPrice !== null &&
                rawPrice !== undefined &&
                String(rawPrice).trim() !== '' &&
                Number.isFinite(price) &&
                price >= 0,
            );
          }),
        );
      } catch (error) {
        if (!isCanceled(error) && requestId === locationRequestId.current) {
          console.error('Failed to fetch popular foods:', error);
          setPopularFoodsError(
            error?.response
              ? 'Could not load popular dishes for this location.'
              : 'Connection problem. Check your internet and try again.',
          );
        }
      } finally {
        if (requestId === locationRequestId.current && mountedRef.current) {
          setPopularFoodsLoading(false);
        }
      }
    },
    [serviceabilityParams],
  );

  const fetchTiffinHouses = useCallback(
    async (lat, lng, requestId, signal) => {
      if (requestId === locationRequestId.current && mountedRef.current) {
        setTiffinError('');
        setTiffinLoading(true);
      }
      try {
        const response = await getNearbyTiffinHouses(
          {
            lat,
            lng,
            radius: TIFFIN_HOUSE_SEARCH_RADIUS_KM,
            page: 1,
            limit: 6,
            sortBy: 'distance',
          },
          { signal },
        );
        if (
          signal.aborted ||
          requestId !== locationRequestId.current ||
          !mountedRef.current
        ) {
          return;
        }
        const userCoords = { lat, lng };
        setTiffinHouses(
          (response?.data?.vendors || []).map(vendor => {
            const mealCount = Number(vendor.availableMeals);
            const availableMeals =
              Number.isFinite(mealCount) && mealCount > 0 ? mealCount : 0;
            const startingPrice =
              availableMeals > 0 &&
              Number.isFinite(vendor.startingPrice) &&
              vendor.startingPrice >= 0
                ? vendor.startingPrice
                : null;

            return {
              id: vendor._id,
              name: vendor.businessName,
              cuisine: vendor.businessType || 'Tiffin House',
              image: vendor.profileImage
                ? buildImageUrl(vendor.profileImage)
                : null,
              rating:
                Number.isFinite(vendor.rating) && vendor.rating > 0
                  ? vendor.rating
                  : null,
              distance: getFormattedDistance(vendor, userCoords),
              availableMeals,
              startingPrice,
              mealTimings: vendor.mealTimings,
              address: vendor.address,
              location: vendor.location,
            };
          }),
        );
      } catch (error) {
        if (!isCanceled(error) && requestId === locationRequestId.current) {
          console.warn('Tiffin houses error:', error);
          setTiffinError(
            error?.response
              ? 'Could not load Tiffin Houses for this location.'
              : 'Connection problem. Check your internet and try again.',
          );
        }
      } finally {
        if (requestId === locationRequestId.current && mountedRef.current) {
          setTiffinLoading(false);
        }
      }
    },
    [],
  );

  const fetchFastDelivery = useCallback(
    async (lat, lng, requestId, signal) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setFastDeliveryVendors([]);
        setFastDeliveryLoading(false);
        return;
      }
      if (requestId === locationRequestId.current && mountedRef.current) {
        setFastDeliveryLoading(true);
        setFastDeliveryError('');
      }
      try {
        const response = await getNearbyVendors(
          {
            lat,
            lng,
            radius: 10,
            sortBy: 'distance',
            limit: 10,
            maxTime: 30,
            onlineOnly: true,
            ...serviceabilityParams,
          },
          { signal },
        );
        if (
          signal.aborted ||
          requestId !== locationRequestId.current ||
          !mountedRef.current
        ) {
          return;
        }
        const vendors =
          response.data?.vendors || response.data?.data?.vendors || [];
        const userCoords = { lat, lng };
        setFastDeliveryVendors(
          vendors.map(vendor => ({
            id: vendor._id,
            name: vendor.businessName,
            distance: getFormattedDistance(vendor, userCoords),
            address: vendor.address,
            location: vendor.location,
            time:
              Number.isFinite(vendor.averagePreparationTime) &&
              vendor.averagePreparationTime > 0
                ? `${vendor.averagePreparationTime} min prep`
                : null,
            rating:
              Number.isFinite(vendor.rating) && vendor.rating > 0
                ? vendor.rating
                : null,
            image: vendor.profileImage
              ? buildImageUrl(vendor.profileImage)
              : null,
          })),
        );
      } catch (error) {
        if (!isCanceled(error) && requestId === locationRequestId.current) {
          console.warn('Quick prep vendors error:', error);
          setFastDeliveryError(
            error?.response
              ? 'Could not load Quick Prep kitchens for this location.'
              : 'Connection problem. Check your internet and try again.',
          );
        }
      } finally {
        if (requestId === locationRequestId.current && mountedRef.current) {
          setFastDeliveryLoading(false);
        }
      }
    },
    [serviceabilityParams],
  );

  const loadLocationDependentData = useCallback(
    async (lat, lng) => {
      locationController.current?.abort();
      filterController.current?.abort();
      const controller = new AbortController();
      locationController.current = controller;
      const requestId = ++locationRequestId.current;

      setNearbyVendors([]);
      setNearbyVendorsLoading(false);
      setNearbyVendorsError('');
      setTopFoodSpots([]);
      setTopFoodSpotsLoading(false);
      setTopFoodSpotsError('');
      setNearbyPopularFoods([]);
      setPopularFoodsLoading(false);
      setPopularFoodsError('');
      setTiffinHouses([]);
      setFastDeliveryVendors([]);
      setFastDeliveryLoading(false);
      setFastDeliveryError('');
      setTiffinError('');
      setTiffinLoading(false);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      await Promise.allSettled([
        fetchNearbyVendors(lat, lng, requestId, controller.signal),
        fetchTopFoodSpots(lat, lng, requestId, controller.signal),
        fetchNearbyPopularFood(lat, lng, requestId, controller.signal),
        fetchTiffinHouses(lat, lng, requestId, controller.signal),
        fetchFastDelivery(lat, lng, requestId, controller.signal),
      ]);
    },
    [
      fetchFastDelivery,
      fetchNearbyPopularFood,
      fetchNearbyVendors,
      fetchTopFoodSpots,
      fetchTiffinHouses,
    ],
  );

  useEffect(() => {
    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
    ) {
      loadLocationDependentData(latitude, longitude);
    } else {
      loadLocationDependentData(null, null);
    }
  }, [loadLocationDependentData, latitude, longitude]);

  useEffect(() => {
    let previousState = AppState.currentState || 'active';
    const subscription = AppState.addEventListener('change', nextState => {
      const resumed =
        (previousState === 'inactive' || previousState === 'background') &&
        nextState === 'active';
      previousState = nextState;
      if (resumed && Number.isFinite(latitude) && Number.isFinite(longitude)) {
        loadLocationDependentData(latitude, longitude);
      }
    });

    return () => subscription.remove();
  }, [latitude, loadLocationDependentData, longitude]);

  const applyFilter = useCallback(
    async (filterType, foodType) => {
      setAppliedFilter(filterType);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return false;
      }

      filterController.current?.abort();
      const controller = new AbortController();
      filterController.current = controller;
      const params = {
        lat: latitude,
        lng: longitude,
        radius: 10,
        sortBy: 'distance',
        limit: 10,
        ...serviceabilityParams,
      };
      if (foodType === 'veg') params.isVeg = true;
      else if (foodType === 'nonveg') params.isVeg = false;
      if (filterType === 'fast') params.maxTime = 30;
      if (filterType === 'top') params.minRating = 4;

      try {
        const response = await getNearbyVendors(params, {
          signal: controller.signal,
        });
        if (!mountedRef.current || controller.signal.aborted) return false;
        const vendors =
          response.data?.vendors || response.data?.data?.vendors || [];
        setFilteredVendors(
          vendors.map(v => formatVendor(v, { lat: latitude, lng: longitude })),
        );
        return true;
      } catch (error) {
        if (!isCanceled(error)) console.warn('Filter error:', error);
        return false;
      }
    },
    [latitude, longitude, serviceabilityParams],
  );

  const loadInitialData = useCallback(async ({ showLoading = true } = {}) => {
    initialLoadController.current?.abort();
    const controller = new AbortController();
    initialLoadController.current = controller;
    if (showLoading) setLoading(true);
    try {
      const [profileResult] = await Promise.allSettled([
        getCustomerProfile({ signal: controller.signal }),
        fetchFoodCategories(controller.signal),
      ]);
      if (profileResult.status === 'rejected' && !isCanceled(profileResult.reason)) {
        console.warn('Customer profile error:', profileResult.reason);
      }
      if (
        profileResult.status === 'fulfilled' &&
        profileResult.value?.success &&
        mountedRef.current &&
        !controller.signal.aborted
      ) {
        const data = profileResult.value.data;
        const user = data?.customer || data?.user || data;
        const image = user?.profileImage
          ? buildImageUrl(user.profileImage)
          : null;
        setProfile({
          name: user?.fullName || user?.name || 'Foodie',
          avatar: image,
        });
      }
    } catch (error) {
      if (!isCanceled(error)) console.warn('Initial load error:', error);
    } finally {
      if (showLoading && mountedRef.current && !controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [fetchFoodCategories]);

  const retryFoodCategories = useCallback(
    () => fetchFoodCategories(),
    [fetchFoodCategories],
  );

  return {
    activeOrders,
    appliedFilter,
    applyFilter,
    cancelActiveOrder,
    fastDeliveryVendors,
    fetchActiveOrder,
    filteredVendors,
    foodCategories,
    loadInitialData,
    loadLocationDependentData,
    loading,
    nearbyPopularFoods,
    popularFoodsError,
    popularFoodsLoading,
    nearbyVendors,
    nearbyVendorsError,
    nearbyVendorsLoading,
    topFoodSpots,
    topFoodSpotsError,
    topFoodSpotsLoading,
    foodCategoriesError,
    profile,
    retryFoodCategories,
    fastDeliveryError,
    fastDeliveryLoading,
    tiffinError,
    tiffinHouses,
    tiffinLoading,
  };
}
