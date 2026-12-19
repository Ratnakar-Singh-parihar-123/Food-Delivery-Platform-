import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';

import AppText from '../common/AppText';
import ImageWithFallback from '../common/ImageWithFallback';
import { useAppUI } from '../../context/AppUIContext';
import { useAppTheme } from '../../theme/ThemeContext';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';

const AUTO_ADVANCE_MS = 6500;
const CARD_GAP = 14;
const CARD_RADIUS = 24;

const getFoodFromPopularItem = item => item?.menuItem || item?.product || item;

function getFoodDetails(item, index) {
  const food = getFoodFromPopularItem(item);
  const id = food?._id || food?.id || item?._id || item?.id;
  const vendor = item?.vendor || food?.vendor || {};
  const vendorId =
    vendor?._id || vendor?.id || food?.vendorId || item?.vendorId;
  const vendorType =
    food?.vendorType ||
    item?.vendorType ||
    vendor?.vendorType ||
    (food?.tiffinHouse || item?.tiffinHouse ? 'tiffinHouse' : 'vendor');
  const name =
    (typeof food?.name === 'string' && food.name.trim()) ||
    (typeof item?.name === 'string' && item.name.trim()) ||
    '';
  const rawPrice = food?.price ?? item?.price;
  const price = Number(rawPrice);
  const imageUri = getFoodItemImageUri(item);
  const stableId = id ? String(id) : '';
  const stableVendorId = vendorId ? String(vendorId) : '';

  return {
    key: stableId
      ? `${vendorType}:${stableVendorId}:${stableId}`
      : `${vendorType}:${stableVendorId}:${name}:${index}`,
    food,
    name,
    id: stableId,
    vendorId: stableVendorId,
    vendorType,
    priceLabel:
      rawPrice !== null &&
      rawPrice !== undefined &&
      rawPrice !== '' &&
      Number.isFinite(price) &&
      price >= 0
        ? `₹${price}`
        : 'Price unavailable',
    posterUri: imageUri,
  };
}

