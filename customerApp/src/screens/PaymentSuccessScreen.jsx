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
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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

const isTerminalPayment = status =>
  ['paid', 'failed', 'refunded', 'partially_refunded'].includes(status);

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

  const scaleAnim = useRef(new Animated.Value(0.4)).current;
  const ringScaleAnim = useRef(new Animated.Value(0.7)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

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

  usePaymentSuccessSound(isVerified || isCod, String(orderId || route.params?.checkoutKey || ''));

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 100,
        friction: 6,
        useNativeDriver: true,
      }),
      Animated.spring(ringScaleAnim, {
        toValue: 1,
        tension: 70,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacityAnim, ringScaleAnim, scaleAnim]);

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
          <AppText style={styles.title}>Order details unavailable</AppText>
          <AppText style={styles.body}>
            No order was confirmed by the server. Your cart has not been
            cleared.
          </AppText>
        </View>
      </SafeAreaView>
    );
  }

  const isSuccess = isVerified || isCod;
  const title = isVerified
    ? 'Payment Successful!'
    : isCod
    ? 'Order Placed Successfully!'
    : isFailure
    ? 'Payment Failed'
    : 'Verifying Payment...';

  const subtitle = isVerified
    ? 'Your payment has been verified. The kitchen will begin preparing your food soon!'
    : isCod
    ? 'Your order has been sent to the kitchen. Please pay cash or UPI to the delivery rider.'
    : message || 'Please wait while we confirm your payment status.';

  const grandTotal = Number(order.pricing?.grandTotal || order.totalAmount);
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

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Animated Celebration Icon */}
        <FloatingView amplitude={4} duration={2400}>
          <Animated.View
            style={[
              styles.iconRing,
              {
                opacity: opacityAnim,
                transform: [{ scale: ringScaleAnim }],
              },
            ]}
          >
            <Animated.View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: isSuccess ? colors.success : colors.warning,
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
                size={52}
                color="#FFFFFF"
              />
            </Animated.View>
          </Animated.View>
        </FloatingView>

        <FadeInView delay={120} duration={360} distance={10}>
          <AppText style={styles.title}>{title}</AppText>
          <AppText style={styles.body}>{subtitle}</AppText>
        </FadeInView>

        <FadeInView delay={200} duration={360} distance={12} style={styles.amountHero}>
          <AppText style={styles.amountHeroLabel}>
            {isVerified ? 'AMOUNT PAID' : 'ORDER TOTAL'}
          </AppText>
          <AppText style={styles.amountHeroValue}>
            ₹{Number.isFinite(grandTotal) ? grandTotal.toFixed(2) : '0.00'}
          </AppText>
        </FadeInView>

        {/* Order Details Card */}
        <View style={styles.card}>
          <View style={styles.cardRow}>
            <AppText style={styles.rowLabel}>Order ID</AppText>
            <AppText style={styles.rowValue}>
              #{order.orderNumber || String(orderId).slice(-6).toUpperCase()}
            </AppText>
          </View>

          <View style={styles.cardRow}>
            <AppText style={styles.rowLabel}>Order Status</AppText>
            <View style={styles.statusBadge}>
              <AppText style={styles.statusBadgeText}>
                {order.status?.toUpperCase() || 'PLACED'}
              </AppText>
            </View>
          </View>

          <View style={styles.cardRow}>
            <AppText style={styles.rowLabel}>Payment Method</AppText>
            <AppText style={styles.rowValue}>
              {getPaymentMethodLabel(
                order.payment?.method || (isCod ? 'cash' : 'razorpay'),
              )}
            </AppText>
          </View>

          {paymentReference ? (
            <View style={styles.cardRow}>
              <AppText style={styles.rowLabel}>Payment Reference</AppText>
              <AppText numberOfLines={1} style={[styles.rowValue, styles.reference]}>
                {paymentReference}
              </AppText>
            </View>
          ) : null}

          {estimatedDelivery ? (
            <View style={styles.cardRow}>
              <AppText style={styles.rowLabel}>Estimated delivery</AppText>
              <AppText style={styles.rowValue}>
                {estimatedDelivery}
              </AppText>
            </View>
          ) : null}

          {subOrders.map((subOrder, index) => {
            const vendorName =
              order.vendors?.find(
                v => String(v.vendorId) === String(subOrder.vendor),
              )?.businessName ||
              subOrder.vendor?.businessName ||
              `Kitchen ${index + 1}`;

            return (
              <View key={subOrder._id || index} style={styles.cardRow}>
                <AppText style={styles.rowLabel}>{vendorName}</AppText>
                <AppText style={styles.rowValue}>
                  {subOrder.status || 'Received'}
                </AppText>
              </View>
            );
          })}
        </View>

        {addressText ? (
          <View style={styles.deliveryCard}>
            <View style={styles.deliveryIcon}>
              <Ionicons
                name="location-outline"
                size={20}
                color={colors.primary}
              />
            </View>
            <View style={styles.deliveryContent}>
              <AppText style={styles.deliveryTitle}>Delivering to</AppText>
              <AppText style={styles.deliveryAddress}>{addressText}</AppText>
            </View>
          </View>
        ) : null}

        {/* Verification Pending notice */}
        {!isVerified && !isCod && !isFailure && (
          <View style={styles.pendingCard}>
            {checking ? (
              <ActivityIndicator
                color={colors.warning}
                style={{ marginBottom: 6 }}
              />
            ) : null}
            <AppText style={styles.pendingText}>
              FoodMitra is checking your payment with the banking gateway.
            </AppText>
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
        )}

        {/* Action Buttons */}
        <View style={styles.actionsWrap}>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('TrackOrder', { order })}
            style={styles.trackBtn}
          >
            <AppText style={styles.trackBtnText}>Track Order</AppText>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('MainTabs', {
                screen: 'Home',
              })
            }
            style={styles.homeBtn}
          >
            <AppText style={styles.homeBtnText}>Continue Shopping</AppText>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 44,
      paddingBottom: 40,
      alignItems: 'center',
    },
    iconRing: {
      width: 124,
      height: 124,
      borderRadius: 62,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 8,
      borderColor: isDark ? 'rgba(16,185,129,0.14)' : '#DCFCE7',
      marginBottom: 16,
    },
    amountHero: {
      alignItems: 'center',
      marginTop: 22,
      paddingHorizontal: 24,
      paddingVertical: 18,
      width: '100%',
      borderRadius: 20,
      backgroundColor: isDark ? colors.elevatedSurface : '#FFFFFF',
      borderWidth: 1,
      borderColor: isDark ? colors.borderLight : '#E8ECEF',
    },
    amountHeroLabel: {
      fontSize: 11,
      letterSpacing: 1.2,
      fontWeight: '800',
      color: colors.muted,
    },
    amountHeroValue: {
      marginTop: 4,
      fontSize: 30,
      letterSpacing: -0.8,
      fontWeight: '900',
      color: colors.title,
    },
    iconCircle: {
      width: 104,
      height: 104,
      borderRadius: 52,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 20,
      shadowColor: colors.success,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
      elevation: 10,
    },
    title: {
      fontSize: 25,
      fontWeight: '900',
      color: colors.title,
      textAlign: 'center',
      letterSpacing: -0.4,
    },
    body: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.muted,
      textAlign: 'center',
      lineHeight: 19,
      marginTop: 8,
      paddingHorizontal: 12,
    },
    etaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      marginTop: 18,
      gap: 6,
    },
    etaText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.primary,
    },
    card: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: 24,
      padding: 20,
      marginTop: 24,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 12,
      elevation: 2,
    },
    cardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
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
    reference: {
      maxWidth: '58%',
      textAlign: 'right',
    },
    deliveryCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginTop: 14,
      padding: 16,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    deliveryIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    deliveryContent: {
      flex: 1,
      gap: 4,
    },
    deliveryTitle: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.muted,
    },
    deliveryAddress: {
      fontSize: 13,
      lineHeight: 19,
      fontWeight: '600',
      color: colors.title,
    },
    rowPrice: {
      fontSize: 16,
      fontWeight: '900',
      color: colors.title,
    },
    statusBadge: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    pendingCard: {
      width: '100%',
      backgroundColor: colors.warningLight,
      borderWidth: 1,
      borderColor: colors.warning,
      borderRadius: 16,
      padding: 16,
      marginTop: 16,
      alignItems: 'center',
    },
    pendingText: {
      fontSize: 12,
      color: colors.text,
      textAlign: 'center',
      lineHeight: 17,
      fontWeight: '500',
    },
    errorText: {
      fontSize: 12,
      color: colors.danger,
      marginTop: 4,
    },
    refreshBtn: {
      marginTop: 10,
      paddingHorizontal: 16,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: '#F59E0B',
    },
    refreshBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },
    actionsWrap: {
      width: '100%',
      marginTop: 26,
      gap: 12,
    },
    trackBtn: {
      height: 52,
      backgroundColor: colors.primary,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 5,
    },
    trackBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
    homeBtn: {
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.borderLight,
      backgroundColor: colors.surface,
    },
    homeBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
  });
