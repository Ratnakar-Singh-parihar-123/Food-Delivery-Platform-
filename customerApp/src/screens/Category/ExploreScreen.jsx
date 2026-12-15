import AppText from '../../components/common/AppText';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  Animated,
  Alert,
  StatusBar,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { getExploreCategories } from '../../api/customerApi';
import { API_BASE } from '../../config/api';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useVegFilter } from '../../context/VegFilterContext';
import EmptyState from '../../components/EmptyState';
import FloatingCartBar from '../FloatingCartBar';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import { getVendorDetailParams } from '../../utils/vendorNavigation';

export const BASE_URL = API_BASE.replace(/\/api\/2026\/?$/, '');

const getFullImageUrl = path => {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${BASE_URL}/${cleanPath}`;
};

export default function ExploreScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const railWidth = Math.max(76, Math.min(92, Math.round(width * 0.23)));
  const styles = useMemo(
    () => createStyles(COLORS, isDark, railWidth),
    [COLORS, isDark, railWidth],
  );
  const { applyVegFilter, vegFilterEnabled } = useVegFilter();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const fadeAnimation = useRef(null);

  const selectCategory = useCallback(
    category => {
      setSelectedCategoryId(category._id);
      setSelectedItems([...(category.vendors || []), ...(category.items || [])]);

      fadeAnimation.current?.stop();
      fadeAnim.setValue(0);
      fadeAnimation.current = Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      });
      fadeAnimation.current.start();
    },
    [fadeAnim],
  );

  const fetchExploreData = useCallback(async signal => {
    try {
      setLoading(true);
      setError('');
      const response = await getExploreCategories({ signal });
      if (signal?.aborted) return;
      if (response.success) {
        const data = response.data || [];
        setCategories(data);
        if (data.length > 0) {
          selectCategory(data[0]);
        } else {
          setSelectedCategoryId(null);
          setSelectedItems([]);
        }
      } else {
        setError('Failed to load explore collections');
      }
    } catch (err) {
      if (err?.code !== 'ERR_CANCELED') {
        console.error('Explore fetch error:', err);
        setError('Something went wrong. Please try again.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [selectCategory]);

  useEffect(() => {
    const controller = new AbortController();
    fetchExploreData(controller.signal);
    return () => {
      controller.abort();
      fadeAnimation.current?.stop();
    };
  }, [fetchExploreData]);

  const activeCategory = useMemo(() => {
    return categories.find(c => c._id === selectedCategoryId);
  }, [categories, selectedCategoryId]);

  // Apply global veg filter to items before rendering
  const displayedItems = useMemo(
    () => applyVegFilter(selectedItems),
    [applyVegFilter, selectedItems],
  );

  // ─── Category pill renderer ───────────────────────────────────────────────
  const renderCategoryItem = ({ item }) => {
    const isSelected = item._id === selectedCategoryId;
    return (
      <Pressable
        style={({ pressed }) => [
          styles.categoryItem,
          isSelected && styles.categoryItemActive,
          pressed && styles.categoryItemPressed,
        ]}
        onPress={() => selectCategory(item)}
      >
        {isSelected && <View style={styles.activeBar} />}
        <View
          style={[
            styles.categoryIconCircle,
            isSelected && styles.categoryIconCircleSelected,
          ]}
        >
          <AppText style={styles.categoryItemIcon}>{item.icon || '🍽️'}</AppText>
        </View>
        <AppText
          style={[
            styles.categoryItemName,
            isSelected && styles.categoryItemNameSelected,
          ]}
          numberOfLines={2}
        >
          {item.title}
        </AppText>
        {isSelected && (
          <View style={styles.selectedDot} />
        )}
      </Pressable>
    );
  };

  // ─── Content card renderer ────────────────────────────────────────────────
  const renderContentCard = ({ item }) => {
    const isVendor = !!item.businessName;
    const imageUrl = getFullImageUrl(isVendor ? item.profileImage : item.image);
    const name = isVendor ? item.businessName : item.name;
    const subtitle = isVendor
      ? item.businessType || 'Restaurant'
      : item.vendorId?.businessName || 'Delicious food';
    const price = item.price ? `₹${item.price}` : null;

    const onPress = () => {
      if (isVendor) {
        const params = getVendorDetailParams(item);
        if (!params) {
          Alert.alert(
            'Restaurant unavailable',
            'This listing does not contain a valid restaurant ID. Refresh and try again.',
          );
          return;
        }
        navigation.navigate('VendorDetail', params);
      } else {
        const vendorId = item.vendorId?._id || item.vendorId;
        navigation.navigate('ItemDetail', { item, vendorId });
      }
    };

    return (
      <Pressable
        style={({ pressed }) => [
          styles.contentCard,
          pressed && styles.contentCardPressed,
        ]}
        onPress={onPress}
      >
        {/* Image */}
        <View style={styles.imageContainer}>
          <ImageWithFallback
            uri={imageUrl}
            style={styles.contentImage}
            placeholderStyle={styles.placeholderImage}
            icon={isVendor ? 'restaurant-outline' : 'fast-food-outline'}
            iconColor={COLORS.primary}
            iconSize={22}
          />
          <View
            style={[
              styles.typeBadge,
              isVendor ? styles.vendorBadge : styles.dishBadge,
            ]}
          >
            <AppText style={styles.typeBadgeText}>
              {isVendor ? 'Place' : 'Dish'}
            </AppText>
          </View>
        </View>

        {/* Text */}
        <View style={styles.contentTextContainer}>
          <AppText style={styles.contentName} numberOfLines={1}>
            {name || 'Explore item'}
          </AppText>
          <AppText style={styles.contentSubtitle} numberOfLines={1}>
            {subtitle}
          </AppText>
          {price && <AppText style={styles.priceText}>{price}</AppText>}
        </View>

        {/* CTA */}
        <View style={styles.arrowCircle}>
          <Ionicons
            name={isVendor ? 'chevron-forward' : 'chevron-forward'}
            size={14}
            color={COLORS.primary}
          />
        </View>
      </Pressable>
    );
  };

  // ─── Veg filter empty state ───────────────────────────────────────────────
  const VegEmptyState = () => (
    <View style={styles.emptyItems}>
      <View style={styles.vegEmptyIconWrap}>
        <AppText style={styles.vegEmptyEmoji}>🥦</AppText>
      </View>
      <AppText style={styles.emptyTitle}>No vegetarian items</AppText>
      <AppText style={styles.emptySubtitle}>
        No veg options in this collection.{'\n'}Turn off the veg filter to see
        all items.
      </AppText>
      <View style={styles.vegFilterHint}>
        <Ionicons name="leaf" size={14} color="#23865B" />
        <AppText style={styles.vegFilterHintText}>Veg filter is active</AppText>
      </View>
    </View>
  );

  const DefaultEmptyState = () => (
    <View style={styles.emptyItems}>
      <Ionicons
        name="restaurant-outline"
        size={40}
        color={COLORS.muted}
      />
      <AppText style={styles.emptyTitle}>No items found</AppText>
      <AppText style={styles.emptySubtitle}>
        This collection will be updated soon.
      </AppText>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.surface}
      />

      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.title} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle}>Explore Collections</AppText>
          <AppText style={styles.headerSubtitle}>
            Curated dishes &amp; places to eat
          </AppText>
        </View>
      </View>

      {/* ── Main Split Layout ── */}
      {loading ? (
        <View style={styles.loaderWrap}>
          <View style={styles.loaderHeading}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <AppText style={styles.loaderText}>Finding something lovely</AppText>
          </View>
          {[0, 1, 2, 3].map(item => (
            <View key={item} style={styles.exploreSkeletonRow}>
              <View style={styles.exploreSkeletonImage} />
              <View style={styles.exploreSkeletonCopy}>
                <View style={styles.exploreSkeletonTitle} />
                <View style={styles.exploreSkeletonMeta} />
              </View>
            </View>
          ))}
        </View>
      ) : error ? (
        <EmptyState
          icon="alert-circle-outline"
          title="Something went wrong"
          subtitle={error}
          actionLabel="Try Again"
          onAction={() => fetchExploreData()}
        />
      ) : (
        <View style={styles.contentWrapper}>
          {/* Left Categories Panel */}
          <View style={styles.leftPanel}>
            <FlatList
              data={categories}
              keyExtractor={item => item._id}
              renderItem={renderCategoryItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.categoryList}
            />
          </View>

          {/* Right Content Area */}
          <View style={styles.rightPanel}>
            {/* Right header with count */}
            <View style={styles.rightHeader}>
              <View style={styles.rightHeaderLeft}>
                <AppText style={styles.rightTitle}>
                  {activeCategory?.title || 'Collection'}
                </AppText>
                {vegFilterEnabled && (
                  <View style={styles.vegActivePill}>
                    <Ionicons name="leaf" size={10} color="#23865B" />
                    <AppText style={styles.vegActivePillText}>Veg</AppText>
                  </View>
                )}
              </View>
              <AppText style={styles.rightCount}>
                {displayedItems.length}{' '}
                {displayedItems.length === 1 ? 'option' : 'options'}
              </AppText>
            </View>

            <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
              <FlatList
                data={displayedItems}
                keyExtractor={(item, index) => item._id || index.toString()}
                renderItem={renderContentCard}
                contentContainerStyle={[
                  styles.contentList,
                  { paddingBottom: 100 },
                ]}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                  vegFilterEnabled && selectedItems.length > 0
                    ? <VegEmptyState />
                    : <DefaultEmptyState />
                }
              />
            </Animated.View>
          </View>
        </View>
      )}

      <FloatingCartBar />
    </SafeAreaView>
  );
}

const createStyles = (COLORS, isDark, railWidth) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    // ── Header ──────────────────────────────────────────────────────────────
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 14,
      paddingBottom: 12,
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
      flex: 1,
      paddingHorizontal: 8,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: COLORS.title,
    },
    headerSubtitle: {
      fontSize: 11,
      color: COLORS.muted,
      marginTop: 2,
      fontWeight: '500',
    },
    // ── Loading ──────────────────────────────────────────────────────────────
    loaderWrap: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 18,
    },
    loaderHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      marginBottom: 18,
    },
    loaderText: {
      fontSize: 13,
      color: COLORS.muted,
      fontWeight: '600',
    },
    exploreSkeletonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      marginBottom: 10,
      borderRadius: 20,
      backgroundColor: COLORS.surface,
    },
    exploreSkeletonImage: {
      width: 76,
      height: 76,
      borderRadius: 18,
      backgroundColor: COLORS.surfaceSubtle,
    },
    exploreSkeletonCopy: {
      flex: 1,
      marginLeft: 14,
      gap: 10,
    },
    exploreSkeletonTitle: {
      width: '74%',
      height: 13,
      borderRadius: 6,
      backgroundColor: COLORS.surfaceSubtle,
    },
    exploreSkeletonMeta: {
      width: '50%',
      height: 10,
      borderRadius: 5,
      backgroundColor: COLORS.surfaceSubtle,
    },
    // ── Split layout ─────────────────────────────────────────────────────────
    contentWrapper: {
      flex: 1,
      flexDirection: 'row',
    },
    // ── Left panel ───────────────────────────────────────────────────────────
    leftPanel: {
      width: railWidth,
      backgroundColor: COLORS.surface,
      borderTopRightRadius: 22,
    },
    categoryList: {
      paddingVertical: 10,
      alignItems: 'center',
      gap: 4,
    },
    categoryItem: {
      alignItems: 'center',
      width: '100%',
      paddingVertical: 10,
      paddingHorizontal: 6,
      position: 'relative',
      borderRadius: 0,
    },
    categoryItemActive: {
      backgroundColor: isDark ? 'rgba(255,107,0,0.08)' : '#FFF6EF',
    },
    categoryItemPressed: {
      opacity: 0.7,
    },
    // Orange accent bar on the left of active item
    activeBar: {
      position: 'absolute',
      left: 0,
      top: 10,
      bottom: 10,
      width: 3,
      backgroundColor: COLORS.primary,
      borderTopRightRadius: 3,
      borderBottomRightRadius: 3,
    },
    // Category icon circle
    categoryIconCircle: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: COLORS.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    categoryIconCircleSelected: {
      backgroundColor: isDark ? 'rgba(255, 107, 0, 0.15)' : '#FFF3EB',
      transform: [{ scale: 1.07 }],
    },
    categoryItemIcon: {
      fontSize: 22,
    },
    categoryItemName: {
      fontSize: 10,
      color: COLORS.muted,
      textAlign: 'center',
      marginTop: 6,
      fontWeight: '600',
      lineHeight: 13,
    },
    categoryItemNameSelected: {
      color: COLORS.primary,
      fontWeight: '800',
    },
    // Small orange dot below selected category label
    selectedDot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: COLORS.primary,
      marginTop: 4,
    },
    // ── Right panel ──────────────────────────────────────────────────────────
    rightPanel: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    rightHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: COLORS.background,
    },
    rightHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    rightTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: COLORS.title,
    },
    // Green "Veg" pill shown when filter is active
    vegActivePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: 'rgba(35,134,91,0.12)',
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 10,
    },
    vegActivePillText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#23865B',
    },
    rightCount: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
    },
    // ── Content list ─────────────────────────────────────────────────────────
    contentList: {
      padding: 12,
      gap: 10,
    },
    // ── Item card ────────────────────────────────────────────────────────────
    contentCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: 20,
      padding: 12,
      gap: 14,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.18 : 0.035,
      shadowRadius: 8,
      elevation: 1,
    },
    contentCardPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.985 }],
    },
    imageContainer: {
      width: 76,
      height: 76,
      borderRadius: 18,
      position: 'relative',
      backgroundColor: COLORS.surfaceSubtle,
      overflow: 'hidden',
    },
    contentImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    placeholderImage: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    typeBadge: {
      position: 'absolute',
      bottom: 2,
      right: 2,
      paddingHorizontal: 4,
      paddingVertical: 1,
      borderRadius: 4,
    },
    vendorBadge: {
      backgroundColor: 'rgba(0,0,0,0.65)',
    },
    dishBadge: {
      backgroundColor: 'rgba(244, 123, 32, 0.9)',
    },
    typeBadgeText: {
      color: '#FFFFFF',
      fontSize: 8,
      fontWeight: '800',
    },
    contentTextContainer: {
      flex: 1,
      gap: 3,
    },
    contentName: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.title,
    },
    contentSubtitle: {
      fontSize: 11,
      color: COLORS.muted,
    },
    priceText: {
      fontSize: 13,
      fontWeight: '800',
      color: COLORS.primary,
      marginTop: 2,
    },
    arrowCircle: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: isDark ? 'rgba(255,107,0,0.12)' : '#FFF3EB',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,107,0,0.25)' : '#FFD5B0',
    },
    // ── Empty states ─────────────────────────────────────────────────────────
    emptyItems: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
      gap: 10,
      paddingHorizontal: 20,
    },
    vegEmptyIconWrap: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: 'rgba(35,134,91,0.1)',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    vegEmptyEmoji: {
      fontSize: 32,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: COLORS.title,
      textAlign: 'center',
    },
    emptySubtitle: {
      fontSize: 12,
      color: COLORS.muted,
      textAlign: 'center',
      lineHeight: 18,
    },
    vegFilterHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 4,
      backgroundColor: 'rgba(35,134,91,0.1)',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
    },
    vegFilterHintText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#23865B',
    },
  });
