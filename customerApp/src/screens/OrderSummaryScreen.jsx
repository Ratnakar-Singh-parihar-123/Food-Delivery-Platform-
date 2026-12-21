import AppText from '../components/common/AppText';
import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import Config from 'react-native-config';
import RazorpayCheckout from 'react-native-razorpay';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';

import ScreenHeader from '../components/ScreenHeader';
import ImageWithFallback from '../components/common/ImageWithFallback';
import DietaryBadge from '../components/DietaryBadge';
import { useAppUI } from '../context/AppUIContext';
import { useFeedback } from '../context/FeedbackContext';
import { useAppTheme } from '../theme/ThemeContext';
import { getFoodIsVegetarian } from '../utils/dietaryUtils';
import { getFoodItemImageUri } from '../utils/foodImageHelper';
import { formatDistanceDetails } from '../utils/distanceUtils';
import {
  createPaymentOrder,
  getOrderDetails,
  placeOrder,
  quoteOrder,
  verifyPayment,
} from '../api/customerApi';
import {
  buildOrderPayload,
  clearCheckoutAttempt,
  getOrCreateCheckoutAttempt,
  saveCheckoutAttempt,
} from '../payments/checkout';
import { calculateItemSubtotal } from '../utils/orderSummary';

const hasPricingValue = value =>
  value !== null &&
  value !== undefined &&
  value !== '' &&
  Number.isFinite(Number(value));

const formatPricingAmount = value =>
  hasPricingValue(value) ? `₹${Number(value).toFixed(2)}` : 'Unavailable';

