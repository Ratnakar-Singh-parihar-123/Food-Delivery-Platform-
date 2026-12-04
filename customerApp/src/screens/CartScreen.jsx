import AppText from '../components/common/AppText';
import React, { useMemo, useState, useEffect } from 'react';
import { Pressable, ScrollView, StatusBar, StyleSheet, View, Image, Alert, Platform } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useFocusEffect } from '@react-navigation/native';

import ScreenHeader from '../components/ScreenHeader';
import DietaryBadge from '../components/DietaryBadge';
import QuantityStepper from '../components/QuantityStepper';
import EmptyState from '../components/EmptyState';
import { useAppUI } from '../context/AppUIContext';
import { useAppTheme } from '../theme/ThemeContext';
import { getCustomerProfile } from '../api/customerApi';
import { getCartBrowseTarget } from '../utils/cartNavigation';
import { getFoodItemImageUri } from '../utils/foodImageHelper';

function CartItemThumbnail({ imageUrl, styles }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [imageUrl]);

  return imageUrl && !imageFailed ? (
    <Image
      source={{ uri: imageUrl }}
      style={styles.itemImg}
      resizeMode="cover"
      onError={() => setImageFailed(true)}
    />
  ) : (
    <View style={styles.itemPlaceholder}>
      <AppText style={{ fontSize: 24 }}>🍲</AppText>
    </View>
  );
}

