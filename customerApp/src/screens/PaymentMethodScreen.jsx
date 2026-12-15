import AppText from '../components/common/AppText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import Config from 'react-native-config';
import RazorpayCheckout from 'react-native-razorpay';
import { useNavigation, useRoute } from '@react-navigation/native';

import ScreenHeader from '../components/ScreenHeader';
import { useAppUI } from '../context/AppUIContext';
import { useFeedback } from '../context/FeedbackContext';
import {
  createPaymentOrder,
  getOrderDetails,
  placeOrder,
  verifyPayment,
} from '../api/customerApi';
import {
  buildOrderPayload,
  clearCheckoutAttempt,
  getOrCreateCheckoutAttempt,
  saveCheckoutAttempt,
} from '../payments/checkout';
import { useAppTheme } from '../theme/ThemeContext';

const METHODS = [
  {
    id: 'razorpay',
    type: 'online',
    title: 'UPI / Online Payment',
    description: 'Pay instantly via GPay, PhonePe, Paytm, or Cards',
    icon: 'phone-portrait-outline',
    badge: 'RECOMMENDED',
  },
  {
    id: 'cash',
    type: 'cod',
    title: 'Cash on Delivery',
    description: 'Pay cash or UPI directly to rider upon delivery',
    icon: 'cash-outline',
    badge: null,
  },
];

