import AppText from '../components/common/AppText';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppUI } from '../context/AppUIContext';
import { getOrderDetails } from '../api/customerApi';
import { clearCheckoutAttempt } from '../payments/checkout';
import { useAppTheme } from '../theme/ThemeContext';
import usePaymentSuccessSound from '../hooks/usePaymentSuccessSound';
import {
  FadeInView,
  FloatingView,
} from '../components/common/MotionPrimitives';
import { getPaymentMethodLabel } from '../utils/paymentDisplay';
import { formatDistanceDetails } from '../utils/distanceUtils';

const isTerminalPayment = status =>
  ['paid', 'failed', 'refunded', 'partially_refunded'].includes(status);

const ORDER_STEPS = [
  { key: 'placed', label: 'Placed', icon: 'checkmark' },
  { key: 'preparing', label: 'Preparing', icon: 'flame-outline' },
  { key: 'ontheway', label: 'On the way', icon: 'bicycle-outline' },
];

export default function PaymentSuccessScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { clearCart } = useAppUI();

  const [order, setOrder] = useState(route.params?.order || null);
  const [subOrders, setSubOrders] = useState(route.params?.subOrders || []);
  const [outcome, setOutcome] = useState(
    route.params?.outcome || 'verification_pending',
  );
  const [message, setMessage] = useState(route.params?.message || '');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');
  const checkingRef = useRef(false);

  /* ── Animations ── */
  const scaleAnim = useRef(new Animated.Value(0.35)).current;
  const ringScaleAnim = useRef(new Animated.Value(0.7)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  const orderId = order?._id || order?.id;
  const isCod = outcome === 'cod_order_created';
  const isVerified = outcome === 'payment_verified';
  const isFailure = outcome === 'payment_failed' || outcome === 'failed';
  const isTerminalOutcome = [
    'payment_failed',
    'failed',
    'refunded',
    'partially_refunded',
  ].includes(outcome);

  usePaymentSuccessSound(
    isVerified || isCod,
    String(orderId || route.params?.checkoutKey || ''),
  );

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 90,
        friction: 6,
        useNativeDriver: true,
      }),
      Animated.spring(ringScaleAnim, {
        toValue: 1,
        tension: 65,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 320,
        useNativeDriver: true,
      }),
    ]).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [opacityAnim, pulseAnim, ringScaleAnim, scaleAnim]);

  const refreshStatus = useCallback(async () => {
    if (
      !orderId ||
      isCod ||
      isVerified ||
      isTerminalOutcome ||
      checkingRef.current
    ) {
      return;
    }
    checkingRef.current = true;
    setChecking(true);
    setCheckError('');
    try {
      const response = await getOrderDetails(orderId);
      const latestOrder = response?.data?.order;
      if (!latestOrder) {
        throw new Error('Order status was missing from the server response.');
      }
      setOrder(latestOrder);
      setSubOrders(response.data.subOrders || []);
      const paymentStatus = latestOrder.payment?.status;
      if (paymentStatus === 'paid') {
        setOutcome('payment_verified');
        setMessage('');
        await clearCheckoutAttempt();
      } else if (paymentStatus === 'failed') {
        setOutcome('payment_failed');
        setMessage('The backend reports that this payment failed.');
        await clearCheckoutAttempt();
      } else if (isTerminalPayment(paymentStatus)) {
        setOutcome(paymentStatus);
        setMessage(`Backend payment status: ${paymentStatus}.`);
        if (paymentStatus === 'failed') await clearCheckoutAttempt();
      }
    } catch (error) {
      setCheckError(
        error.response?.data?.message ||
          error.message ||
          'Unable to refresh order status.',
      );
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  }, [isCod, isTerminalOutcome, isVerified, orderId]);

  useEffect(() => {
    if (isCod || isVerified) {
      if (!route.params?.directOrder) clearCart();
      return undefined;
    }
    if (isTerminalOutcome) return undefined;
    refreshStatus();
    const timer = setInterval(refreshStatus, 7000);
    return () => clearInterval(timer);
  }, [
    clearCart,
    isCod,
    isTerminalOutcome,
    isVerified,
    refreshStatus,
    route.params?.directOrder,
  ]);

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="receipt-outline" size={30} color={colors.muted} />
          </View>
          <AppText style={styles.title}>Order details unavailable</AppText>
          <AppText style={styles.body}>
            No order was confirmed by the server. Your cart has not been
            cleared.
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
            style={[styles.homeBtn, { marginTop: 22, paddingHorizontal: 28 }]}
          >
            <AppText style={styles.homeBtnText}>Back to Home</AppText>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const isSuccess = isVerified || isCod;
  const accentColor = isSuccess
    ? colors.success
    : isFailure
    ? colors.danger
    : colors.warning;
  const ringBgColor = isSuccess
    ? isDark
      ? 'rgba(16,185,129,0.16)'
      : '#DCFCE7'
    : isFailure
    ? isDark
      ? 'rgba(239,68,68,0.16)'
      : '#FEE2E2'
    : isDark
    ? 'rgba(245,158,11,0.16)'
    : '#FEF3C7';
  const topGlowColor = isSuccess
    ? isDark
      ? 'rgba(16,185,129,0.14)'
      : 'rgba(16,185,129,0.13)'
    : isFailure
    ? isDark
      ? 'rgba(239,68,68,0.14)'
      : 'rgba(239,68,68,0.10)'
    : isDark
    ? 'rgba(245,158,11,0.14)'
    : 'rgba(245,158,11,0.12)';

  const title = isVerified
    ? 'Payment Successful!'
    : isCod
    ? 'Order Confirmed!'
    : isFailure
    ? 'Payment Failed'
    : 'Verifying Payment...';

  const subtitle = isVerified
    ? 'Your payment is verified. The kitchen is preparing your delicious order.'
    : isCod
    ? 'Sent to the kitchen! Keep cash or UPI ready when your rider arrives.'
    : message || 'Please wait while we confirm your payment status.';

  const grandTotal = Number(order.pricing?.grandTotal || order.totalAmount);
  const quotedRoutes = order.pricing?.delivery?.vendors;
  const deliveryRouteRows =
    Array.isArray(quotedRoutes) && quotedRoutes.length
      ? quotedRoutes.map(routeSummary => ({
          businessName: routeSummary.businessName || 'Vendor',
          distanceMeters:
            routeSummary.distanceMeters ??
            routeSummary.delivery?.distanceMeters,
        }))
      : (subOrders.length ? subOrders : [order]).map(sourceOrder => ({
          businessName:
            sourceOrder.vendor?.businessName ||
            order.vendor?.businessName ||
            'Vendor',
          distanceMeters:
            sourceOrder.pricing?.delivery?.distanceMeters ??
            sourceOrder.financialSnapshot?.deliveryDistanceMeters,
        }));
  const paymentReference =
    order.payment?.transactionId ||
    order.razorpayPaymentId ||
    order.payment?.razorpayPaymentId ||
    '';
  const estimatedDelivery =
    order.estimatedDeliveryAt || order.estimatedDelivery?.time || '';
  const deliveryAddress = order.deliveryAddress;
  const addressText = deliveryAddress
    ? [
        deliveryAddress.addressLine ||
          deliveryAddress.address ||
          deliveryAddress.house,
        deliveryAddress.landmark || deliveryAddress.area,
        deliveryAddress.city,
        deliveryAddress.state,
        deliveryAddress.pincode,
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.48],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.55, 0.12, 0],
  });

  // Determine active step for live progress indicator
  const lowerStatus = String(order.status || '').toLowerCase();
  const activeStepIndex =
    lowerStatus.includes('way') ||
    lowerStatus.includes('dispatch') ||
    lowerStatus.includes('out')
      ? 2
      : lowerStatus.includes('prepar') ||
        lowerStatus.includes('cook') ||
        lowerStatus.includes('accept')
      ? 1
      : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* Ambient Top Glow */}
      <LinearGradient
        colors={[topGlowColor, 'transparent']}
        style={styles.topGlow}
        pointerEvents="none"
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Animated Status Hero ── */}
        <FloatingView amplitude={3} duration={2800}>
          <View style={styles.heroBadgeWrap}>
            {!isFailure ? (
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    borderColor: accentColor,
                    opacity: pulseOpacity,
                    transform: [{ scale: pulseScale }],
                  },
                ]}
              />
            ) : null}

            <Animated.View
              style={[
                styles.iconRing,
                {
                  opacity: opacityAnim,
                  backgroundColor: ringBgColor,
                  transform: [{ scale: ringScaleAnim }],
                },
              ]}
            >
              <Animated.View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: accentColor,
                    shadowColor: accentColor,
                    transform: [{ scale: scaleAnim }],
                  },
                ]}
              >
                <Ionicons
                  name={
                    isSuccess
                      ? 'checkmark'
                      : isFailure
                      ? 'close'
                      : 'hourglass-outline'
                  }
                  size={44}
                  color="#FFFFFF"
                />
              </Animated.View>
            </Animated.View>
          </View>
        </FloatingView>

        <FadeInView delay={90} duration={360} distance={10}>
          <AppText style={styles.title}>{title}</AppText>
          <AppText style={styles.body}>{subtitle}</AppText>
        </FadeInView>

        {/* ── ETA Highlight Pill (only on success) ── */}
        {isSuccess && estimatedDelivery ? (
          <FadeInView delay={140} duration={360} distance={8}>
            <View style={styles.etaPill}>
              <Ionicons name="time" size={14} color={colors.primary} />
              <AppText style={styles.etaPillText}>
                Arriving by {estimatedDelivery}
              </AppText>
            </View>
          </FadeInView>
        ) : null}

        {/* ── Live 3-Step Order Progress Strip ── */}
        {isSuccess ? (
          <FadeInView
            delay={170}
            duration={360}
            distance={10}
            style={styles.stepperCard}
          >
            <View style={styles.stepperTrack}>
              {ORDER_STEPS.map((step, index) => {
                const isDone = index <= activeStepIndex;
                const isCurrent = index === activeStepIndex;
                return (
                  <React.Fragment key={step.key}>
                    <View style={styles.stepItem}>
                      <View
                        style={[
                          styles.stepDot,
                          isDone && { backgroundColor: colors.success },
                          isCurrent && styles.stepDotCurrent,
                        ]}
                      >
                        <Ionicons
                          name={step.icon}
                          size={13}
                          color={isDone ? '#FFFFFF' : colors.muted}
                        />
                      </View>
                      <AppText
                        style={[
                          styles.stepLabel,
                          isDone && {
                            color: colors.title,
                            fontWeight: '800',
                          },
                        ]}
                      >
                        {step.label}
                      </AppText>
                    </View>
                    {index < ORDER_STEPS.length - 1 ? (
                      <View
                        style={[
                          styles.stepConnector,
                          index < activeStepIndex && {
                            backgroundColor: colors.success,
                          },
                        ]}
                      />
                    ) : null}
                  </React.Fragment>
                );
              })}
            </View>
          </FadeInView>
        ) : null}

        {/* ── Ticket-Style Receipt Card ── */}
        <FadeInView
          delay={220}
          duration={380}
          distance={14}
          style={styles.receiptCard}
        >
          <View style={styles.receiptTop}>
            <View>
              <AppText style={styles.amountLabel}>
                {isVerified ? 'AMOUNT PAID' : 'ORDER TOTAL'}
              </AppText>
              <AppText style={styles.amountValue}>
                ₹{Number.isFinite(grandTotal) ? grandTotal.toFixed(2) : '0.00'}
              </AppText>
            </View>
            <View
              style={[styles.statusBadge, { backgroundColor: ringBgColor }]}
            >
              <View
                style={[styles.statusDot, { backgroundColor: accentColor }]}
              />
              <AppText style={[styles.statusBadgeText, { color: accentColor }]}>
                {order.status?.toUpperCase() || 'PLACED'}
              </AppText>
            </View>
          </View>

          {/* Realistic Ticket Cutout Divider */}
          <View style={styles.ticketDividerRow}>
            <View style={styles.cutoutLeft} />
            <View style={styles.dashedDivider} />
            <View style={styles.cutoutRight} />
          </View>

          <View style={styles.rowsContainer}>
            <View style={styles.cardRow}>
              <AppText style={styles.rowLabel}>Order ID</AppText>
              <AppText style={styles.rowValueMono}>
                #{order.orderNumber || String(orderId).slice(-6).toUpperCase()}
              </AppText>
            </View>

            <View style={styles.cardRow}>
              <AppText style={styles.rowLabel}>Payment Method</AppText>
              <AppText style={styles.rowValue}>
                {getPaymentMethodLabel(
                  order.payment?.method || (isCod ? 'cash' : 'razorpay'),
                )}
              </AppText>
            </View>

            {deliveryRouteRows.map((routeSummary, index) => {
              const distance = formatDistanceDetails(
                routeSummary.distanceMeters,
              );
              return distance ? (
                <View
                  key={`${routeSummary.businessName}-${index}`}
                  style={styles.cardRow}
                >
                  <AppText style={styles.rowLabel}>
                    {routeSummary.businessName} actual distance
                  </AppText>
                  <AppText style={styles.rowValue}>{distance}</AppText>
                </View>
              ) : null;
            })}

            {paymentReference ? (
              <View style={styles.cardRow}>
                <AppText style={styles.rowLabel}>Payment Ref</AppText>
                <AppText
                  numberOfLines={1}
                  style={[styles.rowValueMono, styles.reference]}
                >
                  {paymentReference}
                </AppText>
              </View>
            ) : null}

            {subOrders.length > 0 ? (
              <>
                <View style={styles.thinDivider} />
                <AppText style={styles.subSectionLabel}>KITCHENS</AppText>
                {subOrders.map((subOrder, index) => {
                  const vendorName =
                    order.vendors?.find(
                      v => String(v.vendorId) === String(subOrder.vendor),
                    )?.businessName ||
                    subOrder.vendor?.businessName ||
                    `Kitchen ${index + 1}`;
                  return (
                    <View key={subOrder._id || index} style={styles.vendorRow}>
                      <View style={styles.vendorNameWrap}>
                        <Ionicons
                          name="restaurant-outline"
                          size={14}
                          color={colors.primary}
                        />
                        <AppText style={styles.vendorName} numberOfLines={1}>
                          {vendorName}
                        </AppText>
                      </View>
                      <View style={styles.vendorStatusPill}>
                        <AppText style={styles.vendorStatusText}>
                          {subOrder.status || 'Received'}
                        </AppText>
                      </View>
                    </View>
                  );
                })}
              </>
            ) : null}
          </View>
        </FadeInView>

        {/* ── Delivery Destination Card ── */}
        {addressText ? (
          <FadeInView
            delay={270}
            duration={360}
            distance={12}
            style={styles.deliveryCard}
          >
            <View style={styles.deliveryIcon}>
              <Ionicons name="location" size={18} color={colors.primary} />
            </View>
            <View style={styles.deliveryContent}>
              <AppText style={styles.deliveryTitle}>DELIVERING TO</AppText>
              <AppText style={styles.deliveryAddress}>{addressText}</AppText>
            </View>
          </FadeInView>
        ) : null}

        {/* ── Verification Pending Notice ── */}
        {!isVerified && !isCod && !isFailure ? (
          <View style={styles.pendingCard}>
            <View style={styles.pendingRow}>
              {checking ? (
                <ActivityIndicator size="small" color={colors.warning} />
              ) : (
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={colors.warning}
                />
              )}
              <AppText style={styles.pendingText}>
                FoodMitra is confirming your payment with the bank gateway.
              </AppText>
            </View>
            {checkError ? (
              <AppText style={styles.errorText}>{checkError}</AppText>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={refreshStatus}
              disabled={checking}
              style={styles.refreshBtn}
            >
              <AppText style={styles.refreshBtnText}>
                {checking ? 'Checking...' : 'Refresh Status'}
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {/* ── Sticky Bottom Actions ── */}
      <SafeAreaView edges={['bottom']} style={styles.footerSafe}>
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('TrackOrder', { order })}
            style={({ pressed }) => [pressed && styles.btnPressed]}
          >
            <LinearGradient
              colors={[colors.primary, '#FF8A3D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.trackBtn}
            >
              <AppText style={styles.trackBtnText}>Track Live Order</AppText>
              <View style={styles.arrowBubble}>
                <Ionicons
                  name="arrow-forward"
                  size={14}
                  color={colors.primary}
                />
              </View>
            </LinearGradient>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('MainTabs', {
                screen: 'Home',
              })
            }
            style={({ pressed }) => [
              styles.homeBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <AppText style={styles.homeBtnText}>Continue Shopping</AppText>
          </Pressable>
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topGlow: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 260,
    },
    content: {
      paddingHorizontal: 18,
      paddingTop: 30,
      paddingBottom: 28,
      alignItems: 'center',
    },

    /* ── Hero Icon with Pulse ── */
    heroBadgeWrap: {
      width: 132,
      height: 132,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    pulseRing: {
      position: 'absolute',
      width: 112,
      height: 112,
      borderRadius: 56,
      borderWidth: 2,
    },
    iconRing: {
      width: 112,
      height: 112,
      borderRadius: 56,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconCircle: {
      width: 82,
      height: 82,
      borderRadius: 41,
      alignItems: 'center',
      justifyContent: 'center',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.34,
      shadowRadius: 16,
      elevation: 8,
    },
    title: {
      fontSize: 25,
      fontWeight: '900',
      color: colors.title,
      textAlign: 'center',
      letterSpacing: -0.4,
    },
    body: {
      fontSize: 13.5,
      fontWeight: '500',
      color: colors.muted,
      textAlign: 'center',
      lineHeight: 20,
      marginTop: 6,
      paddingHorizontal: 12,
    },

    /* ── ETA Pill ── */
    etaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 14,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
    },
    etaPillText: {
      fontSize: 12.5,
      fontWeight: '800',
      color: colors.primary,
    },

    /* ── Live 3-Step Order Progress ── */
    stepperCard: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: 20,
      paddingVertical: 16,
      paddingHorizontal: 18,
      marginTop: 20,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.22 : 0.04,
      shadowRadius: 10,
      elevation: 2,
    },
    stepperTrack: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    stepItem: {
      alignItems: 'center',
      gap: 6,
      minWidth: 68,
    },
    stepDot: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepDotCurrent: {
      shadowColor: colors.success,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.35,
      shadowRadius: 6,
      elevation: 4,
    },
    stepLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.muted,
    },
    stepConnector: {
      flex: 1,
      height: 2,
      backgroundColor: colors.borderLight,
      marginBottom: 18,
      marginHorizontal: 4,
      borderRadius: 2,
    },

    /* ── Ticket Receipt Card ── */
    receiptCard: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: 22,
      paddingTop: 20,
      paddingBottom: 18,
      marginTop: 14,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.25 : 0.05,
      shadowRadius: 12,
      elevation: 2,
      overflow: 'hidden',
    },
    receiptTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
    },
    amountLabel: {
      fontSize: 10.5,
      letterSpacing: 1,
      fontWeight: '800',
      color: colors.muted,
    },
    amountValue: {
      marginTop: 2,
      fontSize: 28,
      letterSpacing: -0.6,
      fontWeight: '900',
      color: colors.title,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusBadgeText: {
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    ticketDividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginVertical: 16,
      position: 'relative',
    },
    cutoutLeft: {
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: colors.background,
      marginLeft: -9,
    },
    cutoutRight: {
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: colors.background,
      marginRight: -9,
    },
    dashedDivider: {
      flex: 1,
      height: 1,
      marginHorizontal: 8,
      borderBottomWidth: 1.2,
      borderStyle: 'dashed',
      borderColor: colors.borderLight,
    },
    rowsContainer: {
      paddingHorizontal: 20,
      gap: 11,
    },
    cardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    rowLabel: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.muted,
    },
    rowValue: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.title,
    },
    rowValueMono: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: 0.3,
    },
    reference: {
      maxWidth: '58%',
      textAlign: 'right',
    },
    thinDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.borderLight,
      marginVertical: 4,
    },
    subSectionLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.muted,
      letterSpacing: 0.9,
    },
    vendorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    vendorNameWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      flex: 1,
    },
    vendorName: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.title,
      flexShrink: 1,
    },
    vendorStatusPill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
      backgroundColor: colors.elevatedSurface,
    },
    vendorStatusText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.muted,
    },

    /* ── Delivery Strip ── */
    deliveryCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginTop: 14,
      padding: 15,
      borderRadius: 18,
      backgroundColor: colors.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 8,
      elevation: 1,
    },
    deliveryIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    deliveryContent: {
      flex: 1,
      gap: 2,
    },
    deliveryTitle: {
      fontSize: 10.5,
      fontWeight: '800',
      color: colors.muted,
      letterSpacing: 0.7,
    },
    deliveryAddress: {
      fontSize: 13,
      lineHeight: 19,
      fontWeight: '600',
      color: colors.title,
    },

    /* ── Pending Notice ── */
    pendingCard: {
      width: '100%',
      backgroundColor: colors.warningLight,
      borderWidth: 1,
      borderColor: colors.warning,
      borderRadius: 16,
      padding: 14,
      marginTop: 14,
      alignItems: 'center',
    },
    pendingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    pendingText: {
      flex: 1,
      fontSize: 12.5,
      color: colors.text,
      lineHeight: 18,
      fontWeight: '600',
    },
    errorText: {
      fontSize: 12,
      color: colors.danger,
      marginTop: 6,
      textAlign: 'center',
    },
    refreshBtn: {
      marginTop: 10,
      paddingHorizontal: 18,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.warning,
    },
    refreshBtnText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '800',
    },

    /* ── Sticky Footer ── */
    footerSafe: {
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
    },
    footer: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 12,
      gap: 10,
    },
    trackBtn: {
      height: 52,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: 0.28,
      shadowRadius: 10,
      elevation: 5,
    },
    trackBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
    arrowBubble: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    homeBtn: {
      height: 46,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.borderLight,
      backgroundColor: colors.background,
    },
    homeBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title,
    },
    btnPressed: {
      opacity: 0.92,
      transform: [{ scale: 0.985 }],
    },

    /* ── Empty State ── */
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
    },
    emptyIconWrap: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
  });
