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
  StyleSheet,
  StatusBar,
  ActivityIndicator,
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
import FloatingCartBar from '../FloatingCartBar';
import { getFormattedDistance } from '../../utils/distanceUtils';
import { getAddressServiceabilityParams } from '../../utils/locationUtils';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import { useVegFilter } from '../../context/VegFilterContext';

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
          duration: 350,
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

  const renderItem = ({ item, index }) => {
    const menuItem = item.menuItem || item || {};
    const vendor = item.vendor || {};
    const itemId = menuItem._id || menuItem.id;

    const imageUrl = getFoodItemImageUri(menuItem);
    const imageKey = `${itemId}:${imageUrl}`;
    const showImage = imageUrl && !failedImageUrls[imageKey];
    const vendorName = vendor.businessName || 'Kitchen';
    const distance = getFormattedDistance(item, locationCoords);
    const price = Number(menuItem.price);
    const vendorId = menuItem.vendorId || vendor._id;
    const isVeg = menuItem.isVeg ?? menuItem.dietary === 'veg';
    const quantity = getQuantity(itemId, vendorId);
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
                  outputRange: [16, 0],
                }),
              },
            ],
          },
        ]}
      >
        <TouchableOpacity
          style={styles.card}
          onPress={() =>
            navigation.navigate('ItemDetail', {
              item: { ...menuItem, id: itemId },
              vendorId,
              vendorType: 'vendor',
              vendorName,
            })
          }
          activeOpacity={0.88}
        >
          {/* Dish Image */}
          <View style={styles.imageWrapper}>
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
                  colors={['rgba(0,0,0,0.3)', 'transparent', 'rgba(0,0,0,0.6)']}
                  style={styles.imageScrim}
                />
              </>
            ) : (
              <View style={[styles.image, styles.imagePlaceholder]}>
                <Ionicons
                  name="restaurant-outline"
                  size={34}
                  color={COLORS.primary}
                />
              </View>
            )}

            {/* Trending Rank Badge */}
            <View style={styles.rankBadge}>
              <Ionicons name="flame" size={11} color={COLORS.primary} />
              <AppText style={styles.rankText}>#{index + 1} Trending</AppText>
            </View>

            {/* Dietary Badge */}
            <View style={styles.dietaryBadgeWrap}>
              <DietaryBadge isVeg={isVeg} size={14} />
            </View>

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
                size={18}
                color={isFavorite ? '#E84B3C' : '#53483F'}
              />
            </Pressable>

            {/* Distance Pill */}
            {distance ? (
              <View style={styles.distanceBadge}>
                <Ionicons name="location-sharp" size={11} color="#FFFFFF" />
                <AppText style={styles.distanceText}>{distance}</AppText>
              </View>
            ) : null}
          </View>

          {/* Dish Details */}
          <View style={styles.cardContent}>
            <View style={styles.topInfo}>
              <AppText style={styles.itemName} numberOfLines={1}>
                {menuItem.name || 'Meal'}
              </AppText>
              <AppText style={styles.vendorName} numberOfLines={1}>
                by {vendorName}
              </AppText>
            </View>

            <View style={styles.footerRow}>
              <AppText style={styles.price}>
                {Number.isFinite(price) ? `₹${price}` : 'Price unavailable'}
              </AppText>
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
        backgroundColor={COLORS.surface}
      />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.title} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle}>Trending Foods</AppText>
          <AppText style={styles.headerSubtitle}>
            Most loved dishes ordered right now
          </AppText>
        </View>
      </View>

      {/* List */}
      <FlatList
        data={popularFoods}
        keyExtractor={(item, index) =>
          item.menuItem?._id || item._id || index.toString()
        }
        renderItem={renderItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: 110 }]}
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
            <View style={styles.loaderContainer}>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <AppText style={styles.loadingText}>
                Finding trending foods...
              </AppText>
            </View>
          ) : (
            <EmptyState
              icon="flame-outline"
              title="No trending foods found"
              subtitle={
                error || 'Check back later for updated trending dishes.'
              }
              actionLabel="Explore Home"
              onAction={() =>
                navigation.navigate('MainTabs', { screen: 'Home' })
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 8,
      backgroundColor: COLORS.background,
    },
    backButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: COLORS.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleWrap: {
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '900',
      color: COLORS.title,
    },
    headerSubtitle: {
      fontSize: 11,
      color: COLORS.muted,
      marginTop: 2,
      fontWeight: '500',
    },
    headerVegToggle: {
      minWidth: 74,
      justifyContent: 'flex-end',
    },
    listContent: {
      paddingHorizontal: 18,
      paddingTop: 14,
      paddingBottom: 36,
      gap: 18,
    },
    inlineError: {
      padding: 12,
      backgroundColor: COLORS.dangerLight,
      borderRadius: 12,
    },
    inlineErrorText: {
      color: COLORS.danger,
      fontSize: 12,
      fontWeight: '600',
    },
    cardWrapper: {
      width: '100%',
    },
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: 22,
      overflow: 'hidden',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.22 : 0.06,
      shadowRadius: 12,
      elevation: 3,
    },
    imageWrapper: {
      width: '100%',
      height: 190,
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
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
    imageScrim: {
      ...StyleSheet.absoluteFillObject,
    },
    rankBadge: {
      position: 'absolute',
      top: 12,
      left: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(0,0,0,0.72)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
    },
    rankText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
    dietaryBadgeWrap: {
      position: 'absolute',
      top: 12,
      left: 12,
      backgroundColor: COLORS.elevatedSurface,
      padding: 3,
      borderRadius: 6,
    },
    favoriteButton: {
      position: 'absolute',
      top: 10,
      right: 10,
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.96)',
      shadowColor: '#3E2818',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.18,
      shadowRadius: 8,
      elevation: 4,
    },
    favoriteButtonPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.92 }],
    },
    distanceBadge: {
      position: 'absolute',
      bottom: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(0,0,0,0.65)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    distanceText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '600',
    },
    cardContent: {
      padding: 16,
      gap: 14,
    },
    topInfo: {
      gap: 3,
    },
    itemName: {
      fontSize: 18,
      fontWeight: '900',
      color: COLORS.title,
    },
    vendorName: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
    },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      paddingTop: 12,
    },
    price: {
      fontSize: 17,
      fontWeight: '800',
      color: COLORS.primary,
    },
    loaderContainer: {
      paddingVertical: 60,
      alignItems: 'center',
      gap: 12,
    },
    loadingText: {
      fontSize: 14,
      color: COLORS.muted,
      fontWeight: '500',
    },
  });
