// screens/TrackOrderScreen.js
import AppText from '../components/common/AppText';
import React, {
  useMemo,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  View,
  Pressable,
  ScrollView,
  AppState,
  StatusBar,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { format } from 'date-fns';
import { getOrderDetails, cancelOrder } from '../api/customerApi';
import { socket } from '../services/socket.js';
import { useAppTheme } from '../theme/ThemeContext';
import { useFeedback } from '../context/FeedbackContext';
import ConfirmationSheet from '../components/common/ConfirmationSheet';
import EmptyState from '../components/EmptyState';
import { SkeletonBox } from '../components/common/SkeletonBox';
import { getPaymentMethodLabel } from '../utils/paymentDisplay';
import ImageWithFallback from '../components/common/ImageWithFallback';
import {
  buildImageUrl,
  getFoodItemImageUri,
} from '../utils/foodImageHelper';
import {
  getOrderItemKey,
  getOrderItemName,
  getOrderItemOptions,
  getOrderItemTotal,
  getOrderItems,
} from '../utils/orderSummary';
import {
  getMapFitKey,
  getOrderRiderLocations,
  getOrderTrackingMapData,
  getOrderUpdatePayloads,
  getParentOrderMapMarkers,
  getRiderLocationFromEvent,
} from '../utils/orderTrackingUtils';
import { subscribeToOrderTrackingRooms } from '../utils/orderTrackingSocket';
import { getDialablePhone } from '../utils/riderDetailsUtils';

const STATUS_STEPS = [
  { id: 'placed', label: 'Order placed', icon: 'checkmark' },
  { id: 'confirmed', label: 'Confirmed', icon: 'checkmark' },
  { id: 'preparing', label: 'Preparing', icon: 'restaurant-outline' },
  {
    id: 'ready_for_pickup',
    label: 'Ready for pickup',
    icon: 'restaurant-outline',
  },
  { id: 'rider_assigned', label: 'Rider assigned', icon: 'bicycle-outline' },
  { id: 'picked_up', label: 'Picked up', icon: 'bicycle-outline' },
  { id: 'on_the_way', label: 'On the way', icon: 'bicycle-outline' },
  { id: 'delivered', label: 'Delivered', icon: 'home-outline' },
];

const STATUS_INDEX_MAP = Object.fromEntries(
  STATUS_STEPS.map((s, i) => [s.id, i]),
);
const LIVE_LOCATION_TIMEOUT_MS = 60_000;

const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#18231f' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#b7c8be' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#18231f' }] },
  {
    featureType: 'road',
    elementType: 'geometry',
    stylers: [{ color: '#293830' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#14211c' }],
  },
];

const formatMoney = value => {
  if (value === null || value === undefined || value === '') {
    return 'Not available';
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toFixed(2)}` : 'Not available';
};

const formatOrderTime = value => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? format(date, 'hh:mm a')
    : null;
};


export default function TrackOrderScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const { showSuccess, showError } = useFeedback();
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { order: initialOrder } = route.params || {};
  const orderId = initialOrder?._id || initialOrder?.id;

  const [order, setOrder] = useState(initialOrder || null);
  const [subOrders, setSubOrders] = useState(route.params?.subOrders || []);
  const [loading, setLoading] = useState(!initialOrder);
  const [loadingLocations, setLoadingLocations] = useState(Boolean(orderId));
  const [loadingSubOrders, setLoadingSubOrders] = useState(
    Boolean(initialOrder?.vendors?.length && !route.params?.subOrders?.length),
  );
  const [subOrderError, setSubOrderError] = useState('');
  const [riderLocations, setRiderLocations] = useState(() =>
    getOrderRiderLocations(initialOrder, route.params?.subOrders || []),
  );
  const [liveRiderOrderIds, setLiveRiderOrderIds] = useState({});
  const liveRiderOrderIdsRef = useRef({});
  const liveRiderTimeoutsRef = useRef({});
  const pollInterval = useRef(null);
  const trackingRoomIds = useMemo(
    () =>
      [
        ...new Set([
          orderId,
          ...subOrders.map(subOrder => subOrder?._id || subOrder?.id),
        ]),
      ]
        .filter(Boolean)
        .map(String),
    [orderId, subOrders],
  );
  const trackingRoomKey = trackingRoomIds.join('|');

  // ─── Socket listeners ──────────────────────────────────
  useEffect(() => {
    if (!orderId) return;

    if (!socket) {
      console.warn('⚠️ Socket unavailable – using polling only');
      return undefined;
    }

    const roomIds = trackingRoomKey.split('|').filter(Boolean);
    const unsubscribeFromRooms = subscribeToOrderTrackingRooms(
      socket,
      roomIds,
    );
    const clearLiveRiderTimeouts = () => {
      Object.values(liveRiderTimeoutsRef.current).forEach(clearTimeout);
      liveRiderTimeoutsRef.current = {};
    };
    const onSocketDisconnect = () => {
      clearLiveRiderTimeouts();
      liveRiderOrderIdsRef.current = {};
      setLiveRiderOrderIds({});
    };
    socket.on('disconnect', onSocketDisconnect);

    // Order status updates
    const onOrderUpdate = payload => {
      const { order: updatedOrder, subOrders: updatedSubOrders } =
        getOrderUpdatePayloads(payload);
      const updatedId = String(
        updatedOrder?._id ||
          updatedOrder?.id ||
          payload?.orderId ||
          '',
      );
      if (updatedOrder && updatedId === String(orderId)) {
        setOrder(current => ({ ...current, ...updatedOrder }));
      } else if (updatedOrder) {
        setSubOrders(current =>
          current.map(subOrder =>
            String(subOrder?._id || subOrder?.id) === updatedId
              ? { ...subOrder, ...updatedOrder }
              : subOrder,
          ),
        );
      }
      if (Array.isArray(payload?.subOrders)) {
        setSubOrders(payload.subOrders);
      } else if (updatedSubOrders.length) {
        setSubOrders(current => {
          const byId = new Map(
            current.map(subOrder => [
              String(subOrder?._id || subOrder?.id),
              subOrder,
            ]),
          );
          updatedSubOrders.forEach(subOrder => {
            const id = String(subOrder?._id || subOrder?.id);
            byId.set(id, { ...byId.get(id), ...subOrder });
          });
          return [...byId.values()];
        });
      }
      if (
        !updatedOrder &&
        updatedId === String(orderId) &&
        payload?.paymentStatus
      ) {
        setOrder(current => ({
          ...current,
          payment: { ...current?.payment, status: payload.paymentStatus },
        }));
      }
      if (
        updatedId === String(orderId) &&
        ['delivered', 'cancelled', 'rejected'].includes(
          updatedOrder?.status,
        )
      ) {
        if (pollInterval.current) clearInterval(pollInterval.current);
      }
    };
    socket.on('order:updated', onOrderUpdate);

    const onRiderLocation = data => {
      const update = getRiderLocationFromEvent(data, roomIds);
      if (!update) return;

      setRiderLocations(current => ({
        ...current,
        [update.orderId]: update.location,
      }));
      liveRiderOrderIdsRef.current = {
        ...liveRiderOrderIdsRef.current,
        [update.orderId]: true,
      };
      clearTimeout(liveRiderTimeoutsRef.current[update.orderId]);
      liveRiderTimeoutsRef.current[update.orderId] = setTimeout(() => {
        delete liveRiderTimeoutsRef.current[update.orderId];
        setLiveRiderOrderIds(current => {
          const next = { ...current };
          delete next[update.orderId];
          return next;
        });
      }, LIVE_LOCATION_TIMEOUT_MS);
      setLiveRiderOrderIds(current => ({
        ...current,
        [update.orderId]: true,
      }));
    };
    socket.on('rider:location', onRiderLocation);

    const onRiderAssigned = payload => {
      if (!payload?.rider) return;
      const assignedOrderId = String(payload.orderId || '');
      const rider = {
        _id: payload.rider.id,
        firstName: payload.rider.name?.split(/\s+/)[0] || '',
        lastName:
          payload.rider.name?.split(/\s+/).slice(1).join(' ') || '',
        phone: payload.rider.phone || '',
        profileImage: payload.rider.profileImage || '',
      };

      if (assignedOrderId === String(orderId)) {
        setOrder(current => ({ ...current, rider, status: 'rider_assigned' }));
      } else {
        setSubOrders(current =>
          current.map(subOrder =>
            String(subOrder._id || subOrder.id) === assignedOrderId
              ? { ...subOrder, rider, status: 'rider_assigned' }
              : subOrder,
          ),
        );
      }
    };
    socket.on('rider:assigned', onRiderAssigned);

    return () => {
      socket.off('order:updated', onOrderUpdate);
      socket.off('rider:location', onRiderLocation);
      socket.off('rider:assigned', onRiderAssigned);
      socket.off('disconnect', onSocketDisconnect);
      unsubscribeFromRooms();
    };
  }, [orderId, trackingRoomKey]);

  useEffect(
    () => () => {
      Object.values(liveRiderTimeoutsRef.current).forEach(clearTimeout);
      liveRiderTimeoutsRef.current = {};
    },
    [],
  );

  // ─── Polling fallback ──────────────────────────────────
  const fetchOrderDetails = useCallback(async () => {
    if (!orderId) return;
    try {
      if (order?.vendors?.length && subOrders.length === 0) {
        setLoadingSubOrders(true);
        setSubOrderError('');
      }
      const res = await getOrderDetails(orderId);
      const updated = res.data.order;
      const updatedSubOrders = res.data.subOrders || [];
      setOrder(updated);
      setSubOrders(updatedSubOrders);
      const fetchedLocations = getOrderRiderLocations(
        updated,
        updatedSubOrders,
      );
      setRiderLocations(current => ({
        ...fetchedLocations,
        ...Object.fromEntries(
          Object.keys(liveRiderOrderIdsRef.current)
            .filter(id => current[id])
            .map(id => [id, current[id]]),
        ),
      }));
      if (['delivered', 'cancelled', 'rejected'].includes(updated.status)) {
        if (pollInterval.current) clearInterval(pollInterval.current);
      }
    } catch (error) {
      if (order?.vendors?.length) {
        setSubOrderError(
          error.response?.data?.message || 'Unable to load vendor orders.',
        );
      }
      console.warn('Polling fetch error:', error);
    } finally {
      setLoadingSubOrders(false);
      setLoading(false);
      setLoadingLocations(false);
    }
  }, [order?.vendors?.length, orderId, subOrders.length]);

  useEffect(() => {
    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', nextState => {
      const resumed =
        /inactive|background/.test(previousState) && nextState === 'active';
      previousState = nextState;
      if (!resumed) return;
      if (socket && !socket.connected) socket.connect();
      fetchOrderDetails();
    });

    return () => subscription.remove();
  }, [fetchOrderDetails]);

  useEffect(() => {
    if (orderId) {
      fetchOrderDetails();
      pollInterval.current = setInterval(fetchOrderDetails, 10000);
    }
    return () => {
      if (pollInterval.current) clearInterval(pollInterval.current);
    };
  }, [fetchOrderDetails, orderId]);

  // ─── Cancel order ──────────────────────────────────────
  const handleCancel = () => {
    setConfirmCancelOpen(true);
  };

  const confirmCancelOrder = async () => {
    setCancellingOrder(true);
    try {
      await cancelOrder(orderId, 'Customer cancelled');
      setConfirmCancelOpen(false);
      showSuccess('Order cancelled', 'Your order has been cancelled.');
      fetchOrderDetails();
    } catch (error) {
      showError('Cancellation failed', 'Could not cancel this order.');
    } finally {
      setCancellingOrder(false);
    }
  };

  // ─── Loading ────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={{ padding: 16, gap: 14 }}>
          <SkeletonBox height={220} radius={20} />
          <SkeletonBox height={110} radius={18} />
          <SkeletonBox height={140} radius={18} />
        </View>
      </SafeAreaView>
    );
  }

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <EmptyState
          icon="receipt-outline"
          title="Order not found"
          subtitle="We could not locate this order. It may have been removed or is unavailable."
          actionLabel="Go Back"
          onAction={() => navigation.goBack()}
        />
      </SafeAreaView>
    );
  }

  if (order.vendors?.length) {
    return (
      <ParentOrderTracking
        navigation={navigation}
        order={order}
        subOrders={subOrders}
        riderLocations={riderLocations}
        loading={loadingSubOrders || loadingLocations}
        error={subOrderError}
        onRefresh={fetchOrderDetails}
        onCancel={handleCancel}
      />
    );
  }

  const statusIndex = STATUS_INDEX_MAP[order.status] ?? 0;
  const activeStep = Math.min(statusIndex, STATUS_STEPS.length - 1);
  const isActive =
    order.status !== 'delivered' &&
    order.status !== 'cancelled' &&
    order.status !== 'rejected';
  const canCancel =
    isActive && (order.status === 'placed' || order.status === 'confirmed');
  const orderItems = getOrderItems(order);

  // ─── Map coordinates ───────────────────────────────────
  const riderIsLive = Boolean(liveRiderOrderIds[String(orderId)]);
  const riderName = [order.rider?.firstName, order.rider?.lastName]
    .filter(Boolean)
    .join(' ');
  const { markers: mapMarkers, riderLocation } = getOrderTrackingMapData({
    order,
    orderId,
    riderLocations,
    isActive,
  });
  const estimatedDeliveryTime = formatOrderTime(order.estimatedDeliveryAt);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <View style={styles.container}>
        <View style={styles.mapContainer}>
          <TrackingMap
            markers={mapMarkers}
            loading={loadingLocations}
          />

          {/* Top Header Overlay */}
          <View style={styles.topHeader}>
            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.headerButton}
            >
              <Ionicons name="arrow-back" size={21} color={colors.title} />
            </Pressable>
            <View style={styles.headerCenter}>
              <AppText style={styles.headerTitle}>Track order</AppText>
              <AppText style={styles.headerSubtitle}>
                #{order.orderNumber}
              </AppText>
            </View>
            <View style={styles.headerButton}>
              <Ionicons
                name="headset-outline"
                size={21}
                color={colors.primary}
              />
            </View>
          </View>

          {isActive && (
            <View style={styles.mapStatus}>
              <View style={styles.mapStatusIcon}>
                <Ionicons
                  name={riderIsLive ? 'bicycle' : 'time-outline'}
                  size={18}
                  color={colors.onPrimary}
                />
              </View>
              <View style={styles.mapStatusContent}>
                <AppText style={styles.mapStatusTitle}>
                  {order.status === 'placed'
                    ? 'Order placed'
                    : order.status === 'confirmed'
                    ? 'Order confirmed'
                    : order.status === 'preparing'
                    ? 'Preparing your food'
                    : order.status === 'ready_for_pickup'
                    ? 'Ready for pickup'
                    : order.status === 'rider_assigned'
                    ? 'Rider assigned'
                    : order.status === 'picked_up'
                    ? 'Picked up'
                    : order.status === 'on_the_way'
                    ? 'On the way'
                    : 'Status'}
                </AppText>
                <AppText style={styles.mapStatusSubtitle} numberOfLines={1}>
                  {riderIsLive
                    ? `${riderName ? `${riderName} · ` : ''}Live location updates`
                    : riderLocation
                    ? 'Live rider location is unavailable; showing the latest known position'
                    : 'Live rider location is not available yet'}
                </AppText>
              </View>
              <View style={styles.liveBadge}>
                {riderIsLive ? <View style={styles.liveDot} /> : null}
                <AppText style={styles.liveText}>
                  {riderIsLive ? 'LIVE' : 'STATUS'}
                </AppText>
              </View>
            </View>
          )}
        </View>

        {/* Bottom Sheet – unchanged */}
        <View style={styles.bottomSheet}>
          <View style={styles.sheetHandle} />
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetContent}
          >
            {/* ... rest of bottom sheet (unchanged) ... */}
            {orderItems.length > 0 ? (
              <>
                <View style={styles.sectionHeader}>
                  <AppText style={styles.sectionTitle}>Your order</AppText>
                  <AppText style={styles.sectionAction}>
                    {orderItems.length}{' '}
                    {orderItems.length === 1 ? 'item' : 'items'}
                  </AppText>
                </View>
                <View style={styles.trackingItemsCard}>
                  {orderItems.map((item, index) => (
                    <View
                      key={getOrderItemKey(item, index, 'order-item')}
                      style={[
                        styles.trackingItemRow,
                        index === orderItems.length - 1 &&
                          styles.trackingItemRowLast,
                      ]}
                    >
                      <ImageWithFallback
                        uri={getFoodItemImageUri(item)}
                        style={styles.trackingItemImage}
                        placeholderStyle={styles.trackingItemImageFallback}
                        icon="fast-food-outline"
                        iconColor={colors.primary}
                        iconSize={21}
                        accessibilityLabel={getOrderItemName(item)}
                      />
                      <View style={styles.trackingItemContent}>
                        <AppText
                          numberOfLines={2}
                          style={styles.trackingItemName}
                        >
                          {getOrderItemName(item)}
                        </AppText>
                        <AppText style={styles.trackingItemMeta}>
                          Qty {item.quantity || 1}
                        </AppText>
                        {getOrderItemOptions(item) ? (
                          <AppText style={styles.trackingItemMeta}>
                            {getOrderItemOptions(item)}
                          </AppText>
                        ) : null}
                      </View>
                      <AppText style={styles.trackingItemPrice}>
                        {formatMoney(getOrderItemTotal(item))}
                      </AppText>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
            {!isActive ? (
              <DeliveryDone order={order} />
            ) : (
              <>
                {estimatedDeliveryTime ? (
                  <View style={styles.deliverySummary}>
                    <View>
                      <AppText style={styles.summaryLabel}>
                        ESTIMATED ARRIVAL
                      </AppText>
                      <AppText style={styles.summaryTime}>
                        {estimatedDeliveryTime}
                      </AppText>
                      <AppText style={styles.summarySubtitle}>
                        Estimated delivery
                      </AppText>
                    </View>
                    <View style={styles.summaryIcon}>
                      <Ionicons
                        name="time-outline"
                        size={27}
                        color={colors.primary}
                      />
                    </View>
                  </View>
                ) : null}

                <View style={styles.sectionHeader}>
                  <AppText style={styles.sectionTitle}>Order status</AppText>
                  <AppText style={styles.sectionAction}>Order updates</AppText>
                </View>

                <View style={styles.timelineCard}>
                  {STATUS_STEPS.slice(0, 7).map((step, index) => {
                    const isCompleted = index < activeStep;
                    const isActiveStep = index === activeStep;
                    const isLast = index === 6;
                    return (
                      <View key={step.id} style={styles.timelineRow}>
                        <View style={styles.timelineLeft}>
                          <View
                            style={[
                              styles.stepCircle,
                              isCompleted && styles.stepCircleCompleted,
                              isActiveStep && styles.stepCircleActive,
                            ]}
                          >
                            <Ionicons
                              name={isCompleted ? 'checkmark' : step.icon}
                              size={16}
                              color={
                                isCompleted || isActiveStep
                                  ? colors.onPrimary
                                  : colors.subtle
                              }
                            />
                          </View>
                          {!isLast && (
                            <View
                              style={[
                                styles.timelineLine,
                                isCompleted && styles.timelineLineCompleted,
                              ]}
                            />
                          )}
                        </View>
                        <View style={styles.stepContent}>
                          <View style={styles.stepTitleRow}>
                            <AppText
                              style={[
                                styles.stepTitle,
                                (isCompleted || isActiveStep) &&
                                  styles.stepTitleActive,
                              ]}
                            >
                              {step.label}
                            </AppText>
                            {isActiveStep && (
                              <View style={styles.currentBadge}>
                                <AppText style={styles.currentBadgeText}>
                                  CURRENT
                                </AppText>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {order.rider ? (
                  <>
                    <View style={styles.sectionHeader}>
                      <AppText style={styles.sectionTitle}>
                        Delivery partner
                      </AppText>
                    </View>
                    <View style={styles.riderCard}>
                      <ImageWithFallback
                        uri={buildImageUrl(order.rider.profileImage)}
                        style={styles.riderImage}
                        placeholderStyle={styles.riderImagePlaceholder}
                        icon="person-outline"
                        iconColor={colors.primary}
                        iconSize={22}
                      />
                      <View style={styles.riderContent}>
                        <AppText style={styles.riderName}>
                          {order.rider.firstName} {order.rider.lastName}
                        </AppText>
                        <AppText style={styles.riderMeta}>
                          Delivery partner · Assigned
                        </AppText>
                        {getDialablePhone(order.rider.phone) ? (
                          <AppText style={styles.riderMeta}>
                            {order.rider.phone}
                          </AppText>
                        ) : null}
                      </View>
                      {getDialablePhone(order.rider.phone) ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Call ${order.rider.firstName || 'delivery partner'}`}
                          onPress={() =>
                            Linking.openURL(
                              `tel:${getDialablePhone(order.rider.phone)}`,
                            ).catch(() =>
                              Alert.alert(
                                'Call unavailable',
                                'This device could not open the dialer.',
                              ),
                            )
                          }
                          style={styles.riderCallButton}
                        >
                          <Ionicons name="call" size={18} color="#FFFFFF" />
                        </Pressable>
                      ) : null}
                    </View>
                  </>
                ) : (
                  isActive &&
                  ['ready_for_pickup', 'preparing', 'confirmed', 'placed'].includes(
                    order.status,
                  ) && (
                    <>
                      <View style={styles.sectionHeader}>
                        <AppText style={styles.sectionTitle}>
                          Delivery partner
                        </AppText>
                      </View>
                      <View style={styles.riderPendingCard}>
                        <View style={styles.riderPendingIcon}>
                          <Ionicons
                            name="bicycle-outline"
                            size={21}
                            color={colors.primary}
                          />
                        </View>
                        <View style={styles.riderContent}>
                          <AppText style={styles.riderName}>
                            Finding your delivery partner
                          </AppText>
                          <AppText style={styles.riderMeta}>
                            We will update this when a rider is assigned.
                          </AppText>
                        </View>
                      </View>
                    </>
                  )
                )}

                <View style={styles.sectionHeader}>
                  <AppText style={styles.sectionTitle}>Delivery route</AppText>
                </View>

                <View style={styles.addressCard}>
                  <AddressItem
                    color={colors.info}
                    icon="restaurant-outline"
                    label="Restaurant"
                    value={order.vendor?.businessName || 'Restaurant'}
                  />
                  <View style={styles.addressConnector} />
                  <AddressItem
                    color={colors.primary}
                    icon="home-outline"
                    label="Delivering to"
                    value={order.deliveryAddress?.addressLine || 'Address'}
                  />
                </View>

                <View style={styles.orderInfoCard}>
                  <InfoRow
                    label="Order amount"
                    value={formatMoney(order.pricing?.grandTotal)}
                  />
                  <View style={styles.divider} />
                  <InfoRow
                    label="Payment"
                    value={`${getPaymentMethodLabel(order.payment?.method)} · ${
                      order.payment?.status || 'unknown'
                    }`}
                  />
                </View>

                {canCancel && (
                  <Pressable onPress={handleCancel} style={styles.cancelButton}>
                    <Ionicons
                      name="close-circle-outline"
                      size={19}
                      color={colors.danger}
                    />
                    <AppText style={styles.cancelButtonText}>
                      Cancel order
                    </AppText>
                  </Pressable>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>

      <ConfirmationSheet
        visible={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        onConfirm={confirmCancelOrder}
        loading={cancellingOrder}
        title="Cancel this order?"
        message="Are you sure you want to cancel this order? Any eligible refund will be processed automatically."
        confirmLabel="Cancel Order"
        cancelLabel="Keep Order"
        destructive
        icon="close-circle-outline"
      />
    </SafeAreaView>
  );
}

// function getMapRegion(markers) {
//   const coordinates = markers.map(marker => marker.coordinate);
//   const latitudes = coordinates.map(point => point.latitude);
//   const longitudes = coordinates.map(point => point.longitude);
//   const minLatitude = Math.min(...latitudes);
//   const maxLatitude = Math.max(...latitudes);
//   const minLongitude = Math.min(...longitudes);
//   const maxLongitude = Math.max(...longitudes);
//   return {
//     latitude: (minLatitude + maxLatitude) / 2,
//     longitude: (minLongitude + maxLongitude) / 2,
//     latitudeDelta: Math.max((maxLatitude - minLatitude) * 1.6, 0.012),
//     longitudeDelta: Math.max((maxLongitude - minLongitude) * 1.6, 0.012),
//   };
// }
function getMapRegion(markers) {
  const validCoordinates = (markers || [])
    .map(marker => marker?.coordinate)
    .filter(
      coordinate =>
        Number.isFinite(coordinate?.latitude) &&
        Number.isFinite(coordinate?.longitude) &&
        coordinate.latitude >= -90 &&
        coordinate.latitude <= 90 &&
        coordinate.longitude >= -180 &&
        coordinate.longitude <= 180,
    );

  if (!validCoordinates.length) return null;

  const latitudes = validCoordinates.map(point => point.latitude);
  const longitudes = validCoordinates.map(point => point.longitude);

  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);

  return {
    latitude: (minLatitude + maxLatitude) / 2,
    longitude: (minLongitude + maxLongitude) / 2,
    latitudeDelta: Math.max((maxLatitude - minLatitude) * 1.6, 0.012),
    longitudeDelta: Math.max((maxLongitude - minLongitude) * 1.6, 0.012),
  };
}

