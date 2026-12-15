import AppText from '../components/common/AppText';
import AppTextInput from '../components/common/AppTextInput';
import React, {
  useCallback,
  useMemo,
  useState,
  useEffect,
  useRef,
} from 'react';
import {
  Keyboard,
  FlatList,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getCartItemIdentity, useAppUI } from '../context/AppUIContext';
import { getFoodCategories, search } from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';
import DietaryBadge from '../components/DietaryBadge';
import RatingBadge from '../components/RatingBadge';
import QuantityStepper from '../components/QuantityStepper';
import EmptyState from '../components/EmptyState';
import ImageWithFallback from '../components/common/ImageWithFallback';
import VoiceSearchModal from '../components/VoiceSearchModal';
import { ScalePressable } from '../components/common/MotionPrimitives';
import { getFoodIsVegetarian } from '../utils/dietaryUtils';
import { getFormattedDistance } from '../utils/distanceUtils';
import { getAddressServiceabilityParams } from '../utils/locationUtils';
import { buildImageUrl, getFoodItemImageUri } from '../utils/foodImageHelper';
import { deduplicateSearchCategories } from '../utils/searchUtils';
import { getVendorDetailParams } from '../utils/vendorNavigation';
import { useVegFilter } from '../context/VegFilterContext';

const RECENT_SEARCHES_KEY = 'customer.search.recent.v1';
const MAX_RECENT_SEARCHES = 8;