export default function OrderSummaryScreen() {
  const { colors, isDark } = useAppTheme();
  const { showSuccess, showError } = useFeedback();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const {
    cartItems = [],
    clearCart,
    selectedAddress: contextSelectedAddress,
    setSelectedAddress,
  } = useAppUI();

  const {
    items,
    deliveryAddress: initialAddress,
    directOrder = false,
    vendorId,
    vendorType = 'vendor',
  } = route.params || {};

  const orderItems = items && items.length ? items : cartItems;
  const [selectedAddress, setSelectedAddressState] = useState(
    initialAddress || contextSelectedAddress || null,
  );
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponSuccess, setCouponSuccess] = useState('');

  const [quoting, setQuoting] = useState(false);
  const [quoteData, setQuoteData] = useState(null);
  const [pricingError, setPricingError] = useState('');
  const selectedPayment = 'razorpay';
  const [processing, setProcessing] = useState(false);
  const submitting = useRef(false);

  // Sync address if returned from SelectAddressScreen
  useFocusEffect(
    useCallback(() => {
      if (route.params?.selectedAddress) {
        setSelectedAddressState(route.params.selectedAddress);
        setSelectedAddress(route.params.selectedAddress);
        navigation.setParams({ selectedAddress: undefined });
      } else if (!selectedAddress && contextSelectedAddress) {
        setSelectedAddressState(contextSelectedAddress);
      }
    }, [
      contextSelectedAddress,
      navigation,
      route.params?.selectedAddress,
      selectedAddress,
      setSelectedAddress,
    ]),
  );

  // Group items by vendor / Tiffin house
  const vendorGroups = useMemo(() => {
    const map = new Map();
    for (const item of orderItems) {
      const vId =
        item.vendorId ||
        item.vendor?._id ||
        item.vendor ||
        item.tiffinHouse ||
        vendorId ||
        'unknown';
      const vType =
        item.vendorType ||
        (item.tiffinHouse ? 'tiffinHouse' : vendorType) ||
        'vendor';
      const vName =
        item.vendorName ||
        item.vendor?.businessName ||
        (vType === 'tiffinHouse'
          ? 'Homely Tiffin House'
          : 'Restaurant Kitchen');
      const key = `${vType}:${vId}`;

      if (!map.has(key)) {
        map.set(key, {
          vendorId: vId,
          vendorType: vType,
          vendorName: vName,
          items: [],
        });
      }
      map.get(key).items.push(item);
    }
    return Array.from(map.values());
  }, [orderItems, vendorId, vendorType]);

  const fallbackPricing = useMemo(() => {
    return {
      itemTotal: calculateItemSubtotal(orderItems),
    };
  }, [orderItems]);

  // Fetch server quote
  const fetchQuote = useCallback(
    async couponCodeToUse => {
      if (!orderItems.length) {
        setQuoteData(null);
        setPricingError('Your cart is empty.');
        return;
      }
      if (!selectedAddress) {
        setQuoteData(null);
        setPricingError(
          'Select a delivery address to calculate final charges.',
        );
        return;
      }
      try {
        setQuoting(true);
        setQuoteData(null);
        setPricingError('');
        setCouponError('');
        const payload = buildOrderPayload({
          items: orderItems,
          fallbackVendorId: vendorId,
          fallbackVendorType: vendorType,
          deliveryAddress: selectedAddress,
          paymentMethod: selectedPayment === 'cash' ? 'cash' : 'upi',
          couponCode: couponCodeToUse || '',
        });

        const res = await quoteOrder(payload);
        if (res?.success && res.data?.pricing) {
          setQuoteData(res.data);
          setPricingError('');
          if (couponCodeToUse) {
            const msg = `Coupon ${couponCodeToUse.toUpperCase()} applied! Saved ₹${(
              res.data.pricing.discount || 0
            ).toFixed(0)}`;
            setCouponSuccess(msg);
            showSuccess('Coupon applied', msg, {
              dedupeKey: `coupon:${couponCodeToUse}`,
            });
          }
        } else {
          setPricingError(
            res?.message || 'The server did not return an order quote.',
          );
          if (couponCodeToUse) {
            const errMsg = res?.message || 'Unable to apply this coupon.';
            setCouponError(errMsg);
            showError('Coupon rejected', errMsg, {
              dedupeKey: `coupon-err:${couponCodeToUse}`,
            });
            setAppliedCoupon('');
          }
        }
      } catch (err) {
        setQuoteData(null);
        const message =
          err.response?.data?.message ||
          err.message ||
          'Unable to calculate the order total. Please retry.';
        setPricingError(message);
        if (couponCodeToUse) {
          setCouponError(message);
          showError('Coupon rejected', message, {
            dedupeKey: `coupon-err:${couponCodeToUse}`,
          });
          setAppliedCoupon('');
        }
      } finally {
        setQuoting(false);
      }
    },
    [
      orderItems,
      selectedAddress,
      selectedPayment,
      vendorId,
      vendorType,
      showError,
      showSuccess,
    ],
  );

  useFocusEffect(
    useCallback(() => {
      fetchQuote(appliedCoupon);
    }, [fetchQuote, appliedCoupon]),
  );

  const handleApplyCoupon = () => {
    const clean = couponInput.trim().toUpperCase();
    if (!clean) return;
    setCouponError('');
    setCouponSuccess('');
    setAppliedCoupon(clean);
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon('');
    setCouponInput('');
    setCouponError('');
    setCouponSuccess('');
  };

  // Pricing numbers to display
  const pricing = quoteData?.pricing || fallbackPricing;
  const hasServerPricing = Boolean(quoteData?.pricing);
  const hasFinalTotal = hasServerPricing && hasPricingValue(pricing.grandTotal);

  const handleChangeAddress = () => {
    navigation.navigate('SelectAddress', {
      selectMode: true,
      returnTo: 'OrderSummary',
    });
  };

  const handleContinueToPayment = () => {
    if (quoting) {
      Alert.alert(
        'Calculating Total',
        'Please wait for the server to confirm your order total.',
      );
      return;
    }
    if (!quoteData?.pricing || !hasFinalTotal) {
      Alert.alert(
        'Pricing Unavailable',
        'The server could not calculate this order. Please retry or check your connection.',
      );
      return;
    }
    if (!selectedAddress) {
      Alert.alert(
        'Delivery Address Required',
        'Please select a delivery address.',
      );
      handleChangeAddress();
      return;
    }
    if (!orderItems.length) {
      Alert.alert('Cart is Empty', 'Please add items to your cart.');
      return;
    }
    navigation.navigate('PaymentMethod', {
      amount: Number(pricing.grandTotal),
      quote: quoteData,
      items: orderItems,
      deliveryAddress: selectedAddress,
      vendorId,
      vendorType,
      directOrder,
      couponCode: appliedCoupon,
      subTotal: pricing.itemTotal,
      deliveryFee: pricing.deliveryCharge,
      tax: pricing.tax,
      discount: pricing.discount,
      platformFee: pricing.platformFee,
    });
  };

  // Legacy in-app payment flow retained as a compatibility reference.
  // The active flow is handled by the dedicated PaymentMethod screen.
  // eslint-disable-next-line no-unused-vars
  const handlePlaceOrder = async () => {
    if (submitting.current || processing) return;

    if (quoting) {
      Alert.alert(
        'Calculating Total',
        'Please wait for the server to confirm your order total.',
      );
      return;
    }
    if (!quoteData?.pricing || !hasPricingValue(quoteData.pricing.grandTotal)) {
      Alert.alert(
        'Pricing Unavailable',
        'The server could not calculate this order. Please retry or check your connection.',
      );
      return;
    }

    if (!selectedAddress) {
      Alert.alert(
        'Delivery Address Required',
        'Please select a delivery address.',
      );
      handleChangeAddress();
      return;
    }

    if (!orderItems.length) {
      Alert.alert('Cart is Empty', 'Please add items to your cart.');
      return;
    }

    submitting.current = true;
    setProcessing(true);

    try {
      const payload = buildOrderPayload({
        items: orderItems,
        fallbackVendorId: vendorId,
        fallbackVendorType: vendorType,
        deliveryAddress: selectedAddress,
        paymentMethod: selectedPayment === 'cash' ? 'cash' : 'upi',
        couponCode: appliedCoupon,
      });

      const attempt = await getOrCreateCheckoutAttempt(payload);

      if (
        attempt.paymentOrderCreationStarted ||
        attempt.paymentAttemptStarted ||
        attempt.verificationPending
      ) {
        if (!attempt.orderId) {
          Alert.alert(
            'Checkout Status',
            'A previous checkout request is still pending. Check My Orders before trying again.',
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

      let orderResponse;
      try {
        orderResponse = await placeOrder(payload, attempt.idempotencyKey);
      } catch (err) {
        if (err.response?.status >= 400 && err.response.status < 500) {
          attempt.orderCreationStarted = false;
          await saveCheckoutAttempt(attempt);
        }
        throw err;
      }

      const order = orderResponse?.data?.order;
      const subOrders = orderResponse?.data?.subOrders || [];

      if (!orderResponse?.success || !order?._id) {
        throw new Error(
          orderResponse?.message || 'Server did not confirm order creation.',
        );
      }

      attempt.orderCreationStarted = false;
      attempt.orderId = order._id;
      attempt.paymentMethod = payload.paymentMethod;
      await saveCheckoutAttempt(attempt);

      // ─── Cash on Delivery (COD) ───
      if (selectedPayment === 'cash') {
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

      // ─── UPI / Online Payment (Razorpay) ───
      attempt.paymentOrderCreationStarted = true;
      await saveCheckoutAttempt(attempt);

      let paymentOrderResponse;
      try {
        paymentOrderResponse = await createPaymentOrder(order._id);
      } catch (err) {
        const msg = err.response?.data?.message || err.message || '';
        if (/razorpay credentials are not configured/i.test(msg)) {
          attempt.paymentOrderCreationStarted = false;
          await saveCheckoutAttempt(attempt);
          Alert.alert(
            'Online Payment Unavailable',
            'Online payment credentials are not configured on the server. Please check your orders or choose Cash on Delivery.',
          );
          return;
        }
        navigation.navigate('PaymentSuccess', {
          order,
          subOrders,
          outcome: 'verification_pending',
          message:
            'Payment setup in progress. Please check order status in My Orders.',
          directOrder,
        });
        return;
      }

      const gatewayOrder = paymentOrderResponse?.data;
      if (
        !paymentOrderResponse?.success ||
        !gatewayOrder?.razorpayOrderId ||
        !Number.isSafeInteger(Number(gatewayOrder.amount)) ||
        Number(gatewayOrder.amount) <= 0
      ) {
        attempt.paymentOrderCreationStarted = false;
        await saveCheckoutAttempt(attempt);
        Alert.alert(
          'Payment Gateway Error',
          'Incomplete payment order details received from server. No money was deducted.',
        );
        return;
      }

      attempt.paymentOrderCreationStarted = false;
      attempt.paymentAttemptStarted = true;
      attempt.razorpayOrderId = gatewayOrder.razorpayOrderId;
      await saveCheckoutAttempt(attempt);

      let razorpayResponse;
      try {
        razorpayResponse = await RazorpayCheckout.open({
          key: Config.RAZORPAY_KEY_ID,
          order_id: gatewayOrder.razorpayOrderId,
          amount: Number(gatewayOrder.amount),
          currency: gatewayOrder.currency || 'INR',
          name: 'FoodMitra',
          description: `Order #${order.orderNumber || ''}`,
          prefill: {
            name: selectedAddress.name || selectedAddress.fullName || '',
            contact: selectedAddress.phone || '',
          },
          theme: { color: colors.primary || '#FF6B00' },
        });
      } catch (rzpErr) {
        // User cancelled or checkout closed
        const isCancelled =
          rzpErr?.code === 2 ||
          /cancelled|closed/i.test(rzpErr?.description || '');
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
            rzpErr?.description ||
            'Payment was interrupted. Check order status in My Orders.',
          directOrder,
        });
        return;
      }

      attempt.verificationPending = true;
      await saveCheckoutAttempt(attempt);

      if (
        razorpayResponse?.razorpay_order_id !== gatewayOrder.razorpayOrderId ||
        !razorpayResponse?.razorpay_payment_id ||
        !razorpayResponse?.razorpay_signature
      ) {
        navigation.navigate('PaymentSuccess', {
          order,
          subOrders,
          outcome: 'verification_pending',
          message:
            'Payment info incomplete. Server is verifying automatically.',
          directOrder,
        });
        return;
      }

      let verificationMessage = '';
      try {
        const verification = await verifyPayment({
          razorpayOrderId: razorpayResponse.razorpay_order_id,
          razorpayPaymentId: razorpayResponse.razorpay_payment_id,
          razorpaySignature: razorpayResponse.razorpay_signature,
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
      } catch (vErr) {
        verificationMessage =
          vErr.response?.data?.message || vErr.message || '';
      }

      navigation.navigate('PaymentSuccess', {
        order,
        subOrders,
        outcome: 'verification_pending',
        message: `Payment verification in progress. Please check order status in My Orders.${
          verificationMessage ? ` (${verificationMessage})` : ''
        }`,
        directOrder,
      });
    } catch (err) {
      Alert.alert(
        'Checkout Error',
        err.response?.data?.message || err.message || 'Could not place order.',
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
        title="Checkout"
        subtitle="Review order & payment"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* 1. DELIVERY ADDRESS CARD */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleWrap}>
              <View style={styles.iconCircle}>
                <Ionicons name="location" size={18} color={colors.primary} />
              </View>
              <AppText style={styles.cardTitle}>Delivery Address</AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change address"
              onPress={handleChangeAddress}
              style={styles.changeBtn}
            >
              <AppText style={styles.changeBtnText}>CHANGE</AppText>
              <Ionicons
                name="chevron-forward"
                size={14}
                color={colors.primary}
              />
            </Pressable>
          </View>

          {selectedAddress ? (
            <View style={styles.addressBody}>
              <AppText style={styles.addressLabel}>
                {selectedAddress.label || 'Delivery Location'}
              </AppText>
              <AppText style={styles.addressText} numberOfLines={2}>
                {selectedAddress.addressLine || selectedAddress.address},{' '}
                {selectedAddress.city}, {selectedAddress.state} -{' '}
                {selectedAddress.pincode}
              </AppText>
              {selectedAddress.phone ? (
                <AppText style={styles.phoneText}>
                  📞 {selectedAddress.phone}
                </AppText>
              ) : null}
            </View>
          ) : (
            <Pressable
              onPress={handleChangeAddress}
              style={styles.addressPlaceholder}
            >
              <Ionicons
                name="add-circle-outline"
                size={20}
                color={colors.primary}
              />
              <AppText style={styles.addressPlaceholderText}>
                Select delivery address to proceed
              </AppText>
            </Pressable>
          )}
        </View>

        {/* 2. ORDERED ITEMS (GROUPED BY VENDOR/TIFFIN HOUSE) */}
        {vendorGroups.map((group, groupIdx) => (
          <View key={groupIdx} style={styles.card}>
            <View style={styles.vendorHeaderRow}>
              <View style={styles.vendorIconCircle}>
                <Ionicons
                  name={
                    group.vendorType === 'tiffinHouse'
                      ? 'home-outline'
                      : 'restaurant-outline'
                  }
                  size={16}
                  color={colors.primary}
                />
              </View>
              <View style={styles.vendorInfoWrap}>
                <AppText numberOfLines={1} style={styles.vendorName}>
                  {group.vendorName}
                </AppText>
                <AppText style={styles.vendorTypeTag}>
                  {group.vendorType === 'tiffinHouse'
                    ? 'Homely Tiffin'
                    : 'Restaurant'}
                </AppText>
              </View>
            </View>

            <View style={styles.divider} />

            {group.items.map((item, itemIdx) => {
              const imageUrl = getFoodItemImageUri(item);
              const isVeg = getFoodIsVegetarian(item);
              const lineTotal =
                (Number(item.price) || 0) * (item.quantity || 1);

              return (
                <View key={itemIdx} style={styles.itemRow}>
                  <View style={styles.itemImgWrap}>
                    <ImageWithFallback
                      uri={imageUrl}
                      style={styles.itemImg}
                      placeholderStyle={styles.itemPlaceholder}
                      icon="fast-food-outline"
                      iconColor={colors.primary}
                      iconSize={20}
                    />
                  </View>

                  <View style={styles.itemInfoWrap}>
                    <View style={styles.itemTitleRow}>
                      {isVeg !== null && (
                        <DietaryBadge
                          isVeg={isVeg}
                          size={12}
                          style={{ marginRight: 6 }}
                        />
                      )}
                      <AppText numberOfLines={1} style={styles.itemName}>
                        {item.name}
                      </AppText>
                    </View>
                    <AppText style={styles.itemSubtext}>
                      Qty: {item.quantity || 1} × ₹
                      {Number(item.price || 0).toFixed(0)}
                    </AppText>
                  </View>

                  <AppText style={styles.itemPrice}>
                    ₹{lineTotal.toFixed(0)}
                  </AppText>
                </View>
              );
            })}
          </View>
        ))}

        {/* 3. COUPONS & OFFERS CARD */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleWrap}>
              <View style={styles.iconCircle}>
                <Ionicons
                  name="ticket-outline"
                  size={18}
                  color={colors.primary}
                />
              </View>
              <AppText style={styles.cardTitle}>Coupons & Offers</AppText>
            </View>
          </View>

          {appliedCoupon ? (
            <View style={styles.appliedCouponRow}>
              <View style={styles.appliedCouponBadge}>
                <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                <AppText style={styles.appliedCouponText}>
                  {appliedCoupon.toUpperCase()} APPLIED
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={handleRemoveCoupon}
                style={styles.removeCouponBtn}
              >
                <AppText style={styles.removeCouponText}>REMOVE</AppText>
              </Pressable>
            </View>
          ) : (
            <View style={styles.couponInputRow}>
              <TextInput
                style={styles.couponInput}
                placeholder="Enter coupon code"
                placeholderTextColor={colors.muted || '#9CA3AF'}
                value={couponInput}
                onChangeText={setCouponInput}
                autoCapitalize="characters"
              />
              <Pressable
                accessibilityRole="button"
                onPress={handleApplyCoupon}
                style={[
                  styles.applyCouponBtn,
                  !couponInput.trim() && styles.applyCouponBtnDisabled,
                ]}
                disabled={!couponInput.trim() || quoting}
              >
                {quoting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <AppText style={styles.applyCouponBtnText}>APPLY</AppText>
                )}
              </Pressable>
            </View>
          )}

          {couponError ? (
            <AppText style={styles.couponErrorText}>{couponError}</AppText>
          ) : null}
          {couponSuccess ? (
            <AppText style={styles.couponSuccessText}>{couponSuccess}</AppText>
          ) : null}
        </View>

        {/* 4. BILL BREAKDOWN CARD */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleWrap}>
              <View style={styles.iconCircle}>
                <Ionicons
                  name="receipt-outline"
                  size={18}
                  color={colors.primary}
                />
              </View>
              <AppText style={styles.cardTitle}>Bill Breakdown</AppText>
            </View>
            {quoting && (
              <ActivityIndicator size="small" color={colors.primary} />
            )}
          </View>

          <View style={styles.billRow}>
            <AppText style={styles.billLabel}>Item Subtotal</AppText>
            <AppText style={styles.billValue}>
              {pricing.itemTotal !== null && hasPricingValue(pricing.itemTotal)
                ? `₹${Number(pricing.itemTotal).toFixed(2)}`
                : 'Unavailable'}
            </AppText>
          </View>

          {hasServerPricing ? (
            <>
              {(pricing.breakdown || [])
                .filter(entry => entry.key !== 'itemSubtotal')
                .map(entry => (
                  <View key={entry.key} style={styles.billRow}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <AppText
                        style={
                          entry.key === 'couponDiscount'
                            ? styles.discountLabel
                            : styles.billLabel
                        }
                      >
                        {entry.label}
                      </AppText>
                      {entry.explanation ? (
                        <AppText style={styles.vendorTypeTag}>
                          {entry.explanation}
                        </AppText>
                      ) : null}
                    </View>
                    <AppText
                      style={[
                        entry.key === 'couponDiscount'
                          ? styles.discountValue
                          : styles.billValue,
                        entry.key === 'deliveryCharge' &&
                          Number(entry.amount) === 0 &&
                          styles.freeDeliveryText,
                      ]}
                    >
                      {entry.key === 'couponDiscount'
                        ? `-${formatPricingAmount(entry.amount)}`
                        : entry.key === 'deliveryCharge' &&
                            Number(entry.amount) === 0
                          ? 'FREE'
                          : formatPricingAmount(entry.amount)}
                    </AppText>
                  </View>
                ))}
              {(pricing.delivery?.vendors || []).map((vendor, index) => (
                <View
                  key={`${vendor.vendorId}-${index}`}
                  style={styles.vendorDeliveryDetails}
                >
                  <View style={styles.vendorDeliveryHeading}>
                    <AppText style={styles.billLabel}>
                      {vendor.businessName || 'Vendor'} delivery route
                    </AppText>
                    <AppText style={styles.billValue}>
                      {formatDistanceDetails(Number(vendor.distanceMeters)) ||
                        'Unavailable'}
                    </AppText>
                  </View>
                  {vendor.delivery?.serviceArea?.radiusMeters ? (
                    <AppText style={styles.vendorTypeTag}>
                      Coverage: within{' '}
                      {Number(vendor.delivery.serviceArea.radiusMeters / 1000)
                        .toFixed(1)
                        .replace(/\.0$/, '')}{' '}
                      km service area
                    </AppText>
                  ) : null}
                  {vendor.delivery ? (
                    <AppText style={styles.vendorTypeTag}>
                      Base {formatPricingAmount(vendor.delivery.baseFee)} +{' '}
                      Distance {formatPricingAmount(
                        vendor.delivery.additionalDistanceCharge,
                      )}{' '}
                      · Minimum {formatPricingAmount(vendor.delivery.minimumFee)}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </>
          ) : null}

          {!hasFinalTotal ? (
            <View style={styles.pricingNotice}>
              <Ionicons
                name={quoting ? 'time-outline' : 'information-circle-outline'}
                size={17}
                color={colors.primary}
              />
              <AppText style={styles.pricingNoticeText}>
                {quoting
                  ? 'Confirming delivery, packaging and taxes with the server...'
                  : pricingError ||
                    (hasServerPricing
                      ? 'The server quote is incomplete. Retry before placing your order.'
                      : 'Final charges are available after the server confirms your delivery address.')}
              </AppText>
              {selectedAddress && !quoting ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => fetchQuote(appliedCoupon)}
                  style={styles.retryQuoteButton}
                >
                  <AppText style={styles.retryQuoteText}>Retry</AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.billDivider} />

          <View style={styles.billTotalRow}>
            <AppText style={styles.billTotalLabel}>
              Final Payable Amount
            </AppText>
            <AppText style={styles.billTotalValue}>
              {hasFinalTotal
                ? `₹${Number(pricing.grandTotal).toFixed(2)}`
                : 'Unavailable'}
            </AppText>
          </View>
        </View>

        {/* 6. POLICY & SAFETY NOTE */}
        <View style={styles.safetyCard}>
          <Ionicons
            name="shield-checkmark"
            size={18}
            color="#10B981"
            style={{ marginRight: 8 }}
          />
          <AppText style={styles.safetyText}>
            100% Contactless Delivery • Verified Hygienic Kitchens
          </AppText>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* FIXED BOTTOM CHECKOUT BAR */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomAmountWrap}>
          <AppText style={styles.bottomLabel}>
            {hasFinalTotal ? 'TOTAL AMOUNT' : 'ITEM SUBTOTAL'}
          </AppText>
          <AppText style={styles.bottomAmount}>
            {hasFinalTotal
              ? `₹${Number(pricing.grandTotal).toFixed(0)}`
              : pricing.itemTotal !== null && hasPricingValue(pricing.itemTotal)
              ? `₹${Number(pricing.itemTotal).toFixed(0)}`
              : 'Unavailable'}
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue to payment methods"
          onPress={handleContinueToPayment}
          disabled={quoting || !hasFinalTotal}
          style={[
            styles.actionBtn,
            (quoting || !hasFinalTotal) && styles.actionBtnDisabled,
          ]}
        >
          <AppText style={styles.actionBtnText}>Continue to Payment</AppText>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 24,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      padding: 18,
      marginBottom: 16,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    cardTitleWrap: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    iconCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.primaryLight || '#FFF5EB',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.title || '#111827',
    },
    changeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 4,
      paddingHorizontal: 8,
    },
    changeBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
      marginRight: 2,
    },
    addressBody: {
      marginTop: 2,
    },
    addressLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title || '#111827',
      marginBottom: 2,
    },
    addressText: {
      fontSize: 13,
      color: colors.muted || '#4B5563',
      lineHeight: 18,
    },
    phoneText: {
      fontSize: 12,
      color: colors.muted || '#6B7280',
      marginTop: 4,
    },
    addressPlaceholder: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
    },
    addressPlaceholderText: {
      fontSize: 14,
      color: colors.primary,
      marginLeft: 8,
      fontWeight: '600',
    },
    vendorHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingBottom: 8,
    },
    vendorIconCircle: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.primaryLight || '#FFF5EB',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 8,
    },
    vendorInfoWrap: {
      flex: 1,
    },
    vendorName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title || '#111827',
    },
    vendorTypeTag: {
      fontSize: 11,
      color: colors.muted || '#6B7280',
    },
    divider: {
      height: 1,
      backgroundColor: colors.borderLight || '#F3F4F6',
      marginVertical: 10,
    },
    itemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
    },
    itemImgWrap: {
      width: 52,
      height: 52,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: colors.chipBg || '#F3F4F6',
      marginRight: 10,
    },
    itemImg: {
      width: '100%',
      height: '100%',
    },
    itemPlaceholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemInfoWrap: {
      flex: 1,
    },
    itemTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 2,
    },
    itemName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title || '#1F2937',
      flex: 1,
    },
    itemSubtext: {
      fontSize: 12,
      color: colors.muted || '#6B7280',
    },
    itemPrice: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title || '#111827',
      marginLeft: 8,
    },
    couponInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 4,
    },
    couponInput: {
      flex: 1,
      height: 48,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border || '#E5E7EB',
      borderRadius: 14,
      paddingHorizontal: 12,
      fontSize: 13,
      fontWeight: '600',
      color: colors.text || '#111827',
      backgroundColor: isDark ? colors.surface : '#FAFAFA',
    },
    applyCouponBtn: {
      height: 48,
      backgroundColor: colors.primary,
      paddingHorizontal: 18,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 8,
    },
    applyCouponBtnDisabled: {
      opacity: 0.5,
    },
    applyCouponBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    appliedCouponRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#ECFDF5',
      padding: 10,
      borderRadius: 10,
      marginTop: 4,
    },
    appliedCouponBadge: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    appliedCouponText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#065F46',
      marginLeft: 6,
    },
    removeCouponBtn: {
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    removeCouponText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#DC2626',
    },
    couponErrorText: {
      fontSize: 12,
      color: '#EF4444',
      marginTop: 6,
      fontWeight: '500',
    },
    couponSuccessText: {
      fontSize: 12,
      color: '#10B981',
      marginTop: 6,
      fontWeight: '600',
    },
    billRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 6,
    },
    vendorDeliveryDetails: {
      paddingVertical: 8,
      paddingHorizontal: 10,
      marginTop: 4,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted || colors.background,
    },
    vendorDeliveryHeading: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
    },
    billLabel: {
      fontSize: 13,
      color: colors.muted || '#4B5563',
    },
    billValue: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text || '#1F2937',
    },
    freeDeliveryText: {
      color: '#10B981',
      fontWeight: '700',
    },
    discountLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: '#10B981',
    },
    discountValue: {
      fontSize: 13,
      fontWeight: '700',
      color: '#10B981',
    },
    pricingNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
    },
    pricingNoticeText: {
      flex: 1,
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '600',
      color: colors.muted,
    },
    retryQuoteButton: {
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: colors.surface,
    },
    retryQuoteText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    billDivider: {
      height: 1,
      backgroundColor: colors.borderLight || '#E5E7EB',
      marginVertical: 10,
    },
    billTotalRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: 4,
    },
    billTotalLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.title || '#111827',
    },
    billTotalValue: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.primary,
    },
    paymentOption: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.borderLight || '#E5E7EB',
      marginBottom: 10,
      backgroundColor: isDark ? colors.surface : '#FFFFFF',
    },
    paymentOptionSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight || '#FFF5EB',
    },
    paymentRadioCircle: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    paymentRadioInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.primary,
    },
    paymentIconWrap: {
      marginRight: 12,
    },
    paymentTextWrap: {
      flex: 1,
    },
    paymentTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 2,
    },
    paymentTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title || '#111827',
    },
    badgePill: {
      backgroundColor: '#FEF3C7',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
      marginLeft: 8,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '800',
      color: '#92400E',
    },
    paymentDesc: {
      fontSize: 12,
      color: colors.muted || '#6B7280',
    },
    safetyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      marginBottom: 10,
    },
    safetyText: {
      fontSize: 12,
      color: colors.muted || '#6B7280',
      fontWeight: '500',
    },
    bottomBar: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: colors.cardBg || '#FFFFFF',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight || '#E5E7EB',
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      elevation: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: isDark ? 0.25 : 0.08,
      shadowRadius: 10,
    },
    bottomAmountWrap: {
      flex: 1,
    },
    bottomLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.muted || '#6B7280',
      letterSpacing: 0.5,
    },
    bottomAmount: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.primary,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primary,
      paddingHorizontal: 22,
      paddingVertical: 14,
      borderRadius: 17,
      minWidth: 150,
      justifyContent: 'center',
    },
    actionBtnDisabled: {
      opacity: 0.6,
    },
    actionBtnText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#FFFFFF',
      marginRight: 6,
    },
  });
