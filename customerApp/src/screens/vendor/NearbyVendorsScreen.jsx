import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { View, FlatList, Pressable, ImageBackground, StyleSheet, StatusBar, ActivityIndicator, TouchableOpacity, RefreshControl, Alert } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { getNearbyVendors } from '../../api/vendorApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import RatingBadge from '../../components/RatingBadge';
import EmptyState from '../../components/EmptyState';
import {
  ScalePressable,
  StaggeredItem,
} from '../../components/common/MotionPrimitives';
import { getFormattedDistance } from '../../utils/distanceUtils';
import { SOCKET_BASE } from '../../config/api';
import { useAppUI } from '../../context/AppUIContext';
import { getAddressServiceabilityParams } from '../../utils/locationUtils';
import { getVendorDetailParams } from '../../utils/vendorNavigation';
import formatVendorTypeLabel from '../../utils/vendorTypeLabel';

const buildImageUrl = imagePath => {
  if (!imagePath) return null;
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  const baseUrl = SOCKET_BASE || 'http://192.168.2.137:9000';
  return `${baseUrl}${imagePath.startsWith('/') ? '' : '/'}${imagePath}`;
};

export default function NearbyVendorsScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const { isAddressReady, locationCoords, selectedAddress } = useAppUI();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);
  const currentCoords = isAddressReady ? locationCoords : route.params;
  const onlyTop = route.params?.onlyTop === true;
  const latitude = Number(currentCoords?.lat);
  const longitude = Number(currentCoords?.lng);
  const hasValidCoords =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    !(latitude === 0 && longitude === 0);
  const serviceabilityParams = useMemo(
    () =>
      getAddressServiceabilityParams(selectedAddress, {
        lat: latitude,
        lng: longitude,
      }),
    [latitude, longitude, selectedAddress],
  );
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [sortBy, setSortBy] = useState('distance');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [failedImageKeys, setFailedImageKeys] = useState({});
  const searchTimeout = useRef(null);
  const requestSequence = useRef(0);
  const requestController = useRef(null);

  // Debounce search
  useEffect(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 280);
    return () => clearTimeout(searchTimeout.current);
  }, [searchQuery]);

  // Fetch vendors
  const fetchVendors = useCallback(
    async (pageNum = 1, refresh = false) => {
      const requestId = ++requestSequence.current;
      if (!hasValidCoords) {
        setVendors([]);
        setPage(1);
        setTotalPages(1);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      requestController.current?.abort();
      const controller = new AbortController();
      requestController.current = controller;
      try {
        if (refresh) setRefreshing(true);
        else if (pageNum === 1) {
          setLoading(true);
          setVendors([]);
        }

        const response = await getNearbyVendors(
          {
            lat: latitude,
            lng: longitude,
            radius: 10,
            sortBy,
            limit: 12,
            page: pageNum,
            ...(onlyTop ? { onlyTop: true } : {}),
            ...serviceabilityParams,
          },
          { signal: controller.signal },
        );
        if (requestId !== requestSequence.current || controller.signal.aborted) {
          return;
        }

        const data = response?.data || {};
        const vendorList = data.vendors || [];
        const pagination = data.pagination || {};
        const userCoords = { lat: latitude, lng: longitude };

        const formatted = vendorList.map(v => ({
          id: v._id || v.id,
          name: v.businessName || 'Kitchen',
          categoryLabel: formatVendorTypeLabel(v.businessType),
          image: buildImageUrl(v.profileImage || v.coverImage),
          rating: Number.isFinite(v.rating) && v.rating > 0 ? v.rating : null,
          ratingCount: Number.isFinite(v.totalRatings) ? v.totalRatings : 0,
          distance: getFormattedDistance(v, userCoords),
          address: v.address,
          location: v.location,
          minimumOrder:
            Number.isFinite(v.minimumOrderAmount) && v.minimumOrderAmount > 0
              ? `Min ₹${v.minimumOrderAmount}`
              : null,
          time: Number.isFinite(v.averagePreparationTime) && v.averagePreparationTime > 0
            ? `${v.averagePreparationTime} min`
            : null,
          availability:
            typeof v.isOnline === 'boolean'
              ? v.isOnline
                ? 'Open'
                : 'Closed'
              : 'Status unavailable',
          promoted: v.isTop === true || v.isPromoted === true,
        }));

        if (pageNum === 1) {
          setVendors(formatted);
        } else {
          setVendors(prev => [...prev, ...formatted]);
        }

        setTotalPages(pagination.pages || 1);
        setPage(pageNum);
      } catch (error) {
        if (requestId !== requestSequence.current || controller.signal.aborted) {
          return;
        }
        console.error('Failed to fetch vendors:', error);
        Alert.alert('Notice', 'Unable to fetch nearby restaurants right now.');
      } finally {
        if (requestId === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      hasValidCoords,
      latitude,
      longitude,
      onlyTop,
      serviceabilityParams,
      sortBy,
    ],
  );

  useEffect(() => {
    fetchVendors(1);
    return () => {
      requestSequence.current += 1;
      requestController.current?.abort();
    };
  }, [fetchVendors]);

  const handleRefresh = () => {
    fetchVendors(1, true);
  };

  const handleLoadMore = () => {
    if (page < totalPages && !loading && !refreshing) {
      fetchVendors(page + 1);
    }
  };

  const filteredVendors = useMemo(() => {
    if (!debouncedQuery.trim()) return vendors;
    const q = debouncedQuery.toLowerCase();
    return vendors.filter(
      v =>
        v.name?.toLowerCase().includes(q) ||
        v.categoryLabel?.toLowerCase().includes(q),
    );
  }, [vendors, debouncedQuery]);

  const renderVendor = ({ item, index }) => {
    const imageKey = `${item.id}:${item.image}`;
    const showImage = item.image && !failedImageKeys[imageKey];
    const openDetails = () => {
      const params = getVendorDetailParams(item);
      if (!params) {
        Alert.alert(
          'Restaurant unavailable',
          'This listing does not contain a valid restaurant ID. Refresh the list and try again.',
        );
        return;
      }
      navigation.navigate('VendorDetail', params);
    };

    return (
      <StaggeredItem index={index} stepMs={45} distance={14}>
        <ScalePressable
          scaleTo={0.975}
          style={styles.vendorCard}
          onPress={openDetails}
        >
      <View
        style={[
          styles.vendorImage,
          !showImage && styles.vendorImagePlaceholder,
        ]}
      >
        {showImage ? (
          <ImageBackground
            source={{ uri: item.image }}
            style={StyleSheet.absoluteFillObject}
            imageStyle={styles.vendorImageStyle}
            onError={() =>
              setFailedImageKeys(previous => ({
                ...previous,
                [imageKey]: true,
              }))
            }
          >
            <LinearGradient
              colors={['rgba(0,0,0,0.3)', 'transparent', 'rgba(0,0,0,0.7)']}
              style={styles.imageGradient}
            />
          </ImageBackground>
        ) : (
          <Ionicons
            name="restaurant-outline"
            size={42}
            color={COLORS.primary}
            style={styles.vendorImageFallbackIcon}
          />
        )}

        {item.promoted && (
          <View style={styles.promotedBadge}>
            <Ionicons name="sparkles" size={10} color="#FFFFFF" />
            <AppText style={styles.promotedText}>FEATURED</AppText>
          </View>
        )}

        <View style={styles.topRightPills}>
          <View style={styles.availabilityPill}>
            <View
              style={[
                styles.availDot,
                item.availability === 'Closed' && styles.closedDot,
                item.availability === 'Status unavailable' &&
                  styles.unknownAvailabilityDot,
              ]}
            />
            <AppText style={styles.availabilityText}>{item.availability}</AppText>
          </View>
        </View>

        <View style={styles.imageBottomRow}>
          {item.time ? (
            <View style={styles.deliveryPill}>
              <Ionicons name="bicycle" size={12} color="#FFFFFF" />
              <AppText style={styles.deliveryPillText}>{item.time}</AppText>
            </View>
          ) : null}
          {item.distance ? (
            <View style={styles.distancePill}>
              <Ionicons name="navigate-outline" size={12} color="#FFFFFF" />
              <AppText style={styles.deliveryPillText}>{item.distance}</AppText>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.vendorBody}>
        <View style={styles.vendorHeadingRow}>
          <View style={styles.vendorTitleWrapper}>
            <AppText numberOfLines={1} style={styles.vendorName}>
              {item.name}
            </AppText>
            {item.categoryLabel ? (
              <AppText numberOfLines={1} style={styles.vendorCuisine}>
                {item.categoryLabel}
              </AppText>
            ) : null}
          </View>
          <RatingBadge rating={item.rating} reviewsCount={item.ratingCount} />
        </View>

        <View style={styles.vendorFooterRow}>
          <AppText style={styles.minOrderText}>{item.minimumOrder}</AppText>
          <View style={styles.exploreAction}>
            <AppText style={styles.exploreActionText}>View Menu</AppText>
            <Ionicons name="arrow-forward" size={13} color={COLORS.primary} />
          </View>
        </View>
      </View>
        </ScalePressable>
      </StaggeredItem>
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
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.title} />
        </TouchableOpacity>
        <AppText style={styles.headerTitle}>
          {onlyTop ? 'Top Food Spots' : 'Nearby Restaurants'}
        </AppText>
        <View style={{ width: 38 }} />
      </View>

      {/* Search & Sort Controls */}
      <View style={styles.controls}>
        <View style={styles.searchWrapper}>
          <Ionicons name="search" size={16} color={COLORS.muted} />
          <AppTextInput
            style={styles.searchInput}
            placeholder={
              onlyTop
                ? 'Search featured restaurants...'
                : 'Search restaurants or types...'
            }
            placeholderTextColor={COLORS.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color={COLORS.muted} />
            </Pressable>
          )}
        </View>

        <TouchableOpacity
          style={styles.sortButton}
          onPress={() =>
            setSortBy(prev => (prev === 'distance' ? 'rating' : 'distance'))
          }
          activeOpacity={0.7}
        >
          <Ionicons
            name={sortBy === 'distance' ? 'swap-vertical' : 'star'}
            size={14}
            color={COLORS.primary}
          />
          <AppText style={styles.sortButtonText}>
            {sortBy === 'distance' ? 'Distance' : 'Rating'}
          </AppText>
        </TouchableOpacity>
      </View>

      {/* List */}
      <FlatList
        data={filteredVendors}
        keyExtractor={item => item.id}
        renderItem={renderVendor}
        contentContainerStyle={styles.listContent}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.3}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
        ListFooterComponent={
          loading && vendors.length > 0 ? (
            <ActivityIndicator
              style={{ marginVertical: 20 }}
              color={COLORS.primary}
            />
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loaderWrap}>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <AppText style={styles.loaderText}>
                {onlyTop
                  ? 'Finding featured restaurants...'
                  : 'Discovering restaurants...'}
              </AppText>
            </View>
          ) : (
            <EmptyState
              icon="restaurant-outline"
              title={
                searchQuery
                  ? 'No matching restaurants'
                  : onlyTop
                  ? 'No featured restaurants nearby'
                  : 'No restaurants nearby'
              }
              subtitle={
                searchQuery
                  ? 'Try searching with a different cuisine or name'
                  : onlyTop
                  ? 'No admin-featured restaurants are serving this location right now.'
                  : 'We could not find restaurants within delivery range'
              }
              actionLabel="Reset Search"
              onAction={() => setSearchQuery('')}
            />
          )
        }
      />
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
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: COLORS.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: COLORS.title,
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 10,
      backgroundColor: COLORS.background,
    },
    searchWrapper: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: 16,
      paddingHorizontal: 12,
      height: 46,
      gap: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 13,
      color: COLORS.title,
      padding: 0,
    },
    sortButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      height: 46,
      borderRadius: 16,
      backgroundColor: COLORS.primaryLight,
    },
    sortButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    listContent: {
      padding: 16,
      gap: 16,
    },
    vendorCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 22,
      overflow: 'hidden',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    vendorPressed: {
      transform: [{ scale: 0.985 }],
      opacity: 0.95,
    },
    vendorImage: {
      width: '100%',
      height: 184,
      justifyContent: 'space-between',
      padding: 12,
    },
    vendorImagePlaceholder: {
      alignItems: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    vendorImageFallbackIcon: {
      position: 'absolute',
      alignSelf: 'center',
      top: '35%',
    },
    vendorImageStyle: {
      resizeMode: 'cover',
    },
    imageGradient: {
      ...StyleSheet.absoluteFillObject,
    },
    promotedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(0,0,0,0.65)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    promotedText: {
      color: '#FFFFFF',
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 0.6,
    },
    topRightPills: {
      position: 'absolute',
      top: 12,
      right: 12,
    },
    availabilityPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: 'rgba(0,0,0,0.6)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    availDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#4ADE80',
    },
    closedDot: {
      backgroundColor: '#F87171',
    },
    unknownAvailabilityDot: {
      backgroundColor: COLORS.muted,
    },
    availabilityText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '700',
    },
    imageBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    deliveryPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(0,0,0,0.65)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    distancePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(0,0,0,0.65)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    deliveryPillText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '600',
    },
    vendorBody: {
      padding: 14,
      gap: 10,
    },
    vendorHeadingRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    vendorTitleWrapper: {
      flex: 1,
    },
    vendorName: {
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.title,
    },
    vendorCuisine: {
      fontSize: 12,
      color: COLORS.muted,
      marginTop: 2,
    },
    vendorFooterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      paddingTop: 10,
    },
    minOrderText: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
    },
    exploreAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    exploreActionText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    loaderWrap: {
      paddingVertical: 60,
      alignItems: 'center',
      gap: 12,
    },
    loaderText: {
      fontSize: 14,
      color: COLORS.muted,
      fontWeight: '500',
    },
  });
