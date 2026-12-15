import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, View, StyleSheet, FlatList, Image, Pressable, ActivityIndicator, RefreshControl, StatusBar, TouchableOpacity } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import {
  getNearbyTiffinHouses,
  TIFFIN_HOUSE_SEARCH_RADIUS_KM,
} from '../../api/vendorApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppUI } from '../../context/AppUIContext';
import RatingBadge from '../../components/RatingBadge';
import EmptyState from '../../components/EmptyState';
import {
  ScalePressable,
  StaggeredItem,
} from '../../components/common/MotionPrimitives';
import { getFormattedDistance } from '../../utils/distanceUtils';
import { SOCKET_BASE } from '../../config/api';
import { getVendorDetailParams } from '../../utils/vendorNavigation';

const PAGE_SIZE = 20;

const STATIC_BASE = SOCKET_BASE || 'http://192.168.2.137:9000';

function TiffinHouseImage({ uri, styles, color }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.cardImage, styles.imagePlaceholder]}>
        <Ionicons name="home-outline" size={42} color={color} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={styles.cardImage}
      onError={() => setFailed(true)}
    />
  );
}

const buildImageUrl = path => {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${STATIC_BASE}${cleanPath}`;
};

export default function TiffinHousesListScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const { isAddressReady, locationCoords } = useAppUI();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);

  const lat = isAddressReady
    ? locationCoords?.lat
    : route.params?.lat ?? locationCoords?.lat;
  const lng = isAddressReady
    ? locationCoords?.lng
    : route.params?.lng ?? locationCoords?.lng;

  const [tiffinHouses, setTiffinHouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const requestSequence = useRef(0);
  const loadingMoreRef = useRef(false);
  const previousQuery = useRef('');

  const latitude = Number(lat);
  const longitude = Number(lng);
  const hasValidCoords =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;

  const fetchTiffinHouses = useCallback(
    async (requestedLatitude, requestedLongitude, requestedPage = 1) => {
      const requestId = ++requestSequence.current;
      if (requestedPage === 1) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setPage(1);
        setHasMore(false);
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const params = {
          lat: requestedLatitude,
          lng: requestedLongitude,
          radius: TIFFIN_HOUSE_SEARCH_RADIUS_KM,
          sortBy: 'distance',
          page: requestedPage,
          limit: PAGE_SIZE,
        };
        if (debouncedSearchQuery) params.q = debouncedSearchQuery;

        const response = await getNearbyTiffinHouses(params);
        if (requestId !== requestSequence.current) return;
        const vendors = response?.data?.vendors || [];
        const userCoords = {
          lat: requestedLatitude,
          lng: requestedLongitude,
        };
        const formatted = vendors.map(v => ({
          id: v._id || v.id,
          name: v.businessName || v.name || 'Tiffin House',
          cuisine: v.businessType || 'Tiffin House',
          image: buildImageUrl(v.profileImage || v.image),
          rating:
            Number.isFinite(v.rating) && v.rating > 0 ? v.rating : null,
          ratingCount: Number.isFinite(v.totalRatings) ? v.totalRatings : 0,
          distance: getFormattedDistance(v, userCoords),
          address: v.address,
          location: v.location,
          availableMeals: Number(v.availableMeals) || 0,
          startingPrice: Number.isFinite(v.startingPrice)
            ? v.startingPrice
            : null,
        }));

        setTiffinHouses(previous => {
          if (requestedPage === 1) return formatted;
          const unique = new Map(previous.map(item => [item.id, item]));
          formatted.forEach(item => unique.set(item.id, item));
          return [...unique.values()];
        });
        setPage(requestedPage);
        setHasMore(
          response?.data?.pagination?.hasMore ?? formatted.length === PAGE_SIZE,
        );
      } catch (err) {
        console.error('Error fetching tiffin houses:', err);
        if (requestId === requestSequence.current) {
          setError(
            err?.response
              ? 'Unable to load Tiffin Houses for this location.'
              : 'Connection problem. Check your internet and try again.',
          );
        }
      } finally {
        if (requestId === requestSequence.current) {
          setLoading(false);
          setLoadingMore(false);
          loadingMoreRef.current = false;
          setRefreshing(false);
        }
      }
    },
    [debouncedSearchQuery],
  );

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedSearchQuery(searchQuery.trim()),
      350,
    );
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!loading) {
      setShowSkeleton(false);
      return undefined;
    }
    const timer = setTimeout(() => setShowSkeleton(true), 250);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (hasValidCoords) {
      if (previousQuery.current !== debouncedSearchQuery) {
        setTiffinHouses([]);
        previousQuery.current = debouncedSearchQuery;
      }
      fetchTiffinHouses(latitude, longitude);
    } else {
      requestSequence.current += 1;
      setLoading(false);
      setError('Choose a valid delivery location to find nearby Tiffin Houses.');
    }
  }, [debouncedSearchQuery, fetchTiffinHouses, hasValidCoords, latitude, longitude]);

  const onRefresh = () => {
    if (!hasValidCoords) return;
    loadingMoreRef.current = false;
    setRefreshing(true);
    fetchTiffinHouses(latitude, longitude);
  };

  const loadMore = () => {
    if (
      !hasValidCoords ||
      !hasMore ||
      loading ||
      refreshing ||
      error ||
      loadingMoreRef.current
    ) {
      return;
    }
    loadingMoreRef.current = true;
    fetchTiffinHouses(latitude, longitude, page + 1);
  };

  const handleSearch = text => setSearchQuery(text);

  const filteredData = useMemo(() => tiffinHouses, [tiffinHouses]);

  const renderItem = ({ item, index }) => {
    const openDetails = () => {
      const params = getVendorDetailParams(item, 'tiffinHouse');
      if (!params) {
        Alert.alert(
          'Tiffin House unavailable',
          'This listing does not contain a valid provider ID. Refresh the list and try again.',
        );
        return;
      }
      navigation.navigate('VendorDetail', params);
    };

    return (
      <StaggeredItem index={index} stepMs={45} distance={14}>
        <ScalePressable
          scaleTo={0.975}
          style={styles.card}
          onPress={openDetails}
        >
      <View style={styles.imageWrap}>
        <TiffinHouseImage uri={item.image} styles={styles} color={COLORS.primary} />
        <View style={styles.homelyBadge}>
        <Ionicons name="home-outline" size={12} color="#FFFFFF" />
        <AppText style={styles.homelyBadgeText}>HOME-STYLE</AppText>
        </View>
        <View style={styles.etaPill}>
          <Ionicons name="time-outline" size={12} color="#FFFFFF" />
          <AppText style={styles.etaText}>
            {item.availableMeals} meals available
          </AppText>
        </View>
      </View>

      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <View style={styles.nameCol}>
            <AppText style={styles.cardName} numberOfLines={1}>
              {item.name}
            </AppText>
            <AppText style={styles.cardCuisine} numberOfLines={1}>
              {item.cuisine}
            </AppText>
          </View>
          {item.rating ? (
            <RatingBadge
              rating={item.rating}
              reviewsCount={item.ratingCount}
            />
          ) : null}
        </View>

        <View style={styles.cardMetaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="navigate-outline" size={13} color={COLORS.muted} />
            <AppText style={styles.metaText}>{item.distance}</AppText>
          </View>
          <View style={styles.metaDot} />
          <View style={styles.metaItem}>
            <Ionicons name="shield-checkmark" size={13} color={COLORS.success} />
            <AppText style={[styles.metaText, { color: COLORS.success }]}>
              Approved
            </AppText>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <AppText style={styles.dailyMealTag}>
            {Number.isFinite(item.startingPrice)
              ? `From ₹${item.startingPrice.toLocaleString('en-IN')}`
              : 'Tiffin meals'}
          </AppText>
          <View style={styles.viewMenuBtn}>
            <AppText style={styles.viewMenuText}>View Menu</AppText>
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
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.title} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle}>Tiffin Houses</AppText>
          <AppText style={styles.headerSubtitle}>
            Fresh, wholesome home-style meals
          </AppText>
        </View>
        <View style={{ width: 38 }} />
      </View>

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={COLORS.muted} />
        <AppTextInput
          style={styles.searchInput}
          placeholder="Search Tiffin Houses..."
          placeholderTextColor={COLORS.muted}
          value={searchQuery}
          onChangeText={handleSearch}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => handleSearch('')}>
            <Ionicons name="close-circle" size={18} color={COLORS.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* List */}
      <FlatList
        data={filteredData}
        keyExtractor={item => item.id.toString()}
        renderItem={renderItem}
        onEndReached={loadMore}
        onEndReachedThreshold={0.35}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          error && tiffinHouses.length > 0 ? (
            <Pressable onPress={onRefresh} style={styles.inlineError}>
              <AppText style={styles.inlineErrorText}>{error} Tap to retry.</AppText>
            </Pressable>
          ) : null
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator
              style={styles.footerLoader}
              color={COLORS.primary}
            />
          ) : null
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
        ListEmptyComponent={
          loading ? (
            showSkeleton ? (
              <View style={styles.skeletonList}>
                {[0, 1, 2].map(item => (
                  <View key={item} style={styles.skeletonCard}>
                    <View style={styles.skeletonImage} />
                    <View style={styles.skeletonTextBlock}>
                      <View style={styles.skeletonLine} />
                      <View style={styles.skeletonShortLine} />
                      <View style={styles.skeletonShortLine} />
                    </View>
                  </View>
                ))}
              </View>
            ) : null
          ) : error ? (
            <EmptyState
              icon="alert-circle-outline"
              title="Unable to find Tiffin Houses"
              subtitle={error}
              actionLabel={hasValidCoords ? 'Try Again' : 'Choose Location'}
              onAction={
                hasValidCoords
                  ? onRefresh
                  : () => navigation.navigate('MainTabs', { screen: 'Home' })
              }
            />
          ) : (
            <EmptyState
              icon="restaurant-outline"
              title={
                debouncedSearchQuery
                  ? 'No matching Tiffin Houses'
                  : 'No Tiffin Houses nearby'
              }
              subtitle={
                debouncedSearchQuery
                  ? 'Try searching with a different keyword.'
                  : 'No active Tiffin Houses are delivering to the selected location right now.'
              }
              actionLabel="Explore All Restaurants"
              onAction={() => navigation.navigate('MainTabs', { screen: 'Home' })}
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
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      marginHorizontal: 16,
      marginVertical: 12,
      paddingHorizontal: 14,
      height: 48,
      borderRadius: 16,
      gap: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: COLORS.title,
      padding: 0,
    },
    listContent: {
      paddingHorizontal: 18,
      paddingBottom: 36,
      gap: 18,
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
    cardPressed: {
      transform: [{ scale: 0.985 }],
      opacity: 0.95,
    },
    imageWrap: {
      width: '100%',
      height: 176,
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
    },
    cardImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    imagePlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    homelyBadge: {
      position: 'absolute',
      top: 12,
      left: 12,
      backgroundColor: 'rgba(0,0,0,0.7)',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
    },
    homelyBadgeText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '700',
    },
    etaPill: {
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
    etaText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '600',
    },
    cardContent: {
      padding: 16,
      gap: 12,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    nameCol: {
      flex: 1,
    },
    cardName: {
      fontSize: 18,
      fontWeight: '900',
      color: COLORS.title,
    },
    cardCuisine: {
      fontSize: 12,
      color: COLORS.muted,
      marginTop: 2,
    },
    cardMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    metaItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    metaText: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
    },
    metaDot: {
      width: 3,
      height: 3,
      borderRadius: 1.5,
      backgroundColor: COLORS.border,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      paddingTop: 12,
    },
    dailyMealTag: {
      fontSize: 11,
      color: COLORS.primary,
      fontWeight: '700',
    },
    viewMenuBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    viewMenuText: {
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.primary,
    },
    skeletonList: { gap: 14, paddingVertical: 16 },
    skeletonCard: {
      flexDirection: 'row',
      backgroundColor: COLORS.surface,
      borderRadius: 18,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    skeletonImage: {
      width: 112,
      height: 128,
      backgroundColor: COLORS.surfaceSubtle,
    },
    skeletonTextBlock: { flex: 1, padding: 14, gap: 12 },
    skeletonLine: {
      height: 14,
      width: '80%',
      borderRadius: 7,
      backgroundColor: COLORS.surfaceSubtle,
    },
    skeletonShortLine: {
      height: 11,
      width: '55%',
      borderRadius: 6,
      backgroundColor: COLORS.surfaceSubtle,
    },
    footerLoader: { marginVertical: 18 },
    inlineError: {
      padding: 12,
      backgroundColor: COLORS.dangerLight,
      borderRadius: 12,
      marginBottom: 12,
    },
    inlineErrorText: { color: COLORS.danger, fontSize: 12, fontWeight: '600' },
  });
