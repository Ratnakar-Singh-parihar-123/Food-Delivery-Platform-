import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, View, FlatList, Pressable, StyleSheet, ActivityIndicator, StatusBar, TouchableOpacity } from "react-native";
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
import {
  ScalePressable,
  StaggeredItem,
} from '../../components/common/MotionPrimitives';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import { getFormattedDistance } from '../../utils/distanceUtils';
import { getAddressServiceabilityParams } from '../../utils/locationUtils';
import { getVendorDetailParams } from '../../utils/vendorNavigation';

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
  const [searchQuery, setSearchQuery] = useState('');
  const [loadError, setLoadError] = useState('');

  const fetchData = useCallback(async signal => {
    if (!locationCoords) {
      setVendors([]);
      setLoadError('Choose a delivery location to find nearby kitchens.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setVendors([]);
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
        const formatted = nearbyVendors.map(v => ({
          id: v._id || v.id,
          name: v.businessName,
          time:
            Number.isFinite(v.averagePreparationTime) &&
            v.averagePreparationTime > 0
            ? `${v.averagePreparationTime} min prep`
            : null,
          rating:
            Number.isFinite(v.rating) && v.rating > 0 ? v.rating : null,
          ratingCount:
            Number.isFinite(v.totalRatings) && v.totalRatings > 0
              ? v.totalRatings
              : null,
          cuisine: v.businessType || null,
          image: v.profileImage ? buildImageUrl(v.profileImage) : null,
          distance: getFormattedDistance(v, locationCoords),
          address: v.address,
          location: v.location,
        }));
        setVendors(formatted);
      } else {
        setLoadError('Could not load nearby kitchens. Please retry.');
      }
    } catch (error) {
      if (signal?.aborted || error.code === 'ERR_CANCELED') return;
      console.warn('Fast delivery fetch error:', error);
      setLoadError('Could not load nearby kitchens. Check your connection and retry.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [locationCoords, serviceabilityParams]);

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      fetchData(controller.signal);
      return () => controller.abort();
    }, [fetchData]),
  );

  const filteredVendors = useMemo(() => {
    if (!searchQuery.trim()) return vendors;
    const q = searchQuery.toLowerCase();
    return vendors.filter(
      v => v.name?.toLowerCase().includes(q) || v.cuisine?.toLowerCase().includes(q),
    );
  }, [vendors, searchQuery]);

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

    return (
      <StaggeredItem index={index} stepMs={45} distance={14}>
        <ScalePressable
          scaleTo={0.975}
          style={styles.card}
          onPress={openDetails}
        >
      <View style={styles.imageWrap}>
        <ImageWithFallback
          uri={item.image}
          style={styles.cardImage}
          placeholderStyle={styles.imagePlaceholder}
          icon="restaurant-outline"
          iconColor={COLORS.primary}
          iconSize={38}
        />
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.65)']}
          style={styles.imageScrim}
        />
        {item.time ? (
          <View style={styles.fastPill}>
            <Ionicons name="flash" size={12} color={COLORS.primary} />
            <AppText style={styles.fastPillText}>{item.time}</AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.cardBody}>
        <View style={styles.cardHeader}>
          <View style={styles.nameWrap}>
            <AppText style={styles.name} numberOfLines={1}>
              {item.name}
            </AppText>
            <AppText style={styles.cuisine} numberOfLines={1}>
              {item.cuisine}
            </AppText>
          </View>
          <RatingBadge rating={item.rating} count={item.ratingCount} />
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.metaRow}>
            <Ionicons name="navigate-outline" size={13} color={COLORS.muted} />
            {item.distance ? (
              <>
                <AppText style={styles.metaText}>{item.distance}</AppText>
                <View style={styles.metaDot} />
              </>
            ) : null}
            <Ionicons name="flash-outline" size={13} color={COLORS.success} />
            <AppText style={[styles.metaText, { color: COLORS.success }]}>
              Under 30 min prep
            </AppText>
          </View>

          <View style={styles.actionBtn}>
            <AppText style={styles.actionText}>Menu</AppText>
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
        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle}>⚡ Quick Prep</AppText>
          <AppText style={styles.headerSubtitle}>
            Nearby kitchens with preparation under 30 minutes
          </AppText>
        </View>
        <View style={{ width: 38 }} />
      </View>

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={COLORS.muted} />
        <AppTextInput
          style={styles.searchInput}
          placeholder="Search quick prep restaurants..."
          placeholderTextColor={COLORS.muted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={COLORS.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* List */}
      <FlatList
        data={filteredVendors}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loaderWrap}>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <AppText style={styles.loaderText}>
                Locating quick prep kitchens...
              </AppText>
            </View>
          ) : (
            <EmptyState
              icon="flash-outline"
              title={
                loadError
                  ? locationCoords
                    ? 'Could not load nearby kitchens'
                    : 'Location required'
                  : searchQuery
                  ? 'No matching quick prep kitchens'
                  : 'No quick prep kitchens nearby'
              }
              subtitle={
                loadError ||
                (searchQuery
                  ? 'Try searching with a different name'
                  : 'Nearby kitchens with preparation under 30 minutes are unavailable.')
              }
              actionLabel={
                loadError
                  ? locationCoords
                    ? 'Try again'
                    : 'Choose delivery location'
                  : 'Explore All Restaurants'
              }
              onAction={
                loadError
                  ? locationCoords
                    ? fetchData
                    : () => navigation.navigate('SelectAddress')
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
      height: 46,
      borderRadius: 16,
      gap: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: 13,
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
      height: 172,
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
    },
    cardImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    imagePlaceholder: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.elevatedSurface,
    },
    imageScrim: {
      ...StyleSheet.absoluteFillObject,
    },
    fastPill: {
      position: 'absolute',
      bottom: 12,
      left: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(0,0,0,0.75)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
    },
    fastPillText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '800',
    },
    cardBody: {
      padding: 16,
      gap: 12,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    nameWrap: {
      flex: 1,
    },
    name: {
      fontSize: 18,
      fontWeight: '900',
      color: COLORS.title,
    },
    cuisine: {
      fontSize: 12,
      color: COLORS.muted,
      marginTop: 2,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      paddingTop: 12,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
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
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    actionText: {
      fontSize: 12,
      fontWeight: '800',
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
