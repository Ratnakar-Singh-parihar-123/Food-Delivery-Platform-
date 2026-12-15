import AppText from './common/AppText';
import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../theme/ThemeContext';

/**
 * QuantityStepper: Premium food delivery "+" / "- 1 +" stepper
 * @param {number} quantity - current quantity in cart
 * @param {function} onAdd - triggered on add / increase
 * @param {function} onDecrease - triggered on decrease
 * @param {string} size - 'sm' | 'md' | 'lg'
 */
export default function QuantityStepper({
  quantity = 0,
  onAdd,
  onDecrease,
  primaryColor: customPrimaryColor,
  size = 'md',
  style,
  disabled = false,
}) {
  const { colors } = useAppTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const countPopAnim = useRef(new Animated.Value(1)).current;
  const prevQtyRef = useRef(quantity);

  React.useEffect(() => {
    if (prevQtyRef.current !== quantity && quantity > 0) {
      countPopAnim.setValue(0.75);
      Animated.spring(countPopAnim, {
        toValue: 1,
        tension: 260,
        friction: 9,
        useNativeDriver: true,
      }).start();
    }
    prevQtyRef.current = quantity;
  }, [quantity, countPopAnim]);

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.92,
      useNativeDriver: true,
      tension: 200,
      friction: 10,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 200,
      friction: 10,
    }).start();
  };

  const isSmall = size === 'sm';
  const isLarge = size === 'lg';

  const height = isSmall ? 28 : isLarge ? 38 : 32;
  const minWidth = isSmall ? 70 : isLarge ? 100 : 84;
  const fontSize = isSmall ? 11 : isLarge ? 14 : 12;
  const iconSize = isSmall ? 13 : isLarge ? 17 : 15;

  const primaryColor = customPrimaryColor || colors.primary;

  if (quantity <= 0) {
    return (
      <Animated.View
        style={[styles.container, { transform: [{ scale: scaleAnim }] }, style]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add item to cart"
          disabled={disabled}
          onPress={onAdd}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={[
            styles.addButton,
            {
              height,
              minWidth: isSmall ? 50 : isLarge ? 68 : 60,
              paddingHorizontal: isSmall ? 10 : 14,
              borderRadius: isSmall ? 9 : 11,
              backgroundColor: primaryColor,
            },
          ]}
        >
          <AppText style={[styles.addText, { fontSize }]}>ADD</AppText>
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[styles.container, { transform: [{ scale: scaleAnim }] }, style]}
    >
      <View
        style={[
          styles.stepperContainer,
          {
            height,
            minWidth,
            backgroundColor: primaryColor,
            borderColor: colors.primaryDark || primaryColor,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease quantity"
          disabled={disabled}
          onPress={onDecrease}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={styles.stepBtn}
        >
          <Ionicons name="remove" size={iconSize} color="#FFFFFF" />
        </Pressable>

        <Animated.Text
          style={[
            styles.quantityText,
            { fontSize, transform: [{ scale: countPopAnim }] },
          ]}
        >
          {quantity}
        </Animated.Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase quantity"
          disabled={disabled}
          onPress={onAdd}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={styles.stepBtn}
        >
          <Ionicons name="add" size={iconSize} color="#FFFFFF" />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
  },
  addButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: 0.55,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  stepBtn: {
    width: 24,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantityText: {
    color: '#FFFFFF',
    fontWeight: '800',
    textAlign: 'center',
    minWidth: 20,
    letterSpacing: -0.2,
  },
});
