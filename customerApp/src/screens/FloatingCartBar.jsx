import AppText from '../components/common/AppText';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';

import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppUI } from '../context/AppUIContext';
import { useAppTheme } from '../theme/ThemeContext';
import { getFoodItemImageUri } from '../utils/foodImageHelper';

// --------------------------------------------
// COLORS
// --------------------------------------------

const COLORS = {
  orange: '#FF6B00',
  orangeDark: '#E65300',
  orangeLight: '#FF963F',

  cream: '#FFF8EF',
  white: '#FFFFFF',

  dark: '#29221E',
  darkSurface: '#302B27',

  muted: '#9B8C81',
};

// --------------------------------------------
// FOOD IMAGE PREVIEW
// --------------------------------------------

function CartItemPreview({ item, index, styles }) {
  const [imageFailed, setImageFailed] = useState(false);

  const imageUri = useMemo(() => {
    return imageFailed ? null : getFoodItemImageUri(item);
  }, [item, imageFailed]);

  return (
    <View style={[styles.previewCircle, index > 0 && styles.overlapPreview]}>
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={styles.previewImage}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <View style={styles.fallbackPreview}>
          <AppText style={styles.previewEmoji}>🍽️</AppText>
        </View>
      )}
    </View>
  );
}

// --------------------------------------------
// MAIN COMPONENT
// --------------------------------------------

