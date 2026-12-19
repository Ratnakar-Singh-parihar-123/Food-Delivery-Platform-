import AppText from '../../components/common/AppText';
import React, {
  useMemo,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  View,
  Image,
  FlatList,
  ScrollView,
  StyleSheet,
  StatusBar,
  RefreshControl,
  TouchableOpacity,
  Pressable,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { getCartItemIdentity, useAppUI } from '../../context/AppUIContext';
import { getNearbyPopularFoods } from '../../api/customerApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import DietaryBadge from '../../components/DietaryBadge';
import QuantityStepper from '../../components/QuantityStepper';
import EmptyState from '../../components/EmptyState';
import { SkeletonCard } from '../../components/common/SkeletonBox';
import FloatingCartBar from '../FloatingCartBar';
import { getFormattedDistance } from '../../utils/distanceUtils';
import { getAddressServiceabilityParams } from '../../utils/locationUtils';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import { useVegFilter } from '../../context/VegFilterContext';

const QUICK_FILTERS = [
  { id: 'all', label: 'All Trending', icon: 'flame' },
  { id: 'top5', label: 'Top 5 Picks', icon: 'trophy' },
  { id: 'budget', label: 'Under ₹199', icon: 'pricetag' },
  { id: 'rated', label: 'Top Rated', icon: 'star' },
];

export default function PopularFoodsNearScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const { applyVegFilter } = useVegFilter();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);
  const {
    isAddressReady,
    locationCoords: contextCoords,
    selectedAddress,
    addToCart,
    decreaseCartItem,
    removeFromCart,
    cartItems,
    isFavourite,
    toggleFavourite,
  } = useAppUI();

  const routeCoords = route.params?.coords;
  const locationCoords = isAddressReady
    ? contextCoords
    : routeCoords || contextCoords;

  const serviceabilityParams = useMemo(
    () => getAddressServiceabilityParams(selectedAddress, locationCoords),
    [locationCoords, selectedAddress],
  );

  const [popularFoods, setPopularFoods] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [failedImageUrls, setFailedImageUrls] = useState({});

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const requestSequence = useRef(0);
  const previousLocation = useRef(null);

  const fetchPopularFoods = useCallback(async () => {
    const requestId = ++requestSequence.current;
    const latitude = Number(locationCoords?.lat);
    const longitude = Number(locationCoords?.lng);
    const locationKey = `${latitude},${longitude}`;

    if (previousLocation.current !== locationKey) {
      previousLocation.current = locationKey;
      setPopularFoods([]);
      setLoading(true);
      fadeAnim.setValue(0);
    }

    if (
      !locationCoords ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      setPopularFoods([]);
      setError('Choose a delivery location to find popular dishes nearby.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      setError('');
      const res = await getNearbyPopularFoods({
        lat: latitude,
        lng: longitude,
        radius: 15,
        limit: 30,
        ...serviceabilityParams,
      });

      if (requestId !== requestSequence.current) return;
      const foods = res.data?.popularFoods || [];
      setPopularFoods(applyVegFilter(foods));
      if (foods.length === 0) {
        setError('No popular dishes currently trending nearby.');
      }
    } catch (err) {
      if (requestId === requestSequence.current) {
        console.error('Popular foods error:', err);
        setError('Unable to load trending foods right now.');
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 360,
          useNativeDriver: true,
        }).start();
      }
    }
  }, [applyVegFilter, fadeAnim, locationCoords, serviceabilityParams]);

  useEffect(() => {
    fetchPopularFoods();
  }, [fetchPopularFoods]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchPopularFoods();
  };

  const filteredFoods = useMemo(() => {
    const withRank = popularFoods.map((item, idx) => ({
      ...item,
      __originalRank: idx + 1,
    }));

    switch (activeFilter) {
      case 'top5':
        return withRank.slice(0, 5);
      case 'budget':
        return withRank.filter(item => {
          const menuItem = item.menuItem || item || {};
          const price = Number(menuItem.price);
          return Number.isFinite(price) && price <= 199;
        });
      case 'rated':
        return withRank.filter(item => {
          const menuItem = item.menuItem || item || {};
          const rating = Number(menuItem.rating || item.rating || 0);
          return rating >= 4.0;
        });
      default:
        return withRank;
    }
  }, [popularFoods, activeFilter]);

  const getQuantity = (itemId, vendorId) => {
    const found = cartItems.find(
      c =>
        getCartItemIdentity(c) ===
        getCartItemIdentity({
          id: itemId,
          vendorId,
          vendorType: 'vendor',
        }),
    );
    return found?.quantity || 0;
  };

  const getRankBadgeStyle = rank => {
    if (rank === 1) {
      return {
        bg: '#F59E0B',
        text: '#FFFFFF',
        icon: 'trophy',
        label: '#1 MOST LOVED',
      };
    }
    if (rank === 2) {
      return {
        bg: isDark ? '#475569' : '#334155',
        text: '#FFFFFF',
        icon: 'flame',
        label: '#2 TRENDING',
      };
    }
    if (rank === 3) {
      return {
        bg: '#B45309',
        text: '#FFFFFF',
        icon: 'flame',
        label: '#3 TRENDING',
      };
    }
    return {
      bg: COLORS.primaryLight,
      text: COLORS.primary,
      icon: 'trending-up',
      label: `#${rank} Popular`,
    };
  };

  const renderItem = ({ item, index }) => {
    const menuItem = item.menuItem || item || {};
    const vendor = item.vendor || {};
    const itemId = menuItem._id || menuItem.id;
    const rank = item.__originalRank || index + 1;

    const imageUrl = getFoodItemImageUri(menuItem);
    const imageKey = `${itemId}:${imageUrl}`;
    const showImage = imageUrl && !failedImageUrls[imageKey];
    const vendorName = vendor.businessName || 'Kitchen';
    const distance = getFormattedDistance(item, locationCoords);
    const price = Number(menuItem.price);
    const rating = Number(menuItem.rating || item.rating || 0);
    const description =
      menuItem.description ||
      menuItem.shortDescription ||
      'Freshly prepared local favorite ordered by foodies nearby.';
    const vendorId = menuItem.vendorId || vendor._id;
    const isVeg = menuItem.isVeg ?? menuItem.dietary === 'veg';
    const quantity = getQuantity(itemId, vendorId);
    const rankBadge = getRankBadgeStyle(rank);

    const favoriteItem = {
      ...menuItem,
      id: itemId,
      vendorId,
      vendorName,
      vendorType: 'vendor',
      rating: menuItem.rating || item.rating,
      deliveryTime: menuItem.deliveryTime || item.deliveryTime,
    };
    const isFavorite = isFavourite(favoriteItem);

    const handleAdd = () => {
      addToCart({
        ...menuItem,
        id: itemId,
        vendorId,
        vendorName,
        vendorType: 'vendor',
      });
    };

    const handleDecrease = () => {
      if (quantity <= 1) {
        removeFromCart({
          ...item,
          id: itemId,
          vendorId,
          vendorType: 'vendor',
          vendorName,
        });
      } else {
        decreaseCartItem({
          ...item,
          id: itemId,
          vendorId,
          vendorType: 'vendor',
          vendorName,
        });
      }
    };

    const openDetail = () =>
      navigation.navigate('ItemDetail', {
        item: { ...menuItem, id: itemId },
        vendorId,
        vendorType: 'vendor',
        vendorName,
      });

    // Spotlight Hero Card for #1 Dish when on "All Trending"
    if (rank === 1 && activeFilter === 'all') {
      return (
        <Animated.View
          style={[
            styles.heroCardWrapper,
            {
              opacity: fadeAnim,
              transform: [
                {
                  translateY: fadeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [14, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.heroCard}
            onPress={openDetail}
            activeOpacity={0.9}
          >
            {/* Top Image Banner */}
            <View style={styles.heroImageWrap}>
              {showImage ? (
                <Image
                  source={{ uri: imageUrl }}
                  style={styles.heroImage}
                  onError={() =>
                    setFailedImageUrls(prev => ({
                      ...prev,
                      [imageKey]: true,
                    }))
                  }
                />
              ) : (
                <View style={[styles.heroImage, styles.imagePlaceholder]}>
                  <Ionicons
                    name="restaurant"
                    size={38}
                    color={COLORS.primary}
                  />
                </View>
              )}

              <LinearGradient
                colors={[
                  'rgba(0,0,0,0.45)',
                  'rgba(0,0,0,0.08)',
                  'rgba(0,0,0,0.78)',
                ]}
                style={StyleSheet.absoluteFillObject}
              />

              {/* Top Row: Crown Badge + Favorite */}
              <View style={styles.heroTopBar}>
                <View style={styles.heroCrownBadge}>
                  <Ionicons name="trophy" size={12} color="#FFF" />
                  <AppText style={styles.heroCrownText}>
                    #1 TRENDING DISH
                  </AppText>
                </View>

                <Pressable
                  hitSlop={8}
                  onPress={() => toggleFavourite(favoriteItem)}
                  style={({ pressed }) => [
                    styles.heroFavBtn,
                    pressed && styles.favoriteButtonPressed,
                  ]}
                >
                  <Ionicons
                    name={isFavorite ? 'heart' : 'heart-outline'}
                    size={17}
                    color={isFavorite ? '#E84B3C' : '#1F2937'}
                  />
                </Pressable>
              </View>

              {/* Bottom Overlay Title & Kitchen */}
              <View style={styles.heroOverlayBottom}>
                <View style={styles.heroTitleLine}>
                  <View style={styles.heroDietaryBox}>
                    <DietaryBadge isVeg={isVeg} size={13} />
                  </View>
                  <AppText style={styles.heroItemName} numberOfLines={1}>
                    {menuItem.name || 'Chef Special'}
                  </AppText>
                </View>

                <View style={styles.heroMetaLine}>
                  <AppText style={styles.heroVendorText} numberOfLines={1}>
                    {vendorName}
                  </AppText>
                  {distance ? (
                    <View style={styles.heroPillChip}>
                      <Ionicons name="location" size={10} color="#FFF" />
                      <AppText style={styles.heroPillText}>{distance}</AppText>
                    </View>
                  ) : null}
                  {rating > 0 ? (
                    <View style={styles.heroRatingChip}>
                      <Ionicons name="star" size={10} color="#FBBF24" />
                      <AppText style={styles.heroPillText}>
                        {rating.toFixed(1)}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Bottom Action Bar */}
            <View style={styles.heroBottomBar}>
              <View>
                <AppText style={styles.heroPriceLabel}>
                  Best Seller Price
                </AppText>
                <AppText style={styles.heroPrice}>
                  {Number.isFinite(price) ? `₹${price}` : 'Price unavailable'}
                </AppText>
              </View>

              <QuantityStepper
                quantity={quantity}
                onAdd={handleAdd}
                onIncrease={handleAdd}
                onDecrease={handleDecrease}
                size="md"
              />
            </View>
          </TouchableOpacity>
        </Animated.View>
      );
    }

    // Gourmet Horizontal Dish Card for #2 onwards
    return (
      <Animated.View
        style={[
          styles.cardWrapper,
          {
            opacity: fadeAnim,
            transform: [
              {
                translateY: fadeAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [12, 0],
                }),
              },
            ],
          },
        ]}
      >
        <TouchableOpacity
          style={styles.card}
          onPress={openDetail}
          activeOpacity={0.86}
        >
          {/* Left Info Column */}
          <View style={styles.leftContent}>
            {/* Dietary + Rank Pill + Rating */}
            <View style={styles.metaRow}>
              <DietaryBadge isVeg={isVeg} size={14} />

              <View
                style={[styles.rankPill, { backgroundColor: rankBadge.bg }]}
              >
                <Ionicons
                  name={rankBadge.icon}
                  size={10}
                  color={rankBadge.text}
                />
                <AppText style={[styles.rankText, { color: rankBadge.text }]}>
                  {rankBadge.label}
                </AppText>
              </View>

              {rating > 0 ? (
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={10} color="#F59E0B" />
                  <AppText style={styles.ratingText}>
                    {rating.toFixed(1)}
                  </AppText>
                </View>
              ) : null}
            </View>

            {/* Dish Name */}
            <AppText style={styles.itemName} numberOfLines={1}>
              {menuItem.name || 'Meal'}
            </AppText>

            {/* Subtle 1-line Description */}
            <AppText style={styles.itemDesc} numberOfLines={1}>
              {description}
            </AppText>

            {/* Price */}
            <AppText style={styles.price}>
              {Number.isFinite(price) ? `₹${price}` : 'Price unavailable'}
            </AppText>

            {/* Kitchen + Distance Tag */}
            <View style={styles.vendorRow}>
              <View style={styles.vendorChip}>
                <Ionicons
                  name="storefront-outline"
                  size={11}
                  color={COLORS.primary}
                />
                <AppText style={styles.vendorName} numberOfLines={1}>
                  {vendorName}
                </AppText>
              </View>

              {distance ? (
                <View style={styles.distanceChip}>
                  <Ionicons
                    name="navigate-outline"
                    size={10}
                    color={COLORS.muted}
                  />
                  <AppText style={styles.distanceText}>{distance}</AppText>
                </View>
              ) : null}
            </View>
          </View>

          {/* Right Food Photo + Floating Stepper */}
          <View style={styles.rightMediaColumn}>
            <View style={styles.imageContainer}>
              {showImage ? (
                <>
                  <Image
                    source={{ uri: imageUrl }}
                    style={styles.image}
                    onError={() =>
                      setFailedImageUrls(previous => ({
                        ...previous,
                        [imageKey]: true,
                      }))
                    }
                  />
                  <LinearGradient
                    colors={['rgba(0,0,0,0.2)', 'transparent']}
                    style={styles.topScrim}
                  />
                </>
              ) : (
                <View style={[styles.image, styles.imagePlaceholder]}>
                  <Ionicons
                    name="restaurant-outline"
                    size={28}
                    color={COLORS.primary}
                  />
                </View>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isFavorite
                    ? `Remove ${menuItem.name} from favorites`
                    : `Add ${menuItem.name} to favorites`
                }
                accessibilityState={{ selected: isFavorite }}
                hitSlop={8}
                onPress={() => toggleFavourite(favoriteItem)}
                style={({ pressed }) => [
                  styles.favoriteButton,
                  pressed && styles.favoriteButtonPressed,
                ]}
              >
                <Ionicons
                  name={isFavorite ? 'heart' : 'heart-outline'}
                  size={15}
                  color={isFavorite ? '#E84B3C' : '#3A322C'}
                />
              </Pressable>
            </View>

            <View style={styles.stepperFloatingWrap}>
              <QuantityStepper
                quantity={quantity}
                onAdd={handleAdd}
                onIncrease={handleAdd}
                onDecrease={handleDecrease}
                size="sm"
              />
            </View>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      {/* Premium Gradient Header */}
      <LinearGradient
        colors={
          isDark
            ? [COLORS.surface, COLORS.background]
            : [COLORS.primaryLight, COLORS.background]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.headerGradient}
      >
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            activeOpacity={0.75}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.title} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <View style={styles.headerTitleRow}>
              <AppText style={styles.headerTitle}>Trending Near You</AppText>
              <View style={styles.liveDotBadge}>
                <Ionicons name="flame" size={12} color="#FFF" />
                <AppText style={styles.liveDotText}>HOT</AppText>
              </View>
            </View>
            <AppText style={styles.headerSubtitle}>
              Top-ordered dishes loved in your neighborhood
            </AppText>
          </View>

          {popularFoods.length > 0 ? (
            <View style={styles.countPill}>
              <AppText style={styles.countPillText}>
                {filteredFoods.length}
              </AppText>
            </View>
          ) : null}
        </View>

        {/* Horizontal Quick Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScrollContent}
        >
          {QUICK_FILTERS.map(chip => {
            const isSelected = activeFilter === chip.id;
            return (
              <TouchableOpacity
                key={chip.id}
                onPress={() => setActiveFilter(chip.id)}
                activeOpacity={0.8}
                style={[
                  styles.filterChip,
                  isSelected && styles.filterChipActive,
                ]}
              >
                <Ionicons
                  name={chip.icon}
                  size={13}
                  color={isSelected ? '#FFFFFF' : COLORS.primary}
                />
                <AppText
                  style={[
                    styles.filterChipText,
                    isSelected && styles.filterChipTextActive,
                  ]}
                >
                  {chip.label}
                </AppText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </LinearGradient>

      {/* Main Dish Feed */}
      <FlatList
        data={filteredFoods}
        keyExtractor={(item, index) =>
          item.menuItem?._id || item._id || index.toString()
        }
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
        ListHeaderComponent={
          error && popularFoods.length > 0 ? (
            <TouchableOpacity onPress={onRefresh} style={styles.inlineError}>
              <AppText style={styles.inlineErrorText}>
                {error} Tap to retry.
              </AppText>
            </TouchableOpacity>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.skeletonWrap}>
              {[0, 1, 2, 3].map(item => (
                <SkeletonCard key={item} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon="flame-outline"
              title={
                activeFilter !== 'all'
                  ? 'No dishes match this filter'
                  : 'No trending foods found'
              }
              subtitle={
                activeFilter !== 'all'
                  ? 'Try switching back to All Trending to see all nearby favorites.'
                  : error || 'Check back later for updated trending dishes.'
              }
              actionLabel={
                activeFilter !== 'all' ? 'Show All Dishes' : 'Explore Home'
              }
              onAction={() =>
                activeFilter !== 'all'
                  ? setActiveFilter('all')
                  : navigation.navigate('MainTabs', { screen: 'Home' })
              }
            />
          )
        }
      />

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
    headerGradient: {
      paddingTop: 10,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      gap: 12,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: COLORS.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderLight,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.2 : 0.06,
      shadowRadius: 6,
      elevation: 2,
    },
    headerTitleWrap: {
      flex: 1,
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '900',
      color: COLORS.title,
      letterSpacing: -0.4,
    },
    liveDotBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: 8,
    },
    liveDotText: {
      color: '#FFFFFF',
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.5,
    },
    headerSubtitle: {
      fontSize: 12,
      color: COLORS.muted,
      marginTop: 2,
      fontWeight: '500',
    },
    countPill: {
      backgroundColor: COLORS.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderLight,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
    },
    countPillText: {
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.title,
    },
    filterScrollContent: {
      paddingHorizontal: 16,
      paddingTop: 12,
      gap: 8,
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.surface,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)',
    },
    filterChipActive: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    filterChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.title,
    },
    filterChipTextActive: {
      color: '#FFFFFF',
    },
    listContent: {
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 120,
      gap: 14,
    },
    skeletonWrap: {
      paddingTop: 6,
      gap: 12,
    },
    inlineError: {
      padding: 12,
      backgroundColor: COLORS.dangerLight,
      borderRadius: 12,
      marginBottom: 4,
    },
    inlineErrorText: {
      color: COLORS.danger,
      fontSize: 12,
      fontWeight: '600',
    },

    /* #1 Spotlight Hero Card */
    heroCardWrapper: {
      width: '100%',
      marginBottom: 2,
    },
    heroCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 22,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(245,158,11,0.35)' : 'rgba(245,158,11,0.28)',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0.3 : 0.09,
      shadowRadius: 14,
      elevation: 4,
    },
    heroImageWrap: {
      width: '100%',
      height: 175,
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
    },
    heroImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    heroTopBar: {
      position: 'absolute',
      top: 12,
      left: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroCrownBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: '#F59E0B',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
    },
    heroCrownText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.4,
    },
    heroFavBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: 'rgba(255,255,255,0.94)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroOverlayBottom: {
      position: 'absolute',
      bottom: 12,
      left: 14,
      right: 14,
      gap: 4,
    },
    heroTitleLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    heroDietaryBox: {
      backgroundColor: '#FFFFFF',
      padding: 2,
      borderRadius: 4,
    },
    heroItemName: {
      flex: 1,
      fontSize: 19,
      fontWeight: '900',
      color: '#FFFFFF',
      letterSpacing: -0.2,
    },
    heroMetaLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    heroVendorText: {
      fontSize: 12,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.88)',
      flexShrink: 1,
    },
    heroPillChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: 'rgba(255,255,255,0.2)',
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
    },
    heroRatingChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: 'rgba(0,0,0,0.45)',
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
    },
    heroPillText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    heroBottomBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: COLORS.surface,
    },
    heroPriceLabel: {
      fontSize: 10,
      fontWeight: '600',
      color: COLORS.muted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    heroPrice: {
      fontSize: 18,
      fontWeight: '900',
      color: COLORS.primary,
      marginTop: 1,
    },

    /* Standard Gourmet Horizontal Card */
    cardWrapper: {
      width: '100%',
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: COLORS.surface,
      borderRadius: 20,
      padding: 13,
      gap: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.22 : 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    leftContent: {
      flex: 1,
      minHeight: 116,
      justifyContent: 'space-between',
      paddingVertical: 1,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginBottom: 5,
    },
    rankPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 7,
    },
    rankText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
    ratingBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: isDark
        ? 'rgba(245,158,11,0.16)'
        : 'rgba(245,158,11,0.12)',
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      borderRadius: 6,
    },
    ratingText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#D97706',
    },
    itemName: {
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.title,
      letterSpacing: -0.2,
    },
    itemDesc: {
      fontSize: 11.5,
      color: COLORS.muted,
      lineHeight: 16,
      marginTop: 2,
    },
    price: {
      fontSize: 16,
      fontWeight: '900',
      color: COLORS.title,
      marginTop: 6,
      marginBottom: 7,
    },
    vendorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 'auto',
    },
    vendorChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.surfaceSubtle,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      flexShrink: 1,
    },
    vendorName: {
      fontSize: 11,
      color: COLORS.title,
      fontWeight: '600',
      flexShrink: 1,
    },
    distanceChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 4,
    },
    distanceText: {
      fontSize: 11,
      color: COLORS.muted,
      fontWeight: '600',
    },
    rightMediaColumn: {
      width: 116,
      alignItems: 'center',
      paddingBottom: 13,
    },
    imageContainer: {
      width: 116,
      height: 116,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: COLORS.surfaceSubtle,
      position: 'relative',
    },
    image: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    imagePlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    topScrim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 40,
    },
    favoriteButton: {
      position: 'absolute',
      top: 7,
      right: 7,
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.94)',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.16,
      shadowRadius: 4,
      elevation: 2,
    },
    favoriteButtonPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.9 }],
    },
    stepperFloatingWrap: {
      position: 'absolute',
      bottom: 0,
      alignSelf: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.14,
      shadowRadius: 6,
      elevation: 4,
    },
  });
