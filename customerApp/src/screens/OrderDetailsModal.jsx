// OrderDetailsModal.js
import AppText from '../components/common/AppText';
import AppTextInput from '../components/common/AppTextInput';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, Alert, Image } from "react-native";
import { format } from 'date-fns';
import Ionicons from '@react-native-vector-icons/ionicons';
import { getOrderDetails } from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';
import { getPaymentMethodLabel } from '../utils/paymentDisplay';
import { getFoodItemImageUri } from '../utils/foodImageHelper';
import { formatDistanceDetails } from '../utils/distanceUtils';

const formatMoney = value => {
  if (value === null || value === undefined || value === '') {
    return 'Not available';
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toFixed(2)}` : 'Not available';
};

function OrderItemImage({ item, colors, styles }) {
  const imageUri = getFoodItemImageUri(item);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [imageUri]);

  if (!imageUri || imageFailed) {
    return (
      <View style={[styles.itemImage, styles.imagePlaceholder]}>
        <Ionicons
          name="fast-food-outline"
          size={18}
          color={colors.muted}
        />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: imageUri }}
      style={styles.itemImage}
      onError={() => setImageFailed(true)}
    />
  );
}

// ─── Status mapping ──────────────────────────────────────
const STATUS_MAP = {
  placed: { label: 'Placed', color: 'warning' },
  confirmed: { label: 'Confirmed', color: 'info' },
  preparing: { label: 'Preparing', color: 'primary' },
  ready_for_pickup: { label: 'Ready', color: 'success' },
  rider_assigned: { label: 'Rider Assigned', color: 'info' },
  picked_up: { label: 'Picked Up', color: 'secondary' },
  on_the_way: { label: 'On the Way', color: 'warning' },
  delivered: { label: 'Delivered', color: 'success' },
  cancelled: { label: 'Cancelled', color: 'danger' },
  rejected: { label: 'Rejected', color: 'muted' },
  partially_cancelled: { label: 'Partially cancelled', color: 'warning' },
};

const getStatusInfo = (status, colors) => {
  const statusInfo = STATUS_MAP[status] || STATUS_MAP.placed;
  return { ...statusInfo, color: colors[statusInfo.color] };
};

export default function OrderDetailsModal({
  visible,
  order,
  onClose,
  onTrack,
  onReorder,
  onCancel,
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const translateY = useRef(new Animated.Value(-760)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [detailSubOrders, setDetailSubOrders] = useState([]);
  const [loadingSubOrders, setLoadingSubOrders] = useState(false);
  const [subOrderError, setSubOrderError] = useState('');

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 72,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [backdropOpacity, translateY, visible]);

  useEffect(() => {
    if (!visible || !order?.vendors?.length) {
      setDetailSubOrders([]);
      setSubOrderError('');
      return undefined;
    }

    let active = true;
    setLoadingSubOrders(true);
    setSubOrderError('');
    getOrderDetails(order._id)
      .then(response => {
        if (active) setDetailSubOrders(response?.data?.subOrders || []);
      })
      .catch(error => {
        if (active) {
          setSubOrderError(
            error.response?.data?.message || 'Unable to load vendor orders.',
          );
        }
      })
      .finally(() => {
        if (active) setLoadingSubOrders(false);
      });

    return () => {
      active = false;
    };
  }, [order?._id, order?.vendors?.length, visible]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -760,
        duration: 230,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 190,
        useNativeDriver: true,
      }),
    ]).start(onClose);
  };

  if (!order) return null;

  const statusInfo = getStatusInfo(order.status, colors);
  const isActive =
    order.status !== 'delivered' &&
    order.status !== 'cancelled' &&
    order.status !== 'rejected';
  const isParentOrder = Boolean(order.vendors?.length);
  const canCancel =
    isActive &&
    (isParentOrder
      ? ['placed', 'partially_cancelled'].includes(order.status)
      : order.status === 'placed' || order.status === 'confirmed');
  const paymentStatus = order.payment?.status || 'unknown';
  const paymentLabel =
    order.payment?.method === 'cash' && paymentStatus === 'pending'
      ? 'Due on delivery'
      : paymentStatus.replace(/_/g, ' ');
  const paymentMethodLabel = getPaymentMethodLabel(order.payment?.method);
  const deliveryRoutes = order.pricing?.delivery?.vendors?.length
    ? order.pricing.delivery.vendors
    : Number.isFinite(order.pricing?.delivery?.distanceMeters) &&
        order.pricing.delivery.distanceMeters >= 0
      ? [{
          businessName:
            typeof order.vendor === 'object'
              ? order.vendor.businessName
              : 'Restaurant',
          distanceMeters: order.pricing.delivery.distanceMeters,
          delivery: order.pricing.delivery,
        }]
      : [];

  const handleCancelOrder = async () => {
    if (!cancelReason.trim()) {
      Alert.alert('Error', 'Please provide a reason for cancellation.');
      return;
    }
    if (!onCancel) {
      Alert.alert('Error', 'Order cancellation is unavailable.');
      return;
    }
    try {
      await onCancel?.(order._id, cancelReason.trim());
      setShowCancelModal(false);
      setCancelReason('');
    } catch (error) {
      Alert.alert(
        'Error',
        error.response?.data?.message || 'Failed to cancel order.',
      );
      console.error(error);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={handleClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable onPress={handleClose} style={StyleSheet.absoluteFill} />
        </Animated.View>

        <Animated.View
          style={[styles.modalCard, { transform: [{ translateY }] }]}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText style={styles.eyebrow}>ORDER DETAILS</AppText>
              <AppText numberOfLines={1} style={styles.title}>
                {order.vendors
                  ?.map(vendor => vendor.businessName)
                  .filter(Boolean)
                  .join(', ') ||
                  order.vendor?.businessName ||
                  'Restaurant'}
              </AppText>
              <AppText style={styles.orderId}>#{order.orderNumber}</AppText>
            </View>
            <Pressable onPress={handleClose} style={styles.closeButton}>
              <Ionicons name="close" size={21} color={colors.title} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.statusHero}>
              <View style={styles.statusGlow} />
              <View
                style={[
                  styles.statusIcon,
                  { backgroundColor: statusInfo.color },
                ]}
              >
                <Ionicons
                  name={
                    isActive
                      ? 'restaurant-outline'
                      : order.status === 'delivered'
                      ? 'checkmark-circle-outline'
                      : 'close-circle-outline'
                  }
                  size={24}
                  color={colors.onPrimary}
                />
              </View>
              <View style={styles.statusContent}>
                <AppText style={styles.statusLabel}>CURRENT STATUS</AppText>
                <AppText style={styles.statusValue}>{statusInfo.label}</AppText>
                <AppText style={styles.statusDate}>
                  {format(new Date(order.createdAt), 'dd MMM, hh:mm a')}
                </AppText>
              </View>
              <View style={styles.amountWrap}>
                <AppText style={styles.amountLabel}>
                  {paymentLabel.toUpperCase()}
                </AppText>
                <AppText style={styles.amount}>
                  {formatMoney(order.pricing?.grandTotal)}
                </AppText>
              </View>
            </View>

            <SectionLabel
              title="Your items"
              icon="fast-food-outline"
              colors={colors}
              styles={styles}
            />
            {isParentOrder ? (
              loadingSubOrders ? (
                <ActivityIndicator color={colors.primary} />
              ) : subOrderError ? (
                <AppText style={styles.errorText}>{subOrderError}</AppText>
              ) : detailSubOrders.length === 0 ? (
                <AppText style={styles.errorText}>
                  Vendor order details are not available.
                </AppText>
              ) : (
                detailSubOrders.map((subOrder, subOrderIndex) => {
                  const vendorName =
                    order.vendors.find(
                      vendor =>
                        String(vendor.vendorId) === String(subOrder.vendor),
                    )?.businessName || `Vendor order ${subOrderIndex + 1}`;
                  return (
                    <View
                      key={subOrder._id || subOrderIndex}
                      style={styles.card}
                    >
                      <AppText style={styles.subOrderHeading}>{vendorName}</AppText>
                      <AppText style={styles.subOrderStatus}>
                        {String(subOrder.status || 'unknown').replace(
                          /_/g,
                          ' ',
                        )}
                        {subOrder.orderNumber
                          ? ` · ${subOrder.orderNumber}`
                          : ''}
                      </AppText>
                      {subOrder.cancellation?.reason ? (
                        <AppText style={styles.subOrderStatus}>
                          Cancellation: {subOrder.cancellation.reason}
                        </AppText>
                      ) : null}
                      {subOrder.items?.map((item, index) => (
                        <View
                          key={item.product?._id || `${subOrderIndex}-${index}`}
                          style={styles.itemRow}
                        >
                          <OrderItemImage
                            item={item}
                            colors={colors}
                            styles={styles}
                          />
                          <View style={styles.quantity}>
                            <AppText style={styles.quantityText}>
                              {item.quantity}×
                            </AppText>
                          </View>
                          <View style={styles.itemContent}>
                            <AppText style={styles.itemName}>{item.name}</AppText>
                          </View>
                          <AppText style={styles.itemPrice}>
                            {formatMoney(item.totalPrice)}
                          </AppText>
                        </View>
                      ))}
                      <BillRow
                        styles={styles}
                        label="Vendor order total"
                        value={formatMoney(subOrder.pricing?.grandTotal)}
                        strong
                      />
                    </View>
                  );
                })
              )
            ) : (
              <View style={styles.card}>
                {order.items?.map((item, index) => (
                  <React.Fragment key={item.product?._id || index}>
                    <View style={styles.itemRow}>
                      <OrderItemImage
                        item={item}
                        colors={colors}
                        styles={styles}
                      />
                      <View style={styles.quantity}>
                        <AppText style={styles.quantityText}>
                          {item.quantity}×
                        </AppText>
                      </View>
                      <View style={styles.itemContent}>
                        <AppText style={styles.itemName}>{item.name}</AppText>
                        {item.variant &&
                          Object.keys(item.variant).length > 0 && (
                            <AppText style={styles.itemType}>
                              {Object.entries(item.variant)
                                .map(([k, v]) => `${k}: ${v}`)
                                .join(', ')}
                            </AppText>
                          )}
                      </View>
                      <AppText style={styles.itemPrice}>
                        {formatMoney(item.totalPrice)}
                      </AppText>
                    </View>
                    {index < order.items.length - 1 && (
                      <View style={styles.rowDivider} />
                    )}
                  </React.Fragment>
                ))}
              </View>
            )}

            <SectionLabel
              title="Bill details"
              icon="receipt-outline"
              colors={colors}
              styles={styles}
            />
            <View style={styles.card}>
              <BillRow
                styles={styles}
                label="Item total"
                value={formatMoney(order.pricing?.itemTotal)}
              />
              <BillRow
                styles={styles}
                label="Delivery fee"
                value={formatMoney(order.pricing?.deliveryCharge)}
              />
              {deliveryRoutes.map((route, index) => {
                const detail = route.delivery || route;
                const distance = formatDistanceDetails(
                  Number(route.distanceMeters ?? detail.distanceMeters),
                );
                if (!distance) return null;
                return (
                  <View
                    key={`${route.vendorId || route.businessName}-${index}`}
                    style={{ paddingVertical: 6 }}
                  >
                    <AppText style={styles.deliveryRouteTitle}>
                      {route.businessName || 'Vendor'} · {distance}
                    </AppText>
                    <AppText style={styles.deliveryRouteCaption}>
                      Base {formatMoney(detail.baseFee)} + distance charge{' '}
                      {formatMoney(detail.additionalDistanceCharge)} · minimum{' '}
                      {formatMoney(detail.minimumFee)}
                    </AppText>
                  </View>
                );
              })}
              <BillRow
                styles={styles}
                label="Packaging"
                value={formatMoney(order.pricing?.packagingCharge)}
              />
              <BillRow
                styles={styles}
                label="Platform fee"
                value={formatMoney(order.pricing?.platformFee)}
              />
              <BillRow
                styles={styles}
                label="Tax"
                value={formatMoney(order.pricing?.tax)}
              />
              {order.pricing?.discount > 0 && (
                <BillRow
                  styles={styles}
                  label="Discount"
                  value={`-${formatMoney(order.pricing.discount)}`}
                  success
                />
              )}
              <View style={styles.billDivider} />
              <BillRow
                styles={styles}
                label="Server total"
                value={formatMoney(order.pricing?.grandTotal)}
                strong
              />
              <BillRow
                styles={styles}
                label="Payment method"
                value={paymentMethodLabel}
              />
              <BillRow
                styles={styles}
                label="Payment status"
                value={paymentLabel}
              />
            </View>

            <SectionLabel
              title="Delivery address"
              icon="location-outline"
              colors={colors}
              styles={styles}
            />
            <View style={styles.addressCard}>
              <View style={styles.addressIcon}>
                <Ionicons
                  name="home-outline"
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.addressContent}>
                <AppText style={styles.addressType}>Delivery</AppText>
                <AppText style={styles.addressText}>
                  {order.deliveryAddress?.addressLine}
                  {order.deliveryAddress?.city &&
                    `, ${order.deliveryAddress.city}`}
                  {order.deliveryAddress?.state &&
                    `, ${order.deliveryAddress.state}`}
                  {order.deliveryAddress?.pincode &&
                    ` - ${order.deliveryAddress.pincode}`}
                </AppText>
                {order.deliveryAddress?.phone && (
                  <AppText style={styles.addressPhone}>
                    📞 {order.deliveryAddress.phone}
                  </AppText>
                )}
              </View>
              <Ionicons
                name="checkmark-circle"
                size={19}
                color={colors.success}
              />
            </View>

            <View style={styles.buttonRow}>
              {canCancel && (
                <Pressable
                  onPress={() => setShowCancelModal(true)}
                  style={[styles.supportButton, { borderColor: colors.danger }]}
                >
                  <Ionicons
                    name="close-circle-outline"
                    size={17}
                    color={colors.danger}
                  />
                  <AppText style={[styles.supportText, { color: colors.danger }]}>
                    Cancel
                  </AppText>
                </Pressable>
              )}
              {isActive ? (
                <Pressable onPress={onTrack} style={styles.primaryButton}>
                  <AppText style={styles.primaryButtonText}>Track order</AppText>
                  <Ionicons name="navigate" size={16} color={colors.onPrimary} />
                </Pressable>
              ) : !isParentOrder && order.status === 'delivered' ? (
                <Pressable onPress={onReorder} style={styles.primaryButton}>
                  <AppText style={styles.primaryButtonText}>Reorder</AppText>
                  <Ionicons name="refresh" size={16} color={colors.onPrimary} />
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </Animated.View>
      </View>

      {/* ─── Cancel Reason Modal ────────────────────────── */}
      <Modal visible={showCancelModal} transparent animationType="slide">
        <View style={styles.cancelModalBackdrop}>
          <View style={styles.cancelModalCard}>
            <AppText style={styles.cancelModalTitle}>Cancel Order</AppText>
            <AppText style={styles.cancelModalSub}>
              Please tell us why you're cancelling this order.
            </AppText>
            <AppTextInput
              style={styles.cancelInput}
              placeholder="e.g., Changed my mind, Delivery time too long..."
              placeholderTextColor={colors.muted}
              multiline
              numberOfLines={3}
              value={cancelReason}
              onChangeText={setCancelReason}
            />
            <View style={styles.cancelButtonRow}>
              <Pressable
                onPress={() => setShowCancelModal(false)}
                style={[styles.cancelButton, styles.cancelButtonSecondary]}
              >
                <AppText style={styles.cancelButtonText}>Go back</AppText>
              </Pressable>
              <Pressable
                onPress={handleCancelOrder}
                style={[styles.cancelButton, styles.cancelButtonPrimary]}
              >
                <AppText
                  style={[styles.cancelButtonText, { color: colors.onPrimary }]}
                >
                  Confirm Cancel
                </AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

// ─── Helper Components ──────────────────────────────────
function SectionLabel({ title, icon, colors, styles }) {
  return (
    <View style={styles.sectionLabel}>
      <View style={styles.sectionIcon}>
        <Ionicons name={icon} size={15} color={colors.primary} />
      </View>
      <AppText style={styles.sectionTitle}>{title}</AppText>
    </View>
  );
}

function BillRow({ label, value, success, strong, styles }) {
  return (
    <View style={styles.billRow}>
      <AppText style={[styles.billLabel, strong && styles.strongText]}>
        {label}
      </AppText>
      <AppText
        style={[
          styles.billValue,
          success && styles.successText,
          strong && styles.strongText,
        ]}
      >
        {value}
      </AppText>
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  root: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
  },
  modalCard: {
    maxHeight: '92%',
    paddingHorizontal: 22,
    paddingBottom: 24,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    backgroundColor: colors.surface,
    shadowColor: colors.shadowColor,
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 0.25,
    shadowRadius: 25,
    elevation: 20,
  },
  handle: {
    width: 44,
    height: 4,
    marginTop: 10,
    alignSelf: 'center',
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  header: {
    marginTop: 16,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerText: { flex: 1, marginRight: 12 },
  eyebrow: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: {
    marginTop: 4,
    color: colors.title,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  orderId: {
    marginTop: 3,
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.elevatedSurface,
  },
  scrollContent: { paddingBottom: 16 },
  statusHero: {
    minHeight: 104,
    padding: 18,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 23,
    backgroundColor: colors.primaryDark,
  },
  statusGlow: {
    position: 'absolute',
    right: -35,
    top: -45,
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: colors.primaryShadow,
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusContent: { flex: 1, marginLeft: 12 },
  statusLabel: {
    color: colors.onImage,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  statusValue: {
    marginTop: 3,
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  statusDate: { marginTop: 3, color: colors.onImage, fontSize: 11 },
  amountWrap: { alignItems: 'flex-end' },
  amountLabel: {
    color: colors.onImage,
    fontSize: 10,
    fontWeight: '800',
  },
  amount: {
    marginTop: 3,
    color: colors.onPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  sectionLabel: {
    marginTop: 20,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  sectionTitle: {
    marginLeft: 8,
    color: colors.title,
    fontSize: 15,
    fontWeight: '800',
  },
  card: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  subOrderHeading: {
    color: colors.title,
    fontSize: 14,
    fontWeight: '900',
  },
  subOrderStatus: {
    marginTop: 4,
    marginBottom: 8,
    color: colors.muted,
    fontSize: 12,
    textTransform: 'capitalize',
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  itemRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center' },
  itemImage: {
    width: 50,
    height: 50,
    borderRadius: 15,
    marginRight: 10,
    backgroundColor: colors.elevatedSurface,
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantity: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
    marginRight: 10,
  },
  quantityText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  itemContent: { flex: 1, marginLeft: 2 },
  itemName: { color: colors.title, fontSize: 13, fontWeight: '800' },
  itemType: { marginTop: 2, color: colors.muted, fontSize: 11 },
  itemPrice: { color: colors.title, fontSize: 13, fontWeight: '800' },
  rowDivider: { height: 1, marginLeft: 44, backgroundColor: colors.borderLight },
  billRow: {
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  billLabel: { color: colors.muted, fontSize: 13 },
  billValue: { color: colors.text, fontSize: 13, fontWeight: '700' },
  deliveryRouteTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  deliveryRouteCaption: {
    marginTop: 3,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  successText: { color: colors.success },
  strongText: { color: colors.title, fontSize: 15, fontWeight: '900' },
  billDivider: { height: 1, marginBottom: 12, backgroundColor: colors.borderLight },
  addressCard: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  addressIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  addressContent: { flex: 1, marginLeft: 12, marginRight: 8 },
  addressType: { color: colors.title, fontSize: 13, fontWeight: '800' },
  addressText: {
    marginTop: 3,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  addressPhone: {
    marginTop: 4,
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  buttonRow: { marginTop: 22, flexDirection: 'row', gap: 10 },
  supportButton: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryLight,
  },
  supportText: {
    marginLeft: 6,
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  primaryButton: {
    flex: 1.15,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryButtonText: {
    marginRight: 6,
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  cancelModalBackdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  cancelModalCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 22,
    shadowColor: colors.shadowColor,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  cancelModalTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.title,
    marginBottom: 6,
  },
  cancelModalSub: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 16,
  },
  cancelInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    minHeight: 80,
    textAlignVertical: 'top',
    fontSize: 14,
    color: colors.title,
  },
  cancelButtonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  cancelButtonSecondary: {
    backgroundColor: colors.elevatedSurface,
  },
  cancelButtonPrimary: {
    backgroundColor: colors.danger,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.title,
  },
});
