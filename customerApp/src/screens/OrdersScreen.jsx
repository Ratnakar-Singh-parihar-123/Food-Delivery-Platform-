import AppText from '../components/common/AppText';
import React, { useMemo, useState, useCallback, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  RefreshControl,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { format } from 'date-fns';

import OrderDetailsModal from './OrderDetailsModal';
import { getCustomerOrders, reorder, cancelOrder } from '../api/customerApi';
import { useOrderBadge } from '../context/OrderBadgeContext.jsx';
import { useFeedback } from '../context/FeedbackContext';
import { useAppTheme } from '../theme/ThemeContext';
import EmptyState from '../components/EmptyState';
import { SkeletonBox } from '../components/common/SkeletonBox';
import ImageWithFallback from '../components/common/ImageWithFallback';
import { PulseDot, ScalePressable } from '../components/common/MotionPrimitives';
import { buildImageUrl, getFoodItemImageUri } from '../utils/foodImageHelper';
import { getOrderCardSummary } from '../utils/orderSummary';
import { formatDistanceDetails } from '../utils/distanceUtils';

const ORDER_PAGE_SIZE = 20;

const formatMoney = value => {
  if (value === null || value === undefined || value === '') {
    return 'Amount unavailable';
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toFixed(2)}` : 'Amount unavailable';
};

// Safe date formatter — returns '' if invalid / missing
const formatOrderDate = raw => {
  if (!raw) return '';
  try {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return format(d, 'dd MMM, hh:mm a');
  } catch {
    return '';
  }
};

/**
 * Resolves a food image from an order item, which may have different structure
 * than menu items. Tries multiple paths including menuItemId (populated) and
 * various image field names before showing the neutral image placeholder.
 */
const getOrderItemImage = item => {
  if (!item) return null;
  // Try getFoodItemImageUri first (checks item.image, item.imageUrl, item.menuItem.image, etc.)
  const direct = getFoodItemImageUri(item);
  if (direct) return direct;

  // Order items often have menuItemId as a populated object
  if (item.menuItemId && typeof item.menuItemId === 'object') {
    const fromMenuItemId = getFoodItemImageUri(item.menuItemId);
    if (fromMenuItemId) return fromMenuItemId;
  }

  // Additional paths specific to order item structures
  const extraPaths = [
    item.menuItemId?.image,
    item.menuItemId?.imageUrl,
    item.menuItemId?.image_url,
    item.menuItemId?.itemImage,
    item.menuItemId?.photo,
    item.food?.image,
    item.food?.imageUrl,
    item.itemImage,
    item.foodImage,
  ];
  for (const path of extraPaths) {
    if (typeof path === 'string' && path.trim()) {
      return buildImageUrl(path.trim());
    }
  }

  return null;
};

// ─── Animated Order Card ────────────────────────────────────────────────────
function AnimatedOrderCard({ children, index }) {
  const translateY = useRef(new Animated.Value(24)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 320,
        delay: index * 60,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 320,
        delay: index * 60,
        useNativeDriver: true,
      }),
    ]).start();
  }, [index, opacity, translateY]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

export default function OrdersScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { showSuccess, showError } = useFeedback();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [ordersByType, setOrdersByType] = useState({ Current: [], Past: [] });
  const [totalsByType, setTotalsByType] = useState({ Current: 0, Past: 0 });
  const [pagesByType, setPagesByType] = useState({ Current: 0, Past: 0 });
  const [hasMoreByType, setHasMoreByType] = useState({
    Current: false,
    Past: false,
  });
  const [loadingByType, setLoadingByType] = useState({
    Current: true,
    Past: true,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorByType, setErrorByType] = useState({ Current: '', Past: '' });
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [selectedType, setSelectedType] = useState('Current'); // 'Current' | 'Past'
  const [refreshing, setRefreshing] = useState(false);

  const { fetchActiveOrdersCount } = useOrderBadge();
  const requestSequence = useRef({ Current: 0, Past: 0 });
  const loadingMoreType = useRef(null);

  const fetchOrders = useCallback(async (type, page = 1) => {
    const requestId = ++requestSequence.current[type];
    if (page === 1) {
      if (loadingMoreType.current === type) {
        loadingMoreType.current = null;
        setLoadingMore(false);
      }
      setLoadingByType(previous => ({ ...previous, [type]: true }));
      setErrorByType(previous => ({ ...previous, [type]: '' }));
    } else {
      loadingMoreType.current = type;
      setLoadingMore(true);
    }
    try {
      const response = await getCustomerOrders({
        page,
        limit: ORDER_PAGE_SIZE,
        type: type.toLowerCase(),
      });
      const orderList = response?.data?.orders || [];
      if (requestId !== requestSequence.current[type]) return;
      setOrdersByType(previous => {
        const merged =
          page === 1
            ? orderList
            : [
                ...previous[type],
                ...orderList.filter(
                  order =>
                    !previous[type].some(existing => existing._id === order._id),
                ),
              ];
        return { ...previous, [type]: merged };
      });
      const pagination = response?.data?.pagination;
      const total = pagination?.total ?? orderList.length;
      const pages =
        pagination?.pages ?? Math.ceil(total / ORDER_PAGE_SIZE);
      setTotalsByType(previous => ({ ...previous, [type]: total }));
      setPagesByType(previous => ({ ...previous, [type]: page }));
      setHasMoreByType(previous => ({ ...previous, [type]: page < pages }));
      if (type === 'Current' && page === 1) {
        try {
          await fetchActiveOrdersCount();
        } catch (badgeError) {
          console.error('Failed to refresh active order count:', badgeError);
        }
      }
    } catch (err) {
      console.error('Failed to fetch orders:', err);
      if (requestId === requestSequence.current[type]) {
        setErrorByType(previous => ({
          ...previous,
          [type]: err?.response?.data?.message || 'Failed to load your orders.',
        }));
      }
    } finally {
      if (requestId === requestSequence.current[type]) {
        if (page === 1) {
          setLoadingByType(previous => ({ ...previous, [type]: false }));
        } else {
          setLoadingMore(false);
          loadingMoreType.current = null;
        }
      }
    }
  }, [fetchActiveOrdersCount]);

  useFocusEffect(
    useCallback(() => {
      fetchOrders('Current');
      fetchOrders('Past');
    }, [fetchOrders]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchOrders('Current'), fetchOrders('Past')]);
    setRefreshing(false);
  };

  const currentOrders = ordersByType.Current;
  const pastOrders = ordersByType.Past;
  const visibleOrders = selectedType === 'Current' ? currentOrders : pastOrders;
  const loading = loadingByType[selectedType];
  const error = errorByType[selectedType];

  const loadMore = () => {
    if (
      loadingMore ||
      !hasMoreByType[selectedType] ||
      loadingMoreType.current
    ) {
      return;
    }
    fetchOrders(selectedType, pagesByType[selectedType] + 1);
  };

  const openOrderDetails = order => {
    setSelectedOrder(order);
    setDetailsVisible(true);
  };

  const closeOrderDetails = () => {
    setDetailsVisible(false);
  };

  const openTrackOrder = order => {
    navigation.navigate('TrackOrder', { order });
  };

  const handleReorder = async orderId => {
    try {
      await reorder(orderId);
      await Promise.all([fetchOrders('Current'), fetchOrders('Past')]);
      closeOrderDetails();
      showSuccess('Order placed', 'Your reorder has been placed successfully.');
    } catch (err) {
      showError('Reorder failed', 'Unable to reorder. Please try again.');
    }
  };

  const handleCancelOrder = async (orderId, reason) => {
    try {
      await cancelOrder(orderId, reason);
      await Promise.all([fetchOrders('Current'), fetchOrders('Past')]);
      closeOrderDetails();
      showSuccess('Order cancelled', 'Your order has been cancelled.');
    } catch (err) {
      showError('Cancellation failed', 'Could not cancel this order.');
    }
  };

  const getStatusBadge = (status, themeColors) => {
    switch (status) {
      case 'placed':
        return {
          label: 'Order Placed',
          bg: themeColors.warningLight,
          text: themeColors.warning,
          icon: 'time-outline',
        };
      case 'confirmed':
        return {
          label: 'Confirmed',
          bg: themeColors.infoLight,
          text: themeColors.info,
          icon: 'checkmark-circle-outline',
        };
      case 'preparing':
        return {
          label: 'Preparing',
          bg: themeColors.primaryLight,
          text: themeColors.primary,
          icon: 'restaurant-outline',
        };
      case 'ready_for_pickup':
        return {
          label: 'Ready for Pickup',
          bg: themeColors.successLight,
          text: themeColors.success,
          icon: 'cube-outline',
        };
      case 'on_the_way':
      case 'picked_up':
      case 'rider_assigned':
        return {
          label: 'Out for Delivery',
          bg: themeColors.infoLight,
          text: themeColors.info,
          icon: 'bicycle-outline',
        };
      case 'delivered':
        return {
          label: 'Delivered',
          bg: themeColors.successLight,
          text: themeColors.success,
          icon: 'checkmark-done-circle',
        };
      case 'cancelled':
      case 'rejected':
        return {
          label: 'Cancelled',
          bg: themeColors.dangerLight,
          text: themeColors.danger,
          icon: 'close-circle-outline',
        };
      default:
        return {
          label: status,
          bg: themeColors.elevatedSurface,
          text: themeColors.muted,
          icon: 'ellipse-outline',
        };
    }
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <AppText style={styles.headerTitle}>My Orders</AppText>
        </View>
        <View style={{ padding: 16, gap: 14 }}>
          {[0, 1, 2].map(item => (
            <SkeletonBox key={item} height={156} radius={18} />
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* ─── HEADER ────────────────────────────────────────── */}
      <View style={styles.header}>
        <View>
          <AppText style={styles.headerLabel}>ORDER HISTORY & LIVE STATUS</AppText>
          <AppText style={styles.headerTitle}>My Orders</AppText>
        </View>
      </View>

      {/* ─── TABS: CURRENT VS PAST — pill selector ──────────── */}
      <View style={styles.tabsRow}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: selectedType === 'Current' }}
          onPress={() => setSelectedType('Current')}
          style={[
            styles.tabBtn,
            selectedType === 'Current' && styles.tabBtnActive,
          ]}
        >
          <AppText
            style={[
              styles.tabBtnText,
              selectedType === 'Current' && styles.tabBtnTextActive,
            ]}
          >
            Active Orders
          </AppText>
          {totalsByType.Current > 0 && (
            <View style={[
              styles.tabBadge,
              selectedType === 'Current' ? styles.tabBadgeActive : styles.tabBadgeInactive,
            ]}>
              <AppText style={[
                styles.tabBadgeText,
                selectedType === 'Current' && styles.tabBadgeTextActive,
              ]}>
                {totalsByType.Current}
              </AppText>
            </View>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: selectedType === 'Past' }}
          onPress={() => setSelectedType('Past')}
          style={[
            styles.tabBtn,
            selectedType === 'Past' && styles.tabBtnActive,
          ]}
        >
          <AppText
            style={[
              styles.tabBtnText,
              selectedType === 'Past' && styles.tabBtnTextActive,
            ]}
          >
            Past Orders
          </AppText>
          {totalsByType.Past > 0 && (
            <View style={[
              styles.tabBadge,
              selectedType === 'Past' ? styles.tabBadgeActive : styles.tabBadgeInactive,
            ]}>
              <AppText style={[
                styles.tabBadgeText,
                selectedType === 'Past' && styles.tabBadgeTextActive,
              ]}>
                {totalsByType.Past}
              </AppText>
            </View>
          )}
        </Pressable>
      </View>

      {/* ─── ORDERS LIST ───────────────────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {error ? (
          <View style={styles.errorBox}>
            <AppText style={styles.errorMsg}>{error}</AppText>
            <Pressable onPress={onRefresh} style={styles.retryBtn}>
              <AppText style={styles.retryText}>Retry</AppText>
            </Pressable>
          </View>
        ) : null}

        {visibleOrders.length > 0 ? (
          visibleOrders.map((order, cardIndex) => {
            const isActive =
              order.status !== 'delivered' &&
              order.status !== 'cancelled' &&
              order.status !== 'rejected';
            const badge = getStatusBadge(order.status, colors);
            const orderSummary = getOrderCardSummary(order);
            const primaryFood = orderSummary.items[0];
            const deliveryRoutes = order.pricing?.delivery?.vendors?.length
              ? order.pricing.delivery.vendors
              : Number.isFinite(order.pricing?.delivery?.distanceMeters) &&
                  order.pricing.delivery.distanceMeters >= 0
                ? [{
                    businessName: order.vendor?.businessName || orderSummary.vendorName,
                    distanceMeters: order.pricing.delivery.distanceMeters,
                  }]
                : [];

            // ── FIX: use getOrderItemImage which probes menuItemId paths ──
            const primaryFoodImage = getOrderItemImage(primaryFood);

            const orderDate = formatOrderDate(
              order.createdAt || order.placedAt || order.orderDate,
            );

            // Up to 3 thumbnails + "+N more" badge
            const thumbItems = orderSummary.items.slice(0, 3);
            const extraThumbCount = Math.max(orderSummary.items.length - 3, 0);

            return (
              <AnimatedOrderCard key={order._id} index={cardIndex}>
                <View style={styles.orderCard}>
                  {/* ── CARD HEADER: image + name + status pill ── */}
                  <View style={styles.cardHeader}>
                    <ImageWithFallback
                      uri={primaryFoodImage}
                      style={styles.vendorThumb}
                      placeholderStyle={styles.imagePlaceholder}
                      icon="restaurant-outline"
                      iconColor={colors.primary}
                      iconSize={19}
                    />
                    <View style={styles.cardHeaderInfo}>
                      <AppText numberOfLines={1} style={styles.vendorName}>
                        {orderSummary.primaryDishName}
                        {orderSummary.extraItemsCount > 0
                          ? ` +${orderSummary.extraItemsCount} more`
                          : ''}
                      </AppText>
                      <AppText style={styles.orderDate}>
                        {orderSummary.vendorName}
                        {orderDate ? ` · ${orderDate}` : ''}
                      </AppText>
                    </View>
                    <View
                      style={[styles.statusPill, { backgroundColor: badge.bg }]}
                    >
                      {isActive ? (
                        <PulseDot
                          color={badge.text}
                          size={5}
                          style={{ marginRight: 4 }}
                        />
                      ) : (
                        <Ionicons
                          name={badge.icon}
                          size={12}
                          color={badge.text}
                          style={{ marginRight: 3 }}
                        />
                      )}
                      <AppText style={[styles.statusText, { color: badge.text }]}>
                        {badge.label}
                      </AppText>
                    </View>
                  </View>

                  {/* ── FOOD THUMBNAILS ROW (up to 3 + badge) ── */}
                  {orderSummary.items.length > 1 && (
                    <View style={styles.foodThumbRow}>
                      {thumbItems.map((dish, dIdx) => (
                        <View key={dIdx} style={styles.foodThumbItem}>
                          <ImageWithFallback
                            uri={getOrderItemImage(dish)}
                            style={styles.foodThumbMini}
                            placeholderStyle={styles.imagePlaceholderMini}
                            icon="restaurant-outline"
                            iconColor={colors.primary}
                            iconSize={15}
                          />
                          <View style={styles.foodThumbQtyBadge}>
                            <AppText style={styles.foodThumbQtyText}>
                              {dish.quantity || 1}x
                            </AppText>
                          </View>
                        </View>
                      ))}
                      {extraThumbCount > 0 && (
                        <View style={styles.foodThumbMore}>
                          <AppText style={styles.foodThumbMoreText}>
                            +{extraThumbCount}
                          </AppText>
                          <AppText style={styles.foodThumbMoreSub}>more</AppText>
                        </View>
                      )}
                    </View>
                  )}

                  {/* ── ITEMS SUMMARY ── */}
                  <View style={styles.itemsSummaryWrap}>
                    <AppText numberOfLines={2} style={styles.itemsSummaryText}>
                      {orderSummary.itemsSummary}
                    </AppText>
                  </View>
                  {deliveryRoutes.map((route, index) => {
                    const distance = formatDistanceDetails(
                      Number(route.distanceMeters),
                    );
                    return distance ? (
                      <AppText
                        key={`${route.vendorId || route.businessName}-${index}`}
                        style={styles.deliveryDistanceSummary}
                      >
                        {route.businessName || 'Vendor'} road route: {distance}
                      </AppText>
                    ) : null;
                  })}

                  <View style={styles.cardDivider} />

                  {/* ── CARD FOOTER: price + action buttons ── */}
                  <View style={styles.cardFooter}>
                    <View>
                      <AppText style={styles.totalPriceLabel}>TOTAL</AppText>
                      <AppText style={styles.totalPriceText}>
                        {formatMoney(orderSummary.totalAmount)}
                      </AppText>
                    </View>

                    <View style={styles.cardActions}>
                      <ScalePressable
                        accessibilityRole="button"
                        onPress={() => openOrderDetails(order)}
                        style={styles.detailsBtn}
                      >
                        <AppText style={styles.detailsBtnText}>Details</AppText>
                      </ScalePressable>

                      {isActive ? (
                        <ScalePressable
                          accessibilityRole="button"
                          onPress={() => openTrackOrder(order)}
                          style={styles.trackBtn}
                        >
                          <Ionicons
                            name="location"
                            size={14}
                            color="#FFFFFF"
                            style={{ marginRight: 4 }}
                          />
                          <AppText style={styles.trackBtnText}>Track Order</AppText>
                        </ScalePressable>
                      ) : (
                        <ScalePressable
                          accessibilityRole="button"
                          onPress={() => handleReorder(order._id)}
                          style={styles.reorderBtn}
                        >
                          <Ionicons
                            name="refresh-outline"
                            size={14}
                            color={colors.primary}
                            style={{ marginRight: 4 }}
                          />
                          <AppText style={styles.reorderBtnText}>Reorder</AppText>
                        </ScalePressable>
                      )}
                    </View>
                  </View>
                </View>
              </AnimatedOrderCard>
            );
          })
        ) : (
          <EmptyState
            icon="bag-handle-outline"
            title={`No ${selectedType.toLowerCase()} orders`}
            subtitle={
              selectedType === 'Current'
                ? "You don't have any orders currently being prepared."
                : 'Your delivered and past orders will be listed here.'
            }
            buttonText="Explore Kitchens"
            onButtonPress={() =>
              navigation.navigate('MainTabs', { screen: 'Home' })
            }
          />
        )}

        {hasMoreByType[selectedType] ? (
          <Pressable
            accessibilityRole="button"
            onPress={loadMore}
            disabled={loadingMore}
            style={styles.loadMoreButton}
          >
            {loadingMore && loadingMoreType.current === selectedType ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : null}
            <AppText style={styles.loadMoreText}>
              {loadingMore && loadingMoreType.current === selectedType
                ? 'Loading more orders...'
                : 'Load more orders'}
            </AppText>
          </Pressable>
        ) : null}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* ─── DETAILS MODAL ─────────────────────────────────── */}
      <OrderDetailsModal
        visible={detailsVisible}
        order={selectedOrder}
        onClose={closeOrderDetails}
        onTrack={() => {
          closeOrderDetails();
          if (selectedOrder) openTrackOrder(selectedOrder);
        }}
        onReorder={() => {
          if (selectedOrder) handleReorder(selectedOrder._id);
        }}
        onCancel={handleCancelOrder}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 14,
    },
    headerLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: colors.primary,
    },
    headerTitle: {
      fontSize: 25,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.4,
      marginTop: 2,
    },

    // ─── TABS — pill selector ───────────────────────────────
    tabsRow: {
      flexDirection: 'row',
      marginHorizontal: 18,
      backgroundColor: colors.elevatedSurface,
      borderRadius: 18,
      padding: 4,
      marginBottom: 14,
      borderWidth: 0,
    },
    tabBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      paddingHorizontal: 8,
      borderRadius: 14,
      gap: 6,
    },
    tabBtnActive: {
      backgroundColor: colors.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 4,
      elevation: 2,
    },
    tabBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.muted,
    },
    tabBtnTextActive: {
      color: colors.title,
    },
    tabBadge: {
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 5,
    },
    tabBadgeActive: {
      backgroundColor: colors.primary,
    },
    tabBadgeInactive: {
      backgroundColor: colors.borderLight,
    },
    tabBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.muted,
    },
    tabBadgeTextActive: {
      color: '#FFFFFF',
    },

    // ─── LIST ──────────────────────────────────────────────────
    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 6,
      paddingBottom: 28,
    },
    orderCard: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      padding: 18,
      marginBottom: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 12,
      elevation: 2,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    vendorThumb: {
      width: 58,
      height: 58,
      borderRadius: 18,
      backgroundColor: colors.elevatedSurface,
    },
    imagePlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
      borderRadius: 16,
    },
    imagePlaceholderMini: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
      borderRadius: 14,
    },
    vendorThumbFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
    },
    cardHeaderInfo: {
      flex: 1,
      marginLeft: 12,
      marginRight: 8,
    },
    vendorName: {
      fontSize: 16,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.2,
    },
    orderDate: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 3,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 10,
    },
    statusText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.2,
    },

    // ─── FOOD THUMBNAILS ───────────────────────────────────────
    foodThumbRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 14,
      gap: 10,
    },
    foodThumbItem: {
      position: 'relative',
    },
    foodThumbMini: {
      width: 58,
      height: 58,
      borderRadius: 16,
      backgroundColor: colors.elevatedSurface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.2 : 0.07,
      shadowRadius: 4,
      elevation: 2,
    },
    foodThumbQtyBadge: {
      position: 'absolute',
      bottom: -4,
      right: -4,
      backgroundColor: colors.primary,
      borderRadius: 7,
      paddingHorizontal: 5,
      paddingVertical: 2,
      borderWidth: 1.5,
      borderColor: colors.surface,
    },
    foodThumbQtyText: {
      color: '#FFFFFF',
      fontSize: 9,
      fontWeight: '900',
    },
    foodThumbMore: {
      width: 52,
      height: 52,
      borderRadius: 14,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    foodThumbMoreText: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '900',
      lineHeight: 15,
    },
    foodThumbMoreSub: {
      color: colors.primary,
      fontSize: 9,
      fontWeight: '600',
      opacity: 0.7,
    },

    // ─── ITEMS SUMMARY ─────────────────────────────────────────
    itemsSummaryWrap: {
      marginTop: 12,
    },
    itemsSummaryText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.text,
      lineHeight: 19,
    },
    deliveryDistanceSummary: {
      marginTop: 6,
      color: colors.muted,
      fontSize: 11,
      fontWeight: '600',
    },
    cardDivider: {
      height: 1,
      backgroundColor: colors.borderLight,
      marginVertical: 12,
    },

    // ─── CARD FOOTER ───────────────────────────────────────────
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    totalPriceLabel: {
      fontSize: 9,
      fontWeight: '800',
      color: colors.muted,
      letterSpacing: 0.6,
    },
    totalPriceText: {
      fontSize: 17,
      fontWeight: '900',
      color: colors.title,
      marginTop: 1,
    },
    cardActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    detailsBtn: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: colors.elevatedSurface,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    detailsBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    trackBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
      elevation: 4,
    },
    trackBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    reorderBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      borderWidth: 1.5,
      borderColor: colors.primaryBorder || colors.primary,
    },
    reorderBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.primary,
    },

    // ─── ERROR & LOADING ───────────────────────────────────────
    errorBox: {
      padding: 16,
      borderRadius: 14,
      backgroundColor: colors.dangerLight,
      alignItems: 'center',
      marginBottom: 16,
    },
    errorMsg: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.danger,
      textAlign: 'center',
    },
    retryBtn: {
      marginTop: 8,
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.danger,
    },
    retryText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    loadMoreButton: {
      minHeight: 44,
      marginTop: 16,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    loadMoreText: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '700',
    },
    loadingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadingText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.muted,
      marginTop: 12,
    },
  });
