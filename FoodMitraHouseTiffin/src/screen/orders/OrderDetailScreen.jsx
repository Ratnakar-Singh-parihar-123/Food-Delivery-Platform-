// screens/partner/OrderDetailScreen.js
import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  Animated,
  Dimensions,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';
import { formatMoney, normalizeTiffinOrder } from '../../utils/tiffinOrder';

const { height } = Dimensions.get('window');

// ─── MAIN COMPONENT ────────────────────────────────────────
const OrderDetailScreen = ({ navigation, route }) => {
  const [orderData, setOrderData] = useState(
    route.params?.order ? normalizeTiffinOrder(route.params.order) : null,
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // ─── ANIMATIONS ────────────────────────────────────────────
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    const loadOrder = async () => {
      try {
        const orderId =
          route.params?.order?._id || route.params?.order?.id;
        if (!orderId) throw new Error('Order ID is missing');
        const response = await tiffinHouseApi.getOrder(orderId);
        setOrderData(normalizeTiffinOrder(response.data?.data));
      } catch (error) {
        Alert.alert('Order unavailable', error.message || 'Unable to load order');
      } finally {
        setLoading(false);
      }
    };
    loadOrder();
  }, [route.params?.order]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleAction = async action => {
    if (!orderData || busy) return;
    setBusy(true);
    try {
      let response;
      if (action === 'accept') {
        response = await tiffinHouseApi.acceptOrder(orderData.id);
      } else if (action === 'reject') {
        response = await tiffinHouseApi.rejectOrder(
          orderData.id,
          'Rejected by kitchen',
        );
      } else if (action === 'cancel') {
        response = await tiffinHouseApi.cancelOrder(
          orderData.id,
          'Cancelled by kitchen',
        );
      } else {
        response = await tiffinHouseApi.updateOrderStatus(orderData.id, action);
      }
      setOrderData(normalizeTiffinOrder(response.data?.data));
    } catch (error) {
      Alert.alert('Order update failed', error.message || 'Refresh and retry');
    } finally {
      setBusy(false);
    }
  };

  // ─── STATUS HELPERS ──────────────────────────────────────
  const statusColor = !orderData
    ? COLORS.muted
    :
    orderData.status === 'preparing'
      ? '#f59e0b'
      : orderData.status === 'ready_for_pickup'
      ? '#3b82f6'
      : orderData.status === 'delivered'
      ? '#22c55e'
      : ['cancelled', 'rejected'].includes(orderData.status)
      ? '#ef4444'
      : orderData.status === 'placed'
      ? '#8b5cf6'
      : '#3b82f6';

  const statusIcon = !orderData
    ? 'help-circle'
    :
    orderData.status === 'preparing'
      ? 'time'
      : orderData.status === 'ready_for_pickup'
      ? 'checkmark-circle'
      : orderData.status === 'delivered'
      ? 'checkmark-done'
      : orderData.status === 'cancelled'
      ? 'close-circle'
      : 'help-circle';

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ActivityIndicator color={COLORS.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }
  if (!orderData) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtnEmpty}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <Text style={styles.emptyText}>Order details are unavailable.</Text>
      </SafeAreaView>
    );
  }

  const statusSteps = [
    {
      label: 'Order Placed',
      time: orderData.createdAt
        ? new Date(orderData.createdAt).toLocaleString()
        : '',
      completed: true,
    },
    {
      label: 'Preparing',
      time: orderData.timeline?.preparationStartedAt
        ? new Date(orderData.timeline.preparationStartedAt).toLocaleString()
        : '',
      completed: [
        'preparing',
        'ready_for_pickup',
        'rider_assigned',
        'picked_up',
        'on_the_way',
        'delivered',
      ].includes(orderData.status),
    },
    {
      label: 'Ready',
      time: orderData.timeline?.readyAt
        ? new Date(orderData.timeline.readyAt).toLocaleString()
        : '',
      completed: [
        'ready_for_pickup',
        'rider_assigned',
        'picked_up',
        'on_the_way',
        'delivered',
      ].includes(orderData.status),
    },
    {
      label: 'Delivered',
      time: orderData.timeline?.deliveredAt
        ? new Date(orderData.timeline.deliveredAt).toLocaleString()
        : '',
      completed: orderData.status === 'delivered',
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />

      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* ─── COVER IMAGE HEADER ──────────────────────────── */}
        <View style={styles.coverContainer}>
          <Image
            source={
              orderData.items?.[0]?.image
                ? { uri: orderData.items[0].image }
                : require('../../assets/logo.png')
            }
            style={styles.coverImage}
            onError={() => console.warn('Cover image failed to load')}
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.1)', 'rgba(0,0,0,0.6)']}
            style={styles.coverGradient}
          />
          {/* Back Button */}
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={COLORS.white} />
          </Pressable>
          {/* Order ID & Status */}
          <View style={styles.coverFooter}>
            <Text style={styles.coverOrderId}>#{orderData.displayId}</Text>
            <View
              style={[
                styles.coverStatusBadge,
                { backgroundColor: statusColor },
              ]}
            >
              <Ionicons name={statusIcon} size={14} color={COLORS.white} />
              <Text style={styles.coverStatusText}>{orderData.status}</Text>
            </View>
          </View>
        </View>

        {/* ─── ANIMATED CONTENT ────────────────────────────── */}
        <Animated.View
          style={{
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
            paddingHorizontal: 16,
          }}
        >
          {/* Customer Info */}
          <View style={styles.card}>
            <View style={styles.customerRow}>
              <Image
                source={require('../../assets/logo.png')}
                style={styles.avatar}
                onError={() => console.warn('Avatar failed to load')}
              />
              <View style={styles.customerInfo}>
                <Text style={styles.customerName}>{orderData.customerName}</Text>
                <Text style={styles.customerPhone}>{orderData.customerPhone}</Text>
              </View>
              <View style={styles.timeBadge}>
                <Ionicons name="time-outline" size={12} color={COLORS.muted} />
                <Text style={styles.timeText}>{orderData.time}</Text>
              </View>
            </View>
            <View style={styles.addressRow}>
              <Ionicons
                name="location-outline"
                size={18}
                color={COLORS.primary}
              />
              <Text style={styles.addressText}>
                {orderData.addressText || 'Address unavailable'}
              </Text>
            </View>
          </View>

          {/* Order Timeline */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Order Status</Text>
            <View style={styles.timeline}>
              {statusSteps.map((step, idx) => (
                <View key={idx} style={styles.timelineItem}>
                  <View style={styles.timelineLeft}>
                    <View
                      style={[
                        styles.timelineDot,
                        {
                          backgroundColor: step.completed
                            ? COLORS.success
                            : '#e5e7eb',
                        },
                      ]}
                    />
                    {idx < statusSteps.length - 1 && (
                      <View
                        style={[
                          styles.timelineLine,
                          {
                            backgroundColor: step.completed
                              ? COLORS.success
                              : '#e5e7eb',
                          },
                        ]}
                      />
                    )}
                  </View>
                  <View style={styles.timelineRight}>
                    <Text
                      style={[
                        styles.timelineLabel,
                        step.completed && styles.timelineLabelCompleted,
                      ]}
                    >
                      {step.label}
                    </Text>
                    <Text style={styles.timelineTime}>{step.time}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Items */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Order Items</Text>
            {orderData.items?.length ? (
              orderData.items.map((item, idx) => (
                <View key={idx} style={styles.itemRow}>
                  <View style={styles.itemLeft}>
                    <Text style={styles.itemQty}>{item.quantity}x</Text>
                    <Text style={styles.itemName}>{item.name}</Text>
                  </View>
                  <Text style={styles.itemPrice}>
                    {formatMoney(item.totalPrice)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.itemName}>No item details</Text>
            )}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalAmount}>{orderData.totalText}</Text>
            </View>
          </View>

          {/* Instructions */}
          {orderData.customerNote && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Special Instructions</Text>
              <View style={styles.instructionBox}>
                <Ionicons
                  name="chatbubble-outline"
                  size={18}
                  color={COLORS.primary}
                />
                <Text style={styles.instructionsText}>
                  {orderData.customerNote}
                </Text>
              </View>
            </View>
          )}

          {/* Action Buttons */}
          <View style={styles.actionContainer}>
            {orderData.status === 'placed' && (
              <>
                <Pressable
                  style={[styles.actionBtn, { backgroundColor: COLORS.success }]}
                  disabled={busy}
                  onPress={() => handleAction('accept')}
                >
                  <LinearGradient
                    colors={[COLORS.success, '#16a34a']}
                    style={styles.actionGradient}
                  >
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.white} />
                    <Text style={styles.actionText}>Accept Order</Text>
                  </LinearGradient>
                </Pressable>
                <Pressable
                  style={[styles.actionBtn, { backgroundColor: '#ef4444' }]}
                  disabled={busy}
                  onPress={() => handleAction('reject')}
                >
                  <LinearGradient
                    colors={['#ef4444', '#dc2626']}
                    style={styles.actionGradient}
                  >
                    <Ionicons name="close-circle" size={20} color={COLORS.white} />
                    <Text style={styles.actionText}>Reject Order</Text>
                  </LinearGradient>
                </Pressable>
              </>
            )}
            {orderData.status === 'confirmed' && (
              <Pressable
                style={[styles.actionBtn, { backgroundColor: COLORS.primary }]}
                disabled={busy}
                onPress={() => handleAction('preparing')}
              >
                <LinearGradient
                  colors={[COLORS.primary, COLORS.primaryDark]}
                  style={styles.actionGradient}
                >
                  <Ionicons name="play" size={20} color={COLORS.white} />
                  <Text style={styles.actionText}>Start Preparing</Text>
                </LinearGradient>
              </Pressable>
            )}
            {orderData.status === 'preparing' && (
              <Pressable
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: COLORS.success },
                  pressed && styles.actionPressed,
                ]}
                disabled={busy}
                onPress={() => handleAction('ready_for_pickup')}
              >
                <LinearGradient
                  colors={[COLORS.success, '#16a34a']}
                  style={styles.actionGradient}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={COLORS.white}
                  />
                  <Text style={styles.actionText}>Ready for Pickup</Text>
                </LinearGradient>
              </Pressable>
            )}
            {orderData.status === 'ready_for_pickup' && (
              <Text style={styles.waitingText}>
                Waiting for rider pickup. Delivery completion is confirmed by the rider.
              </Text>
            )}
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
};