export default function TrendingFoodCarousel({ items = [], loading = false }) {
  const { colors } = useAppTheme();
  const { isFavourite, toggleFavourite } = useAppUI();
  const { width, height } = useWindowDimensions();
  const isFocused = useIsFocused();
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoAdvanceVersion, setAutoAdvanceVersion] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const carouselRef = useRef(null);
  const autoAdvanceTimer = useRef(null);
  const dragReleaseTimer = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const cardWidth = width * 0.7;
  const cardHeight = Math.round(Math.max(324, Math.min(358, height * 0.44)));
  const snapInterval = cardWidth + CARD_GAP;

  const foods = useMemo(() => {
    const seen = new Set();
    return (Array.isArray(items) ? items : [])
      .map(getFoodDetails)
      .filter(food => {
        if (!food.name) return false;
        if (seen.has(food.key)) return false;
        seen.add(food.key);
        return true;
      })
      .slice(0, 8);
  }, [items]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setAppIsActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (activeIndex >= foods.length) setActiveIndex(0);
  }, [activeIndex, foods.length]);

  const scrollToIndex = useCallback(
    (index, animated = true) => {
      const boundedIndex = Math.max(0, Math.min(index, foods.length - 1));
      setActiveIndex(boundedIndex);
      carouselRef.current?.scrollToOffset({
        offset: boundedIndex * snapInterval,
        animated,
      });
    },
    [foods.length, snapInterval],
  );

  useEffect(() => {
    if (!isFocused || !appIsActive || isDragging || foods.length < 2) {
      return undefined;
    }

    autoAdvanceTimer.current = setTimeout(() => {
      scrollToIndex((activeIndex + 1) % foods.length);
    }, AUTO_ADVANCE_MS);

    return () => {
      if (autoAdvanceTimer.current) {
        clearTimeout(autoAdvanceTimer.current);
        autoAdvanceTimer.current = null;
      }
    };
  }, [
    activeIndex,
    appIsActive,
    autoAdvanceVersion,
    foods.length,
    isDragging,
    isFocused,
    scrollToIndex,
  ]);

  useEffect(
    () => () => {
      if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
      if (dragReleaseTimer.current) clearTimeout(dragReleaseTimer.current);
    },
    [],
  );

  const handleScrollBeginDrag = () => {
    setIsDragging(true);
    if (dragReleaseTimer.current) {
      clearTimeout(dragReleaseTimer.current);
      dragReleaseTimer.current = null;
    }
    if (autoAdvanceTimer.current) {
      clearTimeout(autoAdvanceTimer.current);
      autoAdvanceTimer.current = null;
    }
  };

  const handleScrollEndDrag = event => {
    const offset = event.nativeEvent.contentOffset.x;
    if (dragReleaseTimer.current) clearTimeout(dragReleaseTimer.current);
    dragReleaseTimer.current = setTimeout(() => {
      finishScrollAtOffset(offset);
      dragReleaseTimer.current = null;
    }, 180);
  };

  const handleMomentumScrollBegin = () => {
    if (dragReleaseTimer.current) {
      clearTimeout(dragReleaseTimer.current);
      dragReleaseTimer.current = null;
    }
  };

  const finishScrollAtOffset = offset => {
    if (dragReleaseTimer.current) {
      clearTimeout(dragReleaseTimer.current);
      dragReleaseTimer.current = null;
    }
    const index = Math.max(
      0,
      Math.min(Math.round(offset / snapInterval), foods.length - 1),
    );
    setActiveIndex(index);
    setIsDragging(false);
    setAutoAdvanceVersion(version => version + 1);
  };

  const handleScrollEnd = event => {
    finishScrollAtOffset(event.nativeEvent.contentOffset.x);
  };

  const renderFoodCard = ({ item, index }) => {
    const inputRange = [
      (index - 1) * snapInterval,
      index * snapInterval,
      (index + 1) * snapInterval,
    ];
    const scale = scrollX.interpolate({
      inputRange,
      outputRange: [0.93, 1, 0.93],
      extrapolate: 'clamp',
    });
    const opacity = scrollX.interpolate({
      inputRange,
      outputRange: [0.68, 1, 0.68],
      extrapolate: 'clamp',
    });
    const favouriteItem = item.id
      ? {
          ...item.food,
          id: item.id,
          vendorId: item.vendorId,
          vendorType: item.vendorType,
        }
      : null;
    const isFavorite = favouriteItem ? isFavourite(favouriteItem) : false;

    return (
      <Animated.View
        style={[
          styles.cardShell,
          {
            width: cardWidth,
            height: cardHeight,
            opacity,
            transform: [{ scale }],
          },
        ]}
      >
        <View style={styles.cardMedia}>
          <ImageWithFallback
            uri={item.posterUri}
            style={styles.poster}
            placeholderStyle={styles.posterFallback}
            icon="fast-food-outline"
            iconColor={colors.primary}
            iconSize={34}
          />
          <FoodCardOverlay
            item={item}
            isFavorite={isFavorite}
            onToggleFavorite={
              favouriteItem ? () => toggleFavourite(favouriteItem) : undefined
            }
            colors={colors}
          />
        </View>
      </Animated.View>
    );
  };

  if (foods.length === 0) {
    return (
      <View
        style={[styles.emptyCarousel, { width: cardWidth, height: cardHeight }]}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#FFE2C9" />
        ) : (
          <Ionicons name="flame-outline" size={28} color={colors.primary} />
        )}
        <AppText style={styles.emptyTitle}>
          {loading ? 'Finding dishes near you' : 'Trending dishes'}
        </AppText>
        {!loading ? (
          <AppText style={styles.emptySubtitle}>
            Popular picks will appear when nearby menus are available.
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.carouselContainer}>
      <Animated.FlatList
        ref={carouselRef}
        testID="trending-food-carousel"
        data={foods}
        horizontal
        keyExtractor={item => item.key}
        renderItem={renderFoodCard}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: (width - cardWidth) / 2,
        }}
        snapToInterval={snapInterval}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        bounces={false}
        initialNumToRender={3}
        maxToRenderPerBatch={4}
        windowSize={3}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={handleScrollEndDrag}
        onMomentumScrollBegin={handleMomentumScrollBegin}
        onMomentumScrollEnd={handleScrollEnd}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: true },
        )}
        scrollEventThrottle={16}
        getItemLayout={(_, index) => ({
          length: snapInterval,
          offset: snapInterval * index,
          index,
        })}
      />
      {foods.length > 1 ? (
        <View style={styles.pagination} pointerEvents="none">
          {foods.map((item, index) => (
            <View
              key={item.key}
              style={[
                styles.paginationDot,
                index === activeIndex && styles.paginationDotActive,
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function FoodCardOverlay({ item, isFavorite, onToggleFavorite, colors }) {
  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View style={styles.trendingBadge}>
        <Ionicons name="flame" size={13} color={colors.primaryDark} />
        <AppText style={[styles.trendingLabel, { color: colors.title }]}>
          TRENDING NOW
        </AppText>
      </View>
      <View style={styles.foodInfoOverlay}>
        <LinearGradient
          pointerEvents="none"
          colors={['transparent', 'rgba(16, 10, 6, 0.88)']}
          style={styles.bottomGradient}
        />
        <View style={styles.foodInfoRow}>
          <View style={styles.foodText}>
            <AppText style={styles.foodName} numberOfLines={1}>
              {item.name}
            </AppText>
            <View style={styles.pricePill}>
              <AppText style={styles.foodPrice}>{item.priceLabel}</AppText>
            </View>
          </View>
          {onToggleFavorite ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isFavorite
                  ? `Remove ${item.name} from favorites`
                  : `Add ${item.name} to favorites`
              }
              accessibilityState={{ selected: isFavorite }}
              hitSlop={8}
              onPress={onToggleFavorite}
              style={({ pressed }) => [
                styles.favoriteButton,
                pressed && styles.favoriteButtonPressed,
              ]}
            >
              <Ionicons
                name={isFavorite ? 'heart' : 'heart-outline'}
                size={21}
                color={isFavorite ? colors.danger : '#FFFFFF'}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = {
  carouselContainer: {
    marginTop: 14,
  },
  cardShell: {
    marginRight: CARD_GAP,
    borderRadius: CARD_RADIUS,
    shadowColor: '#120A05',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  cardMedia: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: CARD_RADIUS,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: '#241A14',
  },
  poster: {
    ...StyleSheet.absoluteFillObject,
    position: 'absolute',
  },
  posterFallback: {
    flex: 1,
    borderRadius: CARD_RADIUS,
    backgroundColor: '#39271C',
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 13,
  },
  trendingBadge: {
    alignSelf: 'flex-start',
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,250,244,0.96)',
  },
  trendingLabel: {
    marginLeft: 4,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  foodInfoOverlay: {
    marginHorizontal: -13,
    marginBottom: -13,
    paddingHorizontal: 14,
    paddingTop: 42,
    paddingBottom: 14,
    overflow: 'hidden',
  },
  bottomGradient: {
    ...StyleSheet.absoluteFillObject,
    position: 'absolute',
  },
  foodInfoRow: {
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  foodText: {
    flex: 1,
    marginRight: 12,
    alignItems: 'flex-start',
  },
  foodName: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.35,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  pricePill: {
    marginTop: 5,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 9,
    backgroundColor: 'rgba(255,107,0,0.92)',
  },
  foodPrice: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  favoriteButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(34,24,18,0.52)',
  },
  favoriteButtonPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.94 }],
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    gap: 5,
  },
  paginationDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.36)',
  },
  paginationDotActive: {
    width: 18,
    backgroundColor: '#FFE2C9',
  },
  emptyCarousel: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    paddingHorizontal: 28,
    borderRadius: CARD_RADIUS,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  emptyTitle: {
    marginTop: 9,
    color: '#FFF7F0',
    fontSize: 16,
    fontWeight: '800',
  },
  emptySubtitle: {
    marginTop: 5,
    color: '#E9D8CC',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
};
