import AppText from '../../components/common/AppText';
import React, {
  useCallback,
  useMemo,
  useState,
  useEffect,
  useRef,
} from 'react';
import {
  View,
  FlatList,
  Pressable,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Ionicons from '@react-native-vector-icons/ionicons';

import { getCartItemIdentity, useAppUI } from '../../context/AppUIContext';
import { getDishesByCategory } from '../../api/customerApi';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import ScreenHeader from '../../components/ScreenHeader';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import DietaryBadge from '../../components/DietaryBadge';
import RatingBadge from '../../components/RatingBadge';
import QuantityStepper from '../../components/QuantityStepper';
import EmptyState from '../../components/EmptyState';
import { useAppTheme } from '../../theme/ThemeContext';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { useVegFilter } from '../../context/VegFilterContext';
import VegFilterToggle from '../../components/VegFilterToggle';

const DISHES_PAGE_SIZE = 24;

export default function CategoryItemsScreen() {
  const { colors, isDark } = useAppTheme();
  const { applyVegFilter, vegFilterEnabled, toggleVegFilter, setVegFilter } =
    useVegFilter();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min((width - 44) / 2, 220);
  const styles = useMemo(
    () => createStyles(colors, isDark, cardWidth),
    [colors, isDark, cardWidth],
  );
  const navigation = useNavigation();
  const route = useRoute();
  const { categoryId, categoryName } = route.params || {};
  const {
    addToCart,
    cartItems,
    decreaseCartItem,
    removeFromCart,
    isFavourite,
    toggleFavourite,
  } = useAppUI();

  const [dishes, setDishes] = useState([]);
  const [filterType, setFilterType] = useState('all'); // 'all' | 'veg' | 'nonveg'
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalDishes, setTotalDishes] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const requestController = useRef(null);
  const loadingMoreRef = useRef(false);
  const mountedRef = useRef(false);

  const fetchDishes = useCallback(
    async (requestedPage = 1) => {
      if (!categoryId) {
        setError('This category is unavailable.');
        setLoading(false);
        return;
      }
      if (requestedPage > 1 && loadingMoreRef.current) return;

      if (requestedPage === 1) {
        requestController.current?.abort();
        requestController.current = new AbortController();
        requestId.current += 1;
        loadingMoreRef.current = false;
        setLoading(true);
        setLoadingMore(false);
        setError('');
        setHasMore(true);
      } else {
        loadingMoreRef.current = true;
        setLoadingMore(true);
      }

      const currentRequestId = requestId.current;
      const controller = requestController.current;
      try {
        const response = await getDishesByCategory(categoryId, {
          page: requestedPage,
          limit: DISHES_PAGE_SIZE,
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          currentRequestId !== requestId.current
        ) {
          return;
        }
        const incoming = Array.isArray(response.data) ? response.data : [];
        setDishes(current =>
          requestedPage === 1
            ? incoming
            : [
                ...current,
                ...incoming.filter(
                  dish =>
                    !current.some(
                      existing =>
                        (existing._id || existing.id) === (dish._id || dish.id),
                    ),
                ),
              ],
        );
        setPage(requestedPage);
        setTotalDishes(response.pagination?.total ?? incoming.length);
        setHasMore(
          response.pagination
            ? requestedPage < response.pagination.pages
            : incoming.length === DISHES_PAGE_SIZE,
        );
      } catch (requestError) {
        if (
          !controller.signal.aborted &&
          currentRequestId === requestId.current
        ) {
          console.error('Failed to fetch category dishes:', requestError);
          setError(
            requestError?.response?.data?.message ||
              'Something went wrong while loading dishes.',
          );
        }
      } finally {
        if (
          !controller.signal.aborted &&
          currentRequestId === requestId.current
        ) {
          if (requestedPage === 1) setLoading(false);
          else {
            loadingMoreRef.current = false;
            setLoadingMore(false);
          }
        }
      }
    },
    [categoryId],
  );

  useEffect(() => {
    mountedRef.current = true;
    fetchDishes(1);
    return () => {
      mountedRef.current = false;
      requestId.current += 1;
      requestController.current?.abort();
    };
  }, [fetchDishes]);

  const refreshDishes = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchDishes(1);
    } finally {
      if (mountedRef.current) setRefreshing(false);
    }
  }, [fetchDishes]);

  const loadMoreDishes = useCallback(() => {
    if (hasMore && !loading && !loadingMore) {
      fetchDishes(page + 1);
    }
  }, [fetchDishes, hasMore, loading, loadingMore, page]);

  const filteredDishes = useMemo(() => {
    const globallyFiltered = applyVegFilter(dishes);
    if (vegFilterEnabled || filterType === 'veg') {
      return globallyFiltered.filter(
        dish => getFoodIsVegetarian(dish) === true,
      );
    }
    if (filterType === 'nonveg') {
      return globallyFiltered.filter(
        dish => getFoodIsVegetarian(dish) === false,
      );
    }
    return globallyFiltered;
  }, [applyVegFilter, dishes, filterType, vegFilterEnabled]);

  const renderItem = ({ item }) => {
    const fId = item._id || item.id;
    const favouriteItem = {
      ...item,
      id: fId,
      vendorId: item.vendorId || item.vendor?._id,
      vendorType: item.vendorType || item.vendor?.vendorType || 'vendor',
    };
    const isFavorite = isFavourite(favouriteItem);
    const identity = getCartItemIdentity({
      id: fId,
      vendorId: item.vendorId || item.vendor?._id,
      vendorType: item.vendorType || 'vendor',
    });
    const quantity =
      cartItems.find(cartItem => getCartItemIdentity(cartItem) === identity)
        ?.quantity || 0;
    const imageUrl = getFoodItemImageUri(item);
    const isVeg = getFoodIsVegetarian(item);

    return (
      <Pressable
        style={styles.card}
        onPress={() => navigation.navigate('ItemDetail', { item })}
      >
        <View style={styles.imageWrapper}>
          <ImageWithFallback
            uri={imageUrl}
            style={styles.image}
            placeholderStyle={styles.imagePlaceholder}
            icon="fast-food-outline"
            iconColor={colors.primary}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isFavorite
                ? `Remove ${item.name} from favorites`
                : `Add ${item.name} to favorites`
            }
            accessibilityState={{ selected: isFavorite }}
            onPress={() => toggleFavourite(favouriteItem)}
            style={styles.favoriteBtn}
          >
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={18}
              color={isFavorite ? colors.danger : '#FFFFFF'}
            />
          </Pressable>

          {isVeg !== null && (
            <View style={styles.dietBadge}>
              <DietaryBadge isVeg={isVeg} size={15} />
            </View>
          )}
        </View>

        <View style={styles.infoWrapper}>
          <AppText numberOfLines={1} style={styles.name}>
            {item.name}
          </AppText>

          {item.vendor?.businessName ? (
            <AppText numberOfLines={1} style={styles.vendorName}>
              {item.vendor.businessName}
            </AppText>
          ) : null}

          <View style={styles.priceRow}>
            <AppText style={styles.price}>₹{item.price}</AppText>
            {Number.isFinite(item.rating) && item.rating > 0 ? (
              <RatingBadge rating={item.rating} size="sm" />
            ) : null}
          </View>

          <View style={styles.stepperWrap}>
            <QuantityStepper
              quantity={quantity}
              onAdd={() =>
                addToCart({
                  ...item,
                  id: fId,
                  vendorId: item.vendorId || item.vendor?._id,
                })
              }
              onDecrease={() => {
                const cartItem = {
                  ...item,
                  id: fId,
                  vendorId: item.vendorId || item.vendor?._id,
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

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title={categoryName || 'Dishes'}
        subtitle={`${totalDishes || filteredDishes.length} options available`}
      />

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {[
          { id: 'all', label: 'All' },
          { id: 'veg', label: 'Pure Veg', isVeg: true },
          { id: 'nonveg', label: 'Non-Veg', isNonVeg: true },
        ].map(chip => {
          const active = filterType === chip.id;
          return (
            <Pressable
              key={chip.id}
              onPress={() => {
                if (chip.id === 'veg') {
                  toggleVegFilter();
                } else {
                  if (vegFilterEnabled) setVegFilter(false);
                  setFilterType(chip.id);
                }
              }}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              {chip.isVeg ? (
                <DietaryBadge
                  isVeg={true}
                  size={12}
                  style={{ marginRight: 4 }}
                />
              ) : chip.isNonVeg ? (
                <DietaryBadge
                  isVeg={false}
                  size={12}
                  style={{ marginRight: 4 }}
                />
              ) : null}
              <AppText
                style={[
                  styles.filterPillText,
                  active && styles.filterPillTextActive,
                ]}
              >
                {chip.label}
              </AppText>
            </Pressable>
          );
        })}
        <VegFilterToggle />
      </View>

      {loading ? (
        <View style={styles.loadingGrid}>
          {[0, 1, 2, 3].map(item => (
            <View key={item} style={styles.loadingCard}>
              <View style={styles.loadingImage} />
              <View style={styles.loadingTitle} />
              <View style={styles.loadingMeta} />
              <View style={styles.loadingPrice} />
            </View>
          ))}
        </View>
      ) : filteredDishes.length === 0 ? (
        <EmptyState
          icon="restaurant-outline"
          title="No dishes found"
          subtitle={error || 'No dishes matching this dietary filter.'}
          buttonText="Show All"
          onButtonPress={() => setFilterType('all')}
        />
      ) : (
        <FlatList
          data={filteredDishes}
          keyExtractor={item => item._id || item.id}
          renderItem={renderItem}
          numColumns={2}
          contentContainerStyle={styles.list}
          columnWrapperStyle={styles.columnWrapper}
          showsVerticalScrollIndicator={false}
          onEndReached={loadMoreDishes}
          onEndReachedThreshold={0.45}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshDishes}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={styles.loadMoreIndicator}
                color={colors.primary}
              />
            ) : error && filteredDishes.length ? (
              <Pressable onPress={() => fetchDishes(page + 1)}>
                <AppText style={styles.loadMoreError}>
                  Could not load more. Retry
                </AppText>
              </Pressable>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark, cardWidth) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    filterRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingBottom: 10,
      gap: 8,
      flexWrap: 'wrap',
    },
    filterPill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 13,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: colors.elevatedSurface,
    },
    filterPillActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primaryDark || colors.primary,
    },
    filterPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    filterPillTextActive: {
      color: '#FFFFFF',
    },
    list: {
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 100,
      alignItems: 'center',
    },
    loadMoreIndicator: {
      paddingVertical: 16,
    },
    loadMoreError: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '600',
      textAlign: 'center',
      paddingVertical: 16,
    },
    columnWrapper: {
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    loadingGrid: {
      width: '100%',
      maxWidth: 512,
      alignSelf: 'center',
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 6,
    },
    loadingCard: {
      width: cardWidth,
      marginBottom: 14,
      paddingBottom: 12,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    loadingImage: {
      width: '100%',
      height: Math.min(Math.max(cardWidth * 0.78, 112), 172),
      backgroundColor: colors.elevatedSurface,
    },
    loadingTitle: {
      width: '72%',
      height: 12,
      marginTop: 13,
      marginHorizontal: 14,
      borderRadius: 6,
      backgroundColor: colors.elevatedSurface,
    },
    loadingMeta: {
      width: '46%',
      height: 9,
      marginTop: 8,
      marginHorizontal: 14,
      borderRadius: 5,
      backgroundColor: colors.elevatedSurface,
    },
    loadingPrice: {
      width: '36%',
      height: 12,
      marginTop: 10,
      marginHorizontal: 14,
      borderRadius: 6,
      backgroundColor: colors.elevatedSurface,
    },
    card: {
      width: cardWidth,
      backgroundColor: colors.surface,
      borderRadius: 20,
      overflow: 'hidden',
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.18 : 0.045,
      shadowRadius: 8,
      elevation: 2,
    },
    imageWrapper: {
      width: '100%',
      height: Math.min(Math.max(cardWidth * 0.78, 112), 172),
      backgroundColor: colors.elevatedSurface,
    },
    image: {
      width: '100%',
      height: '100%',
    },
    imagePlaceholder: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    favoriteBtn: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: 'rgba(0,0,0,0.4)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    dietBadge: {
      position: 'absolute',
      top: 8,
      left: 8,
      backgroundColor: colors.surface,
      borderRadius: 4,
      padding: 3,
    },
    infoWrapper: {
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 14,
    },
    name: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: -0.2,
    },
    vendorName: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
    },
    price: {
      fontSize: 16,
      fontWeight: '900',
      color: colors.title,
    },
    stepperWrap: {
      marginTop: 10,
    },
  });