export default function FloatingCartBar() {
  const theme = useAppTheme() || {};
  const { isDark } = theme;

  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const { width: screenWidth } = useWindowDimensions();

  const {
    cartCount = 0,
    cartItems = [],
    cartTotal = 0,
    showFloatingCart,
  } = useAppUI();

  const shouldShow = Boolean(showFloatingCart && cartCount > 0);

  // Responsive width

  const barWidth = Math.min(Math.max(screenWidth - 32, 0), 480);

  const previewLimit = screenWidth < 360 ? 2 : 3;

  const previewImages = cartItems.slice(0, previewLimit);

  // ------------------------------------------
  // ANIMATIONS
  // ------------------------------------------

  const translateY = useRef(new Animated.Value(90)).current;

  const opacity = useRef(new Animated.Value(0)).current;

  const scale = useRef(new Animated.Value(0.96)).current;

  const pulseAnim = useRef(new Animated.Value(1)).current;

  const pressScale = useRef(new Animated.Value(1)).current;

  const previousCount = useRef(cartCount);

  // Styles

  const styles = useMemo(() => createStyles(isDark), [isDark]);

  // ------------------------------------------
  // SHOW / HIDE ANIMATION
  // ------------------------------------------

  useEffect(() => {
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: shouldShow ? 0 : 90,
        damping: 18,
        stiffness: 170,
        mass: 0.85,
        useNativeDriver: true,
      }),

      Animated.timing(opacity, {
        toValue: shouldShow ? 1 : 0,
        duration: shouldShow ? 240 : 160,
        useNativeDriver: true,
      }),

      Animated.spring(scale, {
        toValue: shouldShow ? 1 : 0.96,
        damping: 18,
        stiffness: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [shouldShow, opacity, scale, translateY]);

  // ------------------------------------------
  // CART UPDATE ANIMATION
  // ------------------------------------------

  useEffect(() => {
    if (shouldShow && previousCount.current !== cartCount) {
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.035,
          duration: 130,
          useNativeDriver: true,
        }),

        Animated.spring(pulseAnim, {
          toValue: 1,
          damping: 5,
          stiffness: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }

    previousCount.current = cartCount;
  }, [cartCount, shouldShow, pulseAnim]);

  // ------------------------------------------
  // PRESS ANIMATION
  // ------------------------------------------

  const handlePressIn = () => {
    Animated.spring(pressScale, {
      toValue: 0.975,
      damping: 15,
      stiffness: 280,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      damping: 14,
      stiffness: 230,
      useNativeDriver: true,
    }).start();
  };

  const handleCartPress = () => {
    navigation.navigate('Cart');
  };

  // ------------------------------------------
  // RENDER
  // ------------------------------------------

  return (
    <Animated.View
      pointerEvents={shouldShow ? 'auto' : 'none'}
      style={[
        styles.wrapper,
        {
          width: barWidth,
          left: (screenWidth - barWidth) / 2,
          bottom: 76 + Math.max(insets.bottom, 10),

          opacity,

          transform: [{ translateY }, { scale }, { scale: pulseAnim }],
        },
      ]}
    >
      <Animated.View
        style={{
          transform: [{ scale: pressScale }],
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View cart, ${cartCount} items, subtotal rupees ${cartTotal}`}
          onPress={handleCartPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
        >
          <View style={styles.shadowContainer}>
            {/* MAIN PREMIUM SURFACE */}

            <LinearGradient
              colors={
                isDark
                  ? ['#302B27', '#25211E']
                  : ['#FF9A48', '#FF7517', '#FF6200', '#E95500']
              }
              locations={[0, 0.35, 0.72, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.container}
            >
              {/* TOP GLASS REFLECTION */}

              <LinearGradient
                pointerEvents="none"
                colors={
                  isDark
                    ? ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0.00)']
                    : [
                        'rgba(255,255,255,0.28)',
                        'rgba(255,255,255,0.06)',
                        'rgba(255,255,255,0.00)',
                      ]
                }
                locations={[0, 0.55, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.glassHighlight}
              />

              {/* FOOD IMAGE STACK */}

              <View style={styles.previewGroup}>
                {previewImages.map((item, index) => (
                  <CartItemPreview
                    key={item._id || item.id || index}
                    item={item}
                    index={index}
                    styles={styles}
                  />
                ))}

                {cartCount > previewLimit && (
                  <View style={styles.extraItems}>
                    <AppText style={styles.extraItemsText}>
                      +{cartCount - previewLimit}
                    </AppText>
                  </View>
                )}
              </View>

              {/* CART DETAILS */}

              <View style={styles.content}>
                <View style={styles.countRow}>
                  <AppText numberOfLines={1} style={styles.countText}>
                    {cartCount} {cartCount === 1 ? 'ITEM' : 'ITEMS'}
                  </AppText>

                  <View style={styles.liveDot} />
                </View>

                <View style={styles.priceRow}>
                  <AppText numberOfLines={1} style={styles.priceText}>
                    ₹{Number(cartTotal).toFixed(0)}
                  </AppText>

                  <AppText style={styles.subtotalText}>SUBTOTAL</AppText>
                </View>
              </View>

              {/* VERTICAL DIVIDER */}

              <View style={styles.separator} />

              {/* CART CTA */}

              <View style={styles.actionArea}>
                <View style={styles.actionButton}>
                  <Ionicons
                    name="cart-outline"
                    size={21}
                    color={isDark ? COLORS.white : COLORS.orangeDark}
                  />
                </View>

                <View style={styles.arrowCircle}>
                  <Ionicons
                    name="arrow-forward"
                    size={14}
                    color={isDark ? '#FFB47E' : COLORS.orangeDark}
                  />
                </View>
              </View>

              {/* BOTTOM GLASS EDGE */}

              <View style={styles.bottomHighlight} />
            </LinearGradient>
          </View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

// --------------------------------------------
// PREMIUM THEME STYLES
// --------------------------------------------

const createStyles = isDark =>
  StyleSheet.create({
    // Floating wrapper

    wrapper: {
      position: 'absolute',
      zIndex: 150,
    },

    // ----------------------------------------
    // OUTER SHADOW
    // ----------------------------------------

    shadowContainer: {
      borderRadius: 24,

      shadowColor: isDark ? '#000000' : '#C94700',

      shadowOffset: {
        width: 0,
        height: 8,
      },

      shadowOpacity: isDark ? 0.32 : 0.26,
      shadowRadius: isDark ? 18 : 17,

      elevation: 12,
    },

    // ----------------------------------------
    // MAIN SURFACE
    // ----------------------------------------

    container: {
      minHeight: 76,

      borderRadius: 24,

      borderWidth: 1,

      borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.42)',

      paddingHorizontal: 12,
      paddingVertical: 10,

      flexDirection: 'row',
      alignItems: 'center',

      overflow: 'hidden',
    },

    // Glass reflection

    glassHighlight: {
      position: 'absolute',

      top: 0,
      left: 0,
      right: 0,

      height: '65%',

      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },

    bottomHighlight: {
      position: 'absolute',

      left: 22,
      right: 22,
      bottom: 0,

      height: 1,

      backgroundColor: isDark
        ? 'rgba(255,255,255,0.06)'
        : 'rgba(255,255,255,0.25)',
    },

    // ----------------------------------------
    // FOOD PREVIEW
    // ----------------------------------------

    previewGroup: {
      flexDirection: 'row',
      alignItems: 'center',

      minWidth: 42,
      paddingRight: 2,
    },

    previewCircle: {
      width: 40,
      height: 40,

      borderRadius: 20,

      overflow: 'hidden',

      borderWidth: 2,

      borderColor: isDark ? '#423A34' : '#FFFFFF',

      backgroundColor: '#FFF0E4',

      alignItems: 'center',
      justifyContent: 'center',

      elevation: 3,
    },

    overlapPreview: {
      marginLeft: -13,
    },

    previewImage: {
      width: '100%',
      height: '100%',
    },

    fallbackPreview: {
      flex: 1,
      width: '100%',

      alignItems: 'center',
      justifyContent: 'center',
    },

    previewEmoji: {
      fontSize: 16,
    },

    // Extra item badge

    extraItems: {
      width: 26,
      height: 26,

      borderRadius: 13,
      marginLeft: -9,

      backgroundColor: isDark ? '#45372D' : '#FFF9F1',

      borderWidth: 1.5,

      borderColor: isDark ? '#302B27' : '#FFFFFF',

      alignItems: 'center',
      justifyContent: 'center',

      zIndex: 5,
    },

    extraItemsText: {
      color: isDark ? '#FFAA72' : COLORS.orangeDark,

      fontSize: 9,
      fontWeight: '900',
    },

    // ----------------------------------------
    // CART DETAILS
    // ----------------------------------------

    content: {
      flex: 1,
      minWidth: 0,

      marginLeft: 11,
      marginRight: 5,
    },

    countRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },

    countText: {
      color: isDark ? '#E9DFD6' : '#FFFFFF',

      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 0.85,
    },

    liveDot: {
      width: 6,
      height: 6,

      borderRadius: 3,

      backgroundColor: isDark ? '#FF8B38' : '#FFE7CB',
    },

    priceRow: {
      flexDirection: 'row',
      alignItems: 'baseline',

      marginTop: 3,
      flexWrap: 'nowrap',
    },

    priceText: {
      color: '#FFFFFF',

      fontSize: 20,
      fontWeight: '900',
      letterSpacing: -0.7,
    },

    subtotalText: {
      color: isDark ? '#B9AAA0' : 'rgba(255,255,255,0.82)',

      fontSize: 8,
      fontWeight: '800',
      letterSpacing: 0.5,

      marginLeft: 5,
    },

    // ----------------------------------------
    // DIVIDER
    // ----------------------------------------

    separator: {
      width: 1,
      height: 35,

      backgroundColor: isDark
        ? 'rgba(255,255,255,0.12)'
        : 'rgba(255,255,255,0.32)',

      marginHorizontal: 9,
    },

    // ----------------------------------------
    // CART BUTTON
    // ----------------------------------------

    actionArea: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },

    actionButton: {
      width: 43,
      height: 43,

      borderRadius: 16,

      backgroundColor: isDark ? COLORS.orange : '#FFF9F1',

      alignItems: 'center',
      justifyContent: 'center',

      shadowColor: isDark ? COLORS.orange : '#A83B00',

      shadowOffset: {
        width: 0,
        height: 3,
      },

      shadowOpacity: 0.2,
      shadowRadius: 6,

      elevation: 4,
    },

    // Arrow button

    arrowCircle: {
      width: 23,
      height: 23,

      borderRadius: 12,

      backgroundColor: isDark ? '#45372D' : 'rgba(255,255,255,0.22)',

      borderWidth: 1,

      borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.22)',

      alignItems: 'center',
      justifyContent: 'center',
    },
  });
