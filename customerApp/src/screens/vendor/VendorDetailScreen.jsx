import AppText from '../../components/common/AppText';
import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, Image, TouchableOpacity, StyleSheet, StatusBar, ActivityIndicator, ScrollView, Alert, Linking, RefreshControl, Share, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';
import {
  getPublicTiffinHouseById,
  getVendorById,
} from '../../api/vendorApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import RatingBadge from '../../components/RatingBadge';
import EmptyState from '../../components/EmptyState';
import FloatingCartBar from '../FloatingCartBar';
import { useAppUI } from '../../context/AppUIContext';
import { getFormattedDistance } from '../../utils/distanceUtils';
import { SOCKET_BASE } from '../../config/api';

const buildImageUrl = imagePath => {
  if (!imagePath) return null;
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  const baseUrl = SOCKET_BASE || 'http://192.168.2.137:9000';
  const path = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

const formatAddressText = value => {
  const parts = value
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .filter(
      (part, index, values) =>
        values.findIndex(
          candidate => candidate.toLowerCase() === part.toLowerCase(),
        ) === index,
    );
  const postalCodeIndex = parts.findIndex(part => /^\d{6}$/.test(part));
  return parts
    .slice(0, postalCodeIndex >= 0 ? postalCodeIndex + 1 : undefined)
    .join(', ');
};

const formatAddress = address => {
  if (!address) return 'Address not provided';
  if (typeof address === 'string') return formatAddressText(address);
  if (typeof address === 'object') {
    const formattedAddress = address.formattedAddress || address.fullAddress;
    if (typeof formattedAddress === 'string' && formattedAddress.trim()) {
      return formatAddressText(formattedAddress);
    }

    const primaryAddress = address.addressLine || address.line1 || address.street;
    if (typeof primaryAddress === 'string') {
      const primaryParts = primaryAddress
        .split(',')
        .map(part => part.trim())
        .filter(Boolean);
      if (primaryParts.length >= 3) {
        return formatAddressText(primaryAddress);
      }
    }

    const parts = [
      primaryAddress,
      address.landmark,
      address.city || address.locality,
      address.state || address.region,
      address.pincode || address.postalCode || address.zip,
    ]
      .filter(Boolean)
      .filter(
        (part, index, values) =>
          values.findIndex(
            value => value.trim().toLowerCase() === part.trim().toLowerCase(),
          ) === index,
      );
    return parts.length ? parts.join(', ') : 'Address not provided';
  }
  return 'Address not provided';
};

const getPhoneNumber = phone => {
  if (!phone) return null;
  if (typeof phone === 'string') return phone;
  if (typeof phone === 'object') {
    return phone.number || phone.phone || phone.mobile || null;
  }
  return null;
};

const formatMealTimings = mealTimings =>
  Object.entries(mealTimings || {})
    .filter(([, timing]) => timing?.start || timing?.end)
    .map(
      ([meal, timing]) =>
        `${meal[0].toUpperCase()}${meal.slice(1)}: ${timing.start || '—'}–${timing.end || '—'}`,
    )
    .join(' • ');

export default function VendorDetailScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { vendorId, vendorType = 'vendor' } = route.params || {};
  const { isFavourite, locationCoords, toggleFavourite } = useAppUI();

  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failedImages, setFailedImages] = useState({});
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const requestSequence = useRef(0);
  const requestController = useRef(null);

  const isTiffinHouse = vendorType === 'tiffinHouse';
  const favouriteVendor = useMemo(() => {
    if (!vendor) return null;
    const id = vendor._id || vendor.id || vendorId;
    return {
      ...vendor,
      id,
      vendorId: id,
      vendorType: isTiffinHouse ? 'tiffinHouse' : 'vendor',
      favoriteType: 'restaurant',
      name: vendor.businessName || vendor.name || 'Kitchen',
      image: buildImageUrl(vendor.profileImage),
    };
  }, [isTiffinHouse, vendor, vendorId]);
  const isLiked = favouriteVendor ? isFavourite(favouriteVendor) : false;

  const fetchVendor = useCallback(
    async (showLoading = true) => {
      const requestId = ++requestSequence.current;
      requestController.current?.abort();
      const controller = new AbortController();
      requestController.current = controller;
      if (!vendorId) {
        setVendor(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        if (showLoading) setLoading(true);
        else setRefreshing(true);
        const response = isTiffinHouse
          ? await getPublicTiffinHouseById(vendorId)
          : await getVendorById(vendorId, {
              params: { includeMenuItems: 'false' },
              signal: controller.signal,
            });
        const vendorData = isTiffinHouse
          ? {
              ...response?.data?.house,
              availableMeals: response?.data?.meals?.length || 0,
              categories: response?.data?.meals?.length
                ? [
                    {
                      _id: 'available-meals',
                      name: 'Available Meals',
                      items: response.data.meals,
                    },
                  ]
                : [],
            }
          : response?.data?.vendor || response?.vendor || {};
        if (
          requestId === requestSequence.current &&
          !controller.signal.aborted
        ) {
          setVendor(vendorData);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error('Failed to fetch vendor details:', error);
        }
        if (
          requestId === requestSequence.current &&
          !controller.signal.aborted &&
          showLoading
        ) {
          setVendor(null);
        }
        if (requestId === requestSequence.current && !controller.signal.aborted) {
          Alert.alert(
            'Error',
            `Unable to load ${isTiffinHouse ? 'Tiffin House' : 'restaurant'} details.`,
          );
        }
      } finally {
        if (requestId === requestSequence.current && !controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isTiffinHouse, vendorId],
  );

  useEffect(() => {
    fetchVendor(true);
    return () => {
      requestSequence.current += 1;
      requestController.current?.abort();
    };
  }, [fetchVendor]);

  const handleVisitMenu = () => {
    navigation.navigate('VendorMenuScreen', {
      vendorId,
      vendorName: vendor?.businessName || (isTiffinHouse ? 'Tiffin House' : 'Restaurant Menu'),
      vendorType,
    });
  };

  const onRefresh = useCallback(() => {
    fetchVendor(false);
  }, [fetchVendor]);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Order delicious food from ${vendor?.businessName || 'this restaurant'} on FoodMitra!`,
      });
    } catch (error) {
      // Ignore cancel
    }
  };

  const coverImage = isTiffinHouse
    ? buildImageUrl(vendor?.profileImage)
    : buildImageUrl(vendor?.coverImage || vendor?.image);
  const avatarImage = isTiffinHouse
    ? buildImageUrl(vendor?.profileImage)
    : buildImageUrl(vendor?.logo || vendor?.avatar || vendor?.profileImage);
  const coverImageKey = `cover:${coverImage}`;
  const avatarImageKey = `avatar:${avatarImage}`;
  const heroImage =
    coverImage && !failedImages[coverImageKey] ? coverImage : avatarImage;
  const heroImageKey = `cover:${heroImage}`;
  const showCoverImage = heroImage && !failedImages[heroImageKey];
  const showAvatarImage = avatarImage && !failedImages[avatarImageKey];
  const businessName =
    vendor?.businessName || (isTiffinHouse ? 'Tiffin House' : 'Restaurant');
  const galleryImages = useMemo(() => {
    if (isTiffinHouse) {
      return heroImage ? [{ uri: heroImage, altText: businessName }] : [];
    }

    const savedImages = Array.isArray(vendor?.gallery)
      ? [...vendor.gallery]
          .filter(image => image?.url)
          .sort((left, right) => {
            if (left.isCover !== right.isCover) return left.isCover ? -1 : 1;
            return (left.sortOrder || 0) - (right.sortOrder || 0);
          })
          .map(image => ({
            uri: buildImageUrl(image.url),
            altText: image.altText || businessName,
          }))
      : [];
    const legacyCover = buildImageUrl(vendor?.coverImage || vendor?.image);
    if (
      legacyCover &&
      !savedImages.some(image => image.uri === legacyCover)
    ) {
      savedImages.unshift({ uri: legacyCover, altText: businessName });
    }
    if (!savedImages.length && heroImage) {
      savedImages.push({ uri: heroImage, altText: businessName });
    }
    return savedImages;
  }, [
    businessName,
    heroImage,
    isTiffinHouse,
    vendor?.coverImage,
    vendor?.gallery,
    vendor?.image,
  ]);
  useEffect(() => {
    setActiveGalleryIndex(0);
  }, [vendorId, galleryImages.length]);
  const description =
    vendor?.description ||
    (isTiffinHouse
      ? 'View the meals currently available from this Tiffin House.'
      : 'Restaurant details are not available.');
  const addressString = formatAddress(vendor?.address);
  const parsedRating = Number(vendor?.rating);
  const rating = Number.isFinite(parsedRating) && parsedRating > 0
    ? parsedRating
    : null;
  const phone = getPhoneNumber(vendor?.phone || vendor?.contactNumber);

  const categories = vendor?.categories || [];
  const displayCategories =
    categories.map(category => category.name).filter(Boolean).join(' • ') ||
    (isTiffinHouse ? 'Home-style meals' : 'Menu details unavailable');
  const openingHours = isTiffinHouse
    ? formatMealTimings(vendor?.mealTimings) || 'Meal times not provided'
    : vendor?.openingHours || '';
  const reviewsCount = vendor?.reviewsCount || vendor?.totalRatings || 0;
  const distanceFormatted = getFormattedDistance(vendor, locationCoords);
  const metrics = isTiffinHouse
    ? [
        distanceFormatted && {
          icon: 'navigate-outline',
          label: 'Distance',
          value: distanceFormatted,
        },
        {
          icon: 'restaurant-outline',
          label: 'Meals available',
          value: String(vendor?.availableMeals || 0),
        },
      ].filter(Boolean)
    : [
        distanceFormatted && {
          icon: 'navigate-outline',
          label: 'Distance',
          value: distanceFormatted,
        },
        vendor?.deliveryInfo && {
          icon: 'time-outline',
          label: 'Delivery',
          value: vendor.deliveryInfo,
        },
        vendor?.averageCostForTwo && {
          icon: 'wallet-outline',
          label: 'For two',
          value: `₹${vendor.averageCostForTwo}`,
        },
      ].filter(Boolean);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={COLORS.background}
        />
        <View style={styles.headerBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconCircle}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.title} />
          </TouchableOpacity>
          <AppText style={styles.headerBarTitle}>
            {isTiffinHouse ? 'Tiffin House' : 'Restaurant'}
          </AppText>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <AppText style={styles.loadingText}>
            Loading {isTiffinHouse ? 'Tiffin House' : 'restaurant'} details...
          </AppText>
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
        <View style={styles.headerBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconCircle}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.title} />
          </TouchableOpacity>
          <AppText style={styles.headerBarTitle}>
            {isTiffinHouse ? 'Tiffin House' : 'Restaurant'}
          </AppText>
          <View style={{ width: 40 }} />
        </View>
        <EmptyState
          icon="restaurant-outline"
          title={`${isTiffinHouse ? 'Tiffin House' : 'Restaurant'} not found`}
          subtitle="This place might be temporarily unavailable or closed."
          actionLabel="Browse"
          onAction={() => navigation.goBack()}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={
          vendor.tableBookingEnabled || vendor.eventBookingEnabled
            ? styles.scrollContentWithBooking
            : styles.scrollContent
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Hero Cover Image */}
        <View style={styles.heroSection}>
          {galleryImages.length ? (
            <ScrollView
              horizontal
              pagingEnabled
              nestedScrollEnabled
              directionalLockEnabled
              showsHorizontalScrollIndicator={false}
              scrollEnabled={galleryImages.length > 1}
              style={StyleSheet.absoluteFillObject}
              onMomentumScrollEnd={event => {
                const nextIndex = Math.round(
                  event.nativeEvent.contentOffset.x / screenWidth,
                );
                setActiveGalleryIndex(
                  Math.min(Math.max(nextIndex, 0), galleryImages.length - 1),
                );
              }}
            >
              {galleryImages.map((image, index) => {
                const imageKey = `gallery:${image.uri}`;
                const imageFailed = failedImages[imageKey];
                const canUseAvatar =
                  index === 0 &&
                  avatarImage &&
                  !failedImages[avatarImageKey] &&
                  imageFailed;
                return (
                  <View
                    key={`${image.uri}-${index}`}
                    style={[styles.gallerySlide, { width: screenWidth }]}
                  >
                    {imageFailed && !canUseAvatar ? (
                      <View
                        style={[
                          StyleSheet.absoluteFillObject,
                          styles.heroPlaceholder,
                        ]}
                      >
                        <Ionicons
                          name="restaurant-outline"
                          size={54}
                          color={COLORS.primaryDark}
                        />
                      </View>
                    ) : (
                      <Image
                        source={{
                          uri: canUseAvatar ? avatarImage : image.uri,
                        }}
                        style={styles.heroImage}
                        resizeMode="cover"
                        fadeDuration={180}
                        accessibilityLabel={image.altText}
                        onError={() =>
                          setFailedImages(previous => ({
                            ...previous,
                            [canUseAvatar ? avatarImageKey : imageKey]: true,
                          }))
                        }
                      />
                    )}
                  </View>
                );
              })}
            </ScrollView>
          ) : showCoverImage ? (
            <Image
              source={{ uri: heroImage }}
              style={styles.heroImage}
              resizeMode="cover"
              onError={() =>
                setFailedImages(previous => ({
                  ...previous,
                  [heroImageKey]: true,
                }))
              }
            />
          ) : (
            <View
              style={[StyleSheet.absoluteFillObject, styles.heroPlaceholder]}
            >
              <Ionicons
                name={isTiffinHouse ? 'home-outline' : 'restaurant-outline'}
                size={54}
                color={COLORS.primaryDark}
              />
            </View>
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.45)', 'transparent', 'rgba(0,0,0,0.8)']}
            style={styles.heroGradient}
          />
          {galleryImages.length > 1 ? (
            <View
              style={styles.galleryPagination}
              accessibilityLabel={`Photo ${activeGalleryIndex + 1} of ${galleryImages.length}`}
            >
              {galleryImages.map((image, index) => (
                <View
                  key={`${image.uri}-dot`}
                  style={[
                    styles.galleryDot,
                    index === activeGalleryIndex && styles.galleryDotActive,
                  ]}
                />
              ))}
            </View>
          ) : null}

          {/* Top Floating Action Buttons */}
          <View style={[styles.floatingHeader, { top: insets.top + 8 }]}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.glassBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.headerRightActions}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={
                  isLiked
                    ? 'Remove restaurant from favorites'
                    : 'Save restaurant to favorites'
                }
                accessibilityState={{ selected: isLiked }}
                onPress={() => {
                  if (favouriteVendor) toggleFavourite(favouriteVendor);
                }}
                style={styles.glassBtn}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={isLiked ? 'heart' : 'heart-outline'}
                  size={20}
                  color={isLiked ? '#FF385C' : '#FFFFFF'}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleShare}
                style={styles.glassBtn}
                activeOpacity={0.8}
              >
                <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Status Badge */}
          <View style={styles.statusPill}>
            <View style={styles.liveDot} />
            <AppText style={styles.statusPillText}>
              {vendor.isOnline ? 'Accepting orders' : 'Currently offline'}
            </AppText>
          </View>

          {/* Overlapping Brand Avatar */}
          <View style={styles.avatarContainer}>
            {showAvatarImage ? (
              <Image
                source={{ uri: avatarImage }}
                style={styles.avatarImage}
                onError={() =>
                  setFailedImages(previous => ({
                    ...previous,
                    [avatarImageKey]: true,
                  }))
                }
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Ionicons
                  name={isTiffinHouse ? 'home-outline' : 'restaurant-outline'}
                  size={28}
                  color={COLORS.muted}
                />
              </View>
            )}
          </View>
        </View>

        {/* Main Info Card */}
        <View style={styles.infoContainer}>
          <View style={styles.titleRow}>
            <View style={styles.titleCol}>
              <AppText style={styles.businessName}>{businessName}</AppText>
              <AppText style={styles.cuisinesText}>{displayCategories}</AppText>
            </View>
            {rating ? (
              <RatingBadge
                rating={rating}
                reviewsCount={reviewsCount}
                size="md"
              />
            ) : null}
          </View>

          {/* Key Metrics Chips */}
          {metrics.length > 0 ? (
            <View style={styles.metricsRow}>
              {metrics.map((metric, index) => (
                <React.Fragment key={metric.label}>
                  {index > 0 ? <View style={styles.metricDivider} /> : null}
                  <View style={styles.metricItem}>
                    <Ionicons
                      name={metric.icon}
                      size={16}
                      color={COLORS.primary}
                    />
                    <AppText style={styles.metricValue}>{metric.value}</AppText>
                    <AppText style={styles.metricLabel}>{metric.label}</AppText>
                  </View>
                </React.Fragment>
              ))}
            </View>
          ) : null}

          {/* Address & Phone Actions */}
          <View style={styles.contactCard}>
            <View style={styles.contactRow}>
              <View style={styles.contactIconWrap}>
                <Ionicons
                  name="location-outline"
                  size={18}
                  color={COLORS.primary}
                />
              </View>
              <AppText style={styles.contactAddress} numberOfLines={2}>
                {addressString}
              </AppText>
            </View>

            {phone && (
              <TouchableOpacity
                style={styles.callPill}
                onPress={() => Linking.openURL(`tel:${phone}`)}
                activeOpacity={0.8}
              >
                <Ionicons name="call" size={14} color={COLORS.primary} />
                <AppText style={styles.callPillText}>Call Restaurant</AppText>
              </TouchableOpacity>
            )}
          </View>

          {/* Description & Operating Hours */}
          <View style={styles.detailsCard}>
            <AppText style={styles.sectionHeading}>About this place</AppText>
            <AppText style={styles.descriptionText}>{description}</AppText>

            <View style={styles.hoursRow}>
              <Ionicons name="time" size={16} color={COLORS.muted} />
              <AppText style={styles.hoursText}>
                {isTiffinHouse ? 'Meal times' : 'Hours'}
                {openingHours ? `: ${openingHours}` : ': Not provided'}
              </AppText>
            </View>
          </View>

          {/* Categories Pill Preview */}
          {categories.length > 0 && (
            <View style={styles.categorySection}>
              <AppText style={styles.sectionHeading}>Menu Categories</AppText>
              <View style={styles.categoriesPillContainer}>
                {categories.map((cat, idx) => (
                  <TouchableOpacity
                    key={cat.id || cat._id || idx}
                    style={styles.catPill}
                    onPress={handleVisitMenu}
                    activeOpacity={0.7}
                  >
                    <AppText style={styles.catPillText}>{cat.name}</AppText>
                    {(cat.itemCount ?? cat.items?.length ?? 0) > 0 ? (
                      <View style={styles.catPillCount}>
                        <AppText style={styles.catPillCountText}>
                          {cat.itemCount ?? cat.items.length}
                        </AppText>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating Bottom Menu Bar */}
      <View
        style={[
          styles.stickyBottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        {vendor.tableBookingEnabled ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('TableBooking', {
                vendorId,
                vendorName: businessName,
              })
            }
            style={styles.reservationButton}
            activeOpacity={0.82}
          >
            <Ionicons name="calendar-outline" size={17} color={COLORS.primary} />
            <AppText style={styles.reservationButtonText}>Reserve a table</AppText>
          </TouchableOpacity>
        ) : null}
        {vendor.eventBookingEnabled ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('EventBooking', {
                vendorId,
                vendorName: businessName,
              })
            }
            style={styles.reservationButton}
            activeOpacity={0.82}
          >
            <Ionicons name="sparkles-outline" size={17} color={COLORS.primary} />
            <AppText style={styles.reservationButtonText}>Plan an event</AppText>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={styles.fullMenuButton}
          onPress={handleVisitMenu}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={COLORS.primaryGradient || [COLORS.primary, '#E04A1A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.gradientBtn}
          >
            <View style={styles.menuBtnContent}>
              <Ionicons name="book-outline" size={20} color="#FFFFFF" />
              <AppText style={styles.menuBtnText}>
                {isTiffinHouse ? 'View Available Meals' : 'Explore Full Menu'}
              </AppText>
            </View>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <FloatingCartBar />
    </View>
  );
}

const createStyles = (COLORS, isDark) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    headerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
      backgroundColor: COLORS.surface,
    },
    iconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.surfaceSubtle,
    },
    headerBarTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: COLORS.title,
    },
    loaderContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    loadingText: {
      marginTop: 12,
      fontSize: 14,
      color: COLORS.muted,
      fontWeight: '500',
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      backgroundColor: COLORS.background,
      paddingBottom: 110,
    },
    scrollContentWithBooking: {
      backgroundColor: COLORS.background,
      paddingBottom: 220,
    },
    // Hero
    heroSection: {
      position: 'relative',
      width: '100%',
      height: 280,
      backgroundColor: COLORS.surfaceSubtle,
    },
    heroImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    gallerySlide: {
      height: '100%',
      backgroundColor: COLORS.surfaceSubtle,
    },
    heroPlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    heroGradient: {
      ...StyleSheet.absoluteFillObject,
    },
    galleryPagination: {
      position: 'absolute',
      bottom: 20,
      left: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      maxWidth: '60%',
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: 'rgba(0,0,0,0.42)',
    },
    galleryDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
    galleryDotActive: {
      width: 16,
      backgroundColor: '#FFFFFF',
    },
    floatingHeader: {
      position: 'absolute',
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    glassBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    statusPill: {
      position: 'absolute',
      bottom: 20,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: 'rgba(22, 101, 52, 0.92)',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.2)',
    },
    liveDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: '#4ADE80',
    },
    statusPillText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    avatarContainer: {
      position: 'absolute',
      bottom: -28,
      left: 20,
      width: 68,
      height: 68,
      borderRadius: 20,
      borderWidth: 3,
      borderColor: COLORS.surface,
      overflow: 'hidden',
      backgroundColor: COLORS.surface,
      elevation: 6,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.2,
      shadowRadius: 5,
    },
    avatarImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    avatarPlaceholder: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Info Container
    infoContainer: {
      marginTop: 42,
      paddingHorizontal: 20,
      gap: 20,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    titleCol: {
      flex: 1,
    },
    businessName: {
      fontSize: 26,
      fontWeight: '900',
      color: COLORS.title,
      letterSpacing: -0.4,
    },
    cuisinesText: {
      fontSize: 13,
      color: COLORS.muted,
      marginTop: 4,
      fontWeight: '500',
    },
    // Metrics
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: 20,
      paddingVertical: 16,
      paddingHorizontal: 8,
    },
    metricItem: {
      alignItems: 'center',
      gap: 3,
      flex: 1,
    },
    metricValue: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.title,
    },
    metricLabel: {
      fontSize: 11,
      color: COLORS.muted,
      fontWeight: '500',
    },
    metricDivider: {
      width: 1,
      height: 28,
      backgroundColor: COLORS.borderLight,
    },
    // Offer
    offerBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? 'rgba(255, 107, 0, 0.12)' : '#FFF3EB',
      borderRadius: 18,
      padding: 14,
      gap: 12,
    },
    offerIconWrap: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: isDark ? 'rgba(255, 107, 0, 0.25)' : '#FFE3D3',
      alignItems: 'center',
      justifyContent: 'center',
    },
    offerContent: {
      flex: 1,
    },
    offerTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: COLORS.primary,
    },
    offerSubtitle: {
      fontSize: 11,
      color: COLORS.text,
      marginTop: 2,
    },
    codeText: {
      fontWeight: '800',
      color: COLORS.primary,
    },
    // Contact & Address
    contactCard: {
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: 20,
      padding: 16,
      gap: 14,
    },
    contactRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    contactIconWrap: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: COLORS.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    contactAddress: {
      flex: 1,
      fontSize: 13,
      color: COLORS.text,
      lineHeight: 18,
    },
    callPill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 14,
      backgroundColor: COLORS.primaryLight,
    },
    callPillText: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.primary,
    },
    // Details
    detailsCard: {
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: 20,
      padding: 18,
      gap: 12,
    },
    sectionHeading: {
      fontSize: 15,
      fontWeight: '800',
      color: COLORS.title,
    },
    descriptionText: {
      fontSize: 13,
      color: COLORS.muted,
      lineHeight: 20,
    },
    hoursRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
    },
    hoursText: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
    },
    // Categories
    categorySection: {
      gap: 12,
    },
    categoriesPillContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    catPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.surfaceSubtle,
      paddingHorizontal: 15,
      paddingVertical: 11,
      borderRadius: 20,
    },
    catPillText: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.text,
    },
    catPillCount: {
      backgroundColor: COLORS.surfaceSubtle,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 10,
    },
    catPillCountText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.muted,
    },
    // Sticky bottom bar
    stickyBottomBar: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: COLORS.surface,
      paddingTop: 12,
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -3 },
      shadowOpacity: isDark ? 0.25 : 0.07,
      shadowRadius: 10,
      elevation: 7,
    },
    reservationButton: {
      minHeight: 44,
      marginBottom: 9,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: COLORS.primaryBorder,
      backgroundColor: COLORS.primaryLight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    reservationButtonText: {
      color: COLORS.primary,
      fontSize: 13,
      fontWeight: '900',
    },
    fullMenuButton: {
      borderRadius: 16,
      overflow: 'hidden',
    },
    gradientBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      paddingHorizontal: 20,
    },
    menuBtnContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    menuBtnText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
  });