function TrackingMap({ markers = [], loading = false }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const mapRef = useRef(null);
  const mapReady = useRef(false);
  const lastFitKey = useRef(null);
  const riderMarkerRefs = useRef({});
  const lastRiderCoordinates = useRef({});

  const validMarkers = useMemo(
    () =>
      markers.filter(marker => {
        const coordinate = marker?.coordinate;

        return (
          Number.isFinite(coordinate?.latitude) &&
          Number.isFinite(coordinate?.longitude) &&
          coordinate.latitude >= -90 &&
          coordinate.latitude <= 90 &&
          coordinate.longitude >= -180 &&
          coordinate.longitude <= 180
        );
      }),
    [markers],
  );

  const initialRegion = useMemo(
    () => getMapRegion(validMarkers),
    [validMarkers],
  );

  const fitMap = useCallback(() => {
    if (!mapReady.current || !mapRef.current || !validMarkers.length) {
      return;
    }

    const fitKey = getMapFitKey(validMarkers);
    if (fitKey === lastFitKey.current) return;
    lastFitKey.current = fitKey;
    const coordinates = validMarkers.map(marker => marker.coordinate);

    if (coordinates.length > 1) {
      mapRef.current.fitToCoordinates(coordinates, {
        edgePadding: {
          top: 100,
          right: 55,
          bottom: 115,
          left: 55,
        },
        animated: true,
      });
    } else {
      const region = getMapRegion(validMarkers);

      if (region) {
        mapRef.current.animateToRegion(region, 450);
      }
    }
  }, [validMarkers]);

  useEffect(() => {
    if (mapReady.current) {
      const timeout = setTimeout(fitMap, 300);
      return () => clearTimeout(timeout);
    }
  }, [fitMap]);

  useEffect(() => {
    validMarkers.forEach(marker => {
      if (marker.type !== 'rider') return;

      const id = marker.id;
      const coordinate = marker.coordinate;
      const previous = lastRiderCoordinates.current[id];

      const markerRef = riderMarkerRefs.current[id];

      if (
        previous &&
        Platform.OS === 'android' &&
        markerRef &&
        typeof markerRef.animateMarkerToCoordinate === 'function' &&
        (previous.latitude !== coordinate.latitude ||
          previous.longitude !== coordinate.longitude)
      ) {
        markerRef.animateMarkerToCoordinate(coordinate, 700);
      }

      lastRiderCoordinates.current[id] = coordinate;
    });
  }, [validMarkers]);

  // No real coordinates available: never invent a map location.
  if (!validMarkers.length) {
    return (
      <View style={styles.mapUnavailable}>
        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <Ionicons name="location-outline" size={32} color={colors.muted} />
        )}

        <AppText style={styles.mapUnavailableText}>
          {loading
            ? 'Loading delivery locations...'
            : 'Location is not available yet. Please check again shortly.'}
        </AppText>
      </View>
    );
  }

  return (
    <View style={styles.trackingMapFrame}>
      <MapView
        ref={mapRef}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        style={StyleSheet.absoluteFillObject}
        initialRegion={initialRegion}
        customMapStyle={
          Platform.OS === 'android' && isDark ? DARK_MAP_STYLE : undefined
        }
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass
        showsScale
        toolbarEnabled={false}
        onMapReady={() => {
          mapReady.current = true;
          setTimeout(fitMap, 350);
        }}
      >
        {validMarkers.map(marker => {
          const isRestaurant = marker.type === 'restaurant';
          const isRider = marker.type === 'rider';

          const markerStyle = isRestaurant
            ? styles.restaurantMarker
            : isRider
            ? styles.riderMarker
            : styles.customerMarker;

          const icon = isRestaurant
            ? 'restaurant'
            : isRider
            ? 'bicycle'
            : 'home';

          return (
            <Marker
              key={marker.id}
              ref={
                isRider
                  ? ref => {
                      riderMarkerRefs.current[marker.id] = ref;
                    }
                  : undefined
              }
              coordinate={marker.coordinate}
              title={
                marker.title ||
                (isRestaurant
                  ? 'Restaurant'
                  : isRider
                  ? 'Delivery partner'
                  : 'Delivery address')
              }
              tracksViewChanges={false}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <View style={markerStyle}>
                <Ionicons
                  name={icon}
                  size={isRider ? 20 : 18}
                  color={colors.onPrimary}
                />
              </View>
            </Marker>
          );
        })}
      </MapView>

      {loading ? (
        <View style={styles.mapLoadingOverlay}>
          <ActivityIndicator size="small" color={colors.primary} />
          <AppText style={styles.mapLoadingText}>
            Updating delivery locations
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

// ─── Helper Components ──────────────────────────────────

function ParentOrderTracking({
  navigation,
  order,
  subOrders,
  riderLocations,
  loading,
  error,
  onRefresh,
  onCancel,
}) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const canCancel = ['placed', 'partially_cancelled'].includes(order.status);
  const assignedRiderCount = subOrders.filter(
    subOrder => subOrder.rider,
  ).length;
  const paymentStatus =
    order.payment?.method === 'cash' && order.payment?.status === 'pending'
      ? 'Due on delivery'
      : order.payment?.status || 'unknown';
  const parentMapMarkers = useMemo(
    () => getParentOrderMapMarkers({ order, subOrders, riderLocations }),
    [order, riderLocations, subOrders],
  );
  const hasRiderLocation = parentMapMarkers.some(
    marker => marker.type === 'rider',
  );
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScrollView contentContainerStyle={styles.parentContent}>
        <View style={styles.parentHeader}>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.goBack()}
            style={styles.parentIconButton}
          >
            <Ionicons name="arrow-back" size={21} color={colors.title} />
          </Pressable>
          <AppText style={styles.parentTitle}>Order status</AppText>
          <Pressable
            accessibilityRole="button"
            onPress={onRefresh}
            style={styles.parentIconButton}
          >
            <Ionicons name="refresh" size={20} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.parentMapContainer}>
          <TrackingMap
            markers={parentMapMarkers}
            loading={loading}
          />
          <View style={styles.parentMapStatus}>
            <View style={styles.mapStatusIcon}>
              <Ionicons name="bicycle" size={18} color={colors.onPrimary} />
            </View>
            <View style={styles.mapStatusContent}>
              <AppText style={styles.mapStatusTitle}>
                {String(order.status || 'unknown').replace(/_/g, ' ')}
              </AppText>
              <AppText style={styles.mapStatusSubtitle} numberOfLines={1}>
                {assignedRiderCount
                  ? !hasRiderLocation
                    ? 'Delivery partner location is not available yet'
                    : `${assignedRiderCount} delivery ${
                        assignedRiderCount === 1 ? 'partner' : 'partners'
                      } assigned · latest locations shown`
                  : 'Waiting for delivery partners'}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.parentSummary}>
          <AppText style={styles.parentOrderNumber}>
            {order.orderNumber || 'Order'}
          </AppText>
          <AppText style={styles.parentStatus}>
            {String(order.status || 'unknown').replace(/_/g, ' ')}
          </AppText>
          <InfoRow
            label="Server total"
            value={formatMoney(order.pricing?.grandTotal)}
          />
          <InfoRow
            label="Payment"
            value={`${getPaymentMethodLabel(
              order.payment?.method,
            )} · ${paymentStatus}`}
          />
        </View>

        <AppText style={styles.parentSectionTitle}>Vendor orders</AppText>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : error ? (
          <AppText style={styles.parentError}>{error}</AppText>
        ) : subOrders.length ? (
          subOrders.map((subOrder, index) => {
            const vendorName =
              subOrder.vendor?.businessName ||
              order.vendors?.find(
                vendor =>
                  String(vendor.vendorId) ===
                  String(subOrder.vendor?._id || subOrder.vendor),
              )?.businessName ||
              `Vendor order ${index + 1}`;
            return (
              <View key={subOrder._id || index} style={styles.parentVendorCard}>
                <View style={styles.parentVendorHeader}>
                  <View style={styles.parentVendorDetails}>
                    <AppText style={styles.parentVendorName}>
                      {vendorName}
                    </AppText>
                    <AppText style={styles.parentVendorStatus}>
                      {String(subOrder.status || 'unknown').replace(/_/g, ' ')}
                    </AppText>
                  </View>
                  <AppText style={styles.parentVendorTotal}>
                    {formatMoney(subOrder.pricing?.grandTotal)}
                  </AppText>
                </View>
                {subOrder.orderNumber ? (
                  <AppText style={styles.parentMeta}>
                    Order {subOrder.orderNumber}
                  </AppText>
                ) : null}
                {subOrder.cancellation?.reason ? (
                  <AppText style={styles.parentMeta}>
                    Cancellation: {subOrder.cancellation.reason}
                  </AppText>
                ) : null}
                {subOrder.rider ? (
                  <View style={styles.parentRiderRow}>
                    <ImageWithFallback
                      uri={buildImageUrl(subOrder.rider.profileImage)}
                      style={styles.parentRiderImage}
                      placeholderStyle={styles.parentRiderImageFallback}
                      icon="person-outline"
                      iconColor={colors.primary}
                      iconSize={18}
                    />
                    <View style={styles.parentRiderCopy}>
                      <AppText style={styles.parentRiderName}>
                        {[subOrder.rider.firstName, subOrder.rider.lastName]
                          .filter(Boolean)
                          .join(' ') || 'Delivery partner'}
                      </AppText>
                      <AppText style={styles.parentRiderMeta}>
                        Assigned · {subOrder.status?.replace(/_/g, ' ') || 'Rider assigned'}
                      </AppText>
                    </View>
                    {getDialablePhone(subOrder.rider.phone) ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Call delivery partner"
                        onPress={() =>
                          Linking.openURL(
                            `tel:${getDialablePhone(subOrder.rider.phone)}`,
                          )
                        }
                        style={styles.parentRiderCall}
                      >
                        <Ionicons name="call" size={16} color="#FFFFFF" />
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <AppText style={styles.parentMeta}>
                    Finding your delivery partner
                  </AppText>
                )}
                {getOrderItems(subOrder).map((item, itemIndex) => (
                  <View
                    key={getOrderItemKey(item, itemIndex, 'vendor-item')}
                    style={styles.parentItemRow}
                  >
                    <ImageWithFallback
                      uri={getFoodItemImageUri(item)}
                      style={styles.parentItemImage}
                      placeholderStyle={styles.parentItemImageFallback}
                      icon="fast-food-outline"
                      iconColor={colors.primary}
                      iconSize={18}
                      accessibilityLabel={getOrderItemName(item)}
                    />
                    <View style={styles.parentItemDetails}>
                      <AppText numberOfLines={2} style={styles.parentItemName}>
                        {getOrderItemName(item)}
                      </AppText>
                      <AppText style={styles.parentItemQuantity}>
                        Qty {item.quantity || 1}
                      </AppText>
                      {getOrderItemOptions(item) ? (
                        <AppText style={styles.parentItemQuantity}>
                          {getOrderItemOptions(item)}
                        </AppText>
                      ) : null}
                    </View>
                    <AppText style={styles.parentItemTotal}>
                      {formatMoney(getOrderItemTotal(item))}
                    </AppText>
                  </View>
                ))}
              </View>
            );
          })
        ) : (
          <AppText style={styles.parentMeta}>
            Vendor order details are not available.
          </AppText>
        )}

        {canCancel ? (
          <Pressable onPress={onCancel} style={styles.parentCancelButton}>
            <AppText style={styles.parentCancelText}>
              Cancel unaccepted orders
            </AppText>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function AddressItem({ color, icon, label, value }) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.addressItem}>
      <View style={[styles.addressIcon, { backgroundColor: `${color}15` }]}>
        <Ionicons name={icon} size={19} color={color} />
      </View>
      <View style={styles.addressContent}>
        <AppText style={styles.addressLabel}>{label}</AppText>
        <AppText style={styles.addressValue}>{value}</AppText>
      </View>
    </View>
  );
}

