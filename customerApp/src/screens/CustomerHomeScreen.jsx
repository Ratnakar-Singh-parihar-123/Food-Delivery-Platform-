import AppText from '../components/common/AppText';
import AppTextInput from '../components/common/AppTextInput';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  FlatList,
  Image,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  View,
  Alert,
  Linking,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  ActiveOrdersSection,
  FeaturedRestaurantCard,
  PopularFoodCard,
  FastDeliveryCard,
  RestaurantCard,
  TiffinHouseCard,
} from '../components/home/HomeCards';
import HomeSearchResults from '../components/home/HomeSearchResults';
import {
  HomeDietaryFilterModal,
  HomeLocationModal,
} from '../components/home/HomeOverlays';
import HomeSkeleton from '../components/home/HomeSkeleton';
import CustomerPromoCarousel from '../components/home/CustomerPromoCarousel';

import { getAddresses } from '../api/customerApi';
import { quickFilters } from '../data/homeData';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppUI } from '../context/AppUIContext';
import { useVegFilter } from '../context/VegFilterContext';
import { useNotificationBadge } from '../context/NotificationBadgeContext';
import { fetchAddressFromCoords } from '../services/locationService';
import {
  getForegroundLocationPermissionStatus,
  requestForegroundLocationPermission,
} from '../services/locationPermissionService';
import { RESULTS } from 'react-native-permissions';
import useCustomerHomeData from '../hooks/useCustomerHomeData';
import useCustomerHomeSearch from '../hooks/useCustomerHomeSearch';
import DietaryBadge from '../components/DietaryBadge';
import SectionHeader from '../components/SectionHeader';
import { SkeletonBox } from '../components/common/SkeletonBox';
import {
  FadeInView,
  ScalePressable,
  StaggeredItem,
} from '../components/common/MotionPrimitives';
import voiceSearchService from '../services/voiceSearchService';
import { buildImageUrl } from '../utils/foodImageHelper';
import { getVendorDetailParams } from '../utils/vendorNavigation';
import { performBannerDestination } from '../utils/bannerDestination';
import { createCustomerHomeStyles } from './CustomerHomeScreen.styles';

const getCurrentPosition = () =>
  new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position => resolve(position),
      error => reject(error),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 50000 },
    );
  });