export default function CartScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { addToCart, cartItems, cartTotal, clearCart, decreaseCartItem, removeFromCart } =
    useAppUI();

  const [selectedAddress, setSelectedAddress] = useState(null);

  // Auto-load default address from profile on mount
  useEffect(() => {
    const loadDefaultAddress = async () => {
      try {
        const response = await getCustomerProfile();
        const customer = response?.data?.customer;
        const addresses = customer?.addresses || [];
        const defaultAddr = addresses.find(a => a.isDefault) || addresses[0];
        if (defaultAddr && !selectedAddress) {
          setSelectedAddress(defaultAddr);
        }
      } catch (_) {
        // Silently fail – user can manually select address
      }
    };
    loadDefaultAddress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (route.params?.selectedAddress) {
      setSelectedAddress(route.params.selectedAddress);
      navigation.setParams({ selectedAddress: undefined });
    }
  }, [navigation, route.params?.selectedAddress]);

  useFocusEffect(
    React.useCallback(() => {
      if (route.params?.selectedAddress) {
        setSelectedAddress(route.params.selectedAddress);
        navigation.setParams({ selectedAddress: undefined });
      }
    }, [navigation, route.params?.selectedAddress]),
  );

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
      Alert.alert('Cart Empty', 'Please add items to your cart.');
      return;
    }
    if (!selectedAddress) {
      Alert.alert('Address Required', 'Please select a delivery address to proceed.');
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
    });
  };

  const vendorName =
    cartItems[0]?.vendorName ||
    cartItems[0]?.vendor?.businessName ||
    'Restaurant details unavailable';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* Screen Header */}
      <ScreenHeader
        navigation={navigation}
        title="Your Cart"
        subtitle={`${cartItems.length} ${
          cartItems.length === 1 ? 'item' : 'items'
        }`}
        rightIcon={cartItems.length ? 'trash-outline' : undefined}
        onRightPress={() => {
          Alert.alert(
            'Clear Cart?',
            'Are you sure you want to remove all items from your cart?',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Clear', style: 'destructive', onPress: clearCart },
            ],
          );
        }}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {!cartItems.length ? (
          <EmptyState
            icon="cart-outline"
            title="Your cart is empty"
            subtitle="Explore delicious meals from nearby restaurants and homely tiffin houses!"
            buttonText="Browse Food"
            onButtonPress={navigateToHome}
          />
        ) : (
          <>
            {/* Restaurant info card */}
            <View style={styles.restaurantCard}>
              <View style={styles.restaurantIconWrap}>
                <Ionicons
                  name={
                    cartItems[0]?.vendorType === 'tiffinHouse'
                      ? 'home-outline'
                      : 'restaurant'
                  }
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.restaurantInfo}>
                <AppText numberOfLines={1} style={styles.restaurantName}>
                  {vendorName}
                </AppText>
                <AppText style={styles.restaurantMeta}>Order summary</AppText>
              </View>
            </View>

            {/* Cart Items Card */}
            <View style={styles.itemsCard}>
              {cartItems.map((item, index) => {
                const imageUrl = getFoodItemImageUri(item);
                const isVeg =
                  item.isVeg ??
                  (item.dietary
                    ? item.dietary === 'veg'
                    : item.foodType
                      ? item.foodType === 'veg'
                      : item.category === 'veg'
                        ? true
                        : item.category === 'non-veg'
                          ? false
                          : null);
                const itemTotal = (Number(item.price) || 0) * (item.quantity || 1);

                return (
                  <View key={item.id || index}>
                    <Pressable
                      style={styles.itemRow}
                      onPress={() => handleItemPress(item)}
                    >
                      <View style={styles.itemImgWrap}>
                        <CartItemThumbnail
                          imageUrl={imageUrl}
                          styles={styles}
                        />
                      </View>

                      <View style={styles.itemDetails}>
                        <View style={styles.itemTitleRow}>
                          {typeof isVeg === 'boolean' ? (
                            <DietaryBadge
                              isVeg={isVeg}
                              size={13}
                              style={{ marginRight: 6 }}
                            />
                          ) : null}
                          <AppText numberOfLines={1} style={styles.itemName}>
                            {item.name}
                          </AppText>
                        </View>
                        <AppText style={styles.itemPrice}>
                          ₹{item.price}{' '}
                          <AppText style={styles.itemQtySub}>× {item.quantity}</AppText>
                        </AppText>
                        <AppText style={styles.itemTotal}>₹{itemTotal.toFixed(0)}</AppText>
                      </View>

                      <View style={styles.stepperWrap}>
                        <QuantityStepper
                          quantity={item.quantity}
                          onAdd={() => addToCart(item)}
                          onDecrease={() => {
                            if (item.quantity <= 1) removeFromCart(item);
                            else decreaseCartItem(item);
                          }}
                          size="sm"
                        />
                      </View>
                    </Pressable>

                    {index < cartItems.length - 1 && (
                      <View style={styles.divider} />
                    )}
                  </View>
                );
              })}

              {/* Add more items shortcut */}
              <Pressable
                accessibilityRole="button"
                onPress={handleAddMoreDishes}
                style={styles.addMoreRow}
              >
                <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
                <AppText style={styles.addMoreText}>Add more dishes</AppText>
              </Pressable>
            </View>

            {/* Delivery Address Section */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Ionicons name="location" size={18} color={colors.primary} />
                <AppText style={styles.sectionTitle}>Delivery Address</AppText>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select delivery address"
                onPress={openAddressSelection}
                style={[
                  styles.addressCard,
                  selectedAddress && styles.addressCardSelected,
                ]}
              >
                <View style={styles.addressIconCircle}>
                  <Ionicons
                    name={
                      selectedAddress?.label === 'Work'
                        ? 'briefcase-outline'
                        : selectedAddress?.label === 'Home'
                        ? 'home-outline'
                        : 'location-outline'
                    }
                    size={20}
                    color={colors.primary}
                  />
                </View>

                <View style={styles.addressInfo}>
                  {selectedAddress ? (
                    <>
                      <AppText style={styles.addressLabel}>
                        {selectedAddress.label || 'Delivery Address'}
                      </AppText>
                      <AppText style={styles.addressText} numberOfLines={2}>
                        {selectedAddress.addressLine}, {selectedAddress.city},{' '}
                        {selectedAddress.state} - {selectedAddress.pincode}
                      </AppText>
                    </>
                  ) : (
                    <>
                      <AppText style={styles.addressPrompt}>
                        Select a delivery address
                      </AppText>
                      <AppText style={styles.addressHint}>
                        Tap to choose or add a location
                      </AppText>
                    </>
                  )}
                </View>

                <View style={styles.changeAction}>
                  <AppText style={styles.changeActionText}>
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

            {/* Coupons & Offers Card */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View available coupons"
              onPress={() => navigation.navigate('Coupons')}
              style={styles.couponCard}
            >
              <View style={styles.couponLeft}>
                <View style={styles.couponIconCircle}>
                  <Ionicons name="ticket" size={18} color={colors.primary} />
                </View>
                <View style={styles.couponTextWrap}>
                  <AppText style={styles.couponTitle}>Apply Coupons & Offers</AppText>
                  <AppText style={styles.couponSubtitle}>Save more on your order</AppText>
                </View>
              </View>
              <View style={styles.couponRight}>
                <AppText style={styles.couponActionText}>VIEW</AppText>
                <Ionicons name="chevron-forward" size={14} color={colors.primary} />
              </View>
            </Pressable>

            {/* Bill Summary Card */}
            <View style={styles.sectionCard}>
              <AppText style={styles.billHeader}>Bill Summary</AppText>

              <View style={styles.billRow}>
                <AppText style={styles.billTotalLabel}>Item total</AppText>
                <AppText style={styles.billTotalValue}>
                  ₹{cartTotal.toFixed(2)}
                </AppText>
              </View>
            </View>

            <View style={styles.policyCard}>
              <Ionicons name="information-circle-outline" size={18} color={colors.muted} style={{ marginRight: 8 }} />
              <AppText style={styles.policyText}>
                Delivery, packaging, taxes and eligible offers are confirmed at
                checkout.
              </AppText>
            </View>
          </>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Fixed Sticky Checkout Bar */}
      {cartItems.length > 0 && (
        <View style={styles.checkoutBar}>
          <View style={styles.checkoutLeft}>
            <AppText style={styles.checkoutAmountLabel}>ITEM TOTAL</AppText>
            <AppText style={styles.checkoutAmount}>
              ₹{cartTotal.toFixed(2)}
            </AppText>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              selectedAddress ? 'Continue to checkout' : 'Select address to checkout'
            }
            onPress={handleCheckout}
            style={[
              styles.checkoutBtn,
              !selectedAddress && styles.checkoutBtnWarning,
            ]}
          >
            <AppText style={styles.checkoutBtnText}>
              {selectedAddress ? 'Checkout' : 'Select Address'}
            </AppText>
            <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
          </Pressable>
        </View>
      )}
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
      paddingHorizontal: 16,
      paddingTop: 8,
    },

    // ─── RESTAURANT CARD ───────────────────────────────────────
    restaurantCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'transparent',
      paddingVertical: 8,
      marginBottom: 12,
    },
    restaurantIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    restaurantInfo: {
      flex: 1,
      marginLeft: 12,
    },
    restaurantName: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: -0.2,
    },
    restaurantMeta: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
    },

    // ─── ITEMS CARD ────────────────────────────────────────────
    itemsCard: {
      backgroundColor: 'transparent',
      paddingVertical: 4,
      marginBottom: 16,
    },
    itemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
    },
    itemImgWrap: {
      width: 58,
      height: 58,
      borderRadius: 12,
      overflow: 'hidden',
      backgroundColor: colors.elevatedSurface,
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
      marginLeft: 12,
      marginRight: 8,
    },
    itemTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    itemName: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.title,
      flex: 1,
    },
    itemPrice: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.muted,
      marginTop: 2,
    },
    itemQtySub: {
      fontSize: 11,
      fontWeight: '500',
    },
    itemTotal: {
      fontSize: 14,
      fontWeight: '900',
      color: colors.title,
      marginTop: 2,
    },
    stepperWrap: {
      alignItems: 'flex-end',
    },
    divider: {
      height: 1,
      backgroundColor: colors.borderLight,
      marginVertical: 4,
    },
    addMoreRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: 12,
      marginTop: 8,
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
      gap: 6,
    },
    addMoreText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primary,
    },

    // ─── SECTION CARD & ADDRESS ────────────────────────────────
    sectionCard: {
      backgroundColor: 'transparent',
      paddingVertical: 8,
      marginBottom: 16,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
      gap: 6,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
    },
    addressCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 14,
      backgroundColor: colors.elevatedSurface,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    addressCardSelected: {
      borderColor: colors.primaryBorder,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
    },
    addressIconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addressInfo: {
      flex: 1,
      marginLeft: 12,
      marginRight: 8,
    },
    addressLabel: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.title,
    },
    addressText: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
      lineHeight: 16,
    },
    addressPrompt: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.title,
    },
    addressHint: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 1,
    },
    changeAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    changeActionText: {
      fontSize: 12,
      fontWeight: '900',
      color: colors.primary,
      letterSpacing: 0.4,
    },

    // ─── COUPON CARD ──────────────────────────────────────────
    couponCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: 'transparent',
      paddingVertical: 10,
      marginBottom: 12,
    },
    couponLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    couponIconCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    couponTextWrap: {
      marginLeft: 12,
      flex: 1,
    },
    couponTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.title,
    },
    couponSubtitle: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 1,
    },
    couponRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingLeft: 8,
    },
    couponActionText: {
      fontSize: 12,
      fontWeight: '900',
      color: colors.primary,
      letterSpacing: 0.4,
    },

    // ─── BILL SUMMARY ──────────────────────────────────────────
    billHeader: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
      marginBottom: 14,
      letterSpacing: -0.2,
    },
    billRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 5,
    },
    rowWithIcon: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    billRowLabel: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.text,
    },
    billRowValue: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.title,
    },
    freeDeliveryText: {
      fontSize: 13,
      fontWeight: '900',
      color: colors.success,
    },
    billDivider: {
      height: 1,
      backgroundColor: colors.borderLight,
      marginVertical: 10,
    },
    billTotalLabel: {
      fontSize: 15,
      fontWeight: '900',
      color: colors.title,
    },
    billTotalValue: {
      fontSize: 17,
      fontWeight: '900',
      color: colors.title,
    },

    // ─── POLICY NOTE ───────────────────────────────────────────
    policyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 14,
      backgroundColor: colors.elevatedSurface,
      marginBottom: 12,
    },
    policyText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      flex: 1,
    },

    // ─── CHECKOUT FOOTER BAR ───────────────────────────────────
    checkoutBar: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: Platform.OS === 'ios' ? 24 : 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 22,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: colors.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.15,
      shadowRadius: 14,
      elevation: 10,
    },
    checkoutLeft: {
      flex: 1,
      marginRight: 12,
    },
    checkoutAmountLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: colors.muted,
    },
    checkoutAmount: {
      fontSize: 18,
      fontWeight: '900',
      color: colors.title,
      marginTop: 1,
    },
    checkoutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primary,
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 15,
      gap: 6,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
      elevation: 4,
    },
    checkoutBtnWarning: {
      backgroundColor: colors.warning,
    },
    checkoutBtnText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
  });
