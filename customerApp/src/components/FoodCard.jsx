// src/components/FoodCard.jsx
// ─── Premium, reusable food card used across all listing screens ─────────────
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';

import AppText from './common/AppText';
import DietaryBadge from './DietaryBadge';
import { getFoodItemImageUri, resolveFoodItemImage } from '../utils/foodImageHelper';
import { getFoodIsVegetarian } from '../utils/dietaryUtils';
import { getCartItemIdentity } from '../context/AppUIContext';
import { useAppTheme } from '../theme/ThemeContext';

/** ─── Animated heart button ───────────────────────────────────────────────── */
function HeartButton({ isFav, onPress }) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 1.4,
        tension: 200,
        friction: 5,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        tension: 200,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
    onPress?.();
  };

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={isFav ? 'Remove from favourites' : 'Add to favourites'}
      style={styles.heartBtn}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Ionicons
          name={isFav ? 'heart' : 'heart-outline'}
          size={18}
          color={isFav ? '#E84B3C' : 'rgba(255,255,255,0.9)'}
        />
      </Animated.View>
    </Pressable>
  );
}

/** ─── ADD / Quantity control ──────────────────────────────────────────────── */
function AddControl({ quantity, onAdd, onIncrease, onDecrease, colors }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const pulse = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.9, duration: 80, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, tension: 160, friction: 8, useNativeDriver: true }),
    ]).start();
  };

  if (quantity === 0) {
    return (
      <Pressable
        onPress={() => { pulse(); onAdd?.(); }}
        style={[styles.addBtn, { backgroundColor: colors.primary }]}
        accessibilityRole="button"
        accessibilityLabel="Add to cart"
      >
        <Animated.View style={[styles.addBtnInner, { transform: [{ scale: scaleAnim }] }]}>
          <AppText style={styles.addBtnText}>ADD</AppText>
        </Animated.View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.qtyControl, { borderColor: colors.primary }]}>
      <Pressable
        onPress={() => { pulse(); onDecrease?.(); }}
        style={styles.qtyBtn}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel="Decrease quantity"
      >
        <Ionicons name="remove" size={14} color={colors.primary} />
      </Pressable>
      <AppText style={[styles.qtyText, { color: colors.primary }]}>
        {quantity}
      </AppText>
      <Pressable
        onPress={() => { pulse(); onIncrease?.(); }}
        style={styles.qtyBtn}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel="Increase quantity"
      >
        <Ionicons name="add" size={14} color={colors.primary} />
      </Pressable>
    </View>
  );
}

/**
 * FoodCard — a premium, animated food card for use in any list / grid.
 *
 * Props:
 *   item          — the food data object
 *   cartItems     — current cart items array (from AppUI)
 *   isFavourite   — fn(item) => boolean
 *   onToggleFavourite — fn(item)
 *   onAdd         — fn(item)        — add one to cart
 *   onIncrease    — fn(item)        — increase qty
 *   onDecrease    — fn(item)        — decrease qty
 *   onRemove      — fn(item)        — remove from cart
 *   onPress       — fn(item)        — navigate to detail
 *   style         — extra container style
 *   horizontal    — if true, renders in a compact horizontal card
 *   showVendor    — show vendor name (default true)
 *   showRating    — show rating badge (default true)
 */