function InfoRow({ label, value }) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.infoRow}>
      <AppText style={styles.infoLabel}>{label}</AppText>
      <AppText style={styles.infoValue}>{value}</AppText>
    </View>
  );
}

function DeliveryDone({ order }) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isCancelled = ['cancelled', 'rejected'].includes(order.status);
  const title =
    order.status === 'delivered'
      ? 'Order delivered'
      : order.status === 'rejected'
      ? 'Order rejected'
      : 'Order cancelled';
  return (
    <View style={styles.deliveredState}>
      <View style={styles.deliveredIcon}>
        <Ionicons
          name={isCancelled ? 'close-circle' : 'checkmark-circle'}
          size={40}
          color={isCancelled ? colors.danger : colors.success}
        />
      </View>
      <AppText style={styles.deliveredTitle}>{title}</AppText>
      <AppText style={styles.deliveredSub}>
        {order.status === 'delivered'
          ? 'The backend reports that this order was delivered.'
          : 'The backend reports that this order did not complete.'}
      </AppText>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────
const createStyles = colors => {
  const PRIMARY = colors.primary;
  const DARK = colors.title;
  const MUTED = colors.muted;
  const BACKGROUND = colors.background;
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    container: { flex: 1, backgroundColor: colors.background },
    loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    parentContent: { flexGrow: 1, padding: 18, backgroundColor: BACKGROUND },
    parentMapContainer: {
      height: 280,
      marginBottom: 16,
      overflow: 'hidden',
      borderRadius: 22,
      backgroundColor: colors.elevatedSurface,
    },
    parentMapStatus: {
      position: 'absolute',
      left: 12,
      right: 12,
      bottom: 12,
      minHeight: 68,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.borderOverlay,
      backgroundColor: colors.surfaceOverlay,
      elevation: 6,
    },
    parentHeader: {
      marginBottom: 18,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    parentIconButton: {
      width: 42,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: colors.surface,
    },
    parentTitle: { color: DARK, fontSize: 18, fontWeight: '900' },
    parentSummary: {
      padding: 16,
      borderRadius: 22,
      backgroundColor: colors.surface,
    },
    parentOrderNumber: { color: DARK, fontSize: 18, fontWeight: '900' },
    parentStatus: {
      marginTop: 4,
      marginBottom: 12,
      color: PRIMARY,
      fontSize: 14,
      fontWeight: '800',
      textTransform: 'capitalize',
    },
    parentSectionTitle: {
      marginTop: 22,
      marginBottom: 10,
      color: DARK,
      fontSize: 16,
      fontWeight: '900',
    },
    parentVendorCard: {
      marginBottom: 12,
      padding: 17,
      borderRadius: 22,
      backgroundColor: colors.surface,
    },
    parentVendorHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
    },
    parentVendorDetails: { flex: 1, marginRight: 10 },
    parentVendorName: { color: DARK, fontSize: 14, fontWeight: '900' },
    parentVendorStatus: {
      marginTop: 4,
      color: PRIMARY,
      fontSize: 12,
      fontWeight: '800',
      textTransform: 'capitalize',
    },
    parentVendorTotal: { color: DARK, fontSize: 13, fontWeight: '900' },
    parentMeta: { marginTop: 8, color: MUTED, fontSize: 12, lineHeight: 17 },
    parentItemRow: {
      marginTop: 10,
      paddingTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    parentItemImage: { width: 48, height: 48, borderRadius: 12 },
    parentItemImageFallback: {
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
    },
    parentItemDetails: { flex: 1, marginHorizontal: 10 },
    parentItemName: { color: DARK, fontSize: 13, fontWeight: '700' },
    parentItemQuantity: { marginTop: 3, color: MUTED, fontSize: 11 },
    parentItemTotal: { color: DARK, fontSize: 13, fontWeight: '700' },
    parentRiderRow: {
      marginTop: 12,
      padding: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 14,
      backgroundColor: colors.primaryLight,
    },
    parentRiderImage: { width: 42, height: 42, borderRadius: 21 },
    parentRiderImageFallback: {
      borderRadius: 21,
      backgroundColor: colors.surface,
    },
    parentRiderCopy: { flex: 1, marginHorizontal: 10 },
    parentRiderName: { color: DARK, fontSize: 12, fontWeight: '900' },
    parentRiderMeta: {
      marginTop: 3,
      color: MUTED,
      fontSize: 10,
      textTransform: 'capitalize',
    },
    parentRiderCall: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 19,
      backgroundColor: PRIMARY,
    },
    parentError: { color: colors.danger, fontSize: 13, lineHeight: 19 },
    parentCancelButton: {
      minHeight: 48,
      marginTop: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: colors.dangerLight,
    },
    parentCancelText: { color: colors.danger, fontSize: 14, fontWeight: '800' },
    mapContainer: {
      height: '52%',
      minHeight: 250,
      maxHeight: 430,
      overflow: 'hidden',
      backgroundColor: colors.elevatedSurface,
    },
    mapUnavailable: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      padding: 24,
    },
    trackingMapFrame: { flex: 1 },
    mapLoadingOverlay: {
      position: 'absolute',
      top: 12,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 16,
      backgroundColor: colors.surfaceOverlay,
    },
    mapLoadingText: {
      color: DARK,
      fontSize: 11,
      fontWeight: '700',
    },
    mapUnavailableText: {
      color: MUTED,
      fontSize: 14,
      textAlign: 'center',
    },
    map: { ...StyleSheet.absoluteFillObject },
    mapFade: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 75,
      backgroundColor: colors.mapFade,
    },
    topHeader: {
      position: 'absolute',
      top: 14,
      left: 14,
      right: 14,
      height: 68,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 22,
      backgroundColor: colors.surfaceOverlay,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.1,
      shadowRadius: 14,
      elevation: 8,
      zIndex: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.borderOverlay,
    },
    headerButton: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.elevatedSurface,
    },
    headerCenter: { flex: 1, marginHorizontal: 12 },
    headerTitle: {
      color: DARK,
      fontSize: 16,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    headerSubtitle: {
      marginTop: 2,
      color: MUTED,
      fontSize: 12,
      fontWeight: '700',
    },
    mapStatus: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 18,
      minHeight: 74,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 20,
      backgroundColor: colors.surfaceOverlay,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.12,
      shadowRadius: 14,
      elevation: 8,
      zIndex: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.borderOverlay,
    },
    mapStatusIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: PRIMARY,
      shadowColor: PRIMARY,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
      elevation: 3,
    },
    mapStatusContent: { flex: 1, marginLeft: 12 },
    mapStatusTitle: { color: DARK, fontSize: 14, fontWeight: '800' },
    mapStatusSubtitle: {
      marginTop: 2,
      color: MUTED,
      fontSize: 12,
      fontWeight: '500',
    },
    liveBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 12,
      backgroundColor: colors.successLight,
    },
    liveDot: {
      width: 7,
      height: 7,
      marginRight: 6,
      borderRadius: 3.5,
      backgroundColor: colors.success,
    },
    liveText: {
      color: colors.success,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    restaurantMarker: {
      width: 44,
      height: 44,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: '#ffffff',
      backgroundColor: '#7C3AED',
      elevation: 6,
    },
    customerMarker: {
      width: 44,
      height: 44,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: '#ffffff',
      backgroundColor: DARK,
      elevation: 6,
    },
    riderMarker: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: '#ffffff',
      backgroundColor: PRIMARY,
      elevation: 7,
    },
    bottomSheet: {
      flex: 1,
      marginTop: -16,
      overflow: 'hidden',
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      backgroundColor: colors.surface,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: -6 },
      shadowOpacity: 0.08,
      shadowRadius: 18,
      elevation: 16,
    },
    sheetHandle: {
      width: 44,
      height: 4,
      marginTop: 10,
      marginBottom: 6,
      alignSelf: 'center',
      borderRadius: 2,
      backgroundColor: colors.border,
    },
    sheetContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 40 },
    trackingItemsCard: {
      paddingHorizontal: 14,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    trackingItemRow: {
      minHeight: 76,
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    trackingItemRowLast: { borderBottomWidth: 0 },
    trackingItemImage: { width: 54, height: 54, borderRadius: 14 },
    trackingItemImageFallback: {
      borderRadius: 14,
      backgroundColor: colors.primaryLight,
    },
    trackingItemContent: { flex: 1, marginHorizontal: 12 },
    trackingItemName: { color: DARK, fontSize: 13, fontWeight: '800' },
    trackingItemMeta: { marginTop: 4, color: MUTED, fontSize: 11 },
    trackingItemPrice: { color: DARK, fontSize: 13, fontWeight: '800' },
    deliverySummary: {
      padding: 18,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      backgroundColor: colors.primaryLight,
    },
    summaryLabel: {
      color: PRIMARY,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    summaryTime: {
      marginTop: 2,
      color: DARK,
      fontSize: 26,
      fontWeight: '900',
      letterSpacing: -0.5,
    },
    summarySubtitle: {
      marginTop: 3,
      color: MUTED,
      fontSize: 12,
      fontWeight: '500',
    },
    summaryIcon: {
      width: 52,
      height: 52,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      shadowColor: PRIMARY,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.15,
      shadowRadius: 6,
      elevation: 2,
    },
    sectionHeader: {
      marginTop: 22,
      marginBottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      color: DARK,
      fontSize: 16,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    sectionAction: { color: PRIMARY, fontSize: 12, fontWeight: '800' },
    timelineCard: {
      paddingHorizontal: 16,
      paddingVertical: 18,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    timelineRow: { minHeight: 64, flexDirection: 'row' },
    timelineLeft: { width: 40, alignItems: 'center' },
    stepCircle: {
      width: 32,
      height: 32,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.elevatedSurface,
    },
    stepCircleCompleted: { backgroundColor: colors.success },
    stepCircleActive: { backgroundColor: PRIMARY },
    timelineLine: {
      flex: 1,
      width: 2,
      marginVertical: 4,
      backgroundColor: colors.border,
    },
    timelineLineCompleted: { backgroundColor: colors.successBorder },
    stepContent: { flex: 1, paddingTop: 4, paddingLeft: 12 },
    stepTitleRow: { flexDirection: 'row', alignItems: 'center' },
    stepTitle: { color: colors.subtle, fontSize: 13, fontWeight: '700' },
    stepTitleActive: { color: DARK, fontWeight: '900' },
    currentBadge: {
      marginLeft: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
      backgroundColor: colors.primaryLight,
    },
    currentBadgeText: { color: PRIMARY, fontSize: 10, fontWeight: '800' },
    riderCard: {
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    riderImage: {
      width: 52,
      height: 52,
      borderRadius: 16,
      backgroundColor: colors.elevatedSurface,
    },
    riderImagePlaceholder: {
      width: 52,
      height: 52,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 16,
      backgroundColor: colors.primaryLight,
    },
    riderContent: { flex: 1, marginLeft: 12 },
    riderName: { color: DARK, fontSize: 15, fontWeight: '800' },
    riderMeta: { marginTop: 3, color: MUTED, fontSize: 11, lineHeight: 16 },
    riderCallButton: {
      width: 42,
      height: 42,
      marginLeft: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: PRIMARY,
    },
    riderPendingCard: {
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      backgroundColor: colors.primaryLight,
    },
    riderPendingIcon: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: colors.surface,
    },
    ratingRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center' },
    ratingText: {
      marginLeft: 5,
      color: MUTED,
      fontSize: 12,
      fontWeight: '600',
    },
    riderAction: {
      width: 42,
      height: 42,
      marginLeft: 8,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    addressCard: {
      padding: 16,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    addressItem: { flexDirection: 'row', alignItems: 'center' },
    addressIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addressContent: { flex: 1, marginLeft: 12 },
    addressLabel: { color: MUTED, fontSize: 11, fontWeight: '700' },
    addressValue: {
      marginTop: 3,
      color: DARK,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
    },
    addressConnector: {
      width: 2,
      height: 20,
      marginLeft: 20,
      marginVertical: 4,
      backgroundColor: colors.border,
    },
    orderInfoCard: {
      marginTop: 16,
      padding: 16,
      borderRadius: 20,
      backgroundColor: colors.elevatedSurface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    infoLabel: { color: MUTED, fontSize: 13, fontWeight: '600' },
    infoValue: { color: DARK, fontSize: 13, fontWeight: '800' },
    divider: { height: 1, marginVertical: 12, backgroundColor: colors.border },
    cancelButton: {
      height: 48,
      marginTop: 18,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      backgroundColor: colors.dangerLight,
    },
    cancelButtonText: {
      marginLeft: 7,
      color: colors.danger,
      fontSize: 13,
      fontWeight: '800',
    },
    deliveredState: { paddingVertical: 40, alignItems: 'center' },
    deliveredIcon: {
      width: 80,
      height: 80,
      borderRadius: 40,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.successLight,
    },
    deliveredTitle: {
      marginTop: 18,
      color: DARK,
      fontSize: 22,
      fontWeight: '900',
    },
    deliveredSub: {
      maxWidth: 290,
      marginTop: 8,
      color: MUTED,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
    },
  });
};
