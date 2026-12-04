// screens/TrackOrderScreen.js
import AppText from '../components/common/AppText';
import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { View, Pressable, ScrollView, StatusBar, StyleSheet, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { format } from 'date-fns';
import { getOrderDetails, cancelOrder } from '../api/customerApi';
import { socket } from '../services/socket.js';
import { useAppTheme } from '../theme/ThemeContext';
import ImageWithFallback from '../components/common/ImageWithFallback';
import {
  getFoodFallbackImage,
  getFoodItemImageUri,
} from '../utils/foodImageHelper';
import {
  getOrderItemKey,
  getOrderItemName,
  getOrderItemTotal,
  getOrderItems,
} from '../utils/orderSummary';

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

const getValidCoordinatePair = coordinates => {
  if (
    !Array.isArray(coordinates) ||
    coordinates.length < 2 ||
    coordinates
      .slice(0, 2)
      .some(value => value === null || value === undefined || value === '')
  ) {
    return null;
  }
  const [longitude, latitude] = coordinates.map(Number);
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  )
    ? [longitude, latitude]
    : null;
};

export default function TrackOrderScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { order: initialOrder } = route.params || {};
  const orderId = initialOrder?._id || initialOrder?.id;

  const [order, setOrder] = useState(initialOrder || null);
  const [subOrders, setSubOrders] = useState(route.params?.subOrders || []);
  const [loading, setLoading] = useState(!initialOrder);
  const [loadingSubOrders, setLoadingSubOrders] = useState(
    Boolean(initialOrder?.vendors?.length && !route.params?.subOrders?.length),
  );
  const [subOrderError, setSubOrderError] = useState('');
  const [riderLocation, setRiderLocation] = useState(null);
  const pollInterval = useRef(null);

  // ─── Socket listeners ──────────────────────────────────
  useEffect(() => {
    if (!orderId) return;

    if (!socket) {
      console.warn('⚠️ Socket unavailable – using polling only');
      return undefined;
    }

    let orderRoomJoined = false;
    const joinOrderRoom = () => {
      if (orderRoomJoined) return;
      orderRoomJoined = true;
      socket.emit('join-order', orderId);
    };
    const onSocketDisconnect = () => {
      orderRoomJoined = false;
    };
    socket.on('connect', joinOrderRoom);
    socket.on('disconnect', onSocketDisconnect);
    if (socket.connected) joinOrderRoom();

    // Order status updates
    const onOrderUpdate = updatedOrder => {
      setOrder(updatedOrder);
      if (
        ['delivered', 'cancelled', 'rejected'].includes(updatedOrder.status)
      ) {
        if (pollInterval.current) clearInterval(pollInterval.current);
      }
    };
    socket.on('order:updated', onOrderUpdate);

    // Rider location updates
    const onRiderLocation = data => {
      const coordinates = getValidCoordinatePair([
        data?.longitude,
        data?.latitude,
      ]);
      if (coordinates) {
        setRiderLocation({
          latitude: coordinates[1],
          longitude: coordinates[0],
        });
      }
    };
    socket.on('rider:location', onRiderLocation);

    return () => {
      socket.off('order:updated', onOrderUpdate);
      socket.off('rider:location', onRiderLocation);
      socket.off('connect', joinOrderRoom);
      socket.off('disconnect', onSocketDisconnect);
      if (socket.connected) socket.emit('leave-order', orderId);
    };
  }, [orderId]);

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
      setOrder(updated);
      setSubOrders(res.data.subOrders || []);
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
    }
  }, [order?.vendors?.length, orderId, subOrders.length]);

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
  const handleCancel = async () => {
    Alert.alert(
      'Cancel order?',
      'Are you sure you want to cancel this order?',
      [
        { text: 'Keep order', style: 'cancel' },
        {
          text: 'Cancel order',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelOrder(orderId, 'Customer cancelled');
              Alert.alert('Cancelled', 'Order has been cancelled.');
              fetchOrderDetails();
            } catch (error) {
              Alert.alert('Error', 'Could not cancel order.');
            }
          },
        },
      ],
    );
  };

  // ─── Loading ────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loader}>
          <AppText>Order not found</AppText>
        </View>
      </SafeAreaView>
    );
  }

  if (order.vendors?.length) {
    return (
      <ParentOrderTracking
        navigation={navigation}
        order={order}
        subOrders={subOrders}
        loading={loadingSubOrders}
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
  const vendorCoords = order.vendor?.address?.location?.coordinates;
  const customerCoords = order.deliveryAddress?.location?.coordinates;
  const validVendorCoords = getValidCoordinatePair(vendorCoords);
  const validCustomerCoords = getValidCoordinatePair(customerCoords);
  const hasMapCoordinates = Boolean(validVendorCoords && validCustomerCoords);
  const [vendorLng = 0, vendorLat = 0] = validVendorCoords || [];
  const [customerLng = 0, customerLat = 0] = validCustomerCoords || [];

  const mapRegion = {
    latitude: (vendorLat + customerLat) / 2,
    longitude: (vendorLng + customerLng) / 2,
    latitudeDelta: 0.03,
    longitudeDelta: 0.03,
  };
  const updatedTime = formatOrderTime(order.updatedAt);
  const estimatedDeliveryTime = formatOrderTime(order.estimatedDeliveryAt);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <View style={styles.container}>
        <View style={styles.mapContainer}>
          {hasMapCoordinates ? (
            <MapView
              provider={PROVIDER_GOOGLE}
              style={{ flex: 1 }}
              region={mapRegion}
              customMapStyle={isDark ? DARK_MAP_STYLE : undefined}
              showsUserLocation={false}
              showsMyLocationButton={false}
            >
              <Marker
                coordinate={{ latitude: vendorLat, longitude: vendorLng }}
              >
                <View style={styles.restaurantMarker}>
                  <Ionicons name="restaurant" size={18} color={colors.onPrimary} />
                </View>
              </Marker>

              <Marker
                coordinate={{ latitude: customerLat, longitude: customerLng }}
              >
                <View style={styles.customerMarker}>
                  <Ionicons name="home" size={18} color={colors.onPrimary} />
                </View>
              </Marker>

              {isActive && riderLocation ? (
                <Marker
                  coordinate={{
                    latitude: riderLocation.latitude,
                    longitude: riderLocation.longitude,
                  }}
                >
                  <View style={styles.riderMarker}>
                    <Ionicons name="bicycle" size={20} color={colors.onPrimary} />
                  </View>
                </Marker>
              ) : null}
            </MapView>
          ) : (
            <View style={styles.mapUnavailable}>
              <AppText style={styles.mapUnavailableText}>
                Live route is unavailable for this order.
              </AppText>
            </View>
          )}

          {hasMapCoordinates ? <View style={styles.mapFade} /> : null}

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
              <AppText style={styles.headerSubtitle}>#{order.orderNumber}</AppText>
            </View>
            <View style={styles.headerButton}>
              <Ionicons name="headset-outline" size={21} color={colors.primary} />
            </View>
          </View>

          {isActive && (
            <View style={styles.mapStatus}>
              <View style={styles.mapStatusIcon}>
                <Ionicons
                  name={riderLocation ? 'bicycle' : 'time-outline'}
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
                <AppText style={styles.mapStatusSubtitle}>
                  {updatedTime ? `Updated ${updatedTime}` : 'Update time unavailable'}
                </AppText>
              </View>
              <View style={styles.liveBadge}>
                {riderLocation ? <View style={styles.liveDot} /> : null}
                <AppText style={styles.liveText}>
                  {riderLocation ? 'LIVE' : 'STATUS'}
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
                    {orderItems.length} {orderItems.length === 1 ? 'item' : 'items'}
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
                        fallbackUri={getFoodFallbackImage(getOrderItemName(item))}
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
                <View style={styles.deliverySummary}>
                  <View>
                    <AppText style={styles.summaryLabel}>ARRIVING IN</AppText>
                    <AppText style={styles.summaryTime}>
                      {estimatedDeliveryTime || 'Not available'}
                    </AppText>
                    <AppText style={styles.summarySubtitle}>
                      Estimated delivery
                    </AppText>
                  </View>
                  <View style={styles.summaryIcon}>
                    <Ionicons name="time-outline" size={27} color={colors.primary} />
                  </View>
                </View>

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

                {order.rider && (
                  <>
                    <View style={styles.sectionHeader}>
                      <AppText style={styles.sectionTitle}>Delivery partner</AppText>
                    </View>
                    <View style={styles.riderCard}>
                      <ImageWithFallback
                        uri={order.rider.profileImage}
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
                      </View>
                    </View>
                  </>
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
                    value={`${order.payment?.method || 'Unknown'} · ${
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
                    <AppText style={styles.cancelButtonText}>Cancel order</AppText>
                  </Pressable>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ─── Helper Components (unchanged) ──────────────────────

function ParentOrderTracking({
  navigation,
  order,
  subOrders,
  loading,
  error,
  onRefresh,
  onCancel,
}) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const canCancel = ['placed', 'partially_cancelled'].includes(order.status);
  const paymentStatus =
    order.payment?.method === 'cash' && order.payment?.status === 'pending'
      ? 'Due on delivery'
      : order.payment?.status || 'unknown';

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
            value={`${order.payment?.method || 'Unknown'} · ${paymentStatus}`}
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
              order.vendors?.find(
                vendor => String(vendor.vendorId) === String(subOrder.vendor),
              )?.businessName || `Vendor order ${index + 1}`;
            return (
              <View key={subOrder._id || index} style={styles.parentVendorCard}>
                <View style={styles.parentVendorHeader}>
                  <View style={styles.parentVendorDetails}>
                    <AppText style={styles.parentVendorName}>{vendorName}</AppText>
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
                {getOrderItems(subOrder).map((item, itemIndex) => (
                  <View
                    key={getOrderItemKey(item, itemIndex, 'vendor-item')}
                    style={styles.parentItemRow}
                  >
                    <ImageWithFallback
                      uri={getFoodItemImageUri(item)}
                      fallbackUri={getFoodFallbackImage(getOrderItemName(item))}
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
    height: '58%',
    overflow: 'hidden',
    backgroundColor: colors.elevatedSurface,
  },
  mapUnavailable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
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
  ratingRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center' },
  ratingText: { marginLeft: 5, color: MUTED, fontSize: 12, fontWeight: '600' },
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
