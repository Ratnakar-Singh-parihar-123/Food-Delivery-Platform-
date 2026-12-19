import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppText from '../common/AppText';
import { getBanners } from '../../api/customerApi';
import { mapCustomerBanners } from '../../data/customerHomePromos';
import { hasBannerCta } from '../../utils/bannerDestination';

const HORIZONTAL_GUTTER = 16;
const ACTIVE_DOT_WIDTH = 22;
const INACTIVE_DOT_WIDTH = 6;
const AUTOPLAY_DELAY = 4200;
const SCROLL_SETTLE_DELAY = 400;

const resolveImageSource = image => {
  if (typeof image === 'string' && image) return { uri: image };
  if (image && typeof image.uri === 'string' && image.uri) return image;
  return null;
};

const createCarouselData = slides => {
  if (slides.length < 2) {
    return slides.map((slide, index) => ({
      ...slide,
      carouselKey: `slide-${index}-${slide.id}`,
    }));
  }

  const first = slides[0];
  const last = slides[slides.length - 1];

  return [
    { ...last, carouselKey: `leading-clone-${last.id}` },
    ...slides.map((slide, index) => ({
      ...slide,
      carouselKey: `slide-${index}-${slide.id}`,
    })),
    { ...first, carouselKey: `trailing-clone-${first.id}` },
  ];
};

