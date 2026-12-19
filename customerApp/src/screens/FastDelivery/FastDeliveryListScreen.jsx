import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  View,
  FlatList,
  ScrollView,
  Pressable,
  StyleSheet,
  StatusBar,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { getNearbyVendors } from '../../api/vendorApi';
import { buildImageUrl } from '../../utils/imageUtils';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppUI } from '../../context/AppUIContext';
import RatingBadge from '../../components/RatingBadge';
import EmptyState from '../../components/EmptyState';
import { SkeletonBox } from '../../components/common/SkeletonBox';
import {
  ScalePressable,
  StaggeredItem,
} from '../../components/common/MotionPrimitives';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import { getFormattedDistance } from '../../utils/distanceUtils';
import { getAddressServiceabilityParams } from '../../utils/locationUtils';
import { getVendorDetailParams } from '../../utils/vendorNavigation';
import formatVendorTypeLabel from '../../utils/vendorTypeLabel';

const SPEED_FILTERS = [
  { id: 'all', label: 'All Express', icon: 'flash' },
  { id: '15min', label: 'Under 15 Min', icon: 'rocket' },
  { id: '20min', label: 'Under 20 Min', icon: 'timer' },
  { id: 'rated', label: 'Top Rated', icon: 'star' },
];

export default function FastDeliveryListScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { locationCoords, selectedAddress } = useAppUI();
  const serviceabilityParams = useMemo(
    () => getAddressServiceabilityParams(selectedAddress, locationCoords),
    [locationCoords, selectedAddress],
  );
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);

  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadError, setLoadError] = useState('');

  const fetchData = useCallback(
    async (signal, isRefresh = false) => {
      if (!locationCoords) {
        setVendors([]);
        setLoadError('Choose a delivery location to find nearby kitchens.');
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setVendors([]);
      }
      setLoadError('');

      try {
        const res = await getNearbyVendors(
          {
            ...locationCoords,
            radius: 10,
            maxTime: 30,
            onlineOnly: true,
            sortBy: 'distance',
            limit: 50,
            ...serviceabilityParams,
          },
          { signal },
        );
        if (signal?.aborted) return;

        if (res.success) {
          const nearbyVendors = res.data?.vendors || [];
          const formatted = nearbyVendors.map(v => {
            const prepMinutes =
              Number.isFinite(v.averagePreparationTime) &&
              v.averagePreparationTime > 0
                ? Number(v.averagePreparationTime)
                : null;

            return {
              id: v._id || v.id,
              name: v.businessName || 'Express Kitchen',
              prepMinutes,
              time: prepMinutes ? `${prepMinutes} min` : null,
              rating:
                Number.isFinite(v.rating) && v.rating > 0 ? v.rating : null,
              ratingCount:
                Number.isFinite(v.totalRatings) && v.totalRatings > 0
                  ? v.totalRatings
                  : null,
              cuisine:
                formatVendorTypeLabel(v.businessType) || v.businessType || null,
              image: v.profileImage
                ? buildImageUrl(v.profileImage)
                : v.coverImage
                ? buildImageUrl(v.coverImage)
                : null,
              distance: getFormattedDistance(v, locationCoords),
              address: v.address,
              location: v.location,
            };
          });
          setVendors(formatted);
        } else {
          setLoadError('Could not load nearby kitchens. Please retry.');
        }
      } catch (error) {
        if (signal?.aborted || error.code === 'ERR_CANCELED') return;
        console.warn('Fast delivery fetch error:', error);
        setLoadError(
          'Could not load nearby kitchens. Check your connection and retry.',
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [locationCoords, serviceabilityParams],
  );

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      fetchData(controller.signal, false);
      return () => controller.abort();
    }, [fetchData]),
  );

  const handleRefresh = () => {
    fetchData(undefined, true);
  };

  const filteredVendors = useMemo(() => {
    let list = vendors;

    if (activeFilter === '15min') {
      list = list.filter(v => v.prepMinutes !== null && v.prepMinutes <= 15);
    } else if (activeFilter === '20min') {
      list = list.filter(v => v.prepMinutes !== null && v.prepMinutes <= 20);
    } else if (activeFilter === 'rated') {
      list = list.filter(v => v.rating !== null && v.rating >= 4.0);
    }

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      v =>
        v.name?.toLowerCase().includes(q) ||
        v.cuisine?.toLowerCase().includes(q),
    );
  }, [vendors, activeFilter, searchQuery]);

  const renderItem = ({ item, index }) => {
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

    const isSuperFast = item.prepMinutes !== null && item.prepMinutes <= 15;

    // #1 Spotlight Express Kitchen Hero Card
    if (index === 0 && !searchQuery.trim() && activeFilter === 'all') {
      return (
        <StaggeredItem index={index} stepMs={45} distance={14}>
          <ScalePressable
            scaleTo={0.98}
            style={styles.heroCard}
            onPress={openDetails}
          >
            <View style={styles.heroImageWrap}>
              <ImageWithFallback
                uri={item.image}
                style={styles.heroImage}
                placeholderStyle={styles.imagePlaceholder}
                icon="flash"
                iconColor={COLORS.primary}
                iconSize={40}
              />
              <LinearGradient
                colors={[
                  'rgba(0,0,0,0.42)',
                  'rgba(0,0,0,0.06)',
                  'rgba(0,0,0,0.78)',
                ]}
                style={StyleSheet.absoluteFillObject}
              />

              {/* Top Row: Lightning Badge + Prep Time Pill */}
              <View style={styles.heroTopRow}>
                <View style={styles.heroLightningBadge}>
                  <Ionicons name="flash" size={11} color="#FFFFFF" />
                  <AppText style={styles.heroLightningText}>
                    FASTEST KITCHEN NEARBY
                  </AppText>
                </View>

                {item.time ? (
                  <View style={styles.heroTimePill}>
                    <Ionicons name="timer-outline" size={12} color="#FBBF24" />
                    <AppText style={styles.heroTimeText}>{item.time}</AppText>
                  </View>
                ) : null}
              </View>

              {/* Bottom Overlay Kitchen Details */}
              <View style={styles.heroBottomOverlay}>
                <View style={styles.heroTitleRow}>
                  <AppText style={styles.heroName} numberOfLines={1}>
                    {item.name}
                  </AppText>
                  <RatingBadge rating={item.rating} count={item.ratingCount} />
                </View>

                <View style={styles.heroMetaLine}>
                  {item.cuisine ? (
                    <AppText style={styles.heroCuisine} numberOfLines={1}>
                      {item.cuisine}
                    </AppText>
                  ) : null}

                  {item.distance ? (
                    <View style={styles.heroDistanceChip}>
                      <Ionicons
                        name="navigate-outline"
                        size={11}
                        color="#FFFFFF"
                      />
                      <AppText style={styles.heroDistanceText}>
                        {item.distance}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Bottom Express Strip */}
            <View style={styles.heroFooterStrip}>
              <View style={styles.expressGuarantee}>
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={COLORS.success}
                />
                <AppText style={styles.expressGuaranteeText}>
                  Express kitchen • Freshly prepped & ready fast
                </AppText>
              </View>

              <View style={styles.heroCtaBtn}>
                <AppText style={styles.heroCtaText}>Menu</AppText>
                <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />
              </View>
            </View>
          </ScalePressable>
        </StaggeredItem>
      );
    }

    // Compact Sleek Horizontal Express Card
    return (
      <StaggeredItem index={index} stepMs={40} distance={12}>
        <ScalePressable
          scaleTo={0.98}
          style={styles.card}
          onPress={openDetails}
        >
          {/* Left Kitchen Thumbnail */}
          <View style={styles.thumbWrap}>
            <ImageWithFallback
              uri={item.image}
              style={styles.thumbImage}
              placeholderStyle={styles.imagePlaceholder}
              icon="restaurant-outline"
              iconColor={COLORS.primary}
              iconSize={28}
            />
            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.72)']}
              style={styles.thumbScrim}
            />

            {/* Floating Bottom Lightning Prep Pill */}
            {item.time ? (
              <View
                style={[
                  styles.thumbPrepPill,
                  isSuperFast && styles.thumbPrepPillSuper,
                ]}
              >
                <Ionicons name="flash" size={10} color="#FFFFFF" />
                <AppText style={styles.thumbPrepText}>{item.time}</AppText>
              </View>
            ) : null}
          </View>

          {/* Right Kitchen Info Column */}
          <View style={styles.cardBody}>
            {/* Top Row: Name + Rating */}
            <View style={styles.cardHeader}>
              <AppText style={styles.name} numberOfLines={1}>
                {item.name}
              </AppText>
              <RatingBadge rating={item.rating} count={item.ratingCount} />
            </View>

            {/* Cuisine */}
            {item.cuisine ? (
              <AppText style={styles.cuisine} numberOfLines={1}>
                {item.cuisine}
              </AppText>
            ) : null}

            {/* Speed & Distance Pills */}
            <View style={styles.pillsRow}>
              <View style={styles.speedChip}>
                <Ionicons
                  name="flash-outline"
                  size={11}
                  color={COLORS.success}
                />
                <AppText style={styles.speedChipText}>
                  {isSuperFast ? 'Super Fast' : 'Under 30m'}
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

            {/* Bottom Action Line */}
            <View style={styles.cardFooter}>
              <AppText style={styles.readyHint}>Online & accepting</AppText>

              <View style={styles.actionBtn}>
                <AppText style={styles.actionText}>View Menu</AppText>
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

      {/* Express Gradient Header */}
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
            style={styles.backBtn}
            activeOpacity={0.75}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.title} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <View style={styles.headerTitleRow}>
              <AppText style={styles.headerTitle}>Quick Prep</AppText>
              <View style={styles.boltBadge}>
                <Ionicons name="flash" size={11} color="#FFFFFF" />
                <AppText style={styles.boltBadgeText}>EXPRESS</AppText>
              </View>
            </View>
            <AppText style={styles.headerSubtitle}>
              Kitchens preparing orders in under 30 mins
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

        {/* Search Input */}
        <View style={styles.searchBarRow}>
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={17} color={COLORS.primary} />
            <AppTextInput
              style={styles.searchInput}
              placeholder="Search quick prep kitchens or cuisines..."
              placeholderTextColor={COLORS.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={COLORS.muted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Speed Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScrollContent}
        >
          {SPEED_FILTERS.map(chip => {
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

      {/* List */}
      <FlatList
        data={filteredVendors}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: 14, paddingTop: 6 }}>
              {[0, 1, 2, 3].map(item => (
                <View key={item} style={styles.skeletonCard}>
                  <SkeletonBox width={106} height={112} radius={16} />
                  <View style={{ flex: 1, justifyContent: 'center', gap: 10 }}>
                    <SkeletonBox width="72%" height={16} radius={6} />
                    <SkeletonBox width="45%" height={12} radius={6} />
                    <SkeletonBox width="60%" height={12} radius={6} />
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <EmptyState
              icon="flash-outline"
              title={
                loadError
                  ? locationCoords
                    ? 'Could not load nearby kitchens'
                    : 'Location required'
                  : searchQuery || activeFilter !== 'all'
                  ? 'No matching quick prep kitchens'
                  : 'No quick prep kitchens nearby'
              }
              subtitle={
                loadError ||
                (searchQuery || activeFilter !== 'all'
                  ? 'Try clearing your search or switching speed filter'
                  : 'Nearby kitchens with preparation under 30 minutes are unavailable.')
              }
              actionLabel={
                loadError
                  ? locationCoords
                    ? 'Try again'
                    : 'Choose delivery location'
                  : searchQuery || activeFilter !== 'all'
                  ? 'Reset Filters'
                  : 'Explore All Restaurants'
              }
              onAction={
                loadError
                  ? locationCoords
                    ? () => fetchData(undefined, false)
                    : () => navigation.navigate('SelectAddress')
                  : searchQuery || activeFilter !== 'all'
                  ? () => {
                      setSearchQuery('');
                      setActiveFilter('all');
                    }
                  : () => navigation.goBack()
              }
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
    boltBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: 7,
    },
    boltBadgeText: {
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
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      paddingHorizontal: 13,
      height: 44,
      borderRadius: 15,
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
    skeletonCard: {
      flexDirection: 'row',
      padding: 12,
      borderRadius: 20,
      backgroundColor: COLORS.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderLight,
      gap: 12,
    },

    /* #1 Spotlight Express Hero Card */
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
    heroImageWrap: {
      width: '100%',
      height: 172,
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
    },
    heroImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    heroTopRow: {
      position: 'absolute',
      top: 12,
      left: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroLightningBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
    },
    heroLightningText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.4,
    },
    heroTimePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(15, 23, 42, 0.78)',
      paddingHorizontal: 9,
      paddingVertical: 4.5,
      borderRadius: 10,
    },
    heroTimeText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '800',
    },
    heroBottomOverlay: {
      position: 'absolute',
      bottom: 12,
      left: 14,
      right: 14,
      gap: 5,
    },
    heroTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    heroName: {
      flex: 1,
      fontSize: 19,
      fontWeight: '900',
      color: '#FFFFFF',
      letterSpacing: -0.3,
    },
    heroMetaLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    heroCuisine: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.88)',
    },
    heroDistanceChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(255,255,255,0.2)',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 7,
    },
    heroDistanceText: {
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
      gap: 10,
    },
    expressGuarantee: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    expressGuaranteeText: {
      flex: 1,
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.muted,
    },
    heroCtaBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.primary,
      paddingHorizontal: 12,
      paddingVertical: 6.5,
      borderRadius: 10,
    },
    heroCtaText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },

    /* Compact Horizontal Express Card */
    card: {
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
    thumbWrap: {
      width: 108,
      height: 116,
      borderRadius: 16,
      overflow: 'hidden',
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
    },
    thumbImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    imagePlaceholder: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    thumbScrim: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      height: 44,
    },
    thumbPrepPill: {
      position: 'absolute',
      bottom: 7,
      left: 7,
      right: 7,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      backgroundColor: 'rgba(15, 23, 42, 0.82)',
      paddingHorizontal: 6,
      paddingVertical: 3.5,
      borderRadius: 8,
    },
    thumbPrepPillSuper: {
      backgroundColor: COLORS.primary,
    },
    thumbPrepText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '800',
    },
    cardBody: {
      flex: 1,
      minHeight: 114,
      justifyContent: 'space-between',
      paddingVertical: 1,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    name: {
      flex: 1,
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.title,
      letterSpacing: -0.2,
    },
    cuisine: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
      marginTop: 2,
    },
    pillsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 8,
    },
    speedChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: isDark
        ? 'rgba(34, 197, 94, 0.16)'
        : 'rgba(22, 163, 74, 0.1)',
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 8,
    },
    speedChipText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: isDark ? '#4ADE80' : '#15803D',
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
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      paddingTop: 8,
      marginTop: 9,
    },
    readyHint: {
      fontSize: 11,
      color: COLORS.muted,
      fontWeight: '600',
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    actionText: {
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.primary,
    },
  });
