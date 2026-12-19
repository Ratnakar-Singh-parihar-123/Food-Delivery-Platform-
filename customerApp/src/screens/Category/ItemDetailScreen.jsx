import AppText from '../../components/common/AppText';
import HeartButton from '../../components/common/HeartButton';
import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Alert,
  View,
  StyleSheet,
  StatusBar,
  Animated,
  TouchableOpacity,
  Pressable,
  Platform,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';

import { useAppUI } from '../../context/AppUIContext';
import { useFeedback } from '../../context/FeedbackContext';
import { useAppTheme } from '../../theme/ThemeContext';
import DietaryBadge from '../../components/DietaryBadge';
import RatingBadge from '../../components/RatingBadge';
import {
  FadeInView,
  ScalePressable,
} from '../../components/common/MotionPrimitives';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import { getVendorDetailParams } from '../../utils/vendorNavigation';

export default function ItemDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const { showError, showWarning } = useFeedback();
  const { width, height } = useWindowDimensions();
  const heroHeight = Math.min(Math.max(height * 0.42, 270), 410);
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
  const [selectedAddOns, setSelectedAddOns] = useState({});
  const [customMessage, setCustomMessage] = useState('');

  const scrollY = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const addOnOptions = useMemo(
    () => (Array.isArray(item?.addOns) ? item.addOns : []),
    [item?.addOns],
  );
  const birthdayPackage = item?.birthdayPackage || {};

  useEffect(() => {
    const requiredSelections = {};
    for (const addOn of addOnOptions) {
      if (addOn.required && addOn.isAvailable !== false) {
        requiredSelections[String(addOn._id || addOn.id)] = 1;
      }
    }
    setSelectedAddOns(requiredSelections);
    setCustomMessage('');
  }, [itemId, addOnOptions]);

  const itemName = item?.name || 'Meal';
  const parsedPrice = Number(item?.price);
  const itemPrice = Number.isFinite(parsedPrice) ? parsedPrice : null;
  const itemImage = getFoodItemImageUri(item);
  useEffect(() => setImageFailed(false), [itemImage]);

  const itemRating = item?.rating;
  const itemDescription =
    item?.description ||
    'Freshly prepared using authentic ingredients and packed hot for delivery.';
  const vendorName =
    item?.vendorName ||
    item?.vendor?.businessName ||
    item?.restaurant ||
    'Kitchen';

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
      label: `${item.preparationTime} min prep`,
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

  const selectedAddOnData = addOnOptions
    .filter(addOn => selectedAddOns[String(addOn._id || addOn.id)] > 0)
    .map(addOn => ({
      addonId: String(addOn._id || addOn.id),
      name: addOn.name,
      quantity: selectedAddOns[String(addOn._id || addOn.id)],
      price: Number(addOn.price || 0),
    }));

  const addOnUnitTotal = selectedAddOnData.reduce(
    (total, addOn) => total + addOn.price * addOn.quantity,
    0,
  );
  const totalAddOnCount = selectedAddOnData.reduce(
    (sum, a) => sum + a.quantity,
    0,
  );
  const totalPrice = ((itemPrice || 0) + addOnUnitTotal) * quantity;

  const toggleAddOn = addOn => {
    const id = String(addOn._id || addOn.id);
    setSelectedAddOns(current => {
      if (addOn.required && current[id]) return current;
      if (current[id]) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: 1 };
    });
  };

  const updateAddOnQuantity = (addOn, delta) => {
    const id = String(addOn._id || addOn.id);
    setSelectedAddOns(current => {
      const currentQuantity = Number(current[id] || 0);
      const nextQuantity = Math.min(
        Number(addOn.maxQuantity || 1),
        Math.max(addOn.required ? 1 : 0, currentQuantity + delta),
      );
      if (nextQuantity === 0) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: nextQuantity };
    });
  };

  const isAvailable =
    item?.isAvailable !== false &&
    item?.available !== false &&
    item?.inStock !== false;

  const handleAddToCart = () => {
    if (!itemId) {
      showError('Invalid dish', 'Unable to identify this dish.');
      return;
    }
    if (!isAvailable) {
      showWarning(
        'Currently unavailable',
        `${itemName} is out of stock right now.`,
      );
      return;
    }
    const cartItem = {
      ...item,
      id: itemId,
      vendorId,
      vendorType,
      vendorName,
      addons: selectedAddOnData,
      customMessage: customMessage.trim(),
    };
    for (let i = 0; i < quantity; i++) {
      addToCart(cartItem, { silent: i > 0 });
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
    if (!isAvailable) {
      showWarning(
        'Currently unavailable',
        `${itemName} cannot be ordered right now.`,
      );
      return;
    }
    if (!vendorId) {
      showWarning(
        'Kitchen unavailable',
        'Kitchen information is missing for this dish.',
      );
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
        addons: selectedAddOnData,
        customMessage: customMessage.trim(),
      },
      directOrder: true,
    });
  };

  // Parallax Hero Animations
  const heroTranslateY = scrollY.interpolate({
    inputRange: [-heroHeight, 0, heroHeight],
    outputRange: [-heroHeight * 0.4, 0, heroHeight * 0.35],
    extrapolate: 'clamp',
  });

  const heroScale = scrollY.interpolate({
    inputRange: [-heroHeight, 0],
    outputRange: [1.5, 1],
    extrapolate: 'clamp',
  });

  const maxMsgLength = birthdayPackage.maxCustomMessageLength || 120;

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true },
        )}
      >
        {/* PARALLAX HERO IMAGE BANNER */}
        <View style={styles.heroWrapper}>
          <Animated.View
            style={[
              styles.heroAnimatedMedia,
              {
                transform: [
                  { translateY: heroTranslateY },
                  { scale: heroScale },
                ],
              },
            ]}
          >
            {itemImage && !imageFailed ? (
              <Animated.Image
                source={{ uri: itemImage }}
                style={styles.heroImage}
                onError={() => setImageFailed(true)}
              />
            ) : (
              <View style={[styles.heroImage, styles.heroImagePlaceholder]}>
                <Ionicons
                  name="restaurant-outline"
                  size={56}
                  color="rgba(255,255,255,0.9)"
                />
              </View>
            )}
          </Animated.View>

          <LinearGradient
            colors={[
              'rgba(0,0,0,0.52)',
              'rgba(0,0,0,0.08)',
              'rgba(0,0,0,0.68)',
            ]}
            style={styles.heroGradient}
          />
        </View>

        {/* SLEEK BOTTOM-SHEET DETAILS CARD */}
        <FadeInView duration={380} distance={20} style={styles.detailsCard}>
          {/* Subtle Sheet Handle */}
          <View style={styles.sheetHandle} />

          {/* Top Meta Row: Dietary + Rating + Availability */}
          <View style={styles.dishHeaderRow}>
            <View style={styles.dishHeaderLeft}>
              {typeof isVeg === 'boolean' ? (
                <DietaryBadge isVeg={isVeg} size={17} showLabel={true} />
              ) : null}

              {!isAvailable ? (
                <View style={styles.unavailableBadge}>
                  <Ionicons
                    name="alert-circle"
                    size={12}
                    color={colors.danger}
                  />
                  <AppText style={styles.unavailableBadgeText}>
                    Out of Stock
                  </AppText>
                </View>
              ) : (
                <View style={styles.freshTag}>
                  <Ionicons name="sparkles" size={11} color={colors.primary} />
                  <AppText style={styles.freshTagText}>Freshly Made</AppText>
                </View>
              )}
            </View>

            {itemRating ? <RatingBadge rating={itemRating} size="md" /> : null}
          </View>

          {/* Dish Title & Price Row */}
          <View style={styles.titlePriceBlock}>
            <AppText style={styles.dishTitle}>{itemName}</AppText>

            <View style={styles.priceRow}>
              <AppText style={styles.dishPrice}>
                {itemPrice === null
                  ? 'Price unavailable'
                  : `₹${itemPrice.toFixed(0)}`}
              </AppText>
              {itemPrice !== null ? (
                <AppText style={styles.perServingText}>per serving</AppText>
              ) : null}
            </View>
          </View>

          {/* Kitchen Attribution Card */}
          {vendorId ? (
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel={`View kitchen ${vendorName}`}
              scaleTo={0.985}
              onPress={() => {
                const params = getVendorDetailParams(vendorId, vendorType);
                if (!params) {
                  Alert.alert(
                    'Restaurant unavailable',
                    'This item does not contain a valid restaurant ID.',
                  );
                  return;
                }
                navigation.navigate('VendorDetail', params);
              }}
              style={styles.vendorAttribution}
            >
              <View style={styles.vendorAttributionIcon}>
                <Ionicons name="storefront" size={18} color={colors.primary} />
              </View>
              <View style={styles.vendorAttributionInfo}>
                <AppText style={styles.vendorAttributionSub}>
                  PREPARED BY KITCHEN
                </AppText>
                <AppText numberOfLines={1} style={styles.vendorAttributionName}>
                  {vendorName}
                </AppText>
              </View>
              <View style={styles.visitKitchenPill}>
                <AppText style={styles.visitKitchenText}>Visit</AppText>
                <Ionicons
                  name="chevron-forward"
                  size={13}
                  color={colors.primary}
                />
              </View>
            </ScalePressable>
          ) : null}

          {/* Highlights / Meal Chips */}
          {highlights.length > 0 ? (
            <View style={styles.highlightsGrid}>
              {highlights.map(highlight => (
                <View key={highlight.label} style={styles.highlightPill}>
                  <Ionicons
                    name={highlight.icon}
                    size={14}
                    color={colors.primary}
                  />
                  <AppText style={styles.highlightText}>
                    {highlight.label}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}

          {/* About This Dish */}
          <View style={styles.sectionWrap}>
            <AppText style={styles.sectionTitle}>About this Dish</AppText>
            <AppText style={styles.descriptionText}>{itemDescription}</AppText>
          </View>

          {/* Interactive Birthday / Dish Add-Ons */}
          {addOnOptions.length > 0 ? (
            <View style={styles.sectionWrap}>
              <View style={styles.sectionHeaderRow}>
                <AppText style={styles.sectionTitle}>
                  Customize & Add-ons
                </AppText>
                <AppText style={styles.optionalTag}>Optional</AppText>
              </View>

              <View style={styles.addOnsList}>
                {addOnOptions
                  .filter(addOn => addOn.isAvailable !== false)
                  .map(addOn => {
                    const addOnId = String(addOn._id || addOn.id);
                    const selectedQuantity = Number(
                      selectedAddOns[addOnId] || 0,
                    );
                    const isSelected = selectedQuantity > 0;

                    return (
                      <Pressable
                        key={addOnId}
                        onPress={() => toggleAddOn(addOn)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isSelected }}
                        style={[
                          styles.addOnCard,
                          isSelected && styles.addOnCardSelected,
                        ]}
                      >
                        <View style={styles.addOnInfo}>
                          <Ionicons
                            name={isSelected ? 'checkbox' : 'square-outline'}
                            size={20}
                            color={isSelected ? colors.primary : colors.muted}
                          />
                          <View style={styles.addOnText}>
                            <View style={styles.addOnTitleRow}>
                              <AppText style={styles.addOnName}>
                                {addOn.name}
                              </AppText>
                              {addOn.required ? (
                                <View style={styles.requiredPill}>
                                  <AppText style={styles.requiredPillText}>
                                    Required
                                  </AppText>
                                </View>
                              ) : null}
                            </View>
                            <AppText style={styles.addOnPrice}>
                              +₹{Number(addOn.price || 0).toFixed(0)}
                            </AppText>
                          </View>
                        </View>

                        {isSelected && Number(addOn.maxQuantity || 1) > 1 ? (
                          <View style={styles.addOnStepper}>
                            <Pressable
                              hitSlop={6}
                              onPress={() => updateAddOnQuantity(addOn, -1)}
                              style={styles.miniStepBtn}
                            >
                              <Ionicons
                                name="remove"
                                size={14}
                                color={colors.primary}
                              />
                            </Pressable>
                            <AppText style={styles.addOnQuantity}>
                              {selectedQuantity}
                            </AppText>
                            <Pressable
                              hitSlop={6}
                              onPress={() => updateAddOnQuantity(addOn, 1)}
                              style={styles.miniStepBtn}
                            >
                              <Ionicons
                                name="add"
                                size={14}
                                color={colors.primary}
                              />
                            </Pressable>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
              </View>
            </View>
          ) : null}

          {/* Cake / Gift Custom Message */}
          {birthdayPackage.enabled && birthdayPackage.allowCustomMessage ? (
            <View style={styles.sectionWrap}>
              <View style={styles.sectionHeaderRow}>
                <AppText style={styles.sectionTitle}>
                  Cake Greeting Message
                </AppText>
                <AppText style={styles.charCountText}>
                  {customMessage.length}/{maxMsgLength}
                </AppText>
              </View>
              <TextInput
                value={customMessage}
                onChangeText={setCustomMessage}
                maxLength={maxMsgLength}
                placeholder="Write a sweet message for the cake..."
                placeholderTextColor={colors.muted}
                multiline
                style={styles.customMessageInput}
              />
            </View>
          ) : null}

          {/* Quantity Stepper Card */}
          <View style={styles.quantitySection}>
            <View style={styles.quantityTextCol}>
              <AppText style={styles.quantitySectionLabel}>Quantity</AppText>
              <AppText style={styles.quantitySectionSub}>
                {totalAddOnCount > 0
                  ? `${quantity} item${
                      quantity > 1 ? 's' : ''
                    } + ${totalAddOnCount} add-on${
                      totalAddOnCount > 1 ? 's' : ''
                    }`
                  : `Item subtotal: ₹${totalPrice.toFixed(0)}`}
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
                  size={17}
                  color={quantity <= 1 ? colors.muted : colors.title}
                />
              </Pressable>
              <AppText style={styles.quantityValue}>{quantity}</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
                onPress={increaseQuantity}
                style={[styles.stepperBtn, styles.stepperBtnActive]}
              >
                <Ionicons name="add" size={17} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <View style={{ height: 125 }} />
        </FadeInView>
      </Animated.ScrollView>

      {/* FLOATING TOP NAVIGATION BAR */}
      <SafeAreaView pointerEvents="box-none" style={styles.navBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.floatingNavBtn,
            pressed && styles.navBtnPressed,
          ]}
        >
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>

        <View style={styles.navRight}>
          <HeartButton
            isFav={isFavorite}
            variant="overlay"
            size={20}
            buttonSize={42}
            accessibilityLabel={
              isFavorite ? 'Remove from favourites' : 'Add to favourites'
            }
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
          />
        </View>
      </SafeAreaView>

      {/* STICKY FLOATING CHECKOUT BAR */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets?.bottom || 0, 14) },
        ]}
      >
        <View style={styles.bottomBarLeft}>
          <AppText style={styles.bottomBarTotalLabel}>
            TOTAL ({quantity} {quantity > 1 ? 'ITEMS' : 'ITEM'})
          </AppText>
          <AppText style={styles.bottomBarTotal}>
            ₹{totalPrice.toFixed(0)}
          </AppText>
        </View>

        <View style={styles.bottomBarActions}>
          <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={handleAddToCart}
              disabled={!isAvailable}
              style={[
                styles.addToCartBtn,
                isAdded && {
                  backgroundColor: colors.success,
                  borderColor: colors.success,
                },
                !isAvailable && { opacity: 0.45 },
              ]}
            >
              <Ionicons
                name={isAdded ? 'checkmark-circle' : 'bag-add-outline'}
                size={18}
                color={isAdded ? '#FFFFFF' : colors.primary}
              />
              <AppText
                style={[styles.addToCartText, isAdded && { color: '#FFFFFF' }]}
              >
                {!isAvailable
                  ? 'Unavailable'
                  : isAdded
                  ? 'Added'
                  : 'Add to Cart'}
              </AppText>
            </TouchableOpacity>
          </Animated.View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleBookNow}
            disabled={!isAvailable}
            style={[styles.orderNowBtn, !isAvailable && { opacity: 0.45 }]}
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
      backgroundColor: '#0F172A',
      overflow: 'hidden',
    },
    heroAnimatedMedia: {
      width: '100%',
      height: '100%',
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
      paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 12 : 4,
    },
    floatingNavBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
    },
    navBtnPressed: {
      transform: [{ scale: 0.92 }],
      opacity: 0.85,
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
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      marginTop: -28,
      paddingHorizontal: 20,
      paddingTop: 12,
    },
    sheetHandle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)',
      alignSelf: 'center',
      marginBottom: 14,
    },
    dishHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    dishHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    freshTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
    },
    freshTagText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    unavailableBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.dangerLight,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    unavailableBadgeText: {
      color: colors.danger,
      fontSize: 11,
      fontWeight: '800',
    },
    titlePriceBlock: {
      marginTop: 12,
    },
    dishTitle: {
      fontSize: screenWidth < 360 ? 23 : 26,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.5,
      lineHeight: screenWidth < 360 ? 29 : 32,
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 6,
      marginTop: 6,
    },
    dishPrice: {
      fontSize: 23,
      fontWeight: '900',
      color: colors.primary,
    },
    perServingText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.muted,
    },

    // ─── KITCHEN ATTRIBUTION ───────────────────────────────────
    vendorAttribution: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 12,
      marginTop: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.18 : 0.04,
      shadowRadius: 8,
      elevation: 2,
    },
    vendorAttributionIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    vendorAttributionInfo: {
      flex: 1,
      marginLeft: 11,
      marginRight: 8,
    },
    vendorAttributionSub: {
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: colors.muted,
    },
    vendorAttributionName: {
      fontSize: 14.5,
      fontWeight: '800',
      color: colors.title,
      marginTop: 1.5,
    },
    visitKitchenPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
    },
    visitKitchenText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: colors.primary,
    },

    // ─── HIGHLIGHTS & DESCRIPTION ──────────────────────────────
    highlightsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 16,
    },
    highlightPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 12,
      gap: 6,
    },
    highlightText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.title,
    },
    sectionWrap: {
      marginTop: 22,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: -0.2,
      marginBottom: 6,
    },
    optionalTag: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.muted,
      backgroundColor: colors.surfaceSubtle,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    charCountText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.muted,
    },
    descriptionText: {
      fontSize: 13.5,
      fontWeight: '500',
      color: colors.text,
      lineHeight: 21,
    },

    // ─── INTERACTIVE ADD-ONS ───────────────────────────────────
    addOnsList: {
      gap: 9,
    },
    addOnCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 15,
      padding: 12,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
    },
    addOnCardSelected: {
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
      borderColor: colors.primary,
    },
    addOnInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      gap: 10,
    },
    addOnText: {
      flex: 1,
    },
    addOnTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    addOnName: {
      color: colors.title,
      fontSize: 14,
      fontWeight: '700',
    },
    requiredPill: {
      backgroundColor: colors.primary,
      paddingHorizontal: 6,
      paddingVertical: 1.5,
      borderRadius: 5,
    },
    requiredPillText: {
      color: '#FFFFFF',
      fontSize: 9,
      fontWeight: '800',
      textTransform: 'uppercase',
    },
    addOnPrice: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '600',
      marginTop: 2,
    },
    addOnStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      paddingHorizontal: 6,
      paddingVertical: 4,
      borderRadius: 10,
    },
    miniStepBtn: {
      width: 24,
      height: 24,
      borderRadius: 7,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addOnQuantity: {
      color: colors.title,
      fontSize: 13,
      fontWeight: '800',
      minWidth: 16,
      textAlign: 'center',
    },
    customMessageInput: {
      minHeight: 80,
      backgroundColor: colors.surface,
      borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
      borderWidth: 1,
      borderRadius: 15,
      padding: 13,
      fontSize: 13.5,
      color: colors.text,
      textAlignVertical: 'top',
    },

    // ─── QUANTITY STEPPER SECTION ──────────────────────────────
    quantitySection: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 15,
      marginTop: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)',
    },
    quantityTextCol: {
      flex: 1,
      marginRight: 10,
    },
    quantitySectionLabel: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
    },
    quantitySectionSub: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.muted,
      marginTop: 2,
    },
    stepperContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceSubtle,
      borderRadius: 13,
      padding: 4,
      gap: 4,
    },
    stepperBtn: {
      width: 34,
      height: 34,
      borderRadius: 9,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepperBtnActive: {
      backgroundColor: colors.primary,
    },
    stepperBtnDisabled: {
      opacity: 0.4,
    },
    quantityValue: {
      fontSize: 16,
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
      borderTopColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
      paddingHorizontal: 16,
      paddingTop: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: isDark ? 0.32 : 0.08,
      shadowRadius: 14,
      elevation: 10,
    },
    bottomBarLeft: {
      marginRight: 10,
    },
    bottomBarTotalLabel: {
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: colors.muted,
    },
    bottomBarTotal: {
      fontSize: 22,
      fontWeight: '900',
      color: colors.title,
      marginTop: 1,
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
      paddingVertical: 12.5,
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
      paddingVertical: 13.5,
      borderRadius: 14,
      backgroundColor: colors.primary,
      gap: 6,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.32,
      shadowRadius: 8,
      elevation: 5,
    },
    orderNowText: {
      fontSize: 14,
      fontWeight: '800',
      color: '#FFFFFF',
    },
  });