export default function CustomerPromoCarousel({ onPromoPress }) {
  const { width: screenWidth } = useWindowDimensions();
  const isFocused = useIsFocused();
  const carouselWidth = Math.max(0, screenWidth - HORIZONTAL_GUTTER * 2);
  const bannerHeight = Math.max(
    164,
    Math.min(182, Math.round(carouselWidth * 0.45)),
  );
  const [slides, setSlides] = useState([]);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isInteracting, setIsInteracting] = useState(false);
  const [imageStates, setImageStates] = useState({});
  const [imageRetryCounts, setImageRetryCounts] = useState({});
  const listRef = useRef(null);
  const activeIndexRef = useRef(0);
  const scrollOffsetRef = useRef(0);
  const settleTimerRef = useRef(null);
  const carouselData = useMemo(() => createCarouselData(slides), [slides]);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const settleAtOffset = useCallback(
    offset => {
      clearSettleTimer();
      if (!slides.length || !carouselWidth) {
        setIsInteracting(false);
        return;
      }

      let physicalIndex = Math.max(
        0,
        Math.min(Math.round(offset / carouselWidth), carouselData.length - 1),
      );

      if (slides.length > 1 && physicalIndex === 0) {
        physicalIndex = slides.length;
        listRef.current?.scrollToOffset({
          offset: physicalIndex * carouselWidth,
          animated: false,
        });
      } else if (slides.length > 1 && physicalIndex === slides.length + 1) {
        physicalIndex = 1;
        listRef.current?.scrollToOffset({
          offset: physicalIndex * carouselWidth,
          animated: false,
        });
      }

      const nextIndex = slides.length > 1 ? physicalIndex - 1 : 0;
      activeIndexRef.current = nextIndex;
      scrollOffsetRef.current = physicalIndex * carouselWidth;
      setActiveIndex(nextIndex);
      setIsInteracting(false);
    },
    [carouselData.length, carouselWidth, clearSettleTimer, slides.length],
  );

  const scheduleSettle = useCallback(
    delay => {
      clearSettleTimer();
      settleTimerRef.current = setTimeout(
        () => settleAtOffset(scrollOffsetRef.current),
        delay,
      );
    },
    [clearSettleTimer, settleAtOffset],
  );

  useEffect(() => {
    let isMounted = true;

    setIsLoading(true);
    setLoadError('');
    getBanners('customer')
      .then(response => {
        const banners = response?.data?.banners;
        const customerBanners = mapCustomerBanners(
          Array.isArray(banners) ? banners : [],
        );
        if (isMounted) {
          activeIndexRef.current = 0;
          scrollOffsetRef.current = 0;
          setSlides(customerBanners);
          setActiveIndex(0);
          setIsInteracting(false);
          setImageStates({});
          setImageRetryCounts({});
        }
      })
      .catch(error => {
        console.warn(
          'Unable to load customer promotional banners:',
          error.response?.data || error.message,
        );
        if (isMounted) {
          setLoadError('Campaigns are unavailable right now.');
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (!slides.length || !carouselWidth) return;

    const physicalIndex =
      slides.length > 1 ? activeIndexRef.current + 1 : activeIndexRef.current;
    const offset = physicalIndex * carouselWidth;
    scrollOffsetRef.current = offset;
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, [carouselWidth, slides]);

  useEffect(() => {
    if (!isFocused) {
      clearSettleTimer();
      setIsInteracting(false);
    }
  }, [clearSettleTimer, isFocused]);

  useEffect(
    () => () => {
      clearSettleTimer();
    },
    [clearSettleTimer],
  );

  useEffect(() => {
    if (
      !isFocused ||
      slides.length < 2 ||
      isInteracting ||
      carouselWidth <= 0
    ) {
      return undefined;
    }

    const timer = setTimeout(() => {
      const nextIndex = (activeIndex + 1) % slides.length;
      const physicalIndex = nextIndex === 0 ? slides.length + 1 : nextIndex + 1;
      const offset = physicalIndex * carouselWidth;

      activeIndexRef.current = nextIndex;
      scrollOffsetRef.current = offset;
      setActiveIndex(nextIndex);
      listRef.current?.scrollToOffset({ offset, animated: true });
      scheduleSettle(SCROLL_SETTLE_DELAY);
    }, AUTOPLAY_DELAY);

    return () => clearTimeout(timer);
  }, [
    activeIndex,
    carouselWidth,
    isFocused,
    isInteracting,
    scheduleSettle,
    slides.length,
  ]);

  const handlePromoPress = useCallback(
    slide => {
      onPromoPress?.(slide);
    },
    [onPromoPress],
  );

  const handleScroll = useCallback(event => {
    scrollOffsetRef.current = event.nativeEvent.contentOffset.x;
  }, []);

  const handleScrollBeginDrag = useCallback(() => {
    clearSettleTimer();
    setIsInteracting(true);
  }, [clearSettleTimer]);

  const handleMomentumScrollBegin = useCallback(() => {
    clearSettleTimer();
  }, [clearSettleTimer]);

  const handleScrollEndDrag = useCallback(() => {
    scheduleSettle(250);
  }, [scheduleSettle]);

  const handleMomentumScrollEnd = useCallback(
    event => {
      settleAtOffset(event.nativeEvent.contentOffset.x);
    },
    [settleAtOffset],
  );

  const handleIndicatorPress = useCallback(
    index => {
      setIsInteracting(true);
      const physicalIndex = slides.length > 1 ? index + 1 : index;
      const offset = physicalIndex * carouselWidth;
      scrollOffsetRef.current = offset;
      listRef.current?.scrollToOffset({ offset, animated: true });
      scheduleSettle(SCROLL_SETTLE_DELAY);
    },
    [carouselWidth, scheduleSettle, slides.length],
  );

  const handleImageState = useCallback((id, status) => {
    setImageStates(previous =>
      previous[id] === status ? previous : { ...previous, [id]: status },
    );
  }, []);

  const handleImageRetry = useCallback(id => {
    setImageStates(previous => ({ ...previous, [id]: 'loading' }));
    setImageRetryCounts(previous => ({
      ...previous,
      [id]: (previous[id] || 0) + 1,
    }));
  }, []);

  const renderItem = useCallback(
    ({ item }) => {
      const imageSource = resolveImageSource(item.source);
      const hasImageUrl = Boolean(imageSource?.uri);
      const imageStatus =
        imageStates[item.id] || (hasImageUrl ? 'loading' : 'error');
      const retryCount = imageRetryCounts[item.id] || 0;

      return (
        <View
          style={[
            styles.slideShadow,
            { width: carouselWidth, height: bannerHeight },
          ]}
        >
          <View style={styles.slide}>
            {hasImageUrl ? (
              <Image
                key={`${item.id}-${retryCount}`}
                source={imageSource}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                accessibilityLabel={item.title || 'Promotional banner'}
                onLoadStart={() => handleImageState(item.id, 'loading')}
                onLoad={() => handleImageState(item.id, 'loaded')}
                onError={() => handleImageState(item.id, 'error')}
              />
            ) : null}
            {item.overlay !== false && (
              <LinearGradient
                colors={['rgba(18,12,8,0.10)', 'rgba(18,12,8,0.84)']}
                locations={[0.05, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
            )}
            {imageStatus !== 'loaded' && (
              <View style={styles.imageStatus}>
                {imageStatus === 'loading' ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <AppText style={styles.imageStatusText}>
                      Loading image
                    </AppText>
                  </>
                ) : (
                  <>
                    <Ionicons name="image-outline" size={14} color="#FFFFFF" />
                    <AppText style={styles.imageStatusText}>
                      {hasImageUrl
                        ? 'Image could not load'
                        : 'Image URL unavailable'}
                    </AppText>
                    {hasImageUrl && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Retry banner image"
                        onPress={() => handleImageRetry(item.id)}
                        hitSlop={6}
                      >
                        <AppText style={styles.imageRetryText}>Retry</AppText>
                      </Pressable>
                    )}
                  </>
                )}
              </View>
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
              {hasBannerCta(item) && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.ctaLabel} for ${
                    item.title || 'promotion'
                  }`}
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
    [
      bannerHeight,
      carouselWidth,
      handleImageRetry,
      handleImageState,
      handlePromoPress,
      imageRetryCounts,
      imageStates,
    ],
  );

  if (carouselWidth <= 0) return null;
  if (slides.length === 0) {
    if (isLoading) {
      return (
        <View style={styles.statusCard}>
          <ActivityIndicator color="#FF6B00" />
          <AppText style={styles.statusText}>Loading promotions</AppText>
        </View>
      );
    }
    if (loadError) {
      return (
        <View style={styles.statusCard}>
          <Ionicons name="cloud-offline-outline" size={20} color="#FF6B00" />
          <AppText style={styles.statusText}>{loadError}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry campaign load"
            onPress={() => setLoadAttempt(attempt => attempt + 1)}
            style={styles.retryButton}
          >
            <AppText style={styles.retryText}>Retry</AppText>
          </Pressable>
        </View>
      );
    }
    return null;
  }

  return (
    <View style={styles.container}>
      <FlatList
        ref={listRef}
        testID="promo-carousel-list"
        style={styles.carousel}
        data={carouselData}
        horizontal
        pagingEnabled
        snapToInterval={carouselWidth}
        decelerationRate="fast"
        disableIntervalMomentum
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        keyExtractor={item => item.carouselKey}
        renderItem={renderItem}
        getItemLayout={(_, index) => ({
          length: carouselWidth,
          offset: carouselWidth * index,
          index,
        })}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={3}
        removeClippedSubviews
        onScroll={handleScroll}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={handleScrollEndDrag}
        onMomentumScrollBegin={handleMomentumScrollBegin}
        onMomentumScrollEnd={handleMomentumScrollEnd}
      />
      {slides.length > 1 && (
        <View style={styles.pagination}>
          {slides.map((slide, index) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Show campaign ${index + 1}`}
              accessibilityState={{ selected: activeIndex === index }}
              key={slide.id}
              onPress={() => handleIndicatorPress(index)}
              hitSlop={8}
            >
              <View
                style={[
                  styles.dot,
                  activeIndex === index ? styles.activeDot : styles.inactiveDot,
                ]}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    marginBottom: 4,
  },
  carousel: {
    marginHorizontal: HORIZONTAL_GUTTER,
  },
  statusCard: {
    minHeight: 62,
    marginHorizontal: HORIZONTAL_GUTTER,
    marginTop: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    backgroundColor: '#FFF7EF',
    borderWidth: 1,
    borderColor: '#F4E3D4',
  },
  statusText: {
    flex: 1,
    color: '#76513B',
    fontSize: 12,
    fontWeight: '700',
  },
  retryButton: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: '#FF6B00',
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  slideShadow: {
    borderRadius: 22,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 5,
  },
  slide: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: 22,
    backgroundColor: '#2B180E',
    justifyContent: 'flex-end',
  },
  imageStatus: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 2,
    maxWidth: '90%',
    minHeight: 30,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 15,
    backgroundColor: 'rgba(30,22,18,0.75)',
  },
  imageStatusText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  imageRetryText: {
    color: '#FFD4B7',
    fontSize: 10,
    fontWeight: '800',
    textDecorationLine: 'underline',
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
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    marginBottom: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(255,107,0,0.95)',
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
    fontWeight: '900',
    letterSpacing: 0.75,
  },
  title: {
    maxWidth: '92%',
    color: '#FFFFFF',
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '900',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0,0,0,0.45)',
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
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#FF6B00',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  ctaPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    marginTop: 12,
  },
  dot: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FF6B00',
  },
  activeDot: {
    width: ACTIVE_DOT_WIDTH,
    opacity: 1,
  },
  inactiveDot: {
    width: INACTIVE_DOT_WIDTH,
    opacity: 0.35,
  },
});
