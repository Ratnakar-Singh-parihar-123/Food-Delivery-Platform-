import AppText from '../components/common/AppText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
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
import ImageWithFallback from '../components/common/ImageWithFallback';
import { getFoodItemImageUri } from '../utils/foodImageHelper';
import { formatDistanceDetails } from '../utils/distanceUtils';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const METHODS = [
  {
    id: 'razorpay',
    type: 'online',
    title: 'UPI, Cards & Wallets',
    description: 'Instant payment via GPay, PhonePe, Paytm or Cards',
    icon: 'flash',
    badge: 'RECOMMENDED',
    chips: ['UPI', 'Card', 'NetBanking'],
  },
  {
    id: 'cash',
    type: 'cod',
    title: 'Cash on Delivery',
    description: 'Pay cash or scan UPI when your order arrives',
    icon: 'cash',
    badge: null,
    chips: null,
  },
];

const CHECKOUT_STEPS = ['Cart', 'Address', 'Payment'];

const formatMoney = value => {
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toFixed(2)}` : 'Unavailable';
};

export default function PaymentMethodScreen() {
  const { colors, isDark } = useAppTheme();
  const { showWarning } = useFeedback();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const { cartItems = [], clearCart } = useAppUI();

  const {
    items = [],
    deliveryAddress,
    vendorId,
    vendorType = 'vendor',
    directOrder = false,
    quote,
  } = route.params || {};

  const quoteMethods = quote?.paymentMethods;
  const onlineConfigured = Boolean(Config.RAZORPAY_KEY_ID?.trim());
  const availableMethods = useMemo(
    () =>
      Array.isArray(quoteMethods)
        ? METHODS.filter(
            method =>
              (method.id !== 'razorpay' || onlineConfigured) &&
              quoteMethods.some(
                enabled =>
                  enabled?.id === method.id && enabled?.enabled !== false,
              ),
          )
        : [],
    [onlineConfigured, quoteMethods],
  );

  const [selectedId, setSelectedId] = useState(availableMethods[0]?.id || null);
  const [billExpanded, setBillExpanded] = useState(true);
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

  const payableAmount = Number(quote?.pricing?.grandTotal);
  const quoteVendors = Array.isArray(quote?.vendors) ? quote.vendors : [];
  const quotedItems = quoteVendors.flatMap(vendor =>
    (vendor.items || []).map(item => ({
      ...item,
      vendorName: vendor.businessName,
      vendorType: vendor.vendorType,
    })),
  );
  const routeVendors = quote?.pricing?.delivery?.vendors || [];

  useEffect(() => {
    if (!availableMethods.some(method => method.id === selectedId)) {
      setSelectedId(availableMethods[0]?.id || null);
    }
  }, [availableMethods, selectedId]);

  const breakdownRows = useMemo(() => {
    const raw = (quote?.pricing?.breakdown || []).map(entry => [
      entry.label,
      entry.amount,
      entry.key,
    ]);

    return raw.filter(
      ([, value, key]) =>
        Number.isFinite(Number(value)) &&
        (Number(value) !== 0 || key === 'deliveryCharge'),
    );
  }, [quote]);

  const totalSavings = useMemo(() => {
    const couponRow = breakdownRows.find(
      ([, , key]) => key === 'couponDiscount',
    );
    return Math.abs(Number(couponRow?.[1]) || 0);
  }, [breakdownRows]);

  const toggleBill = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setBillExpanded(prev => !prev);
  };

  const formattedAddress = useMemo(() => {
    if (!deliveryAddress) return '';
    const parts = [
      deliveryAddress.addressLine,
      deliveryAddress.addressLine1 || deliveryAddress.street,
      deliveryAddress.area || deliveryAddress.landmark,
      deliveryAddress.city,
    ].filter(Boolean);
    return parts.join(', ');
  }, [deliveryAddress]);

  const continueCheckout = async () => {
    if (submitting.current || processing) return;
    if (
      !quote?.pricing ||
      !Number.isSafeInteger(Math.round(payableAmount * 100)) ||
      payableAmount <= 0
    ) {
      Alert.alert(
        'Quote unavailable',
        'A current server quote is required before checkout. Return to the order summary and retry.',
      );
      return;
    }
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
      const payload = {
        ...buildOrderPayload({
          items: orderItems,
          fallbackVendorId: vendorId,
          fallbackVendorType: vendorType,
          deliveryAddress,
          paymentMethod: selectedMethod.type === 'cod' ? 'cash' : 'upi',
          couponCode: route.params?.couponCode || '',
        }),
        expectedGrandTotalPaise: Math.round(payableAmount * 100),
      };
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
        if (
          error.response?.status === 409 &&
          /price changed after the quote/i.test(
            error.response?.data?.message || '',
          )
        ) {
          Alert.alert(
            'Price updated',
            'The delivery fee or order total changed. Review the refreshed quote before continuing.',
            [{ text: 'Review quote', onPress: () => navigation.goBack() }],
          );
          return;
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
        Number(gatewayOrder.amount) !==
          Math.round(Number(order.pricing?.grandTotal) * 100) ||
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
          error?.code === 2 ||
          /cancelled|closed/i.test(error?.description || '');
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
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title="Payment"
        subtitle="Final step to place your order"
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Checkout Step Progress ── */}
        <View style={styles.stepBar}>
          {CHECKOUT_STEPS.map((label, idx) => {
            const isCompleted = idx < 2;
            const isActive = idx === 2;
            return (
              <React.Fragment key={label}>
                <View style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepDot,
                      isCompleted && { backgroundColor: colors.success },
                      isActive && { backgroundColor: colors.primary },
                    ]}
                  >
                    {isCompleted ? (
                      <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                    ) : (
                      <AppText style={styles.stepDotText}>{idx + 1}</AppText>
                    )}
                  </View>
                  <AppText
                    style={[
                      styles.stepLabel,
                      (isCompleted || isActive) && {
                        color: colors.title,
                        fontWeight: '800',
                      },
                    ]}
                  >
                    {label}
                  </AppText>
                </View>
                {idx < CHECKOUT_STEPS.length - 1 ? (
                  <View
                    style={[
                      styles.stepConnector,
                      isCompleted && { backgroundColor: colors.success },
                    ]}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </View>

        {/* ── Delivery Address Strip ── */}
        {deliveryAddress ? (
          <View style={styles.addressStrip}>
            <View style={styles.addressIconWrap}>
              <Ionicons name="location" size={16} color={colors.primary} />
            </View>
            <View style={styles.addressTextWrap}>
              <AppText style={styles.addressLabel} numberOfLines={1}>
                Delivering to{' '}
                <AppText style={styles.addressName}>
                  {deliveryAddress.label || deliveryAddress.name || 'Home'}
                </AppText>
              </AppText>
              {formattedAddress ? (
                <AppText style={styles.addressSub} numberOfLines={1}>
                  {formattedAddress}
                </AppText>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.orderItemsCard}>
          <AppText style={styles.orderItemsTitle}>Your order</AppText>
          {quoteVendors.map((vendor, vendorIndex) => (
            <View
              key={`${vendor.vendorId}-${vendorIndex}`}
              style={styles.quotedVendor}
            >
              <AppText style={styles.quotedVendorName}>
                {vendor.businessName || 'Restaurant'}
                {vendor.vendorType === 'tiffinHouse' ? ' · Tiffin House' : ''}
              </AppText>
              {(vendor.items || []).map((item, itemIndex) => (
                <View
                  key={`${item.productId || item._id || itemIndex}`}
                  style={styles.quotedItem}
                >
                  <ImageWithFallback
                    uri={getFoodItemImageUri(item)}
                    style={styles.quotedItemImage}
                    placeholderStyle={styles.quotedItemPlaceholder}
                    icon="fast-food-outline"
                    iconColor={colors.primary}
                  />
                  <View style={styles.quotedItemInfo}>
                    <AppText style={styles.quotedItemName}>
                      {item.quantity}× {item.name}
                    </AppText>
                    <AppText style={styles.quotedItemMeta}>
                      ₹{Number(item.unitPrice || 0).toFixed(2)} each
                    </AppText>
                  </View>
                  <AppText style={styles.quotedItemPrice}>
                    ₹{Number(item.totalPrice || 0).toFixed(2)}
                  </AppText>
                </View>
              ))}
            </View>
          ))}
          {!quotedItems.length ? (
            <AppText style={styles.noQuoteText}>
              Verified order items are unavailable. Return to the order summary to refresh the quote.
            </AppText>
          ) : null}
        </View>

        {routeVendors.length ? (
          <View style={styles.deliveryDistanceCard}>
            <AppText style={styles.deliveryDistanceTitle}>
              Delivery distance
            </AppText>
            {routeVendors.map((vendor, index) => (
              <View
                key={`${vendor.vendorId}-${index}`}
                style={styles.deliveryDistanceRow}
              >
                <View style={styles.deliveryDistanceText}>
                  <AppText style={styles.quotedVendorName}>
                    {vendor.businessName || 'Vendor'}
                  </AppText>
                  {Number(vendor.delivery?.serviceArea?.radiusMeters) > 0 ? (
                    <AppText style={styles.quotedItemMeta}>
                      Actual driving route · coverage limit{' '}
                      {(
                        Number(vendor.delivery.serviceArea.radiusMeters) / 1000
                      )
                        .toFixed(1)
                        .replace(/\.0$/, '')}{' '}
                      km
                    </AppText>
                  ) : null}
                </View>
                <AppText style={styles.quotedItemPrice}>
                  {formatDistanceDetails(Number(vendor.distanceMeters)) ||
                    'Unavailable'}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}

        {/* ── Ticket-Style Expandable Bill Card ── */}
        <Pressable
          onPress={breakdownRows.length ? toggleBill : undefined}
          style={styles.billCard}
        >
          <LinearGradient
            colors={[colors.primary, '#FF8A3D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.billAccentBar}
          />

          <View style={styles.billHeader}>
            <View>
              <View style={styles.billLabelRow}>
                <AppText style={styles.billLabel}>AMOUNT TO PAY</AppText>
                <View style={styles.verifiedTag}>
                  <Ionicons
                    name="checkmark-circle"
                    size={11}
                    color={colors.success}
                  />
                  <AppText style={styles.verifiedTagText}>Verified</AppText>
                </View>
              </View>
              <AppText style={styles.billAmount}>
                ₹{payableAmount.toFixed(2)}
              </AppText>
              {totalSavings > 0 ? (
                <View style={styles.savingsPill}>
                  <Ionicons name="sparkles" size={11} color={colors.success} />
                  <AppText style={styles.savingsText}>
                    Saving ₹{totalSavings.toFixed(0)} on this order
                  </AppText>
                </View>
              ) : null}
            </View>

            {breakdownRows.length ? (
              <View style={styles.breakdownToggle}>
                <AppText style={styles.breakdownToggleText}>
                  {billExpanded ? 'Hide' : 'Details'}
                </AppText>
                <Ionicons
                  name={billExpanded ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={colors.primary}
                />
              </View>
            ) : null}
          </View>

          {billExpanded && breakdownRows.length ? (
            <>
              <View style={styles.ticketDividerRow}>
                <View style={styles.cutoutLeft} />
                <View style={styles.dashedDivider} />
                <View style={styles.cutoutRight} />
              </View>

              <View style={styles.breakdownBody}>
                {breakdownRows.map(([label, value, key]) => {
                  const isDiscount = key === 'couponDiscount';
                  const isFree =
                    key === 'deliveryCharge' && Number(value) === 0;
                  return (
                    <View key={label} style={styles.breakdownRow}>
                      <AppText style={styles.breakdownLabel}>{label}</AppText>
                      <AppText
                        style={[
                          styles.breakdownValue,
                          (isDiscount || isFree) && styles.breakdownPositive,
                        ]}
                      >
                        {isDiscount
                          ? `-₹${Number(value).toFixed(2)}`
                          : isFree
                          ? 'FREE'
                          : `₹${Number(value).toFixed(2)}`}
                      </AppText>
                    </View>
                  );
                })}
                {routeVendors.map((vendor, index) => (
                  <View
                    key={`distance-breakdown-${vendor.vendorId}-${index}`}
                    style={styles.routeBreakdown}
                  >
                    <AppText style={styles.breakdownLabel}>
                      {vendor.businessName || 'Vendor'} delivery calculation
                    </AppText>
                    <AppText style={styles.routeBreakdownText}>
                      Base {formatMoney(vendor.delivery?.baseFee)} + route{' '}
                      {formatDistanceDetails(Number(vendor.distanceMeters)) ||
                        'unavailable'}{' '}
                      × {formatMoney(vendor.delivery?.perKmFee)}/km ={' '}
                      {formatMoney(
                        vendor.delivery?.additionalDistanceCharge,
                      )}{' '}
                      distance charge; minimum{' '}
                      {formatMoney(vendor.delivery?.minimumFee)}
                    </AppText>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </Pressable>

        {/* ── Payment Methods (Grouped Sleek List) ── */}
        <AppText style={styles.sectionTitle}>CHOOSE PAYMENT METHOD</AppText>

        {!availableMethods.length ? (
          <View style={styles.unavailableMethods}>
            <AppText style={styles.noQuoteText}>
              No payment method is currently available for this quote. Return to the order summary and retry.
            </AppText>
          </View>
        ) : null}
        <View style={styles.methodsGroup}>
          {availableMethods.map((method, index) => {
            const selected = method.id === selectedId;
            const isLast = index === availableMethods.length - 1;
            return (
              <React.Fragment key={method.id}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setSelectedId(method.id)}
                  style={[
                    styles.methodRow,
                    selected && styles.methodRowSelected,
                  ]}
                >
                  {selected ? <View style={styles.selectedIndicator} /> : null}

                  <View
                    style={[
                      styles.methodIconBox,
                      selected && styles.methodIconBoxSelected,
                    ]}
                  >
                    <Ionicons
                      name={method.icon}
                      size={20}
                      color={selected ? colors.primary : colors.muted}
                    />
                  </View>

                  <View style={styles.methodInfo}>
                    <View style={styles.methodTitleRow}>
                      <AppText style={styles.methodTitle}>
                        {method.title}
                      </AppText>
                      {method.badge ? (
                        <View style={styles.badgePill}>
                          <AppText style={styles.badgeText}>
                            {method.badge}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <AppText style={styles.methodDesc}>
                      {method.description}
                    </AppText>

                    {method.chips ? (
                      <View style={styles.chipRow}>
                        {method.chips.map(chip => (
                          <View
                            key={chip}
                            style={[
                              styles.miniChip,
                              selected && styles.miniChipSelected,
                            ]}
                          >
                            <AppText
                              style={[
                                styles.miniChipText,
                                selected && { color: colors.primary },
                              ]}
                            >
                              {chip}
                            </AppText>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.radioOuter,
                      selected && { borderColor: colors.primary },
                    ]}
                  >
                    {selected ? (
                      <View
                        style={[
                          styles.radioInner,
                          { backgroundColor: colors.primary },
                        ]}
                      />
                    ) : null}
                  </View>
                </Pressable>
                {!isLast ? <View style={styles.methodDivider} /> : null}
              </React.Fragment>
            );
          })}
        </View>

        {/* ── Subtle Trust Strip ── */}
        <View style={styles.trustStrip}>
          <Ionicons name="shield-checkmark" size={15} color={colors.success} />
          <AppText style={styles.trustText}>
            100% safe &amp; 256-bit encrypted payments
          </AppText>
        </View>
      </ScrollView>

      {/* ── Sticky Checkout Footer ── */}
      <SafeAreaView edges={['bottom']} style={styles.footerSafe}>
        <View style={styles.footer}>
          <Pressable
            onPress={breakdownRows.length ? toggleBill : undefined}
            style={styles.footerPriceCol}
          >
            <AppText style={styles.footerPriceLabel}>TOTAL</AppText>
            <AppText style={styles.footerPriceValue}>
              ₹{Number.isFinite(payableAmount) ? payableAmount.toFixed(2) : '—'}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Pay ₹${Number(payableAmount).toFixed(2)} now`}
            onPress={continueCheckout}
            disabled={processing || !selectedMethod || !Number.isFinite(payableAmount)}
            style={({ pressed }) => [
              styles.payButtonWrap,
              pressed && !processing && styles.payButtonPressed,
              (processing || !selectedMethod) && styles.payButtonDisabled,
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#FF8A3D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.payButton}
            >
              {processing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <AppText style={styles.payButtonText}>
                    {selectedMethod?.type === 'cod'
                      ? 'Place Order'
                      : `Pay ₹${Number(payableAmount).toFixed(2)}`}
                  </AppText>
                  <Ionicons name="lock-closed" size={15} color="#FFFFFF" />
                </>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      </SafeAreaView>

      {/* ── Processing Overlay ── */}
      {processing ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Processing payment"
          style={styles.overlay}
        >
          <View style={styles.overlayCard}>
            <View style={styles.overlaySpinnerWrap}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
            <AppText style={styles.overlayTitle}>
              {selectedMethod?.type === 'cod'
                ? 'Confirming your order...'
                : 'Processing payment...'}
            </AppText>
            <AppText style={styles.overlaySub}>
              Verifying with FoodMitra. Please do not press back or close the
              app.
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
      paddingTop: 6,
      paddingBottom: 28,
    },

    /* ── Checkout Stepper ── */
    stepBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 6,
      marginBottom: 14,
    },
    stepItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    stepDot: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepDotText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    stepLabel: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.muted,
    },
    stepConnector: {
      flex: 1,
      height: 1.5,
      backgroundColor: colors.borderLight,
      marginHorizontal: 8,
      borderRadius: 2,
    },

    /* ── Address Strip ── */
    addressStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderRadius: 14,
      backgroundColor: colors.surface,
      marginBottom: 14,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: isDark ? 0.2 : 0.03,
      shadowRadius: 6,
      elevation: 1,
    },
    addressIconWrap: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    addressTextWrap: {
      flex: 1,
    },
    addressLabel: {
      fontSize: 12,
      color: colors.muted,
      fontWeight: '500',
    },
    addressName: {
      color: colors.title,
      fontWeight: '800',
    },
    addressSub: {
      fontSize: 11.5,
      color: colors.muted,
      marginTop: 1,
    },
    orderItemsCard: {
      padding: 14,
      borderRadius: 18,
      backgroundColor: colors.surface,
      marginBottom: 12,
    },
    orderItemsTitle: {
      color: colors.title,
      fontSize: 15,
      fontWeight: '800',
      marginBottom: 10,
    },
    quotedVendor: {
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
    },
    quotedVendorName: {
      color: colors.title,
      fontSize: 12,
      fontWeight: '800',
    },
    quotedItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
    },
    quotedItemImage: {
      width: 44,
      height: 44,
      borderRadius: 10,
    },
    quotedItemPlaceholder: {
      width: 44,
      height: 44,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted || colors.background,
    },
    quotedItemInfo: {
      flex: 1,
      minWidth: 0,
    },
    quotedItemName: {
      color: colors.title,
      fontSize: 12,
      fontWeight: '700',
    },
    quotedItemMeta: {
      color: colors.muted,
      fontSize: 10.5,
      marginTop: 2,
    },
    quotedItemPrice: {
      color: colors.title,
      fontSize: 12,
      fontWeight: '800',
      textAlign: 'right',
    },
    noQuoteText: {
      color: colors.danger,
      fontSize: 12,
      lineHeight: 18,
    },
    deliveryDistanceCard: {
      padding: 14,
      borderRadius: 18,
      backgroundColor: colors.surface,
      marginBottom: 12,
    },
    deliveryDistanceTitle: {
      color: colors.title,
      fontSize: 14,
      fontWeight: '800',
      marginBottom: 8,
    },
    deliveryDistanceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 7,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
    },
    deliveryDistanceText: {
      flex: 1,
      minWidth: 0,
    },
    unavailableMethods: {
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.surface,
      marginBottom: 10,
    },

    /* ── Bill Summary Card ── */
    billCard: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      overflow: 'hidden',
      marginBottom: 22,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.25 : 0.05,
      shadowRadius: 12,
      elevation: 2,
    },
    billAccentBar: {
      height: 3.5,
      width: '100%',
    },
    billHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 18,
    },
    billLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    billLabel: {
      fontSize: 10.5,
      fontWeight: '800',
      color: colors.muted,
      letterSpacing: 0.9,
    },
    verifiedTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: isDark ? 'rgba(34,197,94,0.14)' : '#ECFDF5',
    },
    verifiedTagText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.success,
    },
    billAmount: {
      fontSize: 30,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.7,
      marginTop: 2,
    },
    savingsPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 6,
      alignSelf: 'flex-start',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
      backgroundColor: isDark ? 'rgba(34,197,94,0.14)' : '#ECFDF5',
    },
    savingsText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.success,
    },
    breakdownToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
    },
    breakdownToggleText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: colors.primary,
    },
    ticketDividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: -2,
      marginBottom: 12,
    },
    cutoutLeft: {
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: colors.background,
      marginLeft: -8,
    },
    cutoutRight: {
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: colors.background,
      marginRight: -8,
    },
    dashedDivider: {
      flex: 1,
      height: 1,
      marginHorizontal: 8,
      borderBottomWidth: 1.2,
      borderStyle: 'dashed',
      borderColor: colors.borderLight,
    },
    breakdownBody: {
      paddingHorizontal: 18,
      paddingBottom: 16,
      gap: 8,
    },
    breakdownRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    breakdownLabel: {
      fontSize: 13,
      color: colors.muted,
      fontWeight: '500',
    },
    breakdownValue: {
      fontSize: 13,
      color: colors.title,
      fontWeight: '700',
    },
    routeBreakdown: {
      paddingTop: 8,
      marginTop: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
    },
    routeBreakdownText: {
      color: colors.muted,
      fontSize: 10.5,
      lineHeight: 16,
      marginTop: 3,
    },
    breakdownPositive: {
      color: colors.success,
      fontWeight: '800',
    },

    /* ── Payment Methods ── */
    sectionTitle: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.muted,
      letterSpacing: 1,
      marginBottom: 10,
      marginLeft: 4,
    },
    methodsGroup: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.24 : 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    methodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 17,
      paddingHorizontal: 16,
      position: 'relative',
    },
    methodRowSelected: {
      backgroundColor: isDark ? 'rgba(255,122,24,0.09)' : '#FFF9F4',
    },
    selectedIndicator: {
      position: 'absolute',
      left: 0,
      top: 12,
      bottom: 12,
      width: 3.5,
      borderTopRightRadius: 4,
      borderBottomRightRadius: 4,
      backgroundColor: colors.primary,
    },
    methodDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.borderLight,
      marginLeft: 72,
    },
    methodIconBox: {
      width: 44,
      height: 44,
      borderRadius: 15,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    methodIconBoxSelected: {
      backgroundColor: colors.primaryLight,
    },
    methodInfo: {
      flex: 1,
      marginLeft: 13,
      marginRight: 10,
    },
    methodTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    methodTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
    },
    badgePill: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 5,
    },
    badgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: colors.primary,
      letterSpacing: 0.4,
    },
    methodDesc: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
      lineHeight: 16,
    },
    chipRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 8,
    },
    miniChip: {
      paddingHorizontal: 8,
      paddingVertical: 2.5,
      borderRadius: 6,
      backgroundColor: colors.elevatedSurface,
    },
    miniChipSelected: {
      backgroundColor: isDark ? 'rgba(255,122,24,0.16)' : '#FFEFE2',
    },
    miniChipText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.muted,
    },
    radioOuter: {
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

    /* ── Trust Strip ── */
    trustStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 20,
    },
    trustText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.muted,
    },

    /* ── Sticky Footer ── */
    footerSafe: {
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 12,
      gap: 14,
    },
    footerPriceCol: {
      minWidth: 74,
    },
    footerPriceLabel: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.muted,
      letterSpacing: 0.6,
    },
    footerPriceValue: {
      fontSize: 21,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.3,
    },
    payButtonWrap: {
      flex: 1,
      borderRadius: 16,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 5,
    },
    payButton: {
      height: 52,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    payButtonPressed: {
      transform: [{ scale: 0.985 }],
      opacity: 0.94,
    },
    payButtonDisabled: {
      opacity: 0.6,
    },
    payButtonText: {
      color: '#FFFFFF',
      fontSize: 15.5,
      fontWeight: '800',
      letterSpacing: 0.2,
    },

    /* ── Processing Overlay ── */
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.scrim,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 28,
      zIndex: 999,
    },
    overlayCard: {
      width: '100%',
      maxWidth: 340,
      backgroundColor: colors.surface,
      borderRadius: 24,
      padding: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    overlaySpinnerWrap: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    overlayTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.title,
      textAlign: 'center',
    },
    overlaySub: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.muted,
      textAlign: 'center',
      marginTop: 6,
      lineHeight: 19,
    },
  });