export default function FoodCard({
  item,
  cartItems = [],
  isFavourite,
  onToggleFavourite,
  onAdd,
  onIncrease,
  onDecrease,
  onRemove,
  onPress,
  style,
  horizontal = false,
  showVendor = true,
  showRating = true,
  imageHeight = 150,
}) {
  const { colors } = useAppTheme();
  const [imageFailed, setImageFailed] = useState(false);
  const pressAnim = useRef(new Animated.Value(1)).current;
  const enterAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enterAnim, {
      toValue: 1,
      duration: 320,
      useNativeDriver: true,
    }).start();
  }, [enterAnim]);

  // — identifiers —
  const food = item?.menuItem || item;
  const foodId = food?._id || food?.id || item?._id || item?.id;
  const vendorId =
    food?.vendorId ||
    (typeof food?.vendor === 'object' ? food?.vendor?._id : food?.vendor) ||
    item?.vendorId;
  const vendorType =
    food?.vendorType ||
    item?.vendorType ||
    (item?.tiffinHouse ? 'tiffinHouse' : 'vendor');

  const identity = getCartItemIdentity({ id: foodId, vendorId, vendorType });
  const cartItem = cartItems.find(c => getCartItemIdentity(c) === identity);
  const qty = cartItem?.quantity || 0;

  const isFav = isFavourite?.({ ...item, id: foodId, vendorId, vendorType }) ?? false;

  // — image —
  const imageUri = getFoodItemImageUri(food) || getFoodItemImageUri(item);
  const fallbackUri = resolveFoodItemImage(item);
  const finalImageUri = imageFailed ? fallbackUri : (imageUri || fallbackUri);

  const isVeg = getFoodIsVegetarian(food) ?? getFoodIsVegetarian(item);
  const name = food?.name || item?.name || 'Dish';
  const price = food?.price ?? item?.price;
  const rating = food?.rating ?? item?.rating;
  const vendorName =
    item?.vendorName ||
    food?.vendorName ||
    (typeof item?.vendor === 'object' ? item.vendor?.businessName : null) ||
    (typeof food?.vendor === 'object' ? food.vendor?.businessName : null) ||
    item?.restaurant ||
    null;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(pressAnim, { toValue: 0.97, duration: 80, useNativeDriver: true }),
      Animated.timing(pressAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
    ]).start();
    onPress?.(item);
  };

  const handleAdd = () => onAdd?.(item);
  const handleIncrease = () => onIncrease?.(item);
  const handleDecrease = () => {
    if (qty <= 1) onRemove?.(item);
    else onDecrease?.(item);
  };

  if (horizontal) {
    return (
      <Animated.View
        style={[
          styles.hCard,
          {
            backgroundColor: colors.surface,
            opacity: enterAnim,
            transform: [{ scale: pressAnim }],
          },
          style,
        ]}
      >
        <Pressable onPress={handlePress} style={styles.hCardInner}>
          <View style={styles.hImageWrap}>
            {finalImageUri ? (
              <Image
                source={{ uri: finalImageUri }}
                style={styles.hImage}
                resizeMode="cover"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <View style={[styles.hImage, styles.imagePlaceholder, { backgroundColor: colors.elevatedSurface }]}>
                <Ionicons name="restaurant-outline" size={22} color={colors.muted} />
              </View>
            )}
            {isVeg !== null && (
              <View style={styles.hDietBadge}>
                <DietaryBadge isVeg={isVeg} size={12} />
              </View>
            )}
          </View>
          <View style={styles.hInfo}>
            <AppText numberOfLines={1} style={[styles.hName, { color: colors.title }]}>
              {name}
            </AppText>
            {showVendor && vendorName ? (
              <AppText numberOfLines={1} style={[styles.hVendor, { color: colors.muted }]}>
                {vendorName}
              </AppText>
            ) : null}
            <View style={styles.hBottom}>
              {price != null && (
                <AppText style={[styles.hPrice, { color: colors.title }]}>
                  ₹{Number(price).toFixed(0)}
                </AppText>
              )}
              <AddControl
                quantity={qty}
                onAdd={handleAdd}
                onIncrease={handleIncrease}
                onDecrease={handleDecrease}
                colors={colors}
              />
            </View>
          </View>
        </Pressable>
      </Animated.View>
    );
  }

  // ── Vertical card (default) ──────────────────────────────────────────────
  return (
    <Animated.View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          opacity: enterAnim,
          transform: [{ scale: pressAnim }],
        },
        style,
      ]}
    >
      <Pressable onPress={handlePress}>
        {/* image */}
        <View style={[styles.imageWrap, { height: imageHeight }]}>
          {finalImageUri ? (
            <Image
              source={{ uri: finalImageUri }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.imagePlaceholder, { backgroundColor: colors.elevatedSurface }]}>
              <Ionicons name="restaurant-outline" size={32} color={colors.muted} />
            </View>
          )}
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.45)']}
            style={StyleSheet.absoluteFill}
          />
          {/* heart */}
          <HeartButton
            isFav={isFav}
            onPress={() =>
              onToggleFavourite?.({ ...item, id: foodId, vendorId, vendorType })
            }
          />
          {/* veg badge */}
          {isVeg !== null && (
            <View style={styles.dietBadgeWrap}>
              <DietaryBadge isVeg={isVeg} size={13} />
            </View>
          )}
          {/* rating overlay */}
          {showRating && rating != null && (
            <View style={styles.ratingWrap}>
              <Ionicons name="star" size={10} color="#FFD700" />
              <AppText style={styles.ratingText}>{Number(rating).toFixed(1)}</AppText>
            </View>
          )}
        </View>

        {/* info */}
        <View style={[styles.info, { backgroundColor: colors.surface }]}>
          <AppText numberOfLines={1} style={[styles.name, { color: colors.title }]}>
            {name}
          </AppText>
          {showVendor && vendorName ? (
            <AppText numberOfLines={1} style={[styles.vendor, { color: colors.muted }]}>
              {vendorName}
            </AppText>
          ) : null}
          <View style={styles.bottom}>
            {price != null && (
              <AppText style={[styles.price, { color: colors.title }]}>
                ₹{Number(price).toFixed(0)}
              </AppText>
            )}
            <AddControl
              quantity={qty}
              onAdd={handleAdd}
              onIncrease={handleIncrease}
              onDecrease={handleDecrease}
              colors={colors}
            />
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const CARD_RADIUS = 20;

const styles = StyleSheet.create({
  // ── Vertical card ────────────────────────────────────────────────────────
  card: {
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
    shadowColor: '#4C3322',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  imageWrap: {
    width: '100%',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietBadgeWrap: {
    position: 'absolute',
    top: 10,
    left: 10,
  },
  ratingWrap: {
    position: 'absolute',
    bottom: 8,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ratingText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  info: {
    padding: 12,
  },
  name: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  vendor: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  price: {
    fontSize: 15,
    fontWeight: '800',
  },

  // ── Horizontal card ───────────────────────────────────────────────────────
  hCard: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#4C3322',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  hCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 12,
  },
  hImageWrap: {
    width: 72,
    height: 72,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  hImage: {
    width: '100%',
    height: '100%',
  },
  hDietBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
  },
  hInfo: {
    flex: 1,
    gap: 2,
  },
  hName: {
    fontSize: 14,
    fontWeight: '700',
  },
  hVendor: {
    fontSize: 11,
    fontWeight: '500',
  },
  hBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  hPrice: {
    fontSize: 15,
    fontWeight: '800',
  },

  // ── ADD control ───────────────────────────────────────────────────────────
  addBtn: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  addBtnInner: {},
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 8,
    overflow: 'hidden',
  },
  qtyBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  qtyText: {
    fontSize: 13,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
  },
});
