import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Vibration } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../../theme/ThemeContext';
import { HIT_SLOP } from '../../theme/theme';

export default function HeartButton({
  isFav = false,
  onPress,
  size = 18,
  buttonSize = 34,
  variant = 'overlay',
  style,
  accessibilityLabel,
}) {
  const { colors, isDark } = useAppTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const ringScale = useRef(new Animated.Value(0.6)).current;
  const ringOpacity = useRef(new Animated.Value(0)).current;
  const prevFavRef = useRef(isFav);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (prevFavRef.current !== isFav) {
      prevFavRef.current = isFav;
      if (isFav) {
        ringScale.setValue(0.6);
        ringOpacity.setValue(0.75);
        Animated.parallel([
          Animated.sequence([
            Animated.spring(scale, {
              toValue: 1.38,
              tension: 240,
              friction: 6,
              useNativeDriver: true,
            }),
            Animated.spring(scale, {
              toValue: 1,
              tension: 180,
              friction: 8,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(ringScale, {
              toValue: 1.7,
              duration: 320,
              useNativeDriver: true,
            }),
            Animated.timing(ringOpacity, {
              toValue: 0,
              duration: 320,
              useNativeDriver: true,
            }),
          ]),
        ]).start();
      } else {
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 0.85,
            duration: 90,
            useNativeDriver: true,
          }),
          Animated.spring(scale, {
            toValue: 1,
            tension: 180,
            friction: 9,
            useNativeDriver: true,
          }),
        ]).start();
      }
    }
  }, [isFav, ringOpacity, ringScale, scale]);

  const handlePress = async () => {
    if (pending) return;
    try {
      Vibration.vibrate?.(10);
    } catch {
      // Ignore if vibration is unavailable in test or simulator
    }
    setPending(true);
    try {
      await onPress?.();
    } catch {
      console.error('Favorite action failed.');
    } finally {
      setPending(false);
    }
  };

  const bgColor =
    variant === 'overlay'
      ? isFav
        ? 'rgba(255,255,255,0.94)'
        : 'rgba(15,23,42,0.42)'
      : isFav
      ? colors.dangerLight
      : isDark
      ? colors.elevatedSurface
      : colors.chipBg;

  const iconColor = isFav
    ? colors.danger || '#E84B3C'
    : variant === 'overlay'
    ? '#FFFFFF'
    : colors.muted;

  return (
    <Pressable
      onPress={handlePress}
      disabled={pending}
      hitSlop={HIT_SLOP.sm}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ||
        (isFav ? 'Remove from favourites' : 'Add to favourites')
      }
      accessibilityState={{ selected: Boolean(isFav), disabled: pending }}
      style={[
        styles.btn,
        {
          width: buttonSize,
          height: buttonSize,
          borderRadius: buttonSize / 2,
          backgroundColor: bgColor,
        },
        pending && styles.pending,
        style,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          {
            width: buttonSize,
            height: buttonSize,
            borderRadius: buttonSize / 2,
            borderColor: colors.danger || '#E84B3C',
            opacity: ringOpacity,
            transform: [{ scale: ringScale }],
          },
        ]}
      />
      <Animated.View style={{ transform: [{ scale }] }}>
        <Ionicons
          name={isFav ? 'heart' : 'heart-outline'}
          size={size}
          color={iconColor}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
  },
  pending: {
    opacity: 0.6,
  },
});