// ─── STYLES ──────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  loader: { flex: 1, marginTop: 40 },
  emptyText: { marginTop: 24, textAlign: 'center', color: COLORS.muted },
  backBtnEmpty: { padding: 16 },
  container: { flex: 1 },

  // ─── COVER ──────────────────────────────────────────────
  coverContainer: {
    height: height * 0.3,
    position: 'relative',
    marginBottom: 16,
  },
  coverImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  coverGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  backBtn: {
    position: 'absolute',
    top: 12,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  coverFooter: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  coverOrderId: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.white,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  coverStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  coverStatusText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },

  // ─── CARDS ──────────────────────────────────────────────
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.title,
    marginBottom: 12,
  },

  // ─── CUSTOMER ───────────────────────────────────────────
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
    backgroundColor: '#f0ece8',
  },
  customerInfo: { flex: 1 },
  customerName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
  },
  customerPhone: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 2,
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f3f5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  timeText: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '500',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addressText: {
    fontSize: 13,
    color: COLORS.text,
    marginLeft: 6,
    flex: 1,
  },

  // ─── TIMELINE ───────────────────────────────────────────
  timeline: { marginTop: 4 },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  timelineLeft: {
    alignItems: 'center',
    width: 24,
    marginRight: 12,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.white,
    marginTop: 4,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    marginTop: 2,
  },
  timelineRight: {
    flex: 1,
    paddingBottom: 4,
  },
  timelineLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  timelineLabelCompleted: {
    color: COLORS.title,
    fontWeight: '700',
  },
  timelineTime: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },

  // ─── ITEMS ──────────────────────────────────────────────
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f3f5',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemQty: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
    marginRight: 8,
    minWidth: 24,
  },
  itemName: {
    fontSize: 14,
    color: COLORS.text,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.title,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 2,
    borderTopColor: COLORS.border,
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
  },
  totalAmount: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.primary,
  },

  // ─── INSTRUCTIONS ───────────────────────────────────────
  instructionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.soft,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
  },
  instructionsText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    lineHeight: 20,
  },

  // ─── ACTIONS ─────────────────────────────────────────────
  actionContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 16,
    gap: 12,
    paddingHorizontal: 16,
  },
  actionBtn: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  actionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  actionPressed: {
    transform: [{ scale: 0.96 }],
  },
  actionText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 15,
  },
});

export default OrderDetailScreen;
