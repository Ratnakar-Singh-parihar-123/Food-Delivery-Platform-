import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import AppButton from '../components/common/AppButton';
import AppText from '../components/common/AppText';
import ConfirmationSheet from '../components/common/ConfirmationSheet';
import DietaryBadge from '../components/DietaryBadge';
import EmptyState from '../components/EmptyState';
import QuantityStepper from '../components/QuantityStepper';
import ScreenHeader from '../components/ScreenHeader';
import { StaggeredItem } from '../components/common/MotionPrimitives';
import { getCartItemIdentity, useAppUI } from '../context/AppUIContext';
import { useFeedback } from '../context/FeedbackContext';
import { useAppTheme } from '../theme/ThemeContext';
import { RADII, SPACING } from '../theme/theme';
import { getCartBrowseTarget } from '../utils/cartNavigation';
import { getFoodIsVegetarian } from '../utils/dietaryUtils';
import { getFoodItemImageUri } from '../utils/foodImageHelper';
import { formatDistanceDetails } from '../utils/distanceUtils';
import useDeliveryQuote from '../hooks/useDeliveryQuote';

function CartItemThumbnail({ imageUrl, colors }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [imageUrl]);

  if (imageUrl && !imageFailed) {
    return (
      <Image
        source={{ uri: imageUrl }}
        style={styles.itemImg}
        resizeMode="cover"
        onError={() => setImageFailed(true)}
      />
    );
  }

  return (
    <View
      style={[
        styles.itemPlaceholder,
        { backgroundColor: colors.elevatedSurface },
      ]}
    >
      <Ionicons name="restaurant-outline" size={22} color={colors.primary} />
    </View>
  );
}

