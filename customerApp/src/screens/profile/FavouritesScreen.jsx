import AppText from '../../components/common/AppText';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';

import Ionicons from '@react-native-vector-icons/ionicons';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import ScreenHeader from '../../components/ScreenHeader';
import {
  getCartItemIdentity,
  getFavouriteItemIdentity,
  useAppUI,
} from '../../context/AppUIContext';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import {
  buildImageUrl,
  getFoodItemImageUri,
} from '../../utils/foodImageHelper';

function FavouriteFoodImage({ uri, styles, colors }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [uri]);

  if (!uri || imageFailed) {
    return (
      <View style={styles.fallbackFoodIcon}>
        <Ionicons name="restaurant-outline" size={22} color={colors.primary} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={styles.foodImageAsset}
      resizeMode="cover"
      onError={() => setImageFailed(true)}
    />
  );
}

export default function FavouritesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);

  const {
    addToCart,
    cartItems,
    decreaseCartItem,
    removeFromCart,
    favourites,
    setFavourites,
  } = useAppUI();

  const [toast, setToast] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'success',
  });

  const toastTranslateY = useRef(new Animated.Value(-120)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const totalCartCount = useMemo(
    () =>
      cartItems.reduce((total, item) => total + Number(item.quantity || 0), 0),
    [cartItems],
  );

  const findCartItem = item => {
    const identity = getCartItemIdentity(item);
    const exactMatch = cartItems.find(
      candidate => getCartItemIdentity(candidate) === identity,
    );
    if (exactMatch || item.vendorId || item.vendor || item.tiffinHouse) {
      return exactMatch;
    }
    const legacyMatches = cartItems.filter(
      candidate =>
        String(candidate.id || candidate._id) === String(item.id || item._id),
    );
    return legacyMatches.length === 1 ? legacyMatches[0] : undefined;
  };

  const getQuantity = item => Number(findCartItem(item)?.quantity || 0);

  const showToast = ({ title, message, type = 'success' }) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ visible: true, title, message, type });
    toastTranslateY.setValue(-120);
    toastOpacity.setValue(0);

    Animated.parallel([
      Animated.spring(toastTranslateY, {
        toValue: 0,
        damping: 12,
        stiffness: 155,
        mass: 0.8,
        useNativeDriver: true,
      }),
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();

    toastTimer.current = setTimeout(() => hideToast(), 2500);
  };

  const hideToast = () => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    Animated.parallel([
      Animated.timing(toastTranslateY, {
        toValue: -120,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => setToast(current => ({ ...current, visible: false })));
  };

  const handleAdd = item => {
    const matchingCartItem = findCartItem(item);
    const previousQuantity = Number(matchingCartItem?.quantity || 0);
    addToCart({
      ...item,
      id: item.id || item._id,
      vendorId: item.vendorId || matchingCartItem?.vendorId,
      vendorType: item.vendorType || matchingCartItem?.vendorType,
      vendorName: item.vendorName || matchingCartItem?.vendorName,
    });
    showToast({
      title: previousQuantity > 0 ? 'Quantity updated' : 'Added to cart',
      message: `${item.name} added to your cart.`,
      type: 'success',
    });
  };

  const handleDecrease = item => {
    const matchingCartItem = findCartItem(item);
    const currentQuantity = Number(matchingCartItem?.quantity || 0);
    if (currentQuantity <= 1) {
      removeFromCart(matchingCartItem || item);
      showToast({
        title: 'Removed from cart',
        message: `${item.name} removed from cart.`,
        type: 'danger',
      });
      return;
    }
    decreaseCartItem(matchingCartItem || item);
    showToast({
      title: 'Quantity updated',
      message: `${item.name} quantity updated.`,
      type: 'info',
    });
  };

  const removeFavourite = item => {
    setFavourites(current =>
      current.filter(favourite => {
        const sameId =
          String(favourite.id || favourite._id) === String(item.id || item._id);
        const legacyMatch =
          sameId &&
          !favourite.vendorId &&
          !favourite.vendor &&
          !favourite.tiffinHouse;
        return (
          getFavouriteItemIdentity(favourite) !==
            getFavouriteItemIdentity(item) && !legacyMatch
        );
      }),
    );
    showToast({
      title: 'Removed from favourites',
      message: `${item.name} removed from favourites.`,
      type: 'danger',
    });
  };

  const handleClearFavourites = () => {
    setFavourites([]);
    showToast({
      title: 'Favourites cleared',
      message: 'All favourite items have been removed.',
      type: 'danger',
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="Favourites"
        subtitle="Your saved dishes and restaurants"
        rightIcon={favourites.length ? 'trash-outline' : undefined}
        onRightPress={handleClearFavourites}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {/* ===== Summary Card ===== */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryGlowOne} />
          <View style={styles.summaryGlowTwo} />

          <View style={styles.summaryIcon}>
            <Ionicons name="heart" size={24} color={COLORS.onPrimary} />
          </View>

          <View style={styles.summaryContent}>
            <AppText style={styles.summaryEyebrow}>YOUR COLLECTION</AppText>
            <AppText style={styles.summaryTitle}>
              {favourites.length} saved favourite
              {favourites.length === 1 ? '' : 's'}
            </AppText>
            <AppText style={styles.summarySubtitle}>
              Add your favourite dishes to cart in one tap
            </AppText>
          </View>

          <View style={styles.cartCountBadge}>
            <Ionicons name="cart-outline" size={17} color={COLORS.primary} />
            <AppText style={styles.cartCountText}>{totalCartCount}</AppText>
          </View>
        </View>

        {/* ===== Section Header ===== */}
        <View style={styles.sectionHeader}>
          <View>
            <AppText style={styles.sectionTitle}>Saved favorites</AppText>
            <AppText style={styles.sectionSubtitle}>
              Your favorite dishes and food spots, together
            </AppText>
          </View>

          {favourites.length ? (
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <AppText style={styles.liveText}>SAVED</AppText>
            </View>
          ) : null}
        </View>

        {/* ===== Empty State ===== */}
        {favourites.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="heart-outline" size={38} color={COLORS.primary} />
            </View>
            <AppText style={styles.emptyTitle}>No favourites yet</AppText>
            <AppText style={styles.emptyText}>
              Tap the heart icon on any dish or restaurant to save it here.
            </AppText>
            <Pressable
              onPress={() => navigation.navigate('Home')}
              style={({ pressed }) => [
                styles.exploreButton,
                pressed && styles.pressed,
              ]}
            >
              <AppText style={styles.exploreButtonText}>Explore food</AppText>
              <Ionicons
                name="arrow-forward"
                size={18}
                color={COLORS.onPrimary}
              />
            </Pressable>
          </View>
        ) : (
          /* ===== TABLE ===== */
          <View style={styles.tableCard}>
            {/* Header */}
            <View style={styles.tableHeader}>
              <View style={styles.thDish}>
                <AppText style={styles.thText}>FAVORITE</AppText>
              </View>
              <View style={styles.thPrice}>
                <AppText style={styles.thText}>INFO</AppText>
              </View>
              <View style={styles.thQty}>
                <AppText style={styles.thText}>CART</AppText>
              </View>
            </View>

            {/* Rows */}
            {favourites.map((item, index) => {
              const quantity = getQuantity(item);
              const isRestaurant = item.favoriteType === 'restaurant';
              const imageUrl = isRestaurant
                ? buildImageUrl(item.image || item.profileImage)
                : getFoodItemImageUri(item);
              const itemId = item.id || item._id;
              const restaurantName = isRestaurant
                ? item.cuisine || item.businessType || 'Food spot'
                : (
                (typeof item.restaurant === 'string'
                  ? item.restaurant
                  : item.restaurant?.businessName) ||
                item.vendorName ||
                item.vendor?.businessName ||
                item.tiffinHouse?.businessName ||
                'Kitchen'
              );
              const vendorId =
                (isRestaurant ? itemId : item.vendorId) ||
                (typeof item.vendor === 'object'
                  ? item.vendor?._id || item.vendor?.id
                  : item.vendor) ||
                (typeof item.tiffinHouse === 'object'
                  ? item.tiffinHouse?._id || item.tiffinHouse?.id
                  : item.tiffinHouse);
              const itemType =
                item.type ||
                (typeof item.isVeg === 'boolean'
                  ? item.isVeg
                    ? 'veg'
                    : 'nonveg'
                  : 'other');
              const price = Number(item.price);
              const originalPrice = Number(item.originalPrice);
              const hasDiscount =
                Number.isFinite(originalPrice) && originalPrice > price;

              const vendorType =
                item.vendorType ||
                item.vendor?.vendorType ||
                (item.tiffinHouse ? 'tiffinHouse' : 'vendor');
              const openDetail = () => {
                if (isRestaurant) {
                  navigation.navigate('VendorDetail', {
                    vendorId: itemId,
                    vendorType,
                  });
                  return;
                }
                navigation.navigate('ItemDetail', {
                  item: { ...item, id: itemId },
                  vendorId,
                  vendorType,
                });
              };

              return (
                <View
                  key={getFavouriteItemIdentity(item) || String(itemId)}
                  style={[
                    styles.tableRow,
                    index === favourites.length - 1 && styles.tableRowLast,
                  ]}
                >
                  {/* DISH CELL */}
                  <Pressable
                    onPress={openDetail}
                    style={styles.dishCell}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${item.name}`}
                  >
                    <View style={styles.thumbWrap}>
                      <FavouriteFoodImage
                        uri={imageUrl}
                        styles={styles}
                        colors={COLORS}
                      />
                      <Pressable
                        onPress={() => removeFavourite(item)}
                        style={styles.heartOverlay}
                        hitSlop={4}
                        accessibilityLabel={`Remove ${item.name} from favourites`}
                      >
                        <Ionicons
                          name="heart"
                          size={11}
                          color={COLORS.danger}
                        />
                      </Pressable>
                    </View>

                    <View style={styles.dishText}>
                      <View style={styles.nameRow}>
                        {!isRestaurant ? (
                          <View
                            style={[
                              styles.foodType,
                              itemType === 'veg'
                                ? styles.vegBorder
                                : styles.nonVegBorder,
                            ]}
                          >
                            <View
                              style={[
                                styles.foodTypeDot,
                                itemType === 'veg'
                                  ? styles.vegDot
                                  : styles.nonVegDot,
                              ]}
                            />
                          </View>
                        ) : null}
                        <AppText style={styles.dishName} numberOfLines={1}>
                          {item.name}
                        </AppText>
                      </View>

                      <AppText style={styles.restaurantText} numberOfLines={1}>
                        {restaurantName}
                      </AppText>

                      {item.rating || item.deliveryTime || item.time ? (
                        <View style={styles.ratingRow}>
                          {item.rating ? (
                            <Ionicons
                              name="star"
                              size={9}
                              color={COLORS.success}
                            />
                          ) : null}
                          <AppText style={styles.ratingMini}>
                            {item.rating
                              ? Number(item.rating).toFixed(1)
                              : restaurantName}
                          </AppText>
                          {item.deliveryTime || item.time ? (
                            <>
                              <View style={styles.dot} />
                              <Ionicons
                                name="time-outline"
                                size={9}
                                color={COLORS.muted}
                              />
                              <AppText style={styles.timeMini}>
                                {item.deliveryTime || item.time}
                              </AppText>
                            </>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  </Pressable>

                  {/* PRICE CELL */}
                  <View style={styles.priceCell}>
                    <AppText style={styles.priceText}>
                      {isRestaurant
                        ? item.rating
                          ? `★ ${Number(item.rating).toFixed(1)}`
                          : 'Food spot'
                        : Number.isFinite(price)
                          ? `₹${price}`
                          : '—'}
                    </AppText>
                    {!isRestaurant && hasDiscount ? (
                      <AppText style={styles.originalPrice}>
                        ₹{originalPrice}
                      </AppText>
                    ) : null}
                  </View>

                  {/* QTY CELL */}
                  <View style={styles.qtyCell}>
                    {isRestaurant ? (
                      <Pressable
                        onPress={openDetail}
                        style={styles.favoriteViewBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`View ${item.name}`}
                      >
                        <Ionicons
                          name="arrow-forward"
                          size={16}
                          color={COLORS.primary}
                        />
                      </Pressable>
                    ) : quantity === 0 ? (
                      <Pressable
                        onPress={() => handleAdd(item)}
                        style={({ pressed }) => [
                          styles.favoriteAddBtn,
                          pressed && styles.addBtnPressed,
                        ]}
                        accessibilityLabel={`Add ${item.name} to cart`}
                      >
                        <AppText style={styles.favoriteAddText}>ADD</AppText>
                      </Pressable>
                    ) : (
                      <View style={styles.qtyControl}>
                        <Pressable
                          onPress={() => handleDecrease(item)}
                          style={({ pressed }) => [
                            styles.qtyBtn,
                            pressed && styles.qtyBtnPressed,
                          ]}
                        >
                          <Ionicons
                            name="remove"
                            size={14}
                            color={COLORS.primary}
                          />
                        </Pressable>
                        <View style={styles.qtyValue}>
                          <AppText style={styles.qtyText}>{quantity}</AppText>
                        </View>
                        <Pressable
                          onPress={() => handleAdd(item)}
                          style={({ pressed }) => [
                            styles.qtyBtn,
                            pressed && styles.qtyBtnPressed,
                          ]}
                        >
                          <Ionicons
                            name="add"
                            size={14}
                            color={COLORS.primary}
                          />
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* ===== Toast ===== */}
      {toast.visible ? (
        <Animated.View
          style={[
            styles.toastWrapper,
            {
              top: insets.top + 10,
              opacity: toastOpacity,
              transform: [{ translateY: toastTranslateY }],
            },
          ]}
        >
          <View
            style={[
              styles.toast,
              toast.type === 'danger' && styles.toastDanger,
              toast.type === 'info' && styles.toastInfo,
            ]}
          >
            <View
              style={[
                styles.toastIcon,
                toast.type === 'danger' && styles.toastIconDanger,
                toast.type === 'info' && styles.toastIconInfo,
              ]}
            >
              <Ionicons
                name={
                  toast.type === 'danger'
                    ? 'trash-outline'
                    : toast.type === 'info'
                    ? 'information-circle-outline'
                    : 'checkmark-circle-outline'
                }
                size={21}
                color={
                  toast.type === 'danger'
                    ? COLORS.danger
                    : toast.type === 'info'
                    ? COLORS.info
                    : COLORS.success
                }
              />
            </View>

            <View style={styles.toastContent}>
              <AppText style={styles.toastTitle}>{toast.title}</AppText>
              <AppText style={styles.toastMessage} numberOfLines={2}>
                {toast.message}
              </AppText>
            </View>

            <Pressable
              onPress={hideToast}
              hitSlop={10}
              style={({ pressed }) => [
                styles.toastClose,
                pressed && styles.toastClosePressed,
              ]}
            >
              <Ionicons name="close" size={19} color={COLORS.text} />
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}

const createStyles = COLORS =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },

    content: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 160,
    },

    /* ===== Summary ===== */
    summaryCard: {
      minHeight: 120,
      padding: 19,
      overflow: 'hidden',
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 25,
      backgroundColor: COLORS.primaryLight,
    },
    summaryGlowOne: {
      position: 'absolute',
      top: -65,
      right: -30,
      width: 160,
      height: 160,
      borderRadius: 80,
      backgroundColor: COLORS.primaryBorder,
    },
    summaryGlowTwo: {
      position: 'absolute',
      left: -65,
      bottom: -90,
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: 'rgba(255,255,255,0.05)',
    },
    summaryIcon: {
      width: 54,
      height: 54,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primary,
    },
    summaryContent: {
      flex: 1,
      marginLeft: 13,
    },
    summaryEyebrow: {
      color: COLORS.primary,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1,
    },
    summaryTitle: {
      marginTop: 4,
      color: COLORS.title,
      fontSize: 17,
      fontWeight: '900',
    },
    summarySubtitle: {
      marginTop: 4,
      color: COLORS.muted,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
    },
    cartCountBadge: {
      minWidth: 45,
      height: 45,
      paddingHorizontal: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 15,
      backgroundColor: COLORS.white,
    },
    cartCountText: {
      marginLeft: 4,
      color: COLORS.primary,
      fontSize: 12,
      fontWeight: '900',
    },

    /* ===== Section Header ===== */
    sectionHeader: {
      marginTop: 30,
      marginBottom: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      color: COLORS.title,
      fontSize: 17,
      fontWeight: '900',
    },
    sectionSubtitle: {
      marginTop: 4,
      color: COLORS.muted,
      fontSize: 12,
      fontWeight: '500',
    },
    liveBadge: {
      paddingHorizontal: 9,
      paddingVertical: 6,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 10,
      backgroundColor: COLORS.successSoft,
    },
    liveDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: COLORS.success,
    },
    liveText: {
      marginLeft: 5,
      color: COLORS.success,
      fontSize: 10,
      fontWeight: '900',
    },

    /* ===== Table ===== */
    tableCard: {
      backgroundColor: 'transparent',
    },
    tableHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    thDish: {
      flex: 1,
      paddingLeft: 2,
    },
    thPrice: {
      width: 62,
      alignItems: 'center',
    },
    thQty: {
      width: 80,
      alignItems: 'center',
    },
    thText: {
      color: COLORS.muted,
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.8,
    },

    tableRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    tableRowLast: {
      borderBottomWidth: 0,
    },

    /* --- Dish cell --- */
    dishCell: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      paddingRight: 6,
    },
    thumbWrap: {
      width: 58,
      height: 58,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: COLORS.soft,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    foodImageAsset: {
      width: '100%',
      height: '100%',
    },
    fallbackFoodIcon: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    heartOverlay: {
      position: 'absolute',
      right: 2,
      bottom: 2,
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.white,
      shadowColor: COLORS.shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 3,
    },
    dishText: {
      flex: 1,
      marginLeft: 9,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    foodType: {
      width: 12,
      height: 12,
      marginRight: 5,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.2,
    },
    vegBorder: { borderColor: COLORS.success },
    nonVegBorder: { borderColor: COLORS.nonVeg },
    foodTypeDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
    },
    vegDot: { backgroundColor: COLORS.success },
    nonVegDot: { backgroundColor: COLORS.nonVeg },
    dishName: {
      flex: 1,
      color: COLORS.title,
      fontSize: 13,
      fontWeight: '900',
    },
    restaurantText: {
      marginTop: 2,
      color: COLORS.muted,
      fontSize: 9.5,
      fontWeight: '600',
    },
    ratingRow: {
      marginTop: 3,
      flexDirection: 'row',
      alignItems: 'center',
    },
    ratingMini: {
      marginLeft: 2,
      color: COLORS.success,
      fontSize: 8.5,
      fontWeight: '900',
    },
    dot: {
      width: 2.5,
      height: 2.5,
      borderRadius: 2,
      marginHorizontal: 5,
      backgroundColor: COLORS.border,
    },
    timeMini: {
      marginLeft: 2,
      color: COLORS.muted,
      fontSize: 8.5,
      fontWeight: '700',
    },

    /* --- Price cell --- */
    priceCell: {
      width: 62,
      alignItems: 'center',
      justifyContent: 'center',
    },
    priceText: {
      color: COLORS.title,
      fontSize: 13,
      fontWeight: '900',
    },
    originalPrice: {
      marginTop: 1,
      color: COLORS.muted,
      fontSize: 8.5,
      textDecorationLine: 'line-through',
    },

    /* --- Qty cell --- */
    qtyCell: {
      width: 80,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    favoriteAddBtn: {
      minWidth: 56,
      height: 30,
      paddingHorizontal: 9,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primary,
    },
    favoriteAddText: {
      color: COLORS.onPrimary,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.4,
    },
    favoriteViewBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    addBtnPressed: {
      opacity: 0.75,
      transform: [{ scale: 0.94 }],
    },
    qtyControl: {
      height: 30,
      flexDirection: 'row',
      alignItems: 'center',
      overflow: 'hidden',
      borderRadius: 10,
      borderWidth: 1.2,
      borderColor: COLORS.primaryBorder,
      backgroundColor: COLORS.primaryLight,
    },
    qtyBtn: {
      width: 24,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyBtnPressed: {
      backgroundColor: COLORS.primaryBorder,
    },
    qtyValue: {
      minWidth: 22,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: COLORS.primaryBorder,
    },
    qtyText: {
      color: COLORS.primary,
      fontSize: 10,
      fontWeight: '900',
    },

    /* ===== Empty State ===== */
    emptyState: {
      marginTop: 20,
      paddingVertical: 70,
      alignItems: 'center',
      backgroundColor: 'transparent',
    },
    emptyIcon: {
      width: 82,
      height: 82,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.soft,
    },
    emptyTitle: {
      marginTop: 18,
      color: COLORS.title,
      fontSize: 17,
      fontWeight: '900',
    },
    emptyText: {
      maxWidth: 270,
      marginTop: 8,
      color: COLORS.muted,
      fontSize: 10,
      lineHeight: 16,
      textAlign: 'center',
    },
    exploreButton: {
      height: 50,
      marginTop: 20,
      paddingHorizontal: 18,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 16,
      backgroundColor: COLORS.primary,
    },
    exploreButtonText: {
      marginRight: 9,
      color: COLORS.onPrimary,
      fontSize: 11,
      fontWeight: '900',
    },

    /* ===== Toast ===== */
    toastWrapper: {
      position: 'absolute',
      left: 15,
      right: 15,
      zIndex: 999,
      elevation: 30,
    },
    toast: {
      minHeight: 72,
      padding: 12,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 20,
      borderWidth: 1,
      borderColor: COLORS.successBorder,
      backgroundColor: COLORS.white,
      shadowColor: COLORS.shadowColor,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.18,
      shadowRadius: 18,
      elevation: 15,
    },
    toastDanger: { borderColor: COLORS.dangerBorder },
    toastInfo: { borderColor: COLORS.infoBorder },
    toastIcon: {
      width: 43,
      height: 43,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.successSoft,
    },
    toastIconDanger: { backgroundColor: COLORS.dangerSoft },
    toastIconInfo: { backgroundColor: COLORS.infoLight },
    toastContent: {
      flex: 1,
      marginLeft: 11,
    },
    toastTitle: {
      color: COLORS.title,
      fontSize: 11.5,
      fontWeight: '900',
    },
    toastMessage: {
      marginTop: 4,
      color: COLORS.muted,
      fontSize: 8.5,
      lineHeight: 13,
    },
    toastClose: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.elevatedSurface,
    },
    toastClosePressed: {
      opacity: 0.7,
      transform: [{ scale: 0.94 }],
    },

    pressed: {
      opacity: 0.8,
      transform: [{ scale: 0.97 }],
    },
  });