export default function CustomerHomeScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { applyVegFilter, vegFilterEnabled, toggleVegFilter } = useVegFilter();
  const {
    addToCart,
    cartCount,
    cartItems,
    decreaseCartItem,
    removeFromCart,
    locationCoords,
    setLocationCoords,
    setCurrentLocation,
    locationLabel,
    selectedAddress,
    setSelectedAddress,
    isAddressReady,
    showFloatingCart,
    favourites,
    isFavourite,
    toggleFavourite,
  } = useAppUI();
  const { unreadCount, refreshUnreadCount } = useNotificationBadge();
  const {
    activeOrders,
    appliedFilter,
    applyFilter,
    cancelActiveOrder,
    fastDeliveryError,
    fastDeliveryLoading,
    fastDeliveryVendors,
    fetchActiveOrder,
    filteredVendors,
    foodCategories,
    foodCategoriesError,
    loadInitialData,
    loadLocationDependentData,
    loading,
    nearbyPopularFoods,
    popularFoodsError,
    popularFoodsLoading,
    nearbyVendors,
    nearbyVendorsError,
    nearbyVendorsLoading,
    profile,
    topFoodSpots,
    topFoodSpotsError,
    topFoodSpotsLoading,
    retryFoodCategories,
    tiffinError,
    tiffinHouses,
    tiffinLoading,
  } = useCustomerHomeData(locationCoords, selectedAddress);

  const { width: liveWidth, fontScale } = useWindowDimensions();
  const stackVendorHeader = liveWidth < 370 && fontScale > 1.1;
  const styles = useMemo(
    () => createCustomerHomeStyles(colors, isDark, liveWidth),
    [colors, isDark, liveWidth],
  );

  const [filterVisible, setFilterVisible] = useState(false);
  const [vendorFoodType, setVendorFoodType] = useState('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [categoryImageErrors, setCategoryImageErrors] = useState({});
  const {
    clearSearch,
    isSearchActive,
    searchError,
    searchLoading,
    searchResults,
    searchValue,
    setSearchValue,
  } = useCustomerHomeSearch(
    vegFilterEnabled ? 'veg' : 'all',
    locationCoords,
    selectedAddress,
  );
  const [selectedFilter, setSelectedFilter] = useState(null);
  const [avatarError, setAvatarError] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const micPulseAnim = useRef(new Animated.Value(1)).current;
  const waveAnim1 = useRef(new Animated.Value(0.4)).current;
  const waveAnim2 = useRef(new Animated.Value(0.7)).current;
  const waveAnim3 = useRef(new Animated.Value(0.3)).current;
  const searchFocusAnim = useRef(new Animated.Value(0)).current;

  const [deliveryLocation, setDeliveryLocation] = useState(
    'Choose delivery location',
  );
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationPickerVisible, setLocationPickerVisible] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const insets = useSafeAreaInsets();
  const addressLookupId = useRef(0);
  const savedAddressController = useRef(null);
  const [showInitialSkeleton, setShowInitialSkeleton] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShowInitialSkeleton(false);
      return undefined;
    }
    const timer = setTimeout(() => setShowInitialSkeleton(true), 250);
    return () => clearTimeout(timer);
  }, [loading]);

  const SEARCH_PLACEHOLDERS = useMemo(
    () => [
      'Search biryani, pizza, thali...',
      'Search nearby restaurants...',
      'Craving homely tiffin meals?',
      'Search paneer, rolls, desserts...',
    ],
    [],
  );

  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const placeholderAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const interval = setInterval(() => {
      Animated.sequence([
        Animated.timing(placeholderAnim, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(placeholderAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
      setPlaceholderIdx(prev => (prev + 1) % SEARCH_PLACEHOLDERS.length);
    }, 3200);
    return () => clearInterval(interval);
  }, [placeholderAnim, SEARCH_PLACEHOLDERS.length]);

  useEffect(() => {
    Animated.timing(searchFocusAnim, {
      toValue: searchFocused || isListening ? 1 : 0,
      duration: 220,
      useNativeDriver: false,
    }).start();
  }, [searchFocused, isListening, searchFocusAnim]);

  const searchBorderColor = searchFocusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [
      isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.05)',
      colors.primary,
    ],
  });
  const placeholderOpacityStyle = useMemo(
    () => ({ opacity: isListening ? 1 : placeholderAnim }),
    [isListening, placeholderAnim],
  );

  const locationCityName = useMemo(() => {
    if (!deliveryLocation || deliveryLocation === 'Choose delivery location') {
      return 'Select Location';
    }
    return deliveryLocation.split(',')[0]?.trim() || 'Home';
  }, [deliveryLocation]);

  const stopVoiceAnimations = useCallback(() => {
    micPulseAnim.stopAnimation();
    micPulseAnim.setValue(1);
    waveAnim1.stopAnimation();
    waveAnim1.setValue(0.4);
    waveAnim2.stopAnimation();
    waveAnim2.setValue(0.7);
    waveAnim3.stopAnimation();
    waveAnim3.setValue(0.3);
  }, [micPulseAnim, waveAnim1, waveAnim2, waveAnim3]);

  const startVoiceAnimations = useCallback(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(micPulseAnim, {
          toValue: 1.25,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(micPulseAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
      ]),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim1, {
          toValue: 1,
          duration: 320,
          useNativeDriver: true,
        }),
        Animated.timing(waveAnim1, {
          toValue: 0.3,
          duration: 320,
          useNativeDriver: true,
        }),
      ]),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim2, {
          toValue: 0.3,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(waveAnim2, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
      ]),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim3, {
          toValue: 0.9,
          duration: 360,
          useNativeDriver: true,
        }),
        Animated.timing(waveAnim3, {
          toValue: 0.2,
          duration: 360,
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [micPulseAnim, waveAnim1, waveAnim2, waveAnim3]);

  useFocusEffect(
    useCallback(() => {
      fetchActiveOrder();
      refreshUnreadCount();
      return cancelActiveOrder;
    }, [cancelActiveOrder, fetchActiveOrder, refreshUnreadCount]),
  );

  const screenOpacity = useRef(new Animated.Value(0)).current;
  const screenTranslateY = useRef(new Animated.Value(14)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const modalTranslateY = useRef(new Animated.Value(400)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const heroOrbTranslateY = scrollY.interpolate({
    inputRange: [0, 180],
    outputRange: [0, 36],
    extrapolate: 'clamp',
  });

  const greetingMeta = useMemo(() => {
    const hour = new Date().getHours();
    let title = 'Delicious cravings await';
    let subtitle = 'Fresh kitchens & homely meals near you';
    if (hour < 11) {
      title = 'Good morning';
      subtitle = 'Start your day with fresh breakfast & chai';
    } else if (hour < 16) {
      title = 'Lunchtime cravings';
      subtitle = 'Hot thalis, bowls & quick bites ready now';
    } else if (hour < 21) {
      title = 'Evening bites';
      subtitle = 'Treat yourself to freshly prepared favourites';
    } else {
      title = 'Late night treats';
      subtitle = 'Warm comfort food delivered to your door';
    }
    const firstName =
      profile?.firstName && profile.firstName !== 'Customer'
        ? profile.firstName.trim()
        : '';
    return {
      heading: firstName ? `${title}, ${firstName}` : title,
      subtitle,
    };
  }, [profile?.firstName]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 380,
        useNativeDriver: true,
      }),
      Animated.spring(screenTranslateY, {
        toValue: 0,
        tension: 60,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  }, [screenOpacity, screenTranslateY]);

  useEffect(() => {
    if (filterVisible) {
      Animated.parallel([
        Animated.spring(modalTranslateY, {
          toValue: 0,
          tension: 70,
          friction: 9,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      modalTranslateY.setValue(400);
      backdropOpacity.setValue(0);
    }
  }, [backdropOpacity, filterVisible, modalTranslateY]);

  const handleCloseModal = useCallback(() => {
    Animated.parallel([
      Animated.timing(modalTranslateY, {
        toValue: 400,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start(() => setFilterVisible(false));
  }, [backdropOpacity, modalTranslateY]);

  const handleToggleVoiceSearch = useCallback(async () => {
    if (isListening) {
      setIsListening(false);
      stopVoiceAnimations();
      await voiceSearchService.stop();
      return;
    }
    setVoiceError('');
    setIsListening(true);
    startVoiceAnimations();
    const started = await voiceSearchService.start({
      locale: 'en-IN',
      onStart: () => setIsListening(true),
      onRecognizing: () => setIsListening(true),
      onPartialResults: data => {
        const text = data?.bestResult || data?.results?.[0];
        if (text) setSearchValue(text);
      },
      onResults: data => {
        setIsListening(false);
        stopVoiceAnimations();
        const text = data?.bestResult || data?.results?.[0];
        if (text && text.trim()) setSearchValue(text.trim());
      },
      onError: err => {
        setIsListening(false);
        stopVoiceAnimations();
        setVoiceError(
          err?.message ||
            'Could not recognize speech. Please tap to try again.',
        );
      },
      onEnd: () => {
        setIsListening(false);
        stopVoiceAnimations();
      },
    });
    if (!started) {
      setIsListening(false);
      stopVoiceAnimations();
    }
  }, [isListening, setSearchValue, startVoiceAnimations, stopVoiceAnimations]);

  useEffect(() => {
    return () => {
      addressLookupId.current += 1;
      savedAddressController.current?.abort();
      voiceSearchService.cleanup();
    };
  }, []);

  useEffect(() => {
    if (!voiceError) return undefined;
    const timer = setTimeout(() => setVoiceError(''), 4500);
    return () => clearTimeout(timer);
  }, [voiceError]);

  const handleDataFilter = useCallback(
    (filterType, nextFoodType = vendorFoodType) => {
      if (!locationCoords) {
        Alert.alert(
          'Choose a delivery location',
          'Select a delivery location to filter restaurants near you.',
        );
        return false;
      }
      setSelectedFilter(filterType);
      applyFilter(filterType, nextFoodType);
      return true;
    },
    [applyFilter, locationCoords, vendorFoodType],
  );

  const handleApplyFilter = useCallback(() => {
    handleCloseModal();
    if (!searchValue.trim()) handleDataFilter(appliedFilter);
  }, [appliedFilter, handleCloseModal, handleDataFilter, searchValue]);

  const handleUpdateLocation = useCallback(async () => {
    const lookupId = ++addressLookupId.current;
    try {
      setIsFetchingLocation(true);
      setLocationError('');
      const hasPermission = await requestForegroundLocationPermission();
      if (lookupId !== addressLookupId.current) return;
      if (!hasPermission) {
        setLocationError(
          'Location permission is off. Choose a saved delivery address or enable location access.',
        );
        return;
      }
      const position = await getCurrentPosition();
      if (lookupId !== addressLookupId.current) return;
      const { latitude, longitude } = position.coords;
      const addressData = await fetchAddressFromCoords(latitude, longitude);
      if (lookupId !== addressLookupId.current) return;
      if (!addressData?.display) {
        setLocationError(
          'Could not identify this location. Choose a saved address or try again.',
        );
        return;
      }

      if (lookupId !== addressLookupId.current) return;
      setCurrentLocation({
        lat: latitude,
        lng: longitude,
        label: addressData.display,
      });
      setDeliveryLocation(addressData.display);
      savedAddressController.current?.abort();
      setLocationPickerVisible(false);
    } catch (error) {
      if (lookupId !== addressLookupId.current) return;
      console.warn('Location fetch failed:', error);
      setLocationError(
        error?.code === 3
          ? 'Location timed out. Retry or choose a saved delivery address.'
          : 'Could not detect your location. Retry or choose a saved delivery address.',
      );
    } finally {
      if (lookupId === addressLookupId.current) setIsFetchingLocation(false);
    }
  }, [setCurrentLocation]);

  useEffect(() => {
    const FIRST_LOCATION_PERMISSION_KEY =
      '@foodmitra/first-location-permission-requested';

    if (!isAddressReady || selectedAddress) return undefined;

    let active = true;
    const markPrompted = async () => {
      try {
        await AsyncStorage.setItem(FIRST_LOCATION_PERMISSION_KEY, 'true');
      } catch (error) {
        console.warn('Unable to persist the location permission choice:', error);
      }
    };
    const requestFirstLocationPermission = async () => {
      try {
        const requested = await AsyncStorage.getItem(
          FIRST_LOCATION_PERMISSION_KEY,
        );
        if (!active || requested === 'true') return;

        const status = await getForegroundLocationPermissionStatus();

        if (status === RESULTS.GRANTED) {
          await markPrompted();
          await handleUpdateLocation();
          return;
        }

        if (status === RESULTS.DENIED) {
          Alert.alert(
            'Enable location for nearby food',
            'FoodMitra uses your location to show nearby kitchens and calculate the correct delivery area. You can also choose a saved address.',
            [
              {
                text: 'Not now',
                style: 'cancel',
                onPress: () => {
                  if (active) markPrompted();
                },
              },
              {
                text: 'Use location',
                onPress: () => {
                  if (!active) return;
                  markPrompted();
                  handleUpdateLocation();
                },
              },
            ],
          );
        } else if (status === RESULTS.BLOCKED) {
          await markPrompted();
          Alert.alert(
            'Location access is disabled',
            'Enable location from device settings or choose a saved address.',
            [
              { text: 'Not now', style: 'cancel' },
              { text: 'Open settings', onPress: () => Linking.openSettings() },
            ],
          );
        } else {
          await markPrompted();
        }
      } catch (error) {
        console.warn('Unable to initialize location permission:', error);
      }
    };

    requestFirstLocationPermission();
    return () => {
      active = false;
    };
  }, [handleUpdateLocation, isAddressReady, selectedAddress]);

  const loadSavedAddresses = useCallback(async () => {
    savedAddressController.current?.abort();
    const controller = new AbortController();
    savedAddressController.current = controller;
    setLoadingAddresses(true);
    setLocationError('');
    try {
      const response = await getAddresses({ signal: controller.signal });
      const data = response?.data;
      if (!controller.signal.aborted) {
        setSavedAddresses(
          Array.isArray(data)
            ? data
            : Array.isArray(data?.addresses)
            ? data.addresses
            : [],
        );
      }
    } catch (error) {
      if (error?.code !== 'ERR_CANCELED') {
        console.warn('Saved address lookup failed:', error);
        setLocationError('Could not load saved addresses. Try again.');
      }
    } finally {
      if (!controller.signal.aborted) setLoadingAddresses(false);
    }
  }, []);

  const closeLocationPicker = useCallback(() => {
    savedAddressController.current?.abort();
    setLocationPickerVisible(false);
  }, []);

  const openLocationPicker = useCallback(() => {
    setLocationPickerVisible(true);
    loadSavedAddresses();
  }, [loadSavedAddresses]);

  const selectSavedAddress = useCallback(
    address => {
      const rawCoordinates = address?.location?.coordinates;
      const coordinates =
        Array.isArray(rawCoordinates) && rawCoordinates.length === 2
          ? rawCoordinates
          : null;
      const lat = coordinates
        ? Number(coordinates[1])
        : Number(address?.latitude);
      const lng = coordinates
        ? Number(coordinates[0])
        : Number(address?.longitude);
      const hasCoordinates =
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180 &&
        !(lat === 0 && lng === 0);

      if (
        (coordinates || address?.latitude || address?.longitude) &&
        !hasCoordinates
      ) {
        setLocationError(
          'This saved address has an invalid map location. Edit it and try again.',
        );
        return;
      }
      const label = [
        address.label,
        address.addressLine || address.house || address.address,
        address.area,
        address.city,
        address.state,
      ]
        .filter(Boolean)
        .join(', ');
      setLocationError('');
      setDeliveryLocation(label || 'Saved delivery address');
      setSelectedAddress(address);
      addressLookupId.current += 1;
      closeLocationPicker();
      if (!hasCoordinates) {
        Alert.alert(
          'Address selected',
          'This address has no map pin, so nearby discovery is unavailable. Edit the address to add its location before placing an order.',
        );
      }
    },
    [closeLocationPicker, setSelectedAddress],
  );

  useEffect(() => {
    if (!selectedAddress) {
      setDeliveryLocation(locationLabel || 'Choose delivery location');
      return;
    }
    addressLookupId.current += 1;
    const coordinates =
      selectedAddress.location?.coordinates ||
      (Number.isFinite(Number(selectedAddress.longitude)) &&
      Number.isFinite(Number(selectedAddress.latitude))
        ? [Number(selectedAddress.longitude), Number(selectedAddress.latitude)]
        : null);
    const label = [
      selectedAddress.label,
      selectedAddress.addressLine || selectedAddress.address,
      selectedAddress.area || selectedAddress.landmark,
      selectedAddress.city,
      selectedAddress.state,
    ]
      .filter(Boolean)
      .join(', ');
    setDeliveryLocation(label || 'Saved delivery address');
    if (!Array.isArray(coordinates) || coordinates.length !== 2) {
      setLocationCoords(null);
      return;
    }
    const [lng, lat] = coordinates.map(Number);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180 ||
      (lat === 0 && lng === 0)
    ) {
      setLocationCoords(null);
      return;
    }
    setLocationCoords({ lat, lng });
  }, [locationLabel, selectedAddress, setLocationCoords]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        loadInitialData({ showLoading: false }),
        locationCoords
          ? loadLocationDependentData(locationCoords.lat, locationCoords.lng)
          : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [loadInitialData, loadLocationDependentData, locationCoords]);

  const renderCategory = ({ item, index }) => {
    const isSelected = selectedCategoryId === item._id;
    return (
      <StaggeredItem index={index} stepMs={35} maxDelay={280} distance={10}>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={`Browse ${item.name}`}
          accessibilityState={{ selected: isSelected }}
          scaleTo={0.93}
          style={[
            styles.categoryItem,
            isSelected && styles.categoryItemSelected,
          ]}
          onPress={() => {
            setSelectedCategoryId(item._id);
            navigation.navigate('CategoryItems', {
              categoryId: item._id,
              categoryName: item.name,
            });
          }}
        >
          <View
            style={[
              styles.categoryCircle,
              isSelected && styles.categoryCircleSelected,
            ]}
          >
            {item.image && !categoryImageErrors[item._id] ? (
              <Image
                source={{ uri: buildImageUrl(item.image) }}
                style={styles.categoryImg}
                resizeMode="cover"
                onError={() =>
                  setCategoryImageErrors(previous => ({
                    ...previous,
                    [item._id]: true,
                  }))
                }
              />
            ) : (
              <View style={styles.categoryPlaceholder}>
                <AppText style={styles.categoryEmoji}>
                  {item.icon || '🍛'}
                </AppText>
              </View>
            )}
          </View>
          <AppText
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[
              styles.categoryLabel,
              isSelected && styles.categoryLabelSelected,
            ]}
          >
            {item.name}
          </AppText>
          {isSelected && <View style={styles.categorySelectedIndicator} />}
        </ScalePressable>
      </StaggeredItem>
    );
  };

  const renderActiveOrders = () => (
    <ActiveOrdersSection
      orders={activeOrders}
      colors={colors}
      styles={styles}
      onPressOrder={order =>
        navigation.navigate('TrackOrder', {
          order,
          orderId: order?._id || order?.id,
          subOrders: order?.subOrders || [],
        })
      }
    />
  );

  const renderPopularFood = ({ item }) => (
    <PopularFoodCard
      item={item}
      cartItems={cartItems}
      styles={styles}
      isFavourite={isFavourite}
      onToggleFavourite={toggleFavourite}
      onSelect={(food, vendor, vendorId) => {
        if (!vendorId) return;
        navigation.navigate('ItemDetail', {
          item: { ...food, vendorId, vendor },
          vendorId,
        });
      }}
      onAdd={addToCart}
      onDecrease={decreaseCartItem}
      onRemove={removeFromCart}
    />
  );

  const renderRestaurant = item => (
    <RestaurantCard
      key={item.id}
      item={item}
      colors={colors}
      styles={styles}
      isFavourite={isFavourite}
      onToggleFavourite={toggleFavourite}
      onPress={() => openVendorDetails(item)}
    />
  );

  const renderFeaturedRestaurant = item => (
    <FeaturedRestaurantCard
      key={item.id}
      item={item}
      colors={colors}
      styles={styles}
      isFavourite={isFavourite}
      onToggleFavourite={toggleFavourite}
      onPress={() => openVendorDetails(item)}
    />
  );

  const renderTiffinHouse = item => (
    <TiffinHouseCard
      key={item.id}
      item={item}
      colors={colors}
      styles={styles}
      isFavourite={isFavourite}
      onToggleFavourite={toggleFavourite}
      onPress={() => openVendorDetails(item, 'tiffinHouse')}
    />
  );

  const renderFastDeliveryCard = item => (
    <FastDeliveryCard
      key={item.id}
      item={item}
      colors={colors}
      styles={styles}
      isFavourite={isFavourite}
      onToggleFavourite={toggleFavourite}
      onPress={() => openVendorDetails(item)}
    />
  );

  const openVendorDetails = useCallback(
    (vendor, vendorType = 'vendor') => {
      const params = getVendorDetailParams(vendor, vendorType);
      if (!params) {
        Alert.alert(
          'Restaurant unavailable',
          'This listing does not contain a valid restaurant ID. Refresh the list and try again.',
        );
        return;
      }
      navigation.navigate('VendorDetail', params);
    },
    [navigation],
  );

  const vendorsToShow =
    appliedFilter || vendorFoodType !== 'all' ? filteredVendors : nearbyVendors;

  const renderNearbyRestaurantsSection = () => (
    <>
      <SectionHeader
        title="Popular Near You"
        style={[
          styles.homeSectionHeader,
          stackVendorHeader && styles.vendorSectionHeaderStacked,
        ]}
        rightComponent={
          <View
            style={[
              styles.vendorHeaderActions,
              stackVendorHeader && styles.vendorHeaderActionsStacked,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open restaurant filters"
              onPress={() => setFilterVisible(true)}
              style={({ pressed }) => [
                styles.moreFiltersButton,
                pressed && styles.cardPressed,
              ]}
            >
              <Ionicons name="options-outline" size={15} color="#FF6B00" />
              <AppText style={styles.moreFiltersText}>Filters</AppText>
            </Pressable>
            {locationCoords && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="See all nearby kitchens"
                onPress={() =>
                  navigation.navigate('NearbyVendors', {
                    lat: locationCoords.lat,
                    lng: locationCoords.lng,
                  })
                }
                style={styles.homeSeeAllButton}
              >
                <AppText style={styles.homeSeeAllText}>See all</AppText>
                <Ionicons name="chevron-forward" size={13} color="#FF6B00" />
              </Pressable>
            )}
          </View>
        }
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickFiltersList}
      >
        {quickFilters.map(filter => {
          const active = selectedFilter === filter.id;
          return (
            <Pressable
              key={filter.id}
              onPress={() => handleDataFilter(active ? null : filter.id)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Ionicons
                name={filter.icon || 'star'}
                size={13}
                color={active ? '#FFFFFF' : colors.primary}
              />
              <AppText
                style={[
                  styles.filterChipText,
                  active && styles.filterChipTextActive,
                ]}
              >
                {filter.name}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.restaurantsContainer}>
        {!appliedFilter && vendorFoodType === 'all' && nearbyVendorsLoading ? (
          <View style={styles.tiffinSkeletonRow}>
            {[0, 1].map(item => (
              <View key={item} style={styles.tiffinSkeletonCard}>
                <View style={styles.tiffinSkeletonImage} />
                <View style={styles.tiffinSkeletonLine} />
                <View style={styles.tiffinSkeletonShortLine} />
              </View>
            ))}
          </View>
        ) : !appliedFilter && vendorFoodType === 'all' && nearbyVendorsError ? (
          <View style={styles.emptyVendors}>
            <View style={styles.emptyVendorsIcon}>
              <Ionicons
                name="cloud-offline-outline"
                size={26}
                color="#FF6B00"
              />
            </View>
            <AppText style={styles.emptyVendorsTitle}>
              Could not load kitchens
            </AppText>
            <AppText style={[styles.emptyVendorsText, { color: colors.muted }]}>
              {nearbyVendorsError}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                locationCoords
                  ? loadLocationDependentData(
                      locationCoords.lat,
                      locationCoords.lng,
                    )
                  : openLocationPicker()
              }
              style={({ pressed }) => [
                styles.emptyVendorsAction,
                pressed && styles.cardPressed,
              ]}
            >
              <AppText style={styles.emptyVendorsActionText}>
                {locationCoords ? 'Retry' : 'Choose location'}
              </AppText>
            </Pressable>
          </View>
        ) : vendorsToShow.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.vendorScrollList}
          >
            {vendorsToShow.map(renderRestaurant)}
          </ScrollView>
        ) : (
          <View style={styles.emptyVendors}>
            <View style={styles.emptyVendorsIcon}>
              <Ionicons
                name={
                  locationCoords ? 'restaurant-outline' : 'location-outline'
                }
                size={26}
                color="#FF6B00"
              />
            </View>
            <AppText style={styles.emptyVendorsTitle}>
              {locationCoords
                ? 'No kitchens found'
                : 'Choose your delivery area'}
            </AppText>
            <AppText style={[styles.emptyVendorsText, { color: colors.muted }]}>
              {locationCoords
                ? 'Try another filter or refresh to discover more local kitchens.'
                : 'Set a location to see restaurants serving nearby.'}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (!locationCoords) {
                  openLocationPicker();
                  return;
                }
                if (appliedFilter || vendorFoodType !== 'all') {
                  setVendorFoodType('all');
                  handleDataFilter(null, 'all');
                  return;
                }
                loadLocationDependentData(
                  locationCoords.lat,
                  locationCoords.lng,
                );
              }}
              style={({ pressed }) => [
                styles.emptyVendorsAction,
                pressed && styles.cardPressed,
              ]}
            >
              <AppText style={styles.emptyVendorsActionText}>
                {!locationCoords
                  ? 'Choose location'
                  : appliedFilter || vendorFoodType !== 'all'
                  ? 'Clear filters'
                  : 'Refresh kitchens'}
              </AppText>
            </Pressable>
          </View>
        )}
      </View>
    </>
  );

  const displayedPopularFoods = useMemo(
    () => applyVegFilter(nearbyPopularFoods),
    [applyVegFilter, nearbyPopularFoods],
  );

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safeArea}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />
      <Animated.View
        style={[
          styles.container,
          {
            opacity: screenOpacity,
            transform: [{ translateY: screenTranslateY }],
          },
        ]}
      >
        <Animated.ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: true },
          )}
          contentContainerStyle={[
            styles.scrollContent,
            cartCount > 0 && showFloatingCart && styles.scrollContentWithCart,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
              progressViewOffset={insets.top}
            />
          }
        >
          {/* ─── HERO HEADER ─── */}
          <LinearGradient
            colors={
              isDark
                ? ['#2D160D', '#1B100B', '#121212']
                : ['#8F320A', '#D9480A', '#FF6B00']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.headerContainer,
              { paddingTop: Math.max(insets.top, 14) },
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                styles.heroOrbOne,
                { transform: [{ translateY: heroOrbTranslateY }] },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.heroOrbTwo,
                { transform: [{ translateY: heroOrbTranslateY }] },
              ]}
            />
            <View style={styles.topHeaderRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Change browsing location"
                disabled={isFetchingLocation}
                onPress={openLocationPicker}
                style={({ pressed }) => [
                  styles.locationWrapper,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.locationTitleRow}>
                  <Ionicons name="location" size={16} color="#FFFFFF" />
                  <AppText style={styles.locationCityName} numberOfLines={1}>
                    {locationCityName}
                  </AppText>
                  <Ionicons
                    name="chevron-down"
                    size={14}
                    color="#FFFFFF"
                    style={styles.chevronIcon}
                  />
                </View>
                <AppText numberOfLines={1} style={styles.locationAddressText}>
                  {isFetchingLocation
                    ? 'Locating your address...'
                    : !isAddressReady
                    ? 'Restoring saved address...'
                    : deliveryLocation}
                </AppText>
              </Pressable>
              <View style={styles.headerRightActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Favorites${
                    favourites.length ? `, ${favourites.length} saved` : ''
                  }`}
                  style={({ pressed }) => [
                    styles.favoritesBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => navigation.navigate('Favourites')}
                >
                  <Ionicons name="heart-outline" size={19} color="#FFFFFF" />
                  {favourites.length > 0 ? (
                    <View style={styles.favoritesBadge}>
                      <AppText style={styles.headerBadgeText}>
                        {favourites.length > 99 ? '99+' : favourites.length}
                      </AppText>
                    </View>
                  ) : null}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Notifications"
                  style={({ pressed }) => [
                    styles.notificationBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => navigation.navigate('Notifications')}
                >
                  <Ionicons
                    name="notifications-outline"
                    size={19}
                    color="#FFFFFF"
                  />
                  {unreadCount > 0 ? (
                    <View style={styles.notificationBadge}>
                      <AppText style={styles.headerBadgeText}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </AppText>
                    </View>
                  ) : null}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Profile settings"
                  style={styles.avatarBtn}
                  onPress={() => navigation.navigate('PersonalInformation')}
                >
                  {profile.avatar && !avatarError ? (
                    <Image
                      source={{ uri: profile.avatar }}
                      style={styles.headerAvatar}
                      onError={() => setAvatarError(true)}
                    />
                  ) : (
                    <View style={styles.headerAvatarFallback}>
                      <Ionicons
                        name="person"
                        size={18}
                        color={colors.primary}
                      />
                    </View>
                  )}
                </Pressable>
              </View>
            </View>

            <FadeInView
              duration={360}
              distance={8}
              style={styles.heroGreetingRow}
            >
              <View>
                <AppText style={styles.heroGreetingText} numberOfLines={1}>
                  {greetingMeta.heading}
                </AppText>
                <AppText style={styles.heroSubGreeting} numberOfLines={1}>
                  {greetingMeta.subtitle}
                </AppText>
              </View>
            </FadeInView>

            <View style={styles.searchBarWrapper}>
              <Animated.View
                style={[
                  styles.searchBarCard,
                  isListening && styles.searchBarCardListening,
                  { borderColor: searchBorderColor },
                ]}
              >
                <View style={styles.searchIcon}>
                  <Ionicons name="search" size={18} color={colors.primary} />
                </View>
                <View style={styles.inputFlexWrap}>
                  <AppTextInput
                    value={searchValue}
                    onChangeText={text => {
                      if (isListening) {
                        voiceSearchService.stop();
                        setIsListening(false);
                        stopVoiceAnimations();
                      }
                      setSearchValue(text);
                    }}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setSearchFocused(false)}
                    placeholder=""
                    placeholderTextColor={colors.subtle}
                    returnKeyType="search"
                    onSubmitEditing={Keyboard.dismiss}
                    style={styles.searchInput}
                  />
                  {!searchValue && (
                    <Animated.Text
                      pointerEvents="none"
                      style={[
                        styles.dynamicPlaceholder,
                        isListening && styles.listeningPlaceholder,
                        placeholderOpacityStyle,
                      ]}
                    >
                      {isListening
                        ? '🎙️ Listening...'
                        : SEARCH_PLACEHOLDERS[placeholderIdx]}
                    </Animated.Text>
                  )}
                </View>
                {isListening && (
                  <View style={styles.listeningWaveContainer}>
                    <Animated.View
                      style={[
                        styles.listeningWaveBar,
                        { transform: [{ scaleY: waveAnim1 }] },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.listeningWaveBar,
                        { transform: [{ scaleY: waveAnim2 }] },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.listeningWaveBar,
                        { transform: [{ scaleY: waveAnim3 }] },
                      ]}
                    />
                  </View>
                )}
                {searchValue ? (
                  <Pressable
                    onPress={clearSearch}
                    style={styles.searchActionBtn}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="close-circle"
                      size={19}
                      color={colors.muted}
                    />
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isListening ? 'Stop listening' : 'Start voice search'
                  }
                  style={[
                    styles.searchActionBtn,
                    isListening && styles.micBtnActive,
                  ]}
                  onPress={handleToggleVoiceSearch}
                  hitSlop={8}
                >
                  <Animated.View
                    style={{
                      transform: [{ scale: isListening ? micPulseAnim : 1 }],
                    }}
                  >
                    <Ionicons
                      name={isListening ? 'mic' : 'mic-outline'}
                      size={19}
                      color={isListening ? '#FFFFFF' : colors.primary}
                    />
                  </Animated.View>
                </Pressable>
                <View style={styles.searchDivider} />
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: vegFilterEnabled }}
                  onPress={toggleVegFilter}
                  style={[
                    styles.vegToggleBtn,
                    vegFilterEnabled && styles.vegToggleBtnActive,
                  ]}
                >
                  <DietaryBadge isVeg={true} size={10} />
                  <AppText
                    style={[
                      styles.vegToggleLabel,
                      vegFilterEnabled && styles.vegToggleLabelActive,
                    ]}
                  >
                    VEG
                  </AppText>
                </Pressable>
              </Animated.View>
              {!!voiceError && (
                <View style={styles.voiceErrorBanner}>
                  <Ionicons name="alert-circle" size={14} color="#EF4444" />
                  <AppText style={styles.voiceErrorText} numberOfLines={1}>
                    {voiceError}
                  </AppText>
                </View>
              )}
            </View>
          </LinearGradient>

          <CustomerPromoCarousel
            onPromoPress={slide => {
              performBannerDestination(slide, {
                navigate: (route, params) => navigation.navigate(route, params),
                openExternal: url =>
                  Linking.openURL(url).catch(error => {
                    console.warn('Unable to open promotional link:', error);
                    Alert.alert(
                      'Unable to open promotion',
                      'Please try again later.',
                    );
                  }),
                onUnsupported: () =>
                  Alert.alert(
                    'Promotion unavailable',
                    'This banner destination is not supported.',
                  ),
              });
            }}
          />

          {/* ─── MAIN CONTENT ─── */}
          {loading && showInitialSkeleton ? (
            <HomeSkeleton />
          ) : isSearchActive ? (
            <HomeSearchResults
              addToCart={addToCart}
              cartItems={cartItems}
              colors={colors}
              decreaseCartItem={decreaseCartItem}
              onCategoryPress={category =>
                navigation.navigate('CategoryItems', {
                  categoryId: category._id || category.id,
                  categoryName: category.name,
                })
              }
              onClearSearch={clearSearch}
              onVendorPress={vendor => openVendorDetails(vendor)}
              removeFromCart={removeFromCart}
              results={searchResults}
              searchError={searchError}
              searchLoading={searchLoading}
              styles={styles}
            />
          ) : (
            <>
              {/* 2x2 Quick Discovery Bento Grid */}
              {/* <View style={styles.quickHubGrid}>
                {[
                  {
                    key: 'fast',
                    title: 'Quick Prep',
                    sub: 'Under 30 mins',
                    icon: 'flash',
                    tint: '#FFF1E5',
                    darkTint: '#3A2314',
                    color: '#F97316',
                    onPress: () => navigation.navigate('FastDeliveryList'),
                  },
                  {
                    key: 'tiffin',
                    title: 'Tiffin Houses',
                    sub: 'Homely meals',
                    icon: 'home',
                    tint: '#E9F8F0',
                    darkTint: '#163326',
                    color: '#10B981',
                    onPress: () =>
                      locationCoords
                        ? navigation.navigate('TiffinHousesListScreen', {
                            lat: locationCoords.lat,
                            lng: locationCoords.lng,
                          })
                        : openLocationPicker(),
                  },
                  {
                    key: 'assistant',
                    title: 'AI Food Guide',
                    sub: 'Smart picks',
                    icon: 'sparkles',
                    tint: '#F3EEFF',
                    darkTint: '#2A1D42',
                    color: '#7C3AED',
                    onPress: () => navigation.navigate('FoodAssistant'),
                  },
                  {
                    key: 'nearby',
                    title: 'Nearby Spots',
                    sub: 'Explore kitchens',
                    icon: 'compass',
                    tint: '#EAF3FF',
                    darkTint: '#182A42',
                    color: '#2563EB',
                    onPress: () =>
                      locationCoords
                        ? navigation.navigate('NearbyVendors', {
                            lat: locationCoords.lat,
                            lng: locationCoords.lng,
                          })
                        : openLocationPicker(),
                  },
                ].map((hub, idx) => (
                  <StaggeredItem
                    key={hub.key}
                    index={idx}
                    stepMs={45}
                    distance={10}
                  >
                    <ScalePressable
                      onPress={hub.onPress}
                      accessibilityLabel={`${hub.title}, ${hub.sub}`}
                      style={styles.quickHubCard}
                    >
                      <View
                        style={[
                          styles.quickHubIconBox,
                          {
                            backgroundColor: isDark ? hub.darkTint : hub.tint,
                          },
                        ]}
                      >
                        <Ionicons name={hub.icon} size={19} color={hub.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText style={styles.quickHubTitle} numberOfLines={1}>
                          {hub.title}
                        </AppText>
                        <AppText style={styles.quickHubSub} numberOfLines={1}>
                          {hub.sub}
                        </AppText>
                      </View>
                    </ScalePressable>
                  </StaggeredItem>
                ))}
              </View> */}
              {/* ─── QUICK DISCOVERY CIRCLES ─── */}

              <View style={styles.quickHubRow}>
                {[
                  {
                    key: 'fast',
                    title: 'Quick Prep',
                    icon: 'flash',
                    tint: '#FFF0E2',
                    darkTint: '#382719',
                    color: '#F47B20',
                    onPress: () => navigation.navigate('FastDeliveryList'),
                  },
                  {
                    key: 'tiffin',
                    title: 'Tiffin Houses',
                    icon: 'home',
                    tint: '#E8F7ED',
                    darkTint: '#193729',
                    color: '#20A56B',
                    onPress: () =>
                      locationCoords
                        ? navigation.navigate('TiffinHousesListScreen', {
                            lat: locationCoords.lat,
                            lng: locationCoords.lng,
                          })
                        : openLocationPicker(),
                  },
                  {
                    key: 'assistant',
                    title: 'AI Food Guide',
                    icon: 'sparkles',
                    tint: '#F1EAFF',
                    darkTint: '#302247',
                    color: '#9363E8',
                    onPress: () => navigation.navigate('FoodAssistant'),
                  },
                  {
                    key: 'nearby',
                    title: 'Nearby Spots',
                    icon: 'compass',
                    tint: '#E9F1FF',
                    darkTint: '#1D304C',
                    color: '#4385E8',
                    onPress: () =>
                      locationCoords
                        ? navigation.navigate('NearbyVendors', {
                            lat: locationCoords.lat,
                            lng: locationCoords.lng,
                          })
                        : openLocationPicker(),
                  },
                ].map((hub, idx) => (
                  <StaggeredItem
                    key={hub.key}
                    index={idx}
                    stepMs={55}
                    distance={8}
                    style={styles.quickHubItem}
                  >
                    <ScalePressable
                      onPress={hub.onPress}
                      accessibilityRole="button"
                      accessibilityLabel={hub.title}
                      style={styles.quickHubButton}
                    >
                      <View
                        style={[
                          styles.quickHubCircle,
                          {
                            backgroundColor: isDark ? hub.darkTint : hub.tint,
                            borderColor: isDark
                              ? 'rgba(255,255,255,0.09)'
                              : 'rgba(0,0,0,0.045)',
                          },
                        ]}
                      >
                        <Ionicons name={hub.icon} size={27} color={hub.color} />
                      </View>

                      <AppText
                        style={[styles.quickHubLabel, { color: colors.text }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                      >
                        {hub.title}
                      </AppText>
                    </ScalePressable>
                  </StaggeredItem>
                ))}
              </View>

              {/* <CustomerPromoCarousel
                onPromoPress={slide => {
                  performBannerDestination(slide, {
                    navigate: (route, params) =>
                      navigation.navigate(route, params),
                    openExternal: url =>
                      Linking.openURL(url).catch(error => {
                        console.warn('Unable to open promotional link:', error);
                        Alert.alert(
                          'Unable to open promotion',
                          'Please try again later.',
                        );
                      }),
                    onUnsupported: () =>
                      Alert.alert(
                        'Promotion unavailable',
                        'This banner destination is not supported.',
                      ),
                  });
                }}
              /> */}

              {foodCategories.length > 0 ? (
                <>
                  <SectionHeader
                    title="What's on your mind?"
                    style={styles.homeSectionHeader}
                    onSeeAll={() => navigation.navigate('AllCategories')}
                  />
                  <FlatList
                    data={foodCategories}
                    keyExtractor={item => item._id}
                    renderItem={renderCategory}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.categoriesList}
                  />
                </>
              ) : foodCategoriesError ? (
                <View style={styles.categoryErrorCard}>
                  <View style={styles.categoryErrorCopy}>
                    <AppText style={styles.categoryErrorTitle}>
                      Categories are unavailable
                    </AppText>
                    <AppText style={styles.categoryErrorMessage}>
                      {foodCategoriesError}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={retryFoodCategories}
                    style={styles.categoryRetryButton}
                  >
                    <AppText style={styles.categoryRetryText}>Retry</AppText>
                  </Pressable>
                </View>
              ) : null}

              {renderActiveOrders()}

              {(nearbyPopularFoods.length > 0 ||
                popularFoodsLoading ||
                popularFoodsError) && (
                <>
                  <SectionHeader
                    title="Popular Dishes"
                    style={styles.homeSectionHeader}
                    onSeeAll={() =>
                      navigation.navigate('PopularFoodsNear', {
                        coords: locationCoords,
                      })
                    }
                  />
                  {popularFoodsLoading && nearbyPopularFoods.length === 0 ? (
                    <View style={styles.popularDishSkeletonRow}>
                      {[0, 1, 2].map(item => (
                        <View key={item} style={styles.popularDishSkeletonCard}>
                          <SkeletonBox
                            height={112}
                            radius={14}
                            style={{ marginBottom: 10 }}
                          />
                          <SkeletonBox
                            width="78%"
                            height={13}
                            radius={6}
                            style={{ marginBottom: 6 }}
                          />
                          <SkeletonBox width="48%" height={11} radius={6} />
                        </View>
                      ))}
                    </View>
                  ) : popularFoodsError ? (
                    <View style={styles.sectionMessageCard}>
                      <Ionicons
                        name="cloud-offline-outline"
                        size={20}
                        color={colors.primary}
                      />
                      <AppText style={styles.sectionMessageText}>
                        {popularFoodsError}
                      </AppText>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          locationCoords
                            ? loadLocationDependentData(
                                locationCoords.lat,
                                locationCoords.lng,
                              )
                            : openLocationPicker()
                        }
                        style={styles.sectionRetryButton}
                      >
                        <AppText style={styles.sectionRetryText}>Retry</AppText>
                      </Pressable>
                    </View>
                  ) : displayedPopularFoods.length > 0 ? (
                    <FlatList
                      data={displayedPopularFoods}
                      keyExtractor={item =>
                        String(
                          item.menuItem?._id ||
                            item.menuItem?.id ||
                            item.product?._id ||
                            item.product?.id,
                        )
                      }
                      renderItem={renderPopularFood}
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.popularFoodsList}
                    />
                  ) : (
                    <View style={styles.vegEmptyState}>
                      <AppText style={styles.vegEmptyStateText}>
                        No dishes match this dietary filter right now.
                      </AppText>
                    </View>
                  )}
                </>
              )}

              {renderNearbyRestaurantsSection()}

              <SectionHeader
                title="Top Food Spots"
                style={styles.homeSectionHeader}
                onSeeAll={() =>
                  locationCoords
                    ? navigation.navigate('NearbyVendors', {
                        lat: locationCoords.lat,
                        lng: locationCoords.lng,
                        onlyTop: true,
                      })
                    : openLocationPicker()
                }
              />
              <View style={styles.featuredRestaurantsContainer}>
                {topFoodSpotsLoading ? (
                  <View style={styles.featuredSkeleton}>
                    <SkeletonBox
                      height={106}
                      radius={14}
                      style={{ marginBottom: 10 }}
                    />
                    <SkeletonBox
                      width="68%"
                      height={14}
                      radius={7}
                      style={{ marginBottom: 6 }}
                    />
                    <SkeletonBox width="46%" height={10} radius={5} />
                  </View>
                ) : topFoodSpotsError ? (
                  <View style={styles.featuredEmptyState}>
                    <Ionicons
                      name="cloud-offline-outline"
                      size={22}
                      color={colors.primary}
                    />
                    <View style={styles.featuredEmptyCopy}>
                      <AppText style={styles.featuredEmptyTitle}>
                        Featured kitchens are unavailable
                      </AppText>
                      <AppText style={styles.featuredEmptyMessage}>
                        {topFoodSpotsError}
                      </AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        locationCoords
                          ? loadLocationDependentData(
                              locationCoords.lat,
                              locationCoords.lng,
                            )
                          : openLocationPicker()
                      }
                      style={styles.featuredRetryButton}
                    >
                      <AppText style={styles.featuredRetryText}>Retry</AppText>
                    </Pressable>
                  </View>
                ) : topFoodSpots.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.featuredRestaurantsList}
                  >
                    {topFoodSpots.map(renderFeaturedRestaurant)}
                  </ScrollView>
                ) : (
                  <View style={styles.featuredEmptyState}>
                    <Ionicons
                      name={
                        locationCoords ? 'sparkles-outline' : 'location-outline'
                      }
                      size={22}
                      color={colors.primary}
                    />
                    <View style={styles.featuredEmptyCopy}>
                      <AppText style={styles.featuredEmptyTitle}>
                        {locationCoords
                          ? 'No featured kitchens nearby'
                          : 'Choose your delivery area'}
                      </AppText>
                      <AppText style={styles.featuredEmptyMessage}>
                        {locationCoords
                          ? 'No featured kitchens are serving this location right now.'
                          : 'Set a location to see featured kitchens serving nearby.'}
                      </AppText>
                    </View>
                    {!locationCoords ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={openLocationPicker}
                        style={styles.featuredRetryButton}
                      >
                        <AppText style={styles.featuredRetryText}>
                          Choose
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                )}
              </View>

              <>
                <SectionHeader
                  title="Homely Tiffin Houses"
                  style={styles.homeSectionHeader}
                  badgeText="HOMEMADE"
                  onSeeAll={
                    locationCoords
                      ? () =>
                          navigation.navigate('TiffinHousesListScreen', {
                            lat: locationCoords.lat,
                            lng: locationCoords.lng,
                          })
                      : openLocationPicker
                  }
                />
                {tiffinHouses.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.tiffinList}
                  >
                    {tiffinHouses.map(renderTiffinHouse)}
                  </ScrollView>
                ) : tiffinLoading || (isFetchingLocation && !locationCoords) ? (
                  <View style={styles.tiffinSkeletonRow}>
                    {[0, 1].map(item => (
                      <View key={item} style={styles.tiffinSkeletonCard}>
                        <View style={styles.tiffinSkeletonImage} />
                        <View style={styles.tiffinSkeletonLine} />
                        <View style={styles.tiffinSkeletonShortLine} />
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.tiffinEmptyCard}>
                    <Ionicons
                      name={
                        locationCoords ? 'home-outline' : 'location-outline'
                      }
                      size={24}
                      color={colors.primary}
                    />
                    <View style={styles.tiffinEmptyCopy}>
                      <AppText style={styles.tiffinEmptyTitle}>
                        {tiffinError
                          ? 'Could not load Tiffin Houses'
                          : locationCoords
                          ? 'No Tiffin Houses nearby'
                          : 'Choose a delivery location'}
                      </AppText>
                      <AppText style={styles.tiffinEmptyMessage}>
                        {tiffinError ||
                          (locationCoords
                            ? 'No active Tiffin Houses are delivering to this location right now.'
                            : 'Select a saved address or use your current location to find nearby home kitchens.')}
                      </AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={
                        locationCoords
                          ? () =>
                              loadLocationDependentData(
                                locationCoords.lat,
                                locationCoords.lng,
                              )
                          : openLocationPicker
                      }
                      style={styles.tiffinRetryButton}
                    >
                      <AppText style={styles.tiffinRetryText}>
                        {tiffinError
                          ? 'Retry'
                          : locationCoords
                          ? 'Refresh'
                          : 'Choose'}
                      </AppText>
                    </Pressable>
                  </View>
                )}
              </>

              {(fastDeliveryVendors.length > 0 ||
                fastDeliveryLoading ||
                fastDeliveryError) && (
                <>
                  <SectionHeader
                    title="Quick Prep"
                    style={styles.homeSectionHeader}
                    subtitle="Kitchens with preparation times up to 30 minutes"
                    onSeeAll={() => navigation.navigate('FastDeliveryList')}
                  />
                  {fastDeliveryLoading && fastDeliveryVendors.length === 0 ? (
                    <View style={styles.quickPrepSkeletonRow}>
                      {[0, 1, 2].map(item => (
                        <View key={item} style={styles.quickPrepSkeletonCard}>
                          <View style={styles.quickPrepSkeletonImage} />
                          <View style={styles.quickPrepSkeletonLine} />
                        </View>
                      ))}
                    </View>
                  ) : fastDeliveryError ? (
                    <View style={styles.sectionMessageCard}>
                      <Ionicons
                        name="cloud-offline-outline"
                        size={20}
                        color={colors.primary}
                      />
                      <AppText style={styles.sectionMessageText}>
                        {fastDeliveryError}
                      </AppText>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          locationCoords
                            ? loadLocationDependentData(
                                locationCoords.lat,
                                locationCoords.lng,
                              )
                            : openLocationPicker()
                        }
                        style={styles.sectionRetryButton}
                      >
                        <AppText style={styles.sectionRetryText}>Retry</AppText>
                      </Pressable>
                    </View>
                  ) : (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.fastDeliveryList}
                    >
                      {fastDeliveryVendors.map(renderFastDeliveryCard)}
                    </ScrollView>
                  )}
                </>
              )}
            </>
          )}

          <View style={styles.scrollEndSpacer} />
        </Animated.ScrollView>
      </Animated.View>

      <View
        pointerEvents="none"
        style={[styles.statusBarBackdrop, { height: insets.top }]}
      />

      <HomeLocationModal
        addresses={savedAddresses}
        colors={colors}
        isFetchingLocation={isFetchingLocation}
        loadingAddresses={loadingAddresses}
        currentLocationLabel={
          selectedAddress ? '' : locationLabel || deliveryLocation
        }
        selectedAddressId={selectedAddress?._id || selectedAddress?.id || ''}
        locationError={locationError}
        onClose={closeLocationPicker}
        onManageAddresses={() => {
          closeLocationPicker();
          navigation.navigate('Addresses');
        }}
        onSearchLocation={() => {
          closeLocationPicker();
          navigation.navigate('SelectAddress', { selectMode: true });
        }}
        onSelectAddress={selectSavedAddress}
        onUseCurrentLocation={handleUpdateLocation}
        styles={styles}
        visible={locationPickerVisible}
      />
      <HomeDietaryFilterModal
        backdropOpacity={backdropOpacity}
        colors={colors}
        foodType={vendorFoodType}
        onApply={handleApplyFilter}
        onChangeFoodType={setVendorFoodType}
        onClose={handleCloseModal}
        styles={styles}
        translateY={modalTranslateY}
        visible={filterVisible}
      />
    </SafeAreaView>
  );
}