export default function CartScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { colors, shadows, isDark } = useAppTheme();
  const deliveryVendorDividerStyle = useMemo(
    () => ({
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
    }),
    [colors.borderLight],
  );
  const { showInfo, showWarning } = useFeedback();
  const {
    addToCart,
    cartItems,
    cartCount,
    cartTotal,
    clearCart,
    decreaseCartItem,
    removeFromCart,
    selectedAddress,
    setSelectedAddress,
  } = useAppUI();

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  useEffect(() => {
    if (route.params?.selectedAddress) {
      setSelectedAddress(route.params.selectedAddress);
      navigation.setParams({ selectedAddress: undefined });
    }
  }, [navigation, route.params?.selectedAddress, setSelectedAddress]);

  useFocusEffect(
    useCallback(() => {
      if (route.params?.selectedAddress) {
        setSelectedAddress(route.params.selectedAddress);
        navigation.setParams({ selectedAddress: undefined });
      }
    }, [navigation, route.params?.selectedAddress, setSelectedAddress]),
  );

  const vendorGroups = useMemo(() => {
    const groups = new Map();
    cartItems.forEach(item => {
      const vType =
        item.vendorType ||
        item.vendor?.vendorType ||
        (item.tiffinHouse ? 'tiffinHouse' : 'vendor');
      const vId =
        item.vendorId ||
        (typeof item.vendor === 'object'
          ? item.vendor?._id || item.vendor?.id
          : item.vendor) ||
        (typeof item.tiffinHouse === 'object'
          ? item.tiffinHouse?._id || item.tiffinHouse?.id
          : item.tiffinHouse) ||
        'default';
      const key = `${vType}:${vId}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          vendorId: vId === 'default' ? undefined : vId,
          vendorType: vType,
          vendorName:
            item.vendorName ||
            item.vendor?.businessName ||
            item.tiffinHouse?.businessName ||
            'Kitchen',
          items: [],
        });
      }
      groups.get(key).items.push(item);
    });
    return Array.from(groups.values());
  }, [cartItems]);
  const firstCartItem = cartItems[0];
  const {
    quote: deliveryQuote,
    loading: deliveryQuoteLoading,
    error: deliveryQuoteError,
    retry: retryDeliveryQuote,
  } = useDeliveryQuote({
    items: cartItems,
    deliveryAddress: selectedAddress,
    fallbackVendorId:
      firstCartItem?.vendorId ||
      firstCartItem?.vendor?._id ||
      firstCartItem?.tiffinHouse?._id,
    fallbackVendorType:
      firstCartItem?.vendorType ||
      (firstCartItem?.tiffinHouse ? 'tiffinHouse' : 'vendor'),
  });
  const quotedDeliveryRoutes =
    deliveryQuote?.pricing?.delivery?.vendors || [];

  const openAddressSelection = () => {
    navigation.navigate('SelectAddress', { selectMode: true });
  };

  const navigateToHome = () => {
    navigation.navigate('MainTabs', { screen: 'Home' });
  };

  const handleAddMoreDishes = () => {
    const target = getCartBrowseTarget(cartItems[0]);
    navigation.navigate(target.name, target.params);
  };

  const handleCheckout = () => {
    if (!cartItems.length) {
      showWarning('Cart is empty', 'Add items to your cart before checking out.');
      return;
    }
    if (!selectedAddress) {
      showInfo(
        'Select a delivery address',
        'Choose where you want your order delivered.',
      );
      openAddressSelection();
      return;
    }
    navigation.navigate('OrderSummary', {
      items: cartItems,
      deliveryAddress: selectedAddress,
      directOrder: false,
      vendorId: cartItems[0]?.vendorId,
      vendorType: cartItems[0]?.vendorType || 'vendor',
    });
  };

  const handleItemPress = item => {
    navigation.navigate('ItemDetail', {
      item,
      vendorId: item.vendorId || cartItems[0]?.vendorId,
      vendorType: item.vendorType || cartItems[0]?.vendorType || 'vendor',
    });
  };

  const handleClearConfirmed = () => {
    clearCart();
    setConfirmClearOpen(false);
    showInfo('Cart cleared', 'All items have been removed from your cart.');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="Your Cart"
        subtitle={
          cartCount > 0
            ? `${cartCount} ${cartCount === 1 ? 'item' : 'items'} • ₹${cartTotal.toFixed(0)}`
            : 'Review your selected dishes'
        }
        rightIcon={cartItems.length ? 'trash-outline' : undefined}
        onRightPress={() => setConfirmClearOpen(true)}
      />

      {!cartItems.length ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="bag-outline"
            title="Your cart is empty"
            subtitle="Explore delicious meals from nearby restaurants and homely tiffin houses."
            buttonText="Discover Food"
            onButtonPress={navigateToHome}
          />
        </View>
      ) : (
        <>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {vendorGroups.map((group, groupIndex) => (
              <StaggeredItem
                key={group.key}
                index={groupIndex}
                stepMs={55}
                distance={14}
              >
                <View
                  style={[
                    styles.groupCard,
                    shadows.sm,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.borderLight,
                    },
                  ]}
                >
                {/* Vendor Header */}
                <Pressable
                  onPress={handleAddMoreDishes}
                  style={[
                    styles.vendorHeader,
                    { borderBottomColor: colors.borderLight },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${group.vendorName}`}
                >
                  <View
                    style={[
                      styles.vendorIconWrap,
                      { backgroundColor: colors.primaryLight },
                    ]}
                  >
                    <Ionicons
                      name={
                        group.vendorType === 'tiffinHouse'
                          ? 'home-outline'
                          : 'restaurant'
                      }
                      size={18}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.vendorInfo}>
                    <AppText
                      numberOfLines={1}
                      style={[styles.vendorName, { color: colors.title }]}
                    >
                      {group.vendorName}
                    </AppText>
                    <AppText style={[styles.vendorMeta, { color: colors.muted }]}>
                      {group.items.length}{' '}
                      {group.items.length === 1 ? 'dish' : 'dishes'} in cart
                    </AppText>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={colors.subtle}
                  />
                </Pressable>

                {/* Items */}
                {group.items.map((item, index) => {
                  const imageUrl = getFoodItemImageUri(item);
                  const isVeg = getFoodIsVegetarian(item);
                  const unitPrice = Number(item.price || 0);
                  const qty = Number(item.quantity || 1);
                  const itemTotal = unitPrice * qty;
                  const addons = Array.isArray(item.addons) ? item.addons : [];
                  const isLast = index === group.items.length - 1;

                  return (
                    <View key={getCartItemIdentity(item) || `${item.id}_${index}`}>
                      <Pressable
                        onPress={() => handleItemPress(item)}
                        style={styles.itemRow}
                      >
                        <View style={styles.itemImgWrap}>
                          <CartItemThumbnail imageUrl={imageUrl} colors={colors} />
                        </View>

                        <View style={styles.itemDetails}>
                          <View style={styles.itemTitleRow}>
                            {typeof isVeg === 'boolean' ? (
                              <DietaryBadge
                                isVeg={isVeg}
                                size={13}
                                style={styles.dietBadge}
                              />
                            ) : null}
                            <AppText
                              numberOfLines={1}
                              style={[styles.itemName, { color: colors.title }]}
                            >
                              {item.name}
                            </AppText>
                          </View>

                          {addons.length > 0 ? (
                            <AppText
                              numberOfLines={2}
                              style={[styles.addonsText, { color: colors.muted }]}
                            >
                              Add-ons:{' '}
                              {addons
                                .map(a =>
                                  Number(a.quantity || 1) > 1
                                    ? `${a.name} ×${a.quantity}`
                                    : a.name,
                                )
                                .join(', ')}
                            </AppText>
                          ) : null}

                          {item.customMessage ? (
                            <AppText
                              numberOfLines={1}
                              style={[styles.noteText, { color: colors.subtle }]}
                            >
                              Note: {item.customMessage}
                            </AppText>
                          ) : null}

                          <View style={styles.priceLine}>
                            <AppText
                              style={[styles.itemTotal, { color: colors.title }]}
                            >
                              ₹{itemTotal.toFixed(0)}
                            </AppText>
                            {qty > 1 ? (
                              <AppText
                                style={[styles.unitPrice, { color: colors.muted }]}
                              >
                                (₹{unitPrice.toFixed(0)} each)
                              </AppText>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.itemActions}>
                          <QuantityStepper
                            quantity={qty}
                            onAdd={() => addToCart(item)}
                            onDecrease={() => {
                              if (qty <= 1) removeFromCart(item);
                              else decreaseCartItem(item);
                            }}
                            size="sm"
                          />
                          <Pressable
                            onPress={() => removeFromCart(item)}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${item.name} from cart`}
                            style={styles.removeLink}
                          >
                            <AppText
                              style={[styles.removeText, { color: colors.danger }]}
                            >
                              Remove
                            </AppText>
                          </Pressable>
                        </View>
                      </Pressable>

                      {!isLast ? (
                        <View
                          style={[
                            styles.divider,
                            { backgroundColor: colors.borderLight },
                          ]}
                        />
                      ) : null}
                    </View>
                  );
                })}

                <Pressable
                  accessibilityRole="button"
                  onPress={handleAddMoreDishes}
                  style={[
                    styles.addMoreRow,
                    { borderTopColor: colors.borderLight },
                  ]}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={18}
                    color={colors.primary}
                  />
                  <AppText
                    style={[styles.addMoreText, { color: colors.primary }]}
                  >
                    Add more dishes
                  </AppText>
                </Pressable>
                </View>
              </StaggeredItem>
            ))}

            {/* Delivery Address Section */}
            <View
              style={[
                styles.sectionCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderLight,
                },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons name="location" size={18} color={colors.primary} />
                <AppText style={[styles.sectionTitle, { color: colors.title }]}>
                  Delivery Address
                </AppText>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select delivery address"
                onPress={openAddressSelection}
                style={({ pressed }) => [
                  styles.addressCard,
                  {
                    backgroundColor: selectedAddress
                      ? colors.primaryLight
                      : colors.elevatedSurface,
                    borderColor: selectedAddress
                      ? colors.primaryBorder
                      : colors.border,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.addressIconCircle,
                    { backgroundColor: colors.surface },
                  ]}
                >
                  <Ionicons
                    name={
                      selectedAddress?.label === 'Work'
                        ? 'briefcase-outline'
                        : selectedAddress?.label === 'Home'
                        ? 'home-outline'
                        : 'location-outline'
                    }
                    size={19}
                    color={colors.primary}
                  />
                </View>

                <View style={styles.addressInfo}>
                  {selectedAddress ? (
                    <>
                      <AppText
                        style={[styles.addressLabel, { color: colors.title }]}
                      >
                        {selectedAddress.label || 'Delivery Address'}
                      </AppText>
                      <AppText
                        style={[styles.addressText, { color: colors.muted }]}
                        numberOfLines={2}
                      >
                        {[
                          selectedAddress.addressLine,
                          selectedAddress.city,
                          selectedAddress.state,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                        {selectedAddress.pincode
                          ? ` - ${selectedAddress.pincode}`
                          : ''}
                      </AppText>
                    </>
                  ) : (
                    <>
                      <AppText
                        style={[styles.addressPrompt, { color: colors.title }]}
                      >
                        Select a delivery address
                      </AppText>
                      <AppText
                        style={[styles.addressHint, { color: colors.muted }]}
                      >
                        Tap to choose or add a location
                      </AppText>
                    </>
                  )}
                </View>

                <View style={styles.changeAction}>
                  <AppText
                    style={[styles.changeActionText, { color: colors.primary }]}
                  >
                    {selectedAddress ? 'CHANGE' : 'ADD'}
                  </AppText>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={colors.primary}
                  />
                </View>
              </Pressable>
            </View>

            <View
              style={[
                styles.sectionCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderLight,
                },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="navigate-outline"
                  size={18}
                  color={colors.primary}
                />
                <AppText style={[styles.sectionTitle, { color: colors.title }]}>
                  Actual delivery distance
                </AppText>
              </View>
              {!selectedAddress ? (
                <AppText style={[styles.addressHint, { color: colors.muted }]}>
                  Select a delivery address to calculate the road route.
                </AppText>
              ) : deliveryQuoteLoading ? (
                <View style={styles.deliveryQuoteLoadingRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <AppText style={[styles.addressHint, { color: colors.muted }]}>
                    Calculating the confirmed delivery route…
                  </AppText>
                </View>
              ) : deliveryQuoteError ? (
                <View>
                  <AppText style={[styles.addressHint, { color: colors.danger }]}>
                    {deliveryQuoteError}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    onPress={retryDeliveryQuote}
                    style={styles.deliveryQuoteRetry}
                  >
                    <AppText
                      style={[
                        styles.deliveryQuoteRetryText,
                        { color: colors.primary },
                      ]}
                    >
                      Retry distance
                    </AppText>
                  </Pressable>
                </View>
              ) : quotedDeliveryRoutes.length ? (
                quotedDeliveryRoutes.map((vendor, index) => (
                  <View
                    key={`${vendor.vendorId || vendor.businessName}-${index}`}
                    style={[
                      styles.deliveryVendorRow,
                      index > 0 && deliveryVendorDividerStyle,
                    ]}
                  >
                    <AppText
                      style={[
                        styles.addressHint,
                        styles.deliveryVendorName,
                        { color: colors.muted },
                      ]}
                    >
                      {vendor.businessName || 'Vendor'}
                    </AppText>
                    <AppText
                      style={[
                        styles.deliveryDistance,
                        { color: colors.title },
                      ]}
                    >
                      {formatDistanceDetails(Number(vendor.distanceMeters)) ||
                        'Unavailable'}
                    </AppText>
                  </View>
                ))
              ) : (
                <View>
                  <AppText style={[styles.addressHint, { color: colors.muted }]}>
                    Road distance is unavailable for this quote.
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    onPress={retryDeliveryQuote}
                    style={styles.deliveryQuoteRetry}
                  >
                    <AppText
                      style={[
                        styles.deliveryQuoteRetryText,
                        { color: colors.primary },
                      ]}
                    >
                      Retry distance
                    </AppText>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Coupons & Offers Shortcut */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View available coupons"
              onPress={() => navigation.navigate('Coupons')}
              style={({ pressed }) => [
                styles.couponCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderLight,
                },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.couponLeft}>
                <View
                  style={[
                    styles.couponIconCircle,
                    { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Ionicons name="ticket" size={18} color={colors.primary} />
                </View>
                <View style={styles.couponTextWrap}>
                  <AppText style={[styles.couponTitle, { color: colors.title }]}>
                    Coupons & Offers
                  </AppText>
                  <AppText
                    style={[styles.couponSubtitle, { color: colors.muted }]}
                  >
                    Apply promo codes at checkout
                  </AppText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={colors.primary}
              />
            </Pressable>

            {/* Bill Summary */}
            <View
              style={[
                styles.sectionCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderLight,
                },
              ]}
            >
              <AppText style={[styles.billHeader, { color: colors.title }]}>
                Price Summary
              </AppText>

              <View style={styles.billRow}>
                <AppText style={[styles.billLabel, { color: colors.muted }]}>
                  Item total ({cartCount}{' '}
                  {cartCount === 1 ? 'item' : 'items'})
                </AppText>
                <AppText style={[styles.billValue, { color: colors.title }]}>
                  ₹{cartTotal.toFixed(2)}
                </AppText>
              </View>

              <View
                style={[
                  styles.policyBox,
                  { backgroundColor: colors.elevatedSurface },
                ]}
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={16}
                  color={colors.primary}
                />
                <AppText style={[styles.policyText, { color: colors.muted }]}>
                  Delivery fee, applicable taxes, and eligible coupon discounts
                  are calculated by the server on the next step.
                </AppText>
              </View>
            </View>
          </ScrollView>

          {/* Sticky Checkout Bar */}
          <View
            style={[
              styles.checkoutBar,
              shadows.floating,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.borderLight,
                paddingBottom: Math.max(insets?.bottom || 0, SPACING.md),
              },
            ]}
          >
            <View style={styles.checkoutLeft}>
              <AppText style={[styles.checkoutLabel, { color: colors.muted }]}>
                ITEM TOTAL
              </AppText>
              <AppText style={[styles.checkoutAmount, { color: colors.title }]}>
                ₹{cartTotal.toFixed(2)}
              </AppText>
            </View>

            <AppButton
              title={selectedAddress ? 'Proceed to Checkout' : 'Select Address'}
              rightIcon="arrow-forward"
              onPress={handleCheckout}
              style={styles.checkoutBtn}
            />
          </View>
        </>
      )}

      <ConfirmationSheet
        visible={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleClearConfirmed}
        title="Clear your cart?"
        message="This will remove all dishes currently in your cart."
        confirmLabel="Clear Cart"
        cancelLabel="Keep Items"
        destructive
        icon="trash-outline"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: 130,
    gap: SPACING.md,
  },
  groupCard: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  vendorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderBottomWidth: 1,
    gap: SPACING.md,
  },
  vendorIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vendorInfo: {
    flex: 1,
  },
  vendorName: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  vendorMeta: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    gap: SPACING.md,
  },
  itemImgWrap: {
    width: 64,
    height: 64,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  itemImg: {
    width: '100%',
    height: '100%',
  },
  itemPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemDetails: {
    flex: 1,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dietBadge: {
    marginRight: 6,
  },
  itemName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
  },
  addonsText: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
  noteText: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 2,
  },
  priceLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 5,
  },
  itemTotal: {
    fontSize: 15,
    fontWeight: '800',
  },
  unitPrice: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  itemActions: {
    alignItems: 'flex-end',
    gap: 6,
  },
  removeLink: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  removeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginHorizontal: SPACING.md,
  },
  addMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  addMoreText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  sectionCard: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: SPACING.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
    gap: SPACING.md,
  },
  addressIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressInfo: {
    flex: 1,
  },
  addressLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  addressText: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 16,
  },
  addressPrompt: {
    fontSize: 14,
    fontWeight: '700',
  },
  addressHint: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  deliveryQuoteLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deliveryQuoteRetry: {
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  deliveryQuoteRetryText: {
    fontWeight: '800',
  },
  deliveryVendorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
  },
  deliveryVendorName: {
    flex: 1,
  },
  deliveryDistance: {
    fontWeight: '800',
  },
  changeAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  changeActionText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  couponCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: RADII.xl,
    borderWidth: 1,
  },
  couponLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  couponIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponTextWrap: {
    flex: 1,
  },
  couponTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  couponSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  billHeader: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: SPACING.sm,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  billLabel: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  billValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  policyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: SPACING.sm,
    borderRadius: RADII.md,
    marginTop: SPACING.sm,
  },
  policyText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
  },
  checkoutBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  checkoutLeft: {
    justifyContent: 'center',
  },
  checkoutLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  checkoutAmount: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  checkoutBtn: {
    flex: 1,
    maxWidth: 230,
  },
  pressed: {
    opacity: 0.85,
  },
});
