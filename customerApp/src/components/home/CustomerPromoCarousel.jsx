import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppText from '../common/AppText';
import { getBanners } from '../../api/customerApi';
import {
  CUSTOMER_HOME_PROMOS,
  mapCustomerBanners,
  toImagePromo,
} from '../../data/customerHomePromos';
import { getFoodFallbackImage } from '../../utils/foodImageHelper';

const HORIZONTAL_GUTTER = 16;
const ACTIVE_DOT_WIDTH = 20;
const INACTIVE_DOT_WIDTH = 6;

const resolveImageSource = image =>
  typeof image === 'string' ? { uri: image } : image;

export default function CustomerPromoCarousel({ onPromoPress }) {
  const { width: screenWidth } = useWindowDimensions();
  const carouselWidth = Math.max(0, screenWidth - HORIZONTAL_GUTTER * 2);
  const bannerHeight = Math.max(
    158,
    Math.min(174, Math.round(carouselWidth * 0.43)),
  );
  const [slides, setSlides] = useState(() =>
    CUSTOMER_HOME_PROMOS.map(toImagePromo),
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [isInteracting, setIsInteracting] = useState(false);
  const [imageErrors, setImageErrors] = useState({});
  const listRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let isMounted = true;

    getBanners('customer')
      .then(response => {
        const banners = response?.data?.banners;
        const customerBanners = mapCustomerBanners(
          Array.isArray(banners) ? banners : [],
        ).map(toImagePromo);
        if (isMounted && customerBanners.length > 0) {
          listRef.current?.scrollToOffset({ offset: 0, animated: false });
          scrollX.setValue(0);
          setSlides(customerBanners);
          setActiveIndex(0);
          setIsInteracting(false);
        }
      })
      .catch(error => {
        console.warn(
          'Unable to load customer promotional banners:',
          error.response?.data || error.message,
        );
      });

    return () => {
      isMounted = false;
    };
  }, [scrollX]);

  useEffect(() => {
    if (slides.length < 2 || isInteracting) return undefined;

    const timer = setTimeout(() => {
      const nextIndex = (activeIndex + 1) % slides.length;
      listRef.current?.scrollToOffset({
        offset: nextIndex * carouselWidth,
        animated: true,
      });
      setActiveIndex(nextIndex);
    }, 5000);

    return () => clearTimeout(timer);
  }, [activeIndex, carouselWidth, isInteracting, slides.length]);

  const updateIndexFromOffset = useCallback(
    offset => {
      if (!carouselWidth) return;
      const nextIndex = Math.max(
        0,
        Math.min(Math.round(offset / carouselWidth), slides.length - 1),
      );
      setActiveIndex(nextIndex);
      setIsInteracting(false);
    },
    [carouselWidth, slides.length],
  );

  const handlePromoPress = useCallback(
    slide => {
      onPromoPress?.(slide);
    },
    [onPromoPress],
  );

  const renderItem = useCallback(
    ({ item }) => {
      const imageSource = resolveImageSource(
        imageErrors[item.id] ? getFoodFallbackImage(item.title) : item.source,
      );

      return (
        <View
          style={[
            styles.slideShadow,
            { width: carouselWidth, height: bannerHeight },
          ]}
        >
          <View style={styles.slide}>
            <Image
              source={imageSource}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onError={() =>
                setImageErrors(previous =>
                  previous[item.id]
                    ? previous
                    : { ...previous, [item.id]: true },
                )
              }
            />
            {item.overlay !== false && (
              <LinearGradient
                colors={['rgba(24,16,10,0.12)', 'rgba(24,16,10,0.78)']}
                locations={[0.08, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
            )}
            <View style={styles.copy}>
              <View style={styles.brandPill}>
                <View style={styles.brandDot} />
                <AppText style={styles.brandText}>
                  FOODMITRA FRESH PICKS
                </AppText>
              </View>
              {!!item.title && (
                <AppText style={styles.title} numberOfLines={2}>
                  {item.title}
                </AppText>
              )}
              {!!item.description && (
                <AppText style={styles.description} numberOfLines={1}>
                  {item.description}
                </AppText>
              )}
              {!!item.ctaLabel && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handlePromoPress(item)}
                  style={({ pressed }) => [
                    styles.cta,
                    pressed && styles.ctaPressed,
                  ]}
                >
                  <AppText style={styles.ctaText}>{item.ctaLabel}</AppText>
                  <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
                </Pressable>
              )}
            </View>
          </View>
        </View>
      );
    },
    [bannerHeight, carouselWidth, handlePromoPress, imageErrors],
  );

  const dotIndexes = useMemo(() => slides.map((_, index) => index), [slides]);

  if (slides.length === 0 || carouselWidth <= 0) return null;

  return (
    <View style={styles.container}>
      <Animated.FlatList
        ref={listRef}
        style={styles.carousel}
        data={slides}
        horizontal
        pagingEnabled
        snapToInterval={carouselWidth}
        decelerationRate="fast"
        disableIntervalMomentum
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        getItemLayout={(_, index) => ({
          length: carouselWidth,
          offset: carouselWidth * index,
          index,
        })}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        removeClippedSubviews
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: true },
        )}
        onScrollBeginDrag={() => setIsInteracting(true)}
        onScrollEndDrag={event =>
          updateIndexFromOffset(event.nativeEvent.contentOffset.x)
        }
        onMomentumScrollEnd={event =>
          updateIndexFromOffset(event.nativeEvent.contentOffset.x)
        }
      />
      {slides.length > 1 && (
        <View style={styles.pagination}>
          {dotIndexes.map(index => {
            const inputRange = [
              (index - 1) * carouselWidth,
              index * carouselWidth,
              (index + 1) * carouselWidth,
            ];
            const scaleX = scrollX.interpolate({
              inputRange,
              outputRange: [
                INACTIVE_DOT_WIDTH / ACTIVE_DOT_WIDTH,
                1,
                INACTIVE_DOT_WIDTH / ACTIVE_DOT_WIDTH,
              ],
              extrapolate: 'clamp',
            });
            const opacity = scrollX.interpolate({
              inputRange,
              outputRange: [0.35, 1, 0.35],
              extrapolate: 'clamp',
            });

            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Show promotion ${index + 1}`}
                key={slides[index].id}
                onPress={() => {
                  setIsInteracting(false);
                  setActiveIndex(index);
                  listRef.current?.scrollToOffset({
                    offset: index * carouselWidth,
                    animated: true,
                  });
                }}
                hitSlop={8}
              >
                <Animated.View
                  style={[styles.dot, { opacity, transform: [{ scaleX }] }]}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 14,
    marginBottom: 4,
  },
  carousel: {
    marginHorizontal: HORIZONTAL_GUTTER,
  },
  slideShadow: {
    borderRadius: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 5,
  },
  slide: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: '#3B2114',
    justifyContent: 'flex-end',
  },
  copy: {
    zIndex: 1,
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginBottom: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(255,107,0,0.94)',
  },
  brandDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginRight: 6,
    backgroundColor: '#FFFFFF',
  },
  brandText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    maxWidth: '90%',
    color: '#FFFFFF',
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.42)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  description: {
    maxWidth: '92%',
    marginTop: 3,
    color: 'rgba(255,255,255,0.94)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    textShadowColor: 'rgba(0,0,0,0.42)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 10,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#FF6B00',
  },
  ctaPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    marginTop: 12,
  },
  dot: {
    width: ACTIVE_DOT_WIDTH,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FF6B00',
  },
});
