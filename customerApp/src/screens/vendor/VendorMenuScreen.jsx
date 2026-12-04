import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, FlatList, Image, StyleSheet, StatusBar, ActivityIndicator, Pressable, TouchableOpacity, RefreshControl, Alert } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { getCartItemIdentity, useAppUI } from '../../context/AppUIContext';
import {
  getPublicTiffinHouseById,
  getVendorById,
  getVendorItems,
} from '../../api/vendorApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import DietaryBadge from '../../components/DietaryBadge';
import QuantityStepper from '../../components/QuantityStepper';
import EmptyState from '../../components/EmptyState';
import FloatingCartBar from '../FloatingCartBar';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { SOCKET_BASE } from '../../config/api';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import { useVegFilter } from '../../context/VegFilterContext';

const MENU_PAGE_SIZE = 24;

const buildImageUrl = imagePath => {
  if (!imagePath) return null;
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  const baseUrl = SOCKET_BASE || 'http://192.168.2.137:9000';
  const path = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

export default function VendorMenuScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);
  const { vendorId, vendorName, vendorType = 'vendor' } = route.params || {};
  const { addToCart, decreaseCartItem, removeFromCart, cartItems } = useAppUI();

  const [vendor, setVendor] = useState(null);
  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const { vegFilterEnabled, toggleVegFilter } = useVegFilter();
  const vegOnly = vegFilterEnabled;
  const vegFilterEnabledRef = useRef(vegFilterEnabled);
  vegFilterEnabledRef.current = vegFilterEnabled;
  const [itemsLoading, setItemsLoading] = useState(false);
  const [loadingMoreItems, setLoadingMoreItems] = useState(false);
  const [menuPage, setMenuPage] = useState(1);
  const [hasMoreItems, setHasMoreItems] = useState(false);
  const [menuError, setMenuError] = useState('');
  const [failedImageKeys, setFailedImageKeys] = useState({});
  const menuRequestId = useRef(0);
  const menuRequestController = useRef(null);
  const vendorRequestId = useRef(0);
  const vendorRequestController = useRef(null);
  const loadingMoreRef = useRef(false);
  const searchQueryRef = useRef(searchQuery);
  const lastSearchQuery = useRef(searchQuery);
  const lastVegFilterEnabled = useRef(vegFilterEnabled);
  searchQueryRef.current = searchQuery;

  const fetchCategoryItems = useCallback(
    async (categoryId, requestedPage = 1, query = '') => {
      if (!vendorId || vendorType === 'tiffinHouse' || !categoryId) return;
      if (requestedPage > 1 && loadingMoreRef.current) return;

      if (requestedPage === 1) {
        menuRequestController.current?.abort();
        menuRequestController.current = new AbortController();
        menuRequestId.current += 1;
        loadingMoreRef.current = false;
        setItemsLoading(true);
        setLoadingMoreItems(false);
        setMenuError('');
        setHasMoreItems(true);
      } else {
        loadingMoreRef.current = true;
        setLoadingMoreItems(true);
      }

      const requestId = menuRequestId.current;
      const controller = menuRequestController.current;
      try {
        const response = await getVendorItems(
          vendorId,
          {
            categoryId,
            page: requestedPage,
            limit: MENU_PAGE_SIZE,
            search: query.trim() || undefined,
            isVeg: vegFilterEnabledRef.current ? 'true' : undefined,
          },
          { signal: controller.signal },
        );
        if (
          controller.signal.aborted ||
          requestId !== menuRequestId.current
        ) {
          return;
        }

        const incoming = Array.isArray(response?.data?.items)
          ? response.data.items
          : [];
        setItems(current =>
          requestedPage === 1
            ? incoming
            : [
                ...current,
                ...incoming.filter(
                  item =>
                    !current.some(
                      existing =>
                        (existing._id || existing.id) ===
                        (item._id || item.id),
                    ),
                ),
              ],
        );
        setMenuPage(requestedPage);
        const hasMore =
          requestedPage < (response?.data?.pagination?.pages || 0);
        setHasMoreItems(hasMore);
      } catch (error) {
        if (
          !controller.signal.aborted &&
          requestId === menuRequestId.current
        ) {
          console.error('Failed to fetch vendor menu items:', error);
          setMenuError('Could not load more dishes. Tap to retry.');
          if (requestedPage === 1) setHasMoreItems(false);
        }
      } finally {
        if (
          !controller.signal.aborted &&
          requestId === menuRequestId.current
        ) {
          if (requestedPage === 1) setItemsLoading(false);
          else {
            loadingMoreRef.current = false;
            setLoadingMoreItems(false);
          }
        }
      }
    },
    [vendorId, vendorType],
  );

  useEffect(() => {
    if (lastVegFilterEnabled.current === vegFilterEnabled) return;
    lastVegFilterEnabled.current = vegFilterEnabled;
    if (vendorType === 'tiffinHouse' || !selectedCategoryId) return;
    fetchCategoryItems(selectedCategoryId, 1, searchQueryRef.current);
  }, [fetchCategoryItems, selectedCategoryId, vendorType, vegFilterEnabled]);

  const fetchVendor = useCallback(
    async (showLoading = true) => {
      vendorRequestController.current?.abort();
      const controller = new AbortController();
      vendorRequestController.current = controller;
      const requestId = ++vendorRequestId.current;
      if (!vendorId) {
        setLoading(false);
        return;
      }
      try {
        if (showLoading) setLoading(true);
        else setRefreshing(true);

        let vendorData;
        if (vendorType === 'tiffinHouse') {
          const response = await getPublicTiffinHouseById(vendorId);
          if (requestId !== vendorRequestId.current) return;
          const house = response?.data?.house;
          if (!house) throw new Error('Tiffin House details are unavailable.');
          const meals = (response.data.meals || []).map(meal => ({
            ...meal,
            id: meal._id,
            vendorId,
            vendorType,
            vendorName: house.businessName,
          }));
          vendorData = {
            ...house,
            availableMeals: meals.length,
            categories: meals.length
              ? [{ _id: 'all-meals', name: 'Available Meals', items: meals }]
              : [],
          };
        } else {
          const response = await getVendorById(vendorId, {
            params: { includeMenuItems: 'false' },
            signal: controller.signal,
          });
          if (
            controller.signal.aborted ||
            requestId !== vendorRequestId.current
          ) {
            return;
          }
          vendorData = response?.data?.vendor || response?.vendor || {};
        }
        if (requestId !== vendorRequestId.current) return;
        setVendor(vendorData);

        const cats = vendorData.categories || [];
        setCategories(cats);

        if (cats.length > 0) {
          const firstCategory = cats[0];
          const firstId = firstCategory.id || firstCategory._id;
          setSelectedCategoryId(firstId);
          if (vendorType === 'tiffinHouse') {
            setItems(firstCategory.items || []);
            setHasMoreItems(false);
          } else {
            setItems([]);
            await fetchCategoryItems(firstId, 1, searchQueryRef.current);
          }
        } else {
          setSelectedCategoryId(null);
          setItems([]);
          setHasMoreItems(false);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error('Failed to fetch vendor menu:', error);
          Alert.alert('Error', 'Unable to load this kitchen menu.');
        }
      } finally {
        if (requestId === vendorRequestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchCategoryItems, vendorId, vendorType],
  );

  useEffect(() => {
    fetchVendor(true);
    return () => {
      vendorRequestId.current += 1;
      vendorRequestController.current?.abort();
      menuRequestId.current += 1;
      menuRequestController.current?.abort();
    };
  }, [fetchVendor]);

  useEffect(() => {
    if (lastSearchQuery.current === searchQuery) return undefined;
    lastSearchQuery.current = searchQuery;
    if (!selectedCategoryId || vendorType === 'tiffinHouse') return undefined;
    const timeout = setTimeout(
      () => fetchCategoryItems(selectedCategoryId, 1, searchQuery),
      300,
    );
    return () => clearTimeout(timeout);
  }, [fetchCategoryItems, searchQuery, selectedCategoryId, vendorType]);

  const getQuantity = itemId => {
    const identity = getCartItemIdentity({
      id: itemId,
      vendorId,
      vendorType,
    });
    const cartItem = cartItems.find(
      item => getCartItemIdentity(item) === identity,
    );
    return cartItem?.quantity || 0;
  };

  const handleCategorySelect = categoryId => {
    setSelectedCategoryId(categoryId);
    const category = categories.find(c => (c.id || c._id) === categoryId);
    if (vendorType === 'tiffinHouse') setItems(category?.items || []);
    else {
      setItems([]);
      fetchCategoryItems(categoryId, 1, searchQuery);
    }
  };

  const loadMoreItems = useCallback(() => {
    if (!hasMoreItems || itemsLoading || loadingMoreItems || menuError) return;
    fetchCategoryItems(selectedCategoryId, menuPage + 1, searchQuery);
  }, [
    fetchCategoryItems,
    hasMoreItems,
    itemsLoading,
    loadingMoreItems,
    menuError,
    menuPage,
    searchQuery,
    selectedCategoryId,
  ]);

  const retryMenuLoad = useCallback(() => {
    const requestedPage = items.length > 0 ? menuPage + 1 : 1;
    fetchCategoryItems(selectedCategoryId, requestedPage, searchQuery);
  }, [fetchCategoryItems, items.length, menuPage, searchQuery, selectedCategoryId]);

  const handleItemPress = item => {
    navigation.navigate('ItemDetail', {
      item: {
        ...item,
        vendorId,
        vendorType,
        vendorName: vendorName || vendor?.businessName,
      },
      vendorId,
      vendorType,
    });
  };

  const getCategoryIconUrl = category => {
    if (!category) return null;
    const iconPath =
      category.icon?.image ||
      category.image ||
      (typeof category.icon === 'string' &&
      /^(https?:\/\/|\/|uploads\/|images\/)/i.test(category.icon)
        ? category.icon
        : null);
    return buildImageUrl(iconPath);
  };

  // Filter items by search query and veg-only toggle
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      if (vegOnly && getFoodIsVegetarian(item) !== true) {
        return false;
      }
      if (searchQuery.trim().length > 0) {
        const query = searchQuery.toLowerCase().trim();
        const matchesName = item.name?.toLowerCase().includes(query);
        const matchesDesc = item.description?.toLowerCase().includes(query);
        return matchesName || matchesDesc;
      }
      return true;
    });
  }, [items, vegOnly, searchQuery]);

  const activeCategory = useMemo(() => {
    return categories.find(c => (c.id || c._id) === selectedCategoryId);
  }, [categories, selectedCategoryId]);

  const renderCategory = ({ item }) => {
    const catId = item.id || item._id;
    const isActive = catId === selectedCategoryId;
    const categoryName = item.name || 'Category';
    const categoryImage = getCategoryIconUrl(item);
    const categoryImageKey = `category:${catId}:${categoryImage}`;
    const showCategoryImage =
      categoryImage && !failedImageKeys[categoryImageKey];

    return (
      <Pressable
        style={({ pressed }) => [
          styles.categoryItem,
          isActive && styles.categoryItemActive,
          pressed && styles.categoryItemPressed,
        ]}
        onPress={() => handleCategorySelect(catId)}
      >
        {isActive && <View style={styles.activeBar} />}
        <View
          style={[styles.circleWrapper, isActive && styles.circleWrapperActive]}
        >
          {showCategoryImage ? (
            <Image
              source={{ uri: categoryImage }}
              style={styles.circleImage}
              onError={() =>
                setFailedImageKeys(previous => ({
                  ...previous,
                  [categoryImageKey]: true,
                }))
              }
            />
          ) : (
            <Ionicons
              name="restaurant-outline"
              size={20}
              color={COLORS.primary}
            />
          )}
        </View>
        <AppText
          style={[styles.categoryLabel, isActive && styles.categoryLabelActive]}
          numberOfLines={2}
        >
          {categoryName}
        </AppText>
      </Pressable>
    );
  };

  const renderMenuItem = ({ item }) => {
    const id = item.id || item._id;
    const quantity = getQuantity(id);
    const imageUrl = getFoodItemImageUri(item);
    const imageKey = `item:${id}:${imageUrl}`;
    const showImage = imageUrl && !failedImageKeys[imageKey];
    const isVeg = getFoodIsVegetarian(item);

    const handleAdd = () => {
      addToCart({
        ...item,
        id,
        vendorId,
        vendorType,
        vendorName: vendorName || vendor?.businessName,
      });
    };

    const handleDecrease = () => {
      if (quantity <= 1) {
        removeFromCart(item);
      } else {
        decreaseCartItem(item);
      }
    };

    return (
      <Pressable
        style={({ pressed }) => [
          styles.dishCard,
          pressed && styles.dishCardPressed,
        ]}
        onPress={() => handleItemPress(item)}
      >
        <View style={styles.dishImageWrapper}>
          {showImage ? (
            <Image
              source={{ uri: imageUrl }}
              style={styles.dishImage}
              onError={() =>
                setFailedImageKeys(previous => ({
                  ...previous,
                  [imageKey]: true,
                }))
              }
            />
          ) : (
            <View style={[styles.dishImage, styles.dishImagePlaceholder]}>
              <Ionicons
                name="restaurant-outline"
                size={24}
                color={COLORS.primary}
              />
            </View>
          )}
          {isVeg !== null && (
            <View style={styles.dishBadgeOverlay}>
              <DietaryBadge isVeg={isVeg} size={14} />
            </View>
          )}
        </View>

        <View style={styles.dishInfo}>
          <AppText style={styles.dishName} numberOfLines={2}>
            {item.name}
          </AppText>

          <View style={styles.dishMetaRow}>
            <AppText style={styles.dishPrice}>₹{item.price}</AppText>
            {item.rating ? (
              <View style={styles.ratingChip}>
                <Ionicons name="star" size={10} color="#FF9800" />
                <AppText style={styles.ratingText}>
                  {Number(item.rating).toFixed(1)}
                </AppText>
              </View>
            ) : null}
          </View>

          <View style={styles.stepperWrap}>
            <QuantityStepper
              quantity={quantity}
              onAdd={handleAdd}
              onIncrease={handleAdd}
              onDecrease={handleDecrease}
              size="sm"
            />
          </View>
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={COLORS.background}
        />
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={COLORS.title} />
          </TouchableOpacity>
          <AppText style={styles.headerTitle} numberOfLines={1}>
            {vendorName || 'Menu'}
          </AppText>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <AppText style={styles.loadingText}>Loading menu...</AppText>
        </View>
      </SafeAreaView>
    );
  }

  if (!vendor) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={COLORS.background}
        />
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={COLORS.title} />
          </TouchableOpacity>
          <AppText style={styles.headerTitle}>Menu</AppText>
          <View style={{ width: 36 }} />
        </View>
        <EmptyState
          icon="restaurant-outline"
          title="Restaurant not found"
          subtitle="Unable to locate menu for this restaurant."
          actionLabel="Go Back"
          onAction={() => navigation.goBack()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.surface}
      />

      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.title} />
        </TouchableOpacity>

        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle} numberOfLines={1}>
            {vendor.businessName || vendorName || 'Menu'}
          </AppText>
          <AppText style={styles.headerSubtitle}>
            {categories.length} Categories • {items.length} Dishes
          </AppText>
        </View>

        <TouchableOpacity
          style={styles.searchToggleBtn}
          onPress={() => setIsSearchOpen(!isSearchOpen)}
        >
          <Ionicons
            name={isSearchOpen ? 'close' : 'search-outline'}
            size={22}
            color={COLORS.title}
          />
        </TouchableOpacity>
      </View>

      {/* Expandable Search & Veg Filter Bar */}
      <View style={styles.filterBar}>
        {isSearchOpen ? (
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={COLORS.muted} />
            <AppTextInput
              style={styles.searchInput}
              placeholder="Search dishes in menu..."
              placeholderTextColor={COLORS.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color={COLORS.muted} />
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        <View style={styles.vegFilterRow}>
          <TouchableOpacity
            style={[styles.vegChip, vegOnly && styles.vegChipActive]}
            onPress={toggleVegFilter}
            activeOpacity={0.7}
          >
            <DietaryBadge isVeg size={12} />
            <AppText
              style={[
                styles.vegChipText,
                vegOnly && styles.vegChipTextActive,
              ]}
            >
              Veg Only
            </AppText>
          </TouchableOpacity>

          <AppText style={styles.categoryHeading}>
            {activeCategory?.name || 'All Items'} ({filteredItems.length})
          </AppText>
        </View>
      </View>

      {/* Main Split Layout: Left Categories + Right Dishes */}
      <View style={styles.mainContainer}>
        {/* Left Side: Categories */}
        <View style={styles.leftPanel}>
          <FlatList
            data={categories}
            keyExtractor={item => (item.id || item._id).toString()}
            renderItem={renderCategory}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.categoryList}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchVendor(false)}
                colors={[COLORS.primary]}
              />
            }
          />
        </View>

        {/* Right Side: Dishes Grid */}
        <View style={styles.rightPanel}>
          <FlatList
            data={filteredItems}
            keyExtractor={item => (item.id || item._id).toString()}
            renderItem={renderMenuItem}
            numColumns={2}
            columnWrapperStyle={styles.columnWrapper}
            contentContainerStyle={[
              styles.itemsListContainer,
              { paddingBottom: 100 },
            ]}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              itemsLoading ? (
                <ActivityIndicator
                  style={styles.menuLoading}
                  color={COLORS.primary}
                />
              ) : menuError ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={retryMenuLoad}
                  style={styles.emptyItems}
                >
                  <AppText style={styles.emptyTitle}>Menu unavailable</AppText>
                  <AppText style={styles.emptySubtitle}>{menuError}</AppText>
                </Pressable>
              ) : (
                <View style={styles.emptyItems}>
                  <Ionicons
                    name="fast-food-outline"
                    size={42}
                    color={COLORS.muted}
                  />
                  <AppText style={styles.emptyTitle}>No dishes found</AppText>
                  <AppText style={styles.emptySubtitle}>
                    {vegOnly
                      ? 'No vegetarian dishes in this category'
                      : 'Check back later or try another category'}
                  </AppText>
                </View>
              )
            }
            ListFooterComponent={
              loadingMoreItems ? (
                <ActivityIndicator
                  style={styles.menuLoading}
                  color={COLORS.primary}
                />
              ) : menuError && items.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={retryMenuLoad}
                  style={styles.menuRetry}
                >
                  <AppText style={styles.menuRetryText}>Retry loading dishes</AppText>
                </Pressable>
              ) : null
            }
            onEndReached={loadMoreItems}
            onEndReachedThreshold={0.4}
          />
        </View>
      </View>

      <FloatingCartBar />
    </SafeAreaView>
  );
}