export default function SearchScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { vegFilterEnabled, applyVegFilter, toggleVegFilter, setVegFilter } =
    useVegFilter();
  const {
    locationCoords,
    selectedAddress,
    addToCart,
    cartItems,
    decreaseCartItem,
    removeFromCart,
  } = useAppUI();
  const serviceabilityParams = useMemo(
    () => getAddressServiceabilityParams(selectedAddress, locationCoords),
    [locationCoords, selectedAddress],
  );

  const [searchValue, setSearchValue] = useState(() =>
    typeof route?.params?.query === 'string' ? route.params.query : '',
  );
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [foodType, setFoodType] = useState(() =>
    ['both', 'veg', 'nonveg'].includes(route?.params?.foodType)
      ? route.params.foodType
      : 'both',
  );
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'dishes' | 'restaurants'
  const [error, setError] = useState('');
  const [errorKind, setErrorKind] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [voiceModalVisible, setVoiceModalVisible] = useState(false);
  const [browseCategories, setBrowseCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [recentSearches, setRecentSearches] = useState([]);

  const searchTimeout = useRef(null);
  const scrollViewRef = useRef(null);
  const searchInputRef = useRef(null);
  const recentSearchesRef = useRef([]);
  const searchRequestSequence = useRef(0);
  const categoriesRequest = useRef(null);

  useEffect(() => {
    let isMounted = true;
    AsyncStorage.getItem(RECENT_SEARCHES_KEY)
      .then(savedSearches => {
        if (!isMounted || !savedSearches) return;
        const parsedSearches = JSON.parse(savedSearches);
        if (!Array.isArray(parsedSearches)) return;
        const normalizedSearches = [
          ...new Set(
            parsedSearches
              .filter(
                item => typeof item === 'string' && item.trim().length > 0,
              )
              .map(item => item.trim()),
          ),
        ].slice(0, MAX_RECENT_SEARCHES);
        recentSearchesRef.current = normalizedSearches;
        setRecentSearches(normalizedSearches);
      })
      .catch(storageError => {
        console.warn('Unable to load recent searches:', storageError);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof route?.params?.query === 'string') {
      setSelectedCategory(null);
      setSearchValue(route.params.query);
      setResults(null);
      setError('');
      setErrorKind(null);
      setActiveTab('all');
    }
    if (['both', 'veg', 'nonveg'].includes(route?.params?.foodType)) {
      setFoodType(route.params.foodType);
    }
  }, [route?.params?.foodType, route?.params?.query]);

  useEffect(() => {
    if (vegFilterEnabled) {
      setFoodType('veg');
    } else if (foodType === 'veg') {
      setFoodType('both');
    }
  }, [foodType, vegFilterEnabled]);

  useEffect(() => {
    if (!route?.params?.focus) return undefined;
    const focusTimer = setTimeout(() => {
      searchInputRef.current?.focus();
      navigation.setParams({
        focus: false,
        query: undefined,
        foodType: undefined,
      });
    }, 120);
    return () => clearTimeout(focusTimer);
  }, [navigation, route?.params?.focus]);

  const persistRecentSearches = useCallback(async searches => {
    recentSearchesRef.current = searches;
    setRecentSearches(searches);
    try {
      await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(searches));
    } catch (storageError) {
      console.warn('Unable to save recent searches:', storageError);
    }
  }, []);

  const saveRecentSearch = useCallback(
    query => {
      const normalizedQuery = query.trim();
      if (!normalizedQuery) return;
      const nextSearches = [
        normalizedQuery,
        ...recentSearchesRef.current.filter(
          item => item.toLowerCase() !== normalizedQuery.toLowerCase(),
        ),
      ].slice(0, MAX_RECENT_SEARCHES);
      persistRecentSearches(nextSearches);
    },
    [persistRecentSearches],
  );

  useEffect(() => {
    if (route?.params?.focus && typeof route.params.query === 'string') {
      saveRecentSearch(route.params.query);
    }
  }, [route?.params?.focus, route?.params?.query, saveRecentSearch]);

  const removeRecentSearch = useCallback(
    query => {
      const nextSearches = recentSearchesRef.current.filter(
        item => item !== query,
      );
      persistRecentSearches(nextSearches);
    },
    [persistRecentSearches],
  );

  const clearRecentSearches = useCallback(() => {
    persistRecentSearches([]);
  }, [persistRecentSearches]);

  const fetchBrowseCategories = useCallback(async () => {
    categoriesRequest.current?.abort();
    const controller = new AbortController();
    categoriesRequest.current = controller;

    setCategoriesLoading(true);
    setCategoriesError('');
    try {
      const response = await getFoodCategories({ signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!response?.success) {
        throw new Error(response?.message || 'Category request failed.');
      }
      setBrowseCategories(Array.isArray(response.data) ? response.data : []);
    } catch (fetchError) {
      if (controller.signal.aborted) return;
      console.warn('Search category fetch error:', fetchError);
      setBrowseCategories([]);
      setCategoriesError(
        'Unable to load food categories. Check your connection and retry.',
      );
    } finally {
      if (!controller.signal.aborted) setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBrowseCategories();
    return () => categoriesRequest.current?.abort();
  }, [fetchBrowseCategories]);

  // ─── Perform search ──────────────────────────────────────────
  const performSearch = useCallback(
    async (query, foodTypeFilter = foodType) => {
      if (!query.trim() && !selectedCategory) {
        searchRequestSequence.current += 1;
        setResults(null);
        setError('');
        setErrorKind(null);
        return;
      }

      const requestId = ++searchRequestSequence.current;
      try {
        setLoading(true);
        setError('');
        setErrorKind(null);

        let apiFoodType = vegFilterEnabled ? 'veg' : foodTypeFilter;
        if (foodTypeFilter === 'nonveg') apiFoodType = 'non-veg';
        else if (foodTypeFilter === 'veg') apiFoodType = 'veg';
        else apiFoodType = 'both';

        const params = {
          q: query.trim() || selectedCategory?.name || '',
          foodType: apiFoodType,
          limit: 30,
          ...serviceabilityParams,
        };

        if (
          locationCoords &&
          typeof locationCoords.lat === 'number' &&
          typeof locationCoords.lng === 'number'
        ) {
          params.lat = locationCoords.lat;
          params.lng = locationCoords.lng;
        }

        const response = await search(params);
        if (requestId !== searchRequestSequence.current) return;
        if (!response?.success) {
          setResults(null);
          setError(response?.message || 'Search failed. Please try again.');
          setErrorKind('request');
          return;
        }

        const data = response.data || {};
        const filteredData = {
          ...data,
          items: applyVegFilter(data.items || []),
        };
        setResults(filteredData);
        const hasVendors = data.vendors?.length > 0;
        const hasItems = data.items?.length > 0;
        const hasCats = data.categories?.length > 0;

        if (!hasVendors && !hasItems && !hasCats) {
          setError('No matching dishes or restaurants found.');
          setErrorKind('empty');
        } else {
          setError('');
          setErrorKind(null);
        }
      } catch (err) {
        if (requestId === searchRequestSequence.current) {
          console.error('Search error:', err);
          setError('Search failed. Please try again.');
          setErrorKind('request');
        }
      } finally {
        if (requestId === searchRequestSequence.current) setLoading(false);
      }
    },
    [
      applyVegFilter,
      foodType,
      locationCoords,
      serviceabilityParams,
      selectedCategory,
      vegFilterEnabled,
    ],
  );

  // ─── Debounced search ────────────────────────────────────────
  useEffect(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (searchValue.trim() || selectedCategory) {
      searchTimeout.current = setTimeout(() => {
        performSearch(searchValue, foodType);
      }, 450);
    } else {
      searchRequestSequence.current += 1;
      setResults(null);
      setError('');
      setErrorKind(null);
      setLoading(false);
    }
    return () => clearTimeout(searchTimeout.current);
  }, [performSearch, searchValue, selectedCategory, foodType]);

  const chooseCategory = item => {
    setSelectedCategory(item);
    setSearchValue(item.name);
  };

  const handlePopularSearch = term => {
    setSelectedCategory(null);
    setActiveTab('all');
    setSearchValue(term);
    saveRecentSearch(term);
  };

  const handleQueryChange = value => {
    setSelectedCategory(null);
    setActiveTab('all');
    setSearchValue(value);
  };

  const clearSearch = () => {
    searchRequestSequence.current += 1;
    setSearchValue('');
    setSelectedCategory(null);
    setResults(null);
    setError('');
    setErrorKind(null);
    setLoading(false);
  };

  const handleVoiceResult = useCallback(
    text => {
      if (text && text.trim()) {
        setSelectedCategory(null);
        setActiveTab('all');
        setSearchValue(text.trim());
        saveRecentSearch(text);
      }
      setVoiceModalVisible(false);
    },
    [saveRecentSearch],
  );

  const handleSubmitSearch = useCallback(() => {
    if (searchValue.trim()) saveRecentSearch(searchValue);
    Keyboard.dismiss();
  }, [saveRecentSearch, searchValue]);

  const retrySearch = useCallback(() => {
    if (searchValue.trim() || selectedCategory) {
      performSearch(searchValue, foodType);
    } else {
      fetchBrowseCategories();
    }
  }, [
    fetchBrowseCategories,
    foodType,
    performSearch,
    searchValue,
    selectedCategory,
  ]);

  const onRefresh = async () => {
    setRefreshing(true);
    if (scrollViewRef.current) {
      scrollViewRef.current.scrollTo({ y: 0, animated: true });
    }
    try {
      const refreshTasks = [fetchBrowseCategories()];
      if (searchValue.trim() || selectedCategory) {
        refreshTasks.push(performSearch(searchValue, foodType));
      }
      await Promise.all(refreshTasks);
    } finally {
      setRefreshing(false);
    }
  };

  const openRestaurant = vendor => {
    const params = getVendorDetailParams(vendor);
    if (!params) {
      Alert.alert(
        'Restaurant unavailable',
        'This listing does not contain a valid restaurant ID. Refresh the results and try again.',
      );
      return;
    }
    navigation.navigate('VendorDetail', params);
  };

  const openItem = item => {
    navigation.navigate('ItemDetail', {
      item,
      vendorId: item.vendorId || item.vendor?._id,
    });
  };

  // ─── Render Restaurant Card ─────────────────────────────────
  const renderVendor = item => {
    const imageUrl = buildImageUrl(item.profileImage);
    const preparationTime = Number(item.averagePreparationTime);
    return (
      <Pressable
        key={item._id}
        accessibilityRole="button"
        accessibilityLabel={`View ${item.businessName}`}
        onPress={() => openRestaurant(item)}
        style={({ pressed }) => [
          styles.restaurantCard,
          pressed && styles.cardPressed,
        ]}
      >
        <ImageWithFallback
          uri={imageUrl}
          style={styles.restaurantImage}
          placeholderStyle={styles.restaurantPlaceholder}
          icon="restaurant-outline"
          iconColor={colors.primary}
        />
        <View style={styles.restaurantInfo}>
          <View style={styles.restaurantTopRow}>
            <AppText numberOfLines={1} style={styles.restaurantName}>
              {item.businessName}
            </AppText>
            {item.rating ? (
              <RatingBadge rating={item.rating} size="sm" />
            ) : null}
          </View>
          <AppText numberOfLines={1} style={styles.restaurantCuisine}>
            {item.businessType || item.cuisine || 'Multi-Cuisine'}
          </AppText>
          <View style={styles.restaurantMetaRow}>
            {Number.isFinite(preparationTime) && preparationTime > 0 ? (
              <View style={styles.metaPill}>
                <Ionicons name="time-outline" size={11} color={colors.muted} />
                <AppText style={styles.metaPillText}>
                  {preparationTime} min
                </AppText>
              </View>
            ) : null}
            {getFormattedDistance(item, locationCoords) ? (
              <View style={styles.metaPill}>
                <Ionicons
                  name="location-outline"
                  size={11}
                  color={colors.muted}
                />
                <AppText style={styles.metaPillText}>
                  {getFormattedDistance(item, locationCoords)}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
      </Pressable>
    );
  };

  // ─── Render Food Item Card ──────────────────────────────────
  const renderItem = item => {
    const fId = item._id || item.id;
    const imageUrl = getFoodItemImageUri(item);
    const identity = getCartItemIdentity({
      id: fId,
      vendorId: item.vendorId || item.vendor?._id,
      vendorType: item.vendorType || 'vendor',
    });
    const quantity =
      cartItems.find(cartItem => getCartItemIdentity(cartItem) === identity)
        ?.quantity || 0;
    const isVeg = getFoodIsVegetarian(item);

    return (
      <Pressable
        key={fId}
        accessibilityRole="button"
        accessibilityLabel={`View ${item.name}`}
        onPress={() => openItem(item)}
        style={({ pressed }) => [
          styles.dishCard,
          pressed && styles.cardPressed,
        ]}
      >
        <View style={styles.dishLeft}>
          {isVeg !== null && <DietaryBadge isVeg={isVeg} size={15} />}
          <AppText numberOfLines={1} style={styles.dishName}>
            {item.name}
          </AppText>
          <AppText style={styles.dishPrice}>₹{item.price}</AppText>
          {item.vendor?.businessName ? (
            <AppText numberOfLines={1} style={styles.dishVendor}>
              by {item.vendor.businessName}
            </AppText>
          ) : null}
        </View>

        <View style={styles.dishRight}>
          <ImageWithFallback
            uri={imageUrl}
            style={styles.dishImage}
            placeholderStyle={styles.dishImagePlaceholder}
            icon="fast-food-outline"
            iconColor={colors.primary}
          />
          <View style={styles.dishStepperWrap}>
            <QuantityStepper
              quantity={quantity}
              onAdd={() =>
                addToCart({
                  ...item,
                  id: fId,
                  vendorId: item.vendorId || item.vendor?._id,
                  vendorName: item.vendor?.businessName,
                })
              }
              onDecrease={() => {
                const cartItem = {
                  ...item,
                  id: fId,
                  vendorId: item.vendorId || item.vendor?._id,
                  vendorName: item.vendor?.businessName,
                };
                if (quantity <= 1) removeFromCart(cartItem);
                else decreaseCartItem(cartItem);
              }}
              size="sm"
            />
          </View>
        </View>
      </Pressable>
    );
  };

  // ─── Render Category Card ───────────────────────────────────
  const renderCategory = ({ item }) => {
    const active =
      String(selectedCategory?._id || selectedCategory?.id || '') ===
      String(item._id || item.id || '');
    const categoryImage =
      typeof item.image === 'string'
        ? item.image
        : item.image?.url || item.image?.uri || item.image?.path;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Filter by ${item.name}`}
        onPress={() => chooseCategory(item)}
        style={({ pressed }) => [
          styles.categoryCard,
          active && styles.categoryCardActive,
          pressed && styles.cardPressed,
        ]}
      >
        {categoryImage ? (
          <ImageWithFallback
            uri={buildImageUrl(categoryImage)}
            style={styles.categoryCardImg}
            placeholderStyle={styles.categoryPlaceholderBox}
            icon="restaurant-outline"
            iconColor={colors.primary}
            iconSize={28}
          />
        ) : (
          <View style={styles.categoryPlaceholderBox}>
            <AppText style={styles.categoryPlaceholderEmoji}>🍽️</AppText>
          </View>
        )}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.7)']}
          style={styles.categoryCardGradient}
        >
          <AppText numberOfLines={1} style={styles.categoryCardTitle}>
            {item.name}
          </AppText>
        </LinearGradient>
      </Pressable>
    );
  };

  const hasActiveSearch = Boolean(searchValue.trim() || selectedCategory);
  const vendors = results?.vendors || [];
  const items = results?.items || [];
  const categories = useMemo(
    () => deduplicateSearchCategories(results?.categories),
    [results?.categories],
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* ─── SEARCH INPUT HEADER ─────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to home"
            onPress={() =>
              navigation.navigate('MainTabs', { screen: 'Home' })
            }
            hitSlop={8}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={21} color={colors.title} />
          </Pressable>
          <View style={styles.searchBar}>
            <Ionicons
              name="search"
              size={20}
              color={colors.primary}
              style={styles.searchIcon}
            />
            <AppTextInput
              ref={searchInputRef}
              value={searchValue}
              onChangeText={handleQueryChange}
              onSubmitEditing={handleSubmitSearch}
              placeholder="Search food, restaurants, cuisines..."
              placeholderTextColor={colors.subtle}
              returnKeyType="search"
              style={styles.searchInput}
              accessibilityLabel="Search food, restaurants, and cuisines"
            />
            {searchValue ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={clearSearch}
                hitSlop={8}
                style={styles.clearBtn}
              >
                <Ionicons name="close-circle" size={19} color={colors.muted} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voice search"
              onPress={() => setVoiceModalVisible(true)}
              hitSlop={8}
              style={styles.micBtn}
            >
              <Ionicons name="mic" size={19} color={colors.primary} />
            </Pressable>
          </View>
        </View>
      </View>

      <ScalePressable
        accessibilityRole="button"
        accessibilityLabel="Food Guide setup information"
        onPress={() => navigation.navigate('FoodAssistant')}
        scaleTo={0.98}
        style={styles.foodGuideShortcut}
      >
        <LinearGradient
          colors={colors.gradients?.plum || ['#8B5CF6', '#6D28D9']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.foodGuideIcon}
        >
          <Ionicons name="sparkles" size={18} color="#FFFFFF" />
        </LinearGradient>
        <View style={styles.foodGuideCopy}>
          <AppText style={styles.foodGuideTitle}>
            Need a little inspiration?
          </AppText>
          <AppText style={styles.foodGuideSubtitle}>
            Get a thoughtful recommendation for your next meal.
          </AppText>
        </View>
        <Ionicons name="arrow-forward" size={17} color={colors.primary} />
      </ScalePressable>

      {/* ─── FOOD TYPE TOGGLE BAR ────────────────────────────── */}
      <View style={styles.dietaryRow}>
        {[
          { id: 'both', label: 'All' },
          { id: 'veg', label: 'Veg Only', isVeg: true },
          { id: 'nonveg', label: 'Non-Veg', isNonVeg: true },
        ].map(chip => {
          const active =
            chip.id === 'veg'
              ? vegFilterEnabled
              : chip.id === 'both'
              ? !vegFilterEnabled && foodType !== 'nonveg'
              : !vegFilterEnabled && foodType === 'nonveg';
          return (
            <Pressable
              key={chip.id}
              onPress={() => {
                if (chip.id === 'veg') {
                  toggleVegFilter();
                  return;
                }
                if (vegFilterEnabled) setVegFilter(false);
                setFoodType(chip.id);
              }}
              style={[styles.dietaryPill, active && styles.dietaryPillActive]}
            >
              {chip.isVeg ? (
                <DietaryBadge
                  isVeg={true}
                  size={12}
                  style={styles.dietaryBadgeSpacing}
                />
              ) : chip.isNonVeg ? (
                <DietaryBadge
                  isVeg={false}
                  size={12}
                  style={styles.dietaryBadgeSpacing}
                />
              ) : null}
              <AppText
                style={[
                  styles.dietaryPillText,
                  active && styles.dietaryPillTextActive,
                ]}
              >
                {chip.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {/* ─── BODY ────────────────────────────────────────────── */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <View style={styles.loadingSectionHeading}>
            <View
              style={[
                styles.loadingSkeleton,
                styles.loadingTitleSkeleton,
                { backgroundColor: colors.elevatedSurface },
              ]}
            />
            <View
              style={[
                styles.loadingSkeleton,
                styles.loadingCountSkeleton,
                { backgroundColor: colors.elevatedSurface },
              ]}
            />
          </View>
          {[0, 1, 2].map(key => (
            <View key={key} style={styles.loadingResultCard}>
              <View
                style={[
                  styles.loadingSkeleton,
                  styles.loadingImageSkeleton,
                  { backgroundColor: colors.elevatedSurface },
                ]}
              />
              <View style={styles.loadingTextLines}>
                <View
                  style={[
                    styles.loadingSkeleton,
                    styles.loadingPrimaryLine,
                    { backgroundColor: colors.elevatedSurface },
                  ]}
                />
                <View
                  style={[
                    styles.loadingSkeleton,
                    styles.loadingSecondaryLine,
                    { backgroundColor: colors.elevatedSurface },
                  ]}
                />
                <View
                  style={[
                    styles.loadingSkeleton,
                    styles.loadingShortLine,
                    { backgroundColor: colors.elevatedSurface },
                  ]}
                />
              </View>
            </View>
          ))}
          <View style={styles.loadingIndicator}>
            <ActivityIndicator size="small" color={colors.primary} />
            <AppText style={styles.loadingText}>
              Searching delicious food...
            </AppText>
          </View>
        </View>
      ) : hasActiveSearch ? (
        /* RESULTS VIEW */
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.resultsContent}
        >
          {error ? (
            <EmptyState
              icon={
                errorKind === 'request'
                  ? 'cloud-offline-outline'
                  : 'search-outline'
              }
              title={
                errorKind === 'request'
                  ? 'Search unavailable'
                  : 'No food or kitchen found'
              }
              subtitle={error}
              buttonText={
                errorKind === 'request' ? 'Try again' : 'Clear Search'
              }
              onButtonPress={
                errorKind === 'request' ? retrySearch : clearSearch
              }
            />
          ) : (
            <>
              {/* TAB SELECTOR */}
              {(items.length > 0 || vendors.length > 0) && (
                <View style={styles.resultTabsRow}>
                  {[
                    {
                      id: 'all',
                      label: `All (${items.length + vendors.length})`,
                    },
                    { id: 'dishes', label: `Dishes (${items.length})` },
                    {
                      id: 'restaurants',
                      label: `Kitchens (${vendors.length})`,
                    },
                  ].map(t => {
                    const active = activeTab === t.id;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => setActiveTab(t.id)}
                        style={[
                          styles.resultTabBtn,
                          active && styles.resultTabBtnActive,
                        ]}
                      >
                        <AppText
                          style={[
                            styles.resultTabText,
                            active && styles.resultTabTextActive,
                          ]}
                        >
                          {t.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* MATCHING CATEGORIES */}
              {categories.length > 0 && activeTab === 'all' && (
                <View style={styles.sectionWrap}>
                  <AppText style={styles.sectionHeading}>Categories</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {categories.map(c => (
                      <Pressable
                        key={c._id || c.id || c.name}
                        style={styles.categoryChipPill}
                        onPress={() =>
                          navigation.navigate('CategoryItems', {
                            categoryId: c._id || c.id,
                            categoryName: c.name,
                          })
                        }
                      >
                        <AppText style={styles.categoryChipText}>
                          {c.name}
                        </AppText>
                        <Ionicons
                          name="chevron-forward"
                          size={12}
                          color={colors.primary}
                        />
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              {categories.length > 0 &&
                items.length === 0 &&
                vendors.length === 0 &&
                activeTab === 'all' && (
                  <EmptyState
                    icon="restaurant-outline"
                    title="No dishes or kitchens yet"
                    subtitle="We found matching categories, but there are no current listings. Try another search or browse a category."
                    actionLabel="Clear search"
                    onAction={clearSearch}
                    style={styles.categoryOnlyEmptyState}
                  />
                )}

              {/* DISHES LIST */}
              {items.length > 0 &&
                (activeTab === 'all' || activeTab === 'dishes') && (
                  <View style={styles.sectionWrap}>
                    <AppText style={styles.sectionHeading}>
                      Dishes ({items.length})
                    </AppText>
                    {items.map(renderItem)}
                  </View>
                )}

              {/* RESTAURANTS LIST */}
              {vendors.length > 0 &&
                (activeTab === 'all' || activeTab === 'restaurants') && (
                  <View style={styles.sectionWrap}>
                    <AppText style={styles.sectionHeading}>
                      Kitchens ({vendors.length})
                    </AppText>
                    {vendors.map(renderVendor)}
                  </View>
                )}
            </>
          )}
          <View style={styles.bottomSpacer} />
        </ScrollView>
      ) : (
        /* INITIAL EXPLORE VIEW */
        <ScrollView
          ref={scrollViewRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.initialContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          {/* QUICK CATEGORY SUGGESTIONS (from real categories API) */}
          {browseCategories.length > 0 ? (
            <View style={{ marginBottom: 16 }}>
              <View style={styles.sectionTitleRow}>
                <AppText style={styles.sectionTitle}>Quick Discovery</AppText>
              </View>
              <View style={styles.popularGrid}>
                {browseCategories.slice(0, 8).map(cat => (
                  <Pressable
                    key={cat._id || cat.id || cat.name}
                    onPress={() => handlePopularSearch(cat.name)}
                    style={({ pressed }) => [
                      styles.popularPill,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <Ionicons name="restaurant-outline" size={14} color={colors.primary} />
                    <AppText style={styles.popularName}>{cat.name}</AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {recentSearches.length > 0 ? (
            <View style={styles.recentSearchSection}>
              <View style={styles.sectionTitleRow}>
                <AppText style={styles.sectionTitle}>Recent searches</AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear recent searches"
                  onPress={clearRecentSearches}
                  hitSlop={8}
                >
                  <AppText style={styles.clearRecentText}>Clear</AppText>
                </Pressable>
              </View>
              {recentSearches.map(term => (
                <View key={term} style={styles.recentSearchRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Search again for ${term}`}
                    onPress={() => {
                      setSelectedCategory(null);
                      setActiveTab('all');
                      setSearchValue(term);
                      saveRecentSearch(term);
                    }}
                    style={styles.recentSearchTerm}
                  >
                    <Ionicons
                      name="time-outline"
                      size={17}
                      color={colors.muted}
                    />
                    <AppText numberOfLines={1} style={styles.recentSearchLabel}>
                      {term}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${term} from recent searches`}
                    onPress={() => removeRecentSearch(term)}
                    hitSlop={8}
                    style={styles.removeRecentButton}
                  >
                    <Ionicons name="close" size={17} color={colors.subtle} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          {/* BROWSE CATEGORIES */}
          <View style={[styles.sectionTitleRow, styles.sectionTitleRowSpaced]}>
            <AppText style={styles.sectionTitle}>
              Browse Food Categories
            </AppText>
          </View>

          {categoriesLoading ? (
            <View style={styles.categoryLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
              <AppText style={styles.categoryLoadingText}>
                Loading available categories...
              </AppText>
            </View>
          ) : categoriesError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Categories unavailable"
              subtitle={categoriesError}
              actionLabel="Try again"
              onAction={fetchBrowseCategories}
            />
          ) : browseCategories.length > 0 ? (
            <FlatList
              data={browseCategories}
              keyExtractor={item => String(item._id || item.id || item.name)}
              renderItem={renderCategory}
              numColumns={2}
              scrollEnabled={false}
              columnWrapperStyle={styles.categoryGridRow}
            />
          ) : (
            <EmptyState
              icon="restaurant-outline"
              title="No categories available"
              subtitle="Food categories will appear here when available."
            />
          )}

          <View style={styles.bottomSpacer} />
        </ScrollView>
      )}

      {/* ─── VOICE SEARCH MODAL ──────────────────────────────── */}
      <VoiceSearchModal
        visible={voiceModalVisible}
        onClose={() => setVoiceModalVisible(false)}
        onResult={handleVoiceResult}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    cardPressed: {
      transform: [{ scale: 0.98 }],
      opacity: 0.9,
    },
    header: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    backButton: {
      width: 40,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: colors.primaryLight,
    },
    searchBar: {
      flex: 1,
      height: 50,
      backgroundColor: colors.surface,
      borderRadius: 18,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.18 : 0.045,
      shadowRadius: 9,
      elevation: 2,
    },
    foodGuideShortcut: {
      minHeight: 62,
      marginHorizontal: 16,
      marginBottom: 10,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 17,
      backgroundColor: colors.primaryLight,
    },
    foodGuideIcon: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 13,
      backgroundColor: colors.primary,
    },
    foodGuideCopy: { flex: 1, marginHorizontal: 10 },
    foodGuideTitle: {
      color: colors.title,
      fontSize: 13,
      fontWeight: '800',
    },
    foodGuideSubtitle: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11,
    },
    searchIcon: {
      marginRight: 10,
    },
    searchInput: {
      flex: 1,
      height: '100%',
      fontSize: 14,
      fontWeight: '600',
      color: colors.title,
    },
    clearBtn: {
      padding: 4,
    },
    micBtn: {
      padding: 4,
      marginLeft: 4,
    },

    // ─── DIETARY BAR ───────────────────────────────────────────
    dietaryRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      gap: 8,
      marginBottom: 10,
    },
    dietaryPill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 13,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    dietaryBadgeSpacing: {
      marginRight: 5,
    },
    dietaryPillActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primaryDark || colors.primary,
    },
    dietaryPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    dietaryPillTextActive: {
      color: '#FFFFFF',
    },

    // ─── INITIAL CONTENT ───────────────────────────────────────
    initialContent: {
      paddingHorizontal: 16,
      paddingTop: 8,
    },
    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    sectionTitleRowSpaced: {
      marginTop: 26,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: -0.2,
    },
    trendingBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    trendingBadgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.primary,
      marginLeft: 3,
      letterSpacing: 0.4,
    },
    popularGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    popularPill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 14,
      backgroundColor: colors.elevatedSurface,
    },
    popularEmoji: {
      fontSize: 14,
      marginRight: 6,
    },
    popularName: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.title,
    },
    recentSearchSection: {
      marginTop: 24,
    },
    clearRecentText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    recentSearchRow: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.borderLight,
    },
    recentSearchTerm: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
    },
    recentSearchLabel: {
      flex: 1,
      marginLeft: 10,
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    removeRecentButton: {
      paddingHorizontal: 8,
      paddingVertical: 10,
    },
    categoryLoading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9,
      paddingVertical: 28,
    },
    categoryLoadingText: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '600',
    },

    // ─── CATEGORY GRID ─────────────────────────────────────────
    categoryGridRow: {
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    categoryCard: {
      width: '48.5%',
      height: 116,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 9,
      elevation: 2,
    },
    categoryCardActive: {
      borderColor: colors.primary,
      borderWidth: 2,
    },
    categoryCardImg: {
      width: '100%',
      height: '100%',
    },
    categoryPlaceholderBox: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.elevatedSurface,
    },
    categoryPlaceholderEmoji: {
      fontSize: 28,
    },
    categoryCardGradient: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 58,
      justifyContent: 'flex-end',
      padding: 10,
    },
    categoryCardTitle: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '800',
    },

    // ─── RESULTS VIEW ──────────────────────────────────────────
    resultsContent: {
      paddingHorizontal: 16,
      paddingTop: 4,
    },
    categoryOnlyEmptyState: {
      paddingTop: 24,
      paddingBottom: 36,
    },
    resultTabsRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 16,
    },
    resultTabBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 18,
      backgroundColor: colors.surface,
    },
    resultTabBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    resultTabText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    resultTabTextActive: {
      color: '#FFFFFF',
    },
    sectionWrap: {
      marginBottom: 20,
    },
    sectionHeading: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.title,
      marginBottom: 10,
      letterSpacing: -0.2,
    },
    categoryChipPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.elevatedSurface,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      marginRight: 8,
    },
    categoryChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.title,
      marginRight: 4,
    },

    // ─── DISH CARD ─────────────────────────────────────────────
    dishCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'transparent',
      paddingVertical: 11,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderLight,
    },
    dishLeft: {
      flex: 1,
      marginRight: 12,
    },
    dishName: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
      marginTop: 4,
      letterSpacing: -0.2,
    },
    dishPrice: {
      fontSize: 15,
      fontWeight: '900',
      color: colors.title,
      marginTop: 2,
    },
    dishVendor: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
    },
    dishRight: {
      alignItems: 'center',
    },
    dishImage: {
      width: 86,
      height: 86,
      borderRadius: 17,
    },
    dishImagePlaceholder: {
      width: 86,
      height: 86,
      borderRadius: 17,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dishStepperWrap: {
      marginTop: -14,
    },

    // ─── RESTAURANT CARD ───────────────────────────────────────
    restaurantCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'transparent',
      paddingVertical: 11,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderLight,
    },
    restaurantImage: {
      width: 76,
      height: 76,
      borderRadius: 17,
    },
    restaurantPlaceholder: {
      width: 76,
      height: 76,
      borderRadius: 17,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    restaurantInfo: {
      flex: 1,
      marginLeft: 12,
      marginRight: 8,
    },
    restaurantTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    restaurantName: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
      flex: 1,
      marginRight: 6,
    },
    restaurantCuisine: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
    },
    restaurantMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 6,
    },
    metaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.elevatedSurface,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    metaPillText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.muted,
      marginLeft: 3,
    },

    // ─── LOADING ───────────────────────────────────────────────
    loadingContainer: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    loadingSectionHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    loadingSkeleton: {
      borderRadius: 8,
      opacity: isDark ? 0.8 : 0.65,
    },
    loadingTitleSkeleton: {
      width: '42%',
      height: 18,
    },
    loadingCountSkeleton: {
      width: 52,
      height: 12,
    },
    loadingResultCard: {
      minHeight: 104,
      flexDirection: 'row',
      alignItems: 'center',
      padding: 11,
      marginBottom: 10,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderLight,
      backgroundColor: colors.surface,
    },
    loadingImageSkeleton: {
      width: 80,
      height: 80,
      borderRadius: 13,
    },
    loadingTextLines: {
      flex: 1,
      marginLeft: 13,
      gap: 10,
    },
    loadingPrimaryLine: {
      width: '72%',
      height: 13,
    },
    loadingSecondaryLine: {
      width: '48%',
      height: 11,
    },
    loadingShortLine: {
      width: '32%',
      height: 10,
    },
    loadingIndicator: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 12,
    },
    loadingText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.muted,
      marginLeft: 10,
    },
    bottomSpacer: {
      height: 100,
    },
  });