export default function PaymentMethodScreen() {
  const { colors, isDark } = useAppTheme();
  const { showWarning, showError } = useFeedback();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const { cartItems = [], clearCart } = useAppUI();
  const {
    amount = 0,
    items = [],
    deliveryAddress,
    vendorId,
    vendorType = 'vendor',
    directOrder = false,
    subTotal,
    deliveryFee,
    tax,
    discount,
    platformFee,
  } = route.params || {};

  const onlineConfigured = Boolean(Config.RAZORPAY_KEY_ID?.trim());
  const availableMethods = onlineConfigured ? METHODS : [METHODS[1]];
  const [selectedId, setSelectedId] = useState(onlineConfigured ? 'razorpay' : 'cash');
  const [processing, setProcessing] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    const onBackPress = () => {
      if (processing || submitting.current) {
        showWarning(
          'Processing payment',
          'Please do not press back or close the app.',
        );
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [processing, showWarning]);
  const selectedMethod = availableMethods.find(
    method => method.id === selectedId,
  );

  const continueCheckout = async () => {
    if (submitting.current || processing) return;
    if (!deliveryAddress) {
      Alert.alert('Address Required', 'Please select a delivery address.');
      return;
    }

    const orderItems = items.length ? items : cartItems;
    if (!orderItems.length) {
      Alert.alert('Cart Empty', 'Add items before placing your order.');
      return;
    }
    if (!selectedMethod) {
      Alert.alert('Payment Unavailable', 'Select an available payment method.');
      return;
    }

    submitting.current = true;
    setProcessing(true);
    try {
      const payload = buildOrderPayload({
        items: orderItems,
        fallbackVendorId: vendorId,
        fallbackVendorType: vendorType,
        deliveryAddress,
        paymentMethod: selectedMethod.type === 'cod' ? 'cash' : 'upi',
        couponCode: route.params?.couponCode || '',
      });
      const attempt = await getOrCreateCheckoutAttempt(payload);

      if (
        attempt.paymentOrderCreationStarted ||
        attempt.paymentAttemptStarted ||
        attempt.verificationPending
      ) {
        if (!attempt.orderId) {
          Alert.alert(
            'Checkout verification',
            'A previous request may have reached the server. Check your orders before trying again.',
          );
          return;
        }
        const existing = await getOrderDetails(attempt.orderId);
        navigation.navigate('PaymentSuccess', {
          order: existing.data.order,
          subOrders: existing.data.subOrders || [],
          outcome: 'verification_pending',
          directOrder,
        });
        return;
      }

      attempt.orderCreationStarted = true;
      await saveCheckoutAttempt(attempt);
      let response;
      try {
        response = await placeOrder(payload, attempt.idempotencyKey);
      } catch (error) {
        if (error.response?.status >= 400 && error.response.status < 500) {
          attempt.orderCreationStarted = false;
          await saveCheckoutAttempt(attempt);
        }
        throw error;
      }
      const order = response?.data?.order;
      if (!response?.success || !order?._id) {
        throw new Error(
          response?.message || 'The server did not confirm order creation.',
        );
      }

      attempt.orderCreationStarted = false;
      attempt.orderId = order._id;
      attempt.paymentMethod = payload.paymentMethod;
      await saveCheckoutAttempt(attempt);
      const subOrders = response.data.subOrders || [];

      if (selectedMethod.type === 'cod') {
        await clearCheckoutAttempt();
        if (!directOrder) clearCart();
        navigation.navigate('PaymentSuccess', {
          order,
          subOrders,
          outcome: 'cod_order_created',
          directOrder,
        });
        return;
      }

      attempt.paymentOrderCreationStarted = true;
      await saveCheckoutAttempt(attempt);
      let paymentOrderResponse;
      try {
        paymentOrderResponse = await createPaymentOrder(order._id);
      } catch (error) {
        const message = error.response?.data?.message || '';
        if (/razorpay credentials are not configured/i.test(message)) {
          attempt.paymentOrderCreationStarted = false;
          await saveCheckoutAttempt(attempt);
          Alert.alert(
            'Online Payments Unavailable',
            'Razorpay credentials are not configured on the server. Please check your orders or choose cash on delivery.',
          );
          return;
        }
        navigation.navigate('PaymentSuccess', {
          order,
          subOrders,
          outcome: 'verification_pending',
          message:
            'Payment setup could not be confirmed. Check order status in My Orders.',
          directOrder,
        });
        return;
      }

      const gatewayOrder = paymentOrderResponse?.data;
      if (
        !paymentOrderResponse?.success ||
        !gatewayOrder?.razorpayOrderId ||
        !Number.isSafeInteger(Number(gatewayOrder.amount)) ||
        Number(gatewayOrder.amount) <= 0 ||
        gatewayOrder.currency !== 'INR'
      ) {
        attempt.paymentOrderCreationStarted = false;
        await saveCheckoutAttempt(attempt);
        Alert.alert(
          'Payment Unavailable',
          'The server returned incomplete payment details. No charges were made.',
        );
        return;
      }

      attempt.paymentOrderCreationStarted = false;
      attempt.paymentAttemptStarted = true;
      attempt.razorpayOrderId = gatewayOrder.razorpayOrderId;
      await saveCheckoutAttempt(attempt);

      let callback;
      try {
        callback = await RazorpayCheckout.open({
          key: Config.RAZORPAY_KEY_ID,
          order_id: gatewayOrder.razorpayOrderId,
          amount: Number(gatewayOrder.amount),
          currency: gatewayOrder.currency,
          name: 'FoodMitra',
          description: `Order ${order.orderNumber || ''}`,
          prefill: {
            name: payload.deliveryAddress.name,
            contact: payload.deliveryAddress.phone,
          },
          theme: { color: colors.primary },
        });
      } catch (error) {
        const isCancelled =
          error?.code === 2 || /cancelled|closed/i.test(error?.description || '');
        if (isCancelled) {
          attempt.paymentAttemptStarted = false;
          await saveCheckoutAttempt(attempt);
          Alert.alert(
            'Payment Interrupted',
            'Payment was cancelled. You can retry paying now or switch to Cash on Delivery.',
          );
          return;
        }

        navigation.navigate('PaymentSuccess', {
          order,
          subOrders,
          outcome: 'verification_pending',
          message:
            error?.description ||
            'Payment was interrupted. Check your order status in My Orders before retrying.',
          directOrder,
        });
        return;
      }

      attempt.verificationPending = true;
      await saveCheckoutAttempt(attempt);
      if (
        callback?.razorpay_order_id !== gatewayOrder.razorpayOrderId ||
        !callback?.razorpay_payment_id ||
        !callback?.razorpay_signature
      ) {
        navigation.navigate('PaymentSuccess', {
          order,
          subOrders,
          outcome: 'verification_pending',
          message:
            'Payment response was incomplete. FoodMitra will verify status shortly.',
          directOrder,
        });
        return;
      }

      let verificationMessage = '';
      try {
        const verification = await verifyPayment({
          razorpayOrderId: callback.razorpay_order_id,
          razorpayPaymentId: callback.razorpay_payment_id,
          razorpaySignature: callback.razorpay_signature,
        });
        if (
          verification?.success &&
          verification.data?.payment?.status === 'captured'
        ) {
          await clearCheckoutAttempt();
          if (!directOrder) clearCart();
          navigation.navigate('PaymentSuccess', {
            order,
            subOrders,
            outcome: 'payment_verified',
            directOrder,
          });
          return;
        }
      } catch (error) {
        verificationMessage =
          error.response?.data?.message || error.message || '';
      }

      navigation.navigate('PaymentSuccess', {
        order,
        subOrders,
        outcome: 'verification_pending',
        message: `Payment verification is pending. Please check order status in My Orders.${
          verificationMessage ? ` ${verificationMessage}` : ''
        }`,
        directOrder,
      });
    } catch (error) {
      Alert.alert(
        'Checkout failed',
        error.response?.data?.message ||
          error.message ||
          'Could not complete your order.',
      );
    } finally {
      submitting.current = false;
      setProcessing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title="Payment"
        subtitle="Choose how you'd like to pay"
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Total to pay banner */}
        <View style={styles.amountCard}>
          <AppText style={styles.amountLabel}>AMOUNT TO PAY</AppText>
          <AppText style={styles.amountValue}>₹{Number(amount).toFixed(2)}</AppText>
          <AppText style={styles.amountSub}>
            Final verified order amount
          </AppText>
          {[
            ['Items', subTotal],
            ['Delivery', deliveryFee],
            ['Tax', tax],
            ['Platform fee', platformFee],
            ['Discount', discount],
          ].some(([, value]) => Number.isFinite(Number(value))) ? (
            <View style={styles.summaryRows}>
              {[
                ['Items', subTotal],
                ['Delivery', deliveryFee],
                ['Tax', tax],
                ['Platform fee', platformFee],
                ['Discount', discount],
              ].map(([label, value]) =>
                Number.isFinite(Number(value)) ? (
                  <View key={label} style={styles.summaryRow}>
                    <AppText style={styles.summaryRowLabel}>{label}</AppText>
                    <AppText style={styles.summaryRowValue}>
                      {label === 'Discount' ? '-' : ''}₹{Number(value).toFixed(2)}
                    </AppText>
                  </View>
                ) : null,
              )}
            </View>
          ) : null}
        </View>

        <AppText style={styles.heading}>Select Payment Method</AppText>

        {availableMethods.map(method => {
          const selected = method.id === selectedId;
          return (
            <Pressable
              key={method.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setSelectedId(method.id)}
              style={[styles.optionCard, selected && styles.optionCardSelected]}
            >
              <View
                style={[
                  styles.iconCircle,
                  selected && { backgroundColor: colors.primaryLight },
                ]}
              >
                <Ionicons
                  name={method.icon}
                  size={22}
                  color={selected ? colors.primary : colors.muted}
                />
              </View>

              <View style={styles.optionInfo}>
                <View style={styles.titleRow}>
                  <AppText style={styles.optionTitle}>{method.title}</AppText>
                  {method.badge ? (
                    <View style={styles.badgePill}>
                      <AppText style={styles.badgeText}>{method.badge}</AppText>
                    </View>
                  ) : null}
                </View>
                <AppText style={styles.optionDescription}>
                  {method.description}
                </AppText>
              </View>

              <View
                style={[
                  styles.radioCircle,
                  selected && { borderColor: colors.primary },
                ]}
              >
                {selected && (
                  <View
                    style={[
                      styles.radioInner,
                      { backgroundColor: colors.primary },
                    ]}
                  />
                )}
              </View>
            </Pressable>
          );
        })}

        {/* Security badge card */}
        <View style={styles.secureCard}>
          <Ionicons name="shield-checkmark" size={24} color={colors.success} />
          <View style={styles.secureInfo}>
            <AppText style={styles.secureTitle}>100% Safe & Secure</AppText>
            <AppText style={styles.secureSub}>
              End-to-end encrypted 256-bit payment gateway security.
            </AppText>
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Floating Bottom Pay Button */}
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pay ₹${Number(amount).toFixed(0)} now`}
          onPress={continueCheckout}
          disabled={processing}
          style={[styles.payButton, processing && styles.payButtonDisabled]}
        >
          {processing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <AppText style={styles.payButtonText}>
                {selectedMethod?.type === 'cod'
                  ? `Place COD Order • ₹${Number(amount).toFixed(0)}`
                  : `Pay ₹${Number(amount).toFixed(0)} via Online`}
              </AppText>
              <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
            </>
          )}
        </Pressable>
      </View>

      {processing ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Processing payment"
          style={[
            StyleSheet.absoluteFillObject,
            {
              backgroundColor: colors.scrim,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 28,
              zIndex: 999,
            },
          ]}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 340,
              backgroundColor: colors.surface,
              borderRadius: 24,
              padding: 24,
              alignItems: 'center',
              borderWidth: 1,
              borderColor: colors.borderLight,
            }}
          >
            <View
              style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                backgroundColor: colors.primaryLight,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
            <AppText
              style={{
                fontSize: 18,
                fontWeight: '800',
                color: colors.title,
                textAlign: 'center',
              }}
            >
              {selectedMethod?.type === 'cod'
                ? 'Confirming your order...'
                : 'Processing payment...'}
            </AppText>
            <AppText
              style={{
                fontSize: 13,
                fontWeight: '500',
                color: colors.muted,
                textAlign: 'center',
                marginTop: 6,
                lineHeight: 19,
              }}
            >
              Verifying with FoodMitra. Please do not press back or close the app.
            </AppText>
          </View>
        </View>
      ) : null}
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
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 16,
    },
    amountCard: {
      backgroundColor: colors.primaryLight,
      borderRadius: 24,
      padding: 22,
      alignItems: 'center',
      marginBottom: 24,
    },
    amountLabel: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
      letterSpacing: 0.8,
    },
    amountValue: {
      fontSize: 34,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.5,
      marginTop: 2,
    },
    amountSub: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 4,
    },
    summaryRows: {
      width: '100%',
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.primaryBorder,
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 5,
    },
    summaryRowLabel: {
      fontSize: 12,
      color: colors.muted,
      fontWeight: '600',
    },
    summaryRowValue: {
      fontSize: 12,
      color: colors.title,
      fontWeight: '800',
    },
    heading: {
      fontSize: 17,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.2,
      marginBottom: 12,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderLight,
      padding: 18,
      marginBottom: 14,
    },
    optionCardSelected: {
      borderColor: colors.primary,
      backgroundColor: isDark ? colors.elevatedSurface : '#FFF9F4',
    },
    iconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionInfo: {
      flex: 1,
      marginLeft: 14,
      marginRight: 10,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    optionTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
    },
    badgePill: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 4,
    },
    badgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: colors.primary,
    },
    optionDescription: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 3,
      lineHeight: 16,
    },
    radioCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioInner: {
      width: 11,
      height: 11,
      borderRadius: 5.5,
    },
    secureCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.elevatedSurface,
      borderRadius: 16,
      padding: 14,
      marginTop: 8,
    },
    secureInfo: {
      flex: 1,
      marginLeft: 12,
    },
    secureTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.title,
    },
    secureSub: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 1,
    },
    footer: {
      paddingHorizontal: 16,
      paddingBottom: 16,
      paddingTop: 10,
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
    },
    payButton: {
      height: 52,
      backgroundColor: colors.primary,
      borderRadius: 18,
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
    payButtonDisabled: {
      opacity: 0.6,
    },
    payButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
  });