const createStyles = (COLORS, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 10,
      backgroundColor: COLORS.background,
    },
    backBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.surfaceSubtle,
    },
    headerTitleWrap: {
      flex: 1,
      alignItems: 'center',
      marginHorizontal: 12,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.title,
    },
    headerSubtitle: {
      fontSize: 11,
      color: COLORS.muted,
      marginTop: 2,
      fontWeight: '500',
    },
    searchToggleBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.surfaceSubtle,
    },
    filterBar: {
      backgroundColor: COLORS.background,
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 8,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: 15,
      paddingHorizontal: 12,
      height: 44,
      gap: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 13,
      color: COLORS.title,
      padding: 0,
    },
    vegFilterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    vegChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: COLORS.surfaceSubtle,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    vegChipActive: {
      backgroundColor: isDark ? 'rgba(39, 182, 122, 0.2)' : '#E8F8F0',
      borderColor: '#27B67A',
    },
    vegChipText: {
      fontSize: 11,
      fontWeight: '600',
      color: COLORS.muted,
    },
    vegChipTextActive: {
      color: '#27B67A',
      fontWeight: '700',
    },
    categoryHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.title,
    },
    loaderContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      gap: 12,
    },
    loadingText: {
      fontSize: 14,
      color: COLORS.muted,
      fontWeight: '500',
    },
    mainContainer: {
      flex: 1,
      flexDirection: 'row',
      backgroundColor: COLORS.background,
    },
    leftPanel: {
      width: 88,
      backgroundColor: COLORS.background,
    },
    categoryList: {
      paddingVertical: 10,
      gap: 12,
      alignItems: 'center',
    },
    categoryItem: {
      alignItems: 'center',
      width: '100%',
      paddingVertical: 8,
      paddingHorizontal: 6,
      position: 'relative',
    },
    categoryItemActive: {
      backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#FFF6EF',
    },
    categoryItemPressed: {
      opacity: 0.7,
    },
    activeBar: {
      position: 'absolute',
      left: 0,
      top: 10,
      bottom: 10,
      width: 3,
      backgroundColor: COLORS.primary,
      borderTopRightRadius: 3,
      borderBottomRightRadius: 3,
    },
    circleWrapper: {
      width: 58,
      height: 58,
      borderRadius: 18,
      borderWidth: 0,
      borderColor: 'transparent',
      overflow: 'hidden',
      backgroundColor: COLORS.surfaceSubtle,
    },
    circleWrapperActive: {
      borderWidth: 2,
      borderColor: COLORS.primary,
      transform: [{ scale: 1.03 }],
    },
    circleImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    categoryLabel: {
      fontSize: 10,
      color: COLORS.muted,
      textAlign: 'center',
      marginTop: 4,
      fontWeight: '600',
    },
    categoryLabelActive: {
      color: COLORS.primary,
      fontWeight: '800',
    },
    rightPanel: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    itemsListContainer: {
      padding: 12,
    },
    columnWrapper: {
      gap: 10,
      marginBottom: 10,
    },
    dishCard: {
      flex: 1,
      backgroundColor: COLORS.surface,
      borderRadius: 18,
      overflow: 'hidden',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 8,
      elevation: 2,
    },
    dishCardPressed: {
      opacity: 0.9,
    },
    dishImageWrapper: {
      width: '100%',
      height: 122,
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
    },
    dishImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    dishImagePlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    dishBadgeOverlay: {
      position: 'absolute',
      top: 6,
      left: 6,
      backgroundColor: COLORS.elevatedSurface,
      borderRadius: 4,
      padding: 2,
    },
    dishInfo: {
      padding: 10,
      gap: 6,
    },
    dishName: {
      fontSize: 13,
      fontWeight: '800',
      color: COLORS.title,
      minHeight: 32,
    },
    dishMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    dishPrice: {
      fontSize: 13,
      fontWeight: '800',
      color: COLORS.primary,
    },
    ratingChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      backgroundColor: isDark ? 'rgba(255, 152, 0, 0.15)' : '#FFF8E1',
      paddingHorizontal: 4,
      paddingVertical: 1,
      borderRadius: 4,
    },
    ratingText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#FF9800',
    },
    stepperWrap: {
      marginTop: 4,
      alignItems: 'center',
    },
    emptyItems: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.title,
    },
    emptySubtitle: {
      fontSize: 12,
      color: COLORS.muted,
      textAlign: 'center',
      paddingHorizontal: 20,
    },
    menuLoading: {
      paddingVertical: 18,
    },
    menuRetry: {
      alignItems: 'center',
      paddingVertical: 16,
    },
    menuRetryText: {
      color: COLORS.primary,
      fontWeight: '700',
    },
  });
