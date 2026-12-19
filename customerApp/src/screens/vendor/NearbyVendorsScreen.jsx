import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, {
  useMemo,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  View,
  FlatList,
  ScrollView,
  Pressable,
  Image,
  ImageBackground,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { getNearbyVendors } from '../../api/vendorApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import RatingBadge from '../../components/RatingBadge';
import EmptyState from '../../components/EmptyState';
import { SkeletonCard } from '../../components/common/SkeletonBox';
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

const FILTER_CHIPS = [
  { id: 'nearest', label: 'Nearest First', icon: 'navigate' },
  { id: 'rating', label: 'Top Rated', icon: 'star' },
  { id: 'open', label: 'Open Now', icon: 'checkmark-circle' },
  { id: 'featured', label: 'Featured', icon: 'sparkles' },
];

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
  const [activeFilter, setActiveFilter] = useState('nearest');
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

        if (
          requestId !== requestSequence.current ||
          controller.signal.aborted
        ) {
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
          time:
            Number.isFinite(v.averagePreparationTime) &&
            v.averagePreparationTime > 0
              ? `${v.averagePreparationTime} mins`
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
        if (
          requestId !== requestSequence.current ||
          controller.signal.aborted
        ) {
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

  const handleChipPress = chipId => {
    setActiveFilter(chipId);
    if (chipId === 'rating' && sortBy !== 'rating') {
      setSortBy('rating');
    } else if (chipId === 'nearest' && sortBy !== 'distance') {
      setSortBy('distance');
    }
  };

  const filteredVendors = useMemo(() => {
    let list = vendors;

    if (activeFilter === 'open') {
      list = list.filter(v => v.availability === 'Open');
    } else if (activeFilter === 'featured') {
      list = list.filter(v => v.promoted);
    }

    if (!debouncedQuery.trim()) return list;
    const q = debouncedQuery.toLowerCase();
    return list.filter(
      v =>
        v.name?.toLowerCase().includes(q) ||
        v.categoryLabel?.toLowerCase().includes(q),
    );
  }, [vendors, activeFilter, debouncedQuery]);

  const renderVendor = ({ item, index }) => {
    const imageKey = `${item.id}:${item.image}`;
    const showImage = item.image && !failedImageKeys[imageKey];
    const isClosed = item.availability === 'Closed';
    const isOpen = item.availability === 'Open';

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

    // #1 Spotlight Restaurant Hero Card
    if (index === 0 && !debouncedQuery.trim() && activeFilter === 'nearest') {
      return (
        <StaggeredItem index={index} stepMs={45} distance={14}>
          <ScalePressable
            scaleTo={0.98}
            style={[styles.heroCard, isClosed && styles.cardClosed]}
            onPress={openDetails}
          >
            <View
              style={[
                styles.heroImageBox,
                !showImage && styles.vendorImagePlaceholder,
              ]}
            >
              {showImage ? (
                <ImageBackground
                  source={{ uri: item.image }}
                  style={StyleSheet.absoluteFillObject}
                  imageStyle={styles.vendorImageStyle}
                  onError={() =>
                    setFailedImageKeys(prev => ({ ...prev, [imageKey]: true }))
                  }
                >
                  <LinearGradient
                    colors={[
                      'rgba(0,0,0,0.4)',
                      'rgba(0,0,0,0.06)',
                      'rgba(0,0,0,0.78)',
                    ]}
                    style={StyleSheet.absoluteFillObject}
                  />
                </ImageBackground>
              ) : (
                <Ionicons
                  name="restaurant"
                  size={40}
                  color={COLORS.primary}
                  style={styles.fallbackCenterIcon}
                />
              )}

              {/* Top Overlay Row */}
              <View style={styles.heroTopRow}>
                <View style={styles.spotlightBadge}>
                  <Ionicons name="sparkles" size={11} color="#FFF" />
                  <AppText style={styles.spotlightBadgeText}>
                    {item.promoted ? 'FEATURED SPOT' : 'CLOSEST KITCHEN'}
                  </AppText>
                </View>

                <View
                  style={[
                    styles.heroStatusPill,
                    isClosed && styles.heroStatusPillClosed,
                  ]}
                >
                  <View
                    style={[
                      styles.availDot,
                      isClosed && styles.closedDot,
                      !isOpen && !isClosed && styles.unknownAvailabilityDot,
                    ]}
                  />
                  <AppText style={styles.heroStatusText}>
                    {item.availability}
                  </AppText>
                </View>
              </View>

              {/* Bottom Overlay Info */}
              <View style={styles.heroOverlayBottom}>
                <View style={styles.heroTitleRow}>
                  <AppText numberOfLines={1} style={styles.heroVendorName}>
                    {item.name}
                  </AppText>
                  <RatingBadge
                    rating={item.rating}
                    reviewsCount={item.ratingCount}
                  />
                </View>

                <View style={styles.heroMetaRow}>
                  {item.categoryLabel ? (
                    <AppText numberOfLines={1} style={styles.heroCuisineText}>
                      {item.categoryLabel}
                    </AppText>
                  ) : null}

                  <View style={styles.heroChipsGroup}>
                    {item.time ? (
                      <View style={styles.heroGlassChip}>
                        <Ionicons name="time-outline" size={11} color="#FFF" />
                        <AppText style={styles.heroGlassText}>
                          {item.time}
                        </AppText>
                      </View>
                    ) : null}
                    {item.distance ? (
                      <View style={styles.heroGlassChip}>
                        <Ionicons
                          name="navigate-outline"
                          size={11}
                          color="#FFF"
                        />
                        <AppText style={styles.heroGlassText}>
                          {item.distance}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            </View>

            {/* Bottom Action Strip */}
            <View style={styles.heroFooterStrip}>
              <View style={styles.heroFooterLeft}>
                <Ionicons
                  name="bag-check-outline"
                  size={14}
                  color={COLORS.muted}
                />
                <AppText style={styles.heroMinOrderText}>
                  {item.minimumOrder || 'No minimum order'}
                </AppText>
              </View>

              <View style={styles.heroMenuBtn}>
                <AppText style={styles.heroMenuBtnText}>Explore Menu</AppText>
                <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />
              </View>
            </View>
          </ScalePressable>
        </StaggeredItem>
      );
    }

    // Sleek Gourmet Horizontal Restaurant Card
    return (
      <StaggeredItem index={index} stepMs={40} distance={12}>
        <ScalePressable
          scaleTo={0.98}
          style={[styles.vendorCard, isClosed && styles.cardClosed]}
          onPress={openDetails}
        >
          {/* Left Cover Thumbnail */}
          <View
            style={[
              styles.thumbContainer,
              !showImage && styles.vendorImagePlaceholder,
            ]}
          >
            {showImage ? (
              <>
                <Image
                  source={{ uri: item.image }}
                  style={styles.thumbImage}
                  onError={() =>
                    setFailedImageKeys(prev => ({ ...prev, [imageKey]: true }))
                  }
                />
                <LinearGradient
                  colors={[
                    'rgba(0,0,0,0.28)',
                    'transparent',
                    'rgba(0,0,0,0.68)',
                  ]}
                  style={StyleSheet.absoluteFillObject}
                />
              </>
            ) : (
              <Ionicons
                name="restaurant-outline"
                size={28}
                color={COLORS.primary}
              />
            )}

            {/* Top Left Featured Tag */}
            {item.promoted ? (
              <View style={styles.thumbPromotedBadge}>
                <Ionicons name="sparkles" size={9} color="#FFF" />
                <AppText style={styles.thumbPromotedText}>TOP</AppText>
              </View>
            ) : null}

            {/* Bottom Overlay Time/Distance Badge */}
            {item.time || item.distance ? (
              <View style={styles.thumbBottomBadge}>
                <AppText numberOfLines={1} style={styles.thumbBottomText}>
                  {item.time || item.distance}
                </AppText>
              </View>
            ) : null}
          </View>

          {/* Right Restaurant Details */}
          <View style={styles.cardBody}>
            {/* Top Row: Name + Rating */}
            <View style={styles.cardHeaderRow}>
              <AppText numberOfLines={1} style={styles.vendorName}>
                {item.name}
              </AppText>
              <RatingBadge
                rating={item.rating}
                reviewsCount={item.ratingCount}
              />
            </View>

            {/* Cuisine Subtitle */}
            {item.categoryLabel ? (
              <AppText numberOfLines={1} style={styles.vendorCuisine}>
                {item.categoryLabel}
              </AppText>
            ) : null}

            {/* Middle Meta Pills: Status + Distance */}
            <View style={styles.metaPillsRow}>
              <View
                style={[
                  styles.statusChip,
                  isOpen
                    ? styles.statusChipOpen
                    : isClosed
                    ? styles.statusChipClosed
                    : styles.statusChipNeutral,
                ]}
              >
                <View
                  style={[
                    styles.availDot,
                    isClosed && styles.closedDot,
                    !isOpen && !isClosed && styles.unknownAvailabilityDot,
                  ]}
                />
                <AppText
                  style={[
                    styles.statusChipText,
                    isOpen
                      ? styles.statusTextOpen
                      : isClosed
                      ? styles.statusTextClosed
                      : styles.statusTextNeutral,
                  ]}
                >
                  {item.availability}
                </AppText>
              </View>

              {item.distance ? (
                <View style={styles.distanceChip}>
                  <Ionicons
                    name="location-outline"
                    size={11}
                    color={COLORS.muted}
                  />
                  <AppText style={styles.distanceChipText}>
                    {item.distance}
                  </AppText>
                </View>
              ) : null}
            </View>

            {/* Bottom Divider + Min Order + View Menu */}
            <View style={styles.cardFooterRow}>
              <AppText numberOfLines={1} style={styles.minOrderText}>
                {item.minimumOrder || 'No min order'}
              </AppText>

              <View style={styles.exploreAction}>
                <AppText style={styles.exploreActionText}>View Menu</AppText>
                <Ionicons
                  name="chevron-forward"
                  size={13}
                  color={COLORS.primary}
                />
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
        {/* Navigation & Title Bar */}
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            activeOpacity={0.75}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.title} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <View style={styles.headerTitleRow}>
              <AppText style={styles.headerTitle}>
                {onlyTop ? 'Top Food Spots' : 'Nearby Restaurants'}
              </AppText>
              {onlyTop ? (
                <View style={styles.topBadgePill}>
                  <Ionicons name="sparkles" size={10} color="#FFF" />
                  <AppText style={styles.topBadgeText}>CURATED</AppText>
                </View>
              ) : null}
            </View>
            <AppText style={styles.headerSubtitle}>
              {onlyTop
                ? 'Handpicked kitchens with top ratings near you'
                : 'Freshly cooked meals from kitchens around you'}
            </AppText>
          </View>

          {filteredVendors.length > 0 ? (
            <View style={styles.countPill}>
              <AppText style={styles.countPillText}>
                {filteredVendors.length}
              </AppText>
            </View>
          ) : null}
        </View>

        {/* Sleek Search Bar */}
        <View style={styles.searchBarRow}>
          <View style={styles.searchWrapper}>
            <Ionicons name="search" size={17} color={COLORS.primary} />
            <AppTextInput
              style={styles.searchInput}
              placeholder={
                onlyTop
                  ? 'Search featured kitchens or cuisines...'
                  : 'Search restaurants, biryani, thali...'
              }
              placeholderTextColor={COLORS.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={COLORS.muted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Horizontal Quick Filter / Sort Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScrollContent}
        >
          {FILTER_CHIPS.map(chip => {
            const isSelected = activeFilter === chip.id;
            return (
              <TouchableOpacity
                key={chip.id}
                onPress={() => handleChipPress(chip.id)}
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

      {/* Vendors Feed */}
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
            <View style={{ gap: 14, paddingTop: 6 }}>
              {[0, 1, 2, 3].map(item => (
                <SkeletonCard key={item} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon="restaurant-outline"
              title={
                searchQuery || activeFilter !== 'nearest'
                  ? 'No matching restaurants'
                  : onlyTop
                  ? 'No featured restaurants nearby'
                  : 'No restaurants nearby'
              }
              subtitle={
                searchQuery || activeFilter !== 'nearest'
                  ? 'Try clearing your search or switching filter tabs'
                  : onlyTop
                  ? 'No admin-featured restaurants are serving this location right now.'
                  : 'We could not find restaurants within delivery range'
              }
              actionLabel="Reset Filters"
              onAction={() => {
                setSearchQuery('');
                setActiveFilter('nearest');
                setSortBy('distance');
              }}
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
    backBtn: {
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
    topBadgePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: 7,
    },
    topBadgeText: {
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
    searchBarRow: {
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    searchWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: 15,
      paddingHorizontal: 13,
      height: 44,
      gap: 9,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.18 : 0.04,
      shadowRadius: 6,
      elevation: 2,
    },
    searchInput: {
      flex: 1,
      fontSize: 13.5,
      color: COLORS.title,
      padding: 0,
    },
    chipsScrollContent: {
      paddingHorizontal: 16,
      paddingTop: 11,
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
      paddingBottom: 40,
      gap: 14,
    },
    cardClosed: {
      opacity: 0.72,
    },

    /* #1 Spotlight Hero Card */
    heroCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 22,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: isDark ? 0.28 : 0.08,
      shadowRadius: 12,
      elevation: 4,
    },
    heroImageBox: {
      width: '100%',
      height: 176,
      justifyContent: 'space-between',
      padding: 13,
      backgroundColor: COLORS.surfaceSubtle,
    },
    fallbackCenterIcon: {
      position: 'absolute',
      alignSelf: 'center',
      top: '36%',
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    spotlightBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
    },
    spotlightBadgeText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.4,
    },
    heroStatusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: 'rgba(15, 23, 42, 0.72)',
      paddingHorizontal: 9,
      paddingVertical: 4.5,
      borderRadius: 12,
    },
    heroStatusPillClosed: {
      backgroundColor: 'rgba(127, 29, 29, 0.8)',
    },
    heroStatusText: {
      color: '#FFFFFF',
      fontSize: 10.5,
      fontWeight: '800',
    },
    heroOverlayBottom: {
      gap: 5,
    },
    heroTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    heroVendorName: {
      flex: 1,
      fontSize: 19,
      fontWeight: '900',
      color: '#FFFFFF',
      letterSpacing: -0.3,
    },
    heroMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    heroCuisineText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.88)',
    },
    heroChipsGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    heroGlassChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(255,255,255,0.2)',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 7,
    },
    heroGlassText: {
      color: '#FFFFFF',
      fontSize: 10.5,
      fontWeight: '700',
    },
    heroFooterStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 11,
      backgroundColor: COLORS.surface,
    },
    heroFooterLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    heroMinOrderText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.muted,
    },
    heroMenuBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 12,
      paddingVertical: 6.5,
      borderRadius: 10,
    },
    heroMenuBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },

    /* Gourmet Horizontal Restaurant Card */
    vendorCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: 20,
      padding: 11,
      gap: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)',
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.22 : 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    thumbContainer: {
      width: 110,
      height: 122,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: COLORS.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    vendorImagePlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    vendorImageStyle: {
      resizeMode: 'cover',
    },
    thumbImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    thumbPromotedBadge: {
      position: 'absolute',
      top: 7,
      left: 7,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      borderRadius: 6,
    },
    thumbPromotedText: {
      color: '#FFFFFF',
      fontSize: 8.5,
      fontWeight: '900',
      letterSpacing: 0.4,
    },
    thumbBottomBadge: {
      position: 'absolute',
      bottom: 6,
      left: 6,
      right: 6,
      backgroundColor: 'rgba(0,0,0,0.68)',
      paddingVertical: 3,
      paddingHorizontal: 6,
      borderRadius: 7,
      alignItems: 'center',
    },
    thumbBottomText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '800',
    },
    cardBody: {
      flex: 1,
      minHeight: 118,
      justifyContent: 'space-between',
      paddingVertical: 2,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    vendorName: {
      flex: 1,
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.title,
      letterSpacing: -0.2,
    },
    vendorCuisine: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
      marginTop: 2,
    },
    metaPillsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 8,
    },
    statusChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 8,
    },
    statusChipOpen: {
      backgroundColor: isDark
        ? 'rgba(34, 197, 94, 0.16)'
        : 'rgba(22, 163, 74, 0.1)',
    },
    statusChipClosed: {
      backgroundColor: isDark
        ? 'rgba(239, 68, 68, 0.16)'
        : 'rgba(220, 38, 38, 0.1)',
    },
    statusChipNeutral: {
      backgroundColor: COLORS.surfaceSubtle,
    },
    availDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#22C55E',
    },
    closedDot: {
      backgroundColor: '#EF4444',
    },
    unknownAvailabilityDot: {
      backgroundColor: COLORS.muted,
    },
    statusChipText: {
      fontSize: 10.5,
      fontWeight: '800',
    },
    statusTextOpen: {
      color: isDark ? '#4ADE80' : '#15803D',
    },
    statusTextClosed: {
      color: isDark ? '#F87171' : '#B91C1C',
    },
    statusTextNeutral: {
      color: COLORS.muted,
    },
    distanceChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.surfaceSubtle,
      paddingHorizontal: 7,
      paddingVertical: 3.5,
      borderRadius: 8,
    },
    distanceChipText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.muted,
    },
    cardFooterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      paddingTop: 8,
      marginTop: 10,
    },
    minOrderText: {
      fontSize: 11.5,
      color: COLORS.muted,
      fontWeight: '600',
      flexShrink: 1,
    },
    exploreAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    exploreActionText: {
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.primary,
    },
  });
