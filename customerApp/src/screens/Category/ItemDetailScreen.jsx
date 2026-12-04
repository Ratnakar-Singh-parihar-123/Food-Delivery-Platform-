import AppText from '../../components/common/AppText';
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { View, Image, StyleSheet, StatusBar, ScrollView, Animated, TouchableOpacity, Pressable, Alert, Platform, useWindowDimensions } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';

import { useAppUI } from '../../context/AppUIContext';
import { useAppTheme } from '../../theme/ThemeContext';
import DietaryBadge from '../../components/DietaryBadge';
import RatingBadge from '../../components/RatingBadge';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';

export default function ItemDetailScreen({ route, navigation }) {
  const { colors, isDark } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const heroHeight = Math.min(Math.max(height * 0.44, 280), 440);
  const styles = useMemo(
    () => createStyles(colors, isDark, width, heroHeight),
    [colors, isDark, width, heroHeight],
  );
  const { item } = route.params || {};
  const { vendorId: routeVendorId, vendorType: routeVendorType } =
    route.params || {};
  const { addToCart, isFavourite, toggleFavourite } = useAppUI();
  const itemId = item?.id || item?._id;
  const vendorId =
    item?.vendorId ||
    (typeof item?.vendor === 'object' ? item.vendor?._id : item?.vendor) ||
    routeVendorId;
  const vendorType =
    item?.vendorType ||
    item?.vendor?.vendorType ||
    routeVendorType ||
    (item?.tiffinHouse ? 'tiffinHouse' : 'vendor');
  const isFavorite = isFavourite({
    ...item,
    id: itemId,
    vendorId,
    vendorType,
  });

  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const scaleAnim = useRef(new Animated.Value(1)).current;

  const itemName = item?.name || 'Meal';
  const parsedPrice = Number(item?.price);
  const itemPrice = Number.isFinite(parsedPrice) ? parsedPrice : null;
  const itemImage = getFoodItemImageUri(item);
  useEffect(() => setImageFailed(false), [itemImage]);
  const itemRating = item?.rating;
  const itemDescription =
    item?.description || 'No description provided.';
  const vendorName =
    item?.vendorName || item?.vendor?.businessName || item?.restaurant || 'Kitchen';
  const isVeg =
    item?.isVeg ??
    (item?.dietary
      ? item.dietary === 'veg'
      : item?.foodType
        ? item.foodType === 'veg'
        : item?.category === 'veg'
          ? true
          : item?.category === 'non-veg'
            ? false
            : null);
  const highlights = [
    item?.preparationTime && {
      icon: 'time-outline',
      label: `${item.preparationTime} min preparation`,
    },
    item?.mealType && {
      icon: 'restaurant-outline',
      label: item.mealType[0].toUpperCase() + item.mealType.slice(1),
    },
    item?.calories && {
      icon: 'flame-outline',
      label: `${item.calories} kcal`,
    },
    item?.isSubscriptionItem && {
      icon: 'calendar-outline',
      label: 'Subscription eligible',
    },
  ].filter(Boolean);

  const increaseQuantity = () => setQuantity(prev => prev + 1);
  const decreaseQuantity = () => {
    if (quantity > 1) setQuantity(prev => prev - 1);
  };

  const totalPrice = (itemPrice || 0) * quantity;

  const handleAddToCart = () => {
    if (!itemId) {
      Alert.alert('Error', 'Invalid dish item.');
      return;
    }
    const cartItem = {
      ...item,
      id: itemId,
      vendorId,
      vendorType,
      vendorName,
    };
    for (let i = 0; i < quantity; i++) {
      addToCart(cartItem);
    }
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.92,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();

    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1500);
  };

  const handleBookNow = () => {
    if (!vendorId) {
      Alert.alert('Notice', 'Kitchen information missing for this dish.');
      return;
    }
    navigation.navigate('SelectAddress', {
      item: {
        ...item,
        id: itemId,
        quantity,
        totalPrice,
        vendorId,
        vendorType,
        vendorName,
      },
      directOrder: true,
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
      >
        {/* HERO IMAGE BANNER */}
        <View style={styles.heroWrapper}>
          {itemImage && !imageFailed ? (
            <Image
              source={{ uri: itemImage }}
              style={styles.heroImage}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={[styles.heroImage, styles.heroImagePlaceholder]}>
              <Ionicons name="restaurant-outline" size={58} color="#FFFFFF" />
            </View>
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.45)', 'transparent', 'rgba(0,0,0,0.7)']}
            style={styles.heroGradient}
          />

          {/* Floating Top Nav Icons */}
          <SafeAreaView style={styles.navBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => navigation.goBack()}
              style={styles.floatingNavBtn}
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </Pressable>

            <View style={styles.navRight}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle favorite"
                onPress={() => {
                  toggleFavourite({
                    ...item,
                    id: itemId,
                    name: itemName,
                    price: itemPrice,
                    image: item?.image,
                    vendorId,
                    vendorType,
                    vendorName,
                  });
                }}
                style={styles.floatingNavBtn}
              >
                <Ionicons
                  name={isFavorite ? 'heart' : 'heart-outline'}
                  size={20}
                  color={isFavorite ? colors.danger : '#FFFFFF'}
                />
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        {/* DETAILS CARD */}
        <View style={styles.detailsCard}>
          {/* Header row: dietary badge & rating */}
          <View style={styles.dishHeaderRow}>
            {typeof isVeg === 'boolean' ? (
              <DietaryBadge isVeg={isVeg} size={18} showLabel={true} />
            ) : null}
            {itemRating ? <RatingBadge rating={itemRating} size="md" /> : null}
          </View>

          {/* Dish Title */}
          <AppText style={styles.dishTitle}>{itemName}</AppText>
          <AppText style={styles.dishPrice}>
            {itemPrice === null ? 'Price unavailable' : `₹${itemPrice.toFixed(0)}`}
          </AppText>

          {/* Restaurant attribution link */}
          {vendorId && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View kitchen ${vendorName}`}
              onPress={() =>
                navigation.navigate('VendorDetail', { vendorId, vendorType })
              }
              style={styles.vendorAttribution}
            >
              <View style={styles.vendorAttributionIcon}>
                <Ionicons name="restaurant" size={16} color={colors.primary} />
              </View>
              <View style={styles.vendorAttributionInfo}>
                <AppText style={styles.vendorAttributionSub}>PREPARED BY</AppText>
                <AppText numberOfLines={1} style={styles.vendorAttributionName}>
                  {vendorName}
                </AppText>
              </View>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={colors.primary}
              />
            </Pressable>
          )}

          {/* Description */}
          <View style={styles.sectionWrap}>
            <AppText style={styles.sectionTitle}>About this Dish</AppText>
            <AppText style={styles.descriptionText}>{itemDescription}</AppText>
          </View>

          {/* Highlights / Features */}
          {highlights.length > 0 ? (
            <View style={styles.sectionWrap}>
              <AppText style={styles.sectionTitle}>Meal details</AppText>
              <View style={styles.highlightsGrid}>
                {highlights.map(highlight => (
                  <View key={highlight.label} style={styles.highlightPill}>
                    <Ionicons
                      name={highlight.icon}
                      size={15}
                      color={colors.primary}
                    />
                    <AppText style={styles.highlightText}>{highlight.label}</AppText>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* Quantity Stepper Row */}
          <View style={styles.quantitySection}>
            <View>
              <AppText style={styles.quantitySectionLabel}>Select Quantity</AppText>
              <AppText style={styles.quantitySectionSub}>
                Subtotal: ₹{totalPrice.toFixed(0)}
              </AppText>
            </View>

            <View style={styles.stepperContainer}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity"
                onPress={decreaseQuantity}
                disabled={quantity <= 1}
                style={[
                  styles.stepperBtn,
                  quantity <= 1 && styles.stepperBtnDisabled,
                ]}
              >
                <Ionicons
                  name="remove"
                  size={16}
                  color={quantity <= 1 ? colors.muted : colors.title}
                />
              </Pressable>
              <AppText style={styles.quantityValue}>{quantity}</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
                onPress={increaseQuantity}
                style={styles.stepperBtn}
              >
                <Ionicons name="add" size={16} color={colors.title} />
              </Pressable>
            </View>
          </View>

          <View style={{ height: 120 }} />
        </View>
      </ScrollView>

      {/* FIXED STICKY ACTION BAR */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomBarLeft}>
          <AppText style={styles.bottomBarTotalLabel}>TOTAL</AppText>
          <AppText style={styles.bottomBarTotal}>₹{totalPrice.toFixed(0)}</AppText>
        </View>

        <View style={styles.bottomBarActions}>
          <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleAddToCart}
              style={[
                styles.addToCartBtn,
                isAdded && { backgroundColor: colors.success },
              ]}
            >
              <Ionicons
                name={isAdded ? 'checkmark' : 'cart-outline'}
                size={18}
                color={colors.primary}
              />
              <AppText style={styles.addToCartText}>
                {isAdded ? 'Added!' : 'Add to Cart'}
              </AppText>
            </TouchableOpacity>
          </Animated.View>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleBookNow}
            style={styles.orderNowBtn}
          >
            <AppText style={styles.orderNowText}>Order Now</AppText>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors, isDark, screenWidth, heroHeight) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      paddingBottom: 20,
    },
    heroWrapper: {
      width: screenWidth,
      height: heroHeight,
      backgroundColor: '#000000',
    },
    heroImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    heroImagePlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryDark,
    },
    heroGradient: {
      ...StyleSheet.absoluteFillObject,
    },
    navBar: {
      position: 'absolute',
      top: 0,
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 10 : 0,
    },
    floatingNavBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: 'rgba(0,0,0,0.5)',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.2)',
    },
    navRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },

    // ─── DETAILS CARD ──────────────────────────────────────────
    detailsCard: {
      flex: 1,
      backgroundColor: colors.background,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      marginTop: -30,
      paddingHorizontal: 22,
      paddingTop: 26,
    },
    dishHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    dishTitle: {
      fontSize: screenWidth < 360 ? 24 : 27,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.4,
      marginTop: 10,
    },
    dishPrice: {
      fontSize: 22,
      fontWeight: '900',
      color: colors.primary,
      marginTop: 4,
    },
    vendorAttribution: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 12,
      marginTop: 16,
    },
    vendorAttributionIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    vendorAttributionInfo: {
      flex: 1,
      marginLeft: 10,
      marginRight: 6,
    },
    vendorAttributionSub: {
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.6,
      color: colors.muted,
    },
    vendorAttributionName: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.title,
      marginTop: 1,
    },
    sectionWrap: {
      marginTop: 20,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: -0.2,
      marginBottom: 8,
    },
    descriptionText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.text,
      lineHeight: 20,
    },
    highlightsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    highlightPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.elevatedSurface,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 14,
      gap: 6,
    },
    highlightText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.title,
    },
    quantitySection: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.primaryLight,
      borderRadius: 18,
      padding: 16,
      marginTop: 22,
    },
    quantitySectionLabel: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
    },
    quantitySectionSub: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
    },
    stepperContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.elevatedSurface,
      borderRadius: 12,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    stepperBtn: {
      width: 34,
      height: 34,
      borderRadius: 8,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 2,
      elevation: 1,
    },
    stepperBtnDisabled: {
      opacity: 0.4,
    },
    quantityValue: {
      fontSize: 15,
      fontWeight: '900',
      color: colors.title,
      minWidth: 32,
      textAlign: 'center',
    },

    // ─── BOTTOM ACTION BAR ─────────────────────────────────────
    bottomBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: Platform.OS === 'ios' ? 28 : 14,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: isDark ? 0.3 : 0.08,
      shadowRadius: 12,
      elevation: 7,
    },
    bottomBarLeft: {
      marginRight: 12,
    },
    bottomBarTotalLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: colors.muted,
    },
    bottomBarTotal: {
      fontSize: 22,
      fontWeight: '900',
      color: colors.title,
    },
    bottomBarActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    addToCartBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      borderWidth: 1.5,
      borderColor: colors.primaryBorder,
      gap: 6,
    },
    addToCartText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.primary,
    },
    orderNowBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: colors.primary,
      gap: 6,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
      elevation: 4,
    },
    orderNowText: {
      fontSize: 14,
      fontWeight: '800',
      color: '#FFFFFF',
    },
  });
