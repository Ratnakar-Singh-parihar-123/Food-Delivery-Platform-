import React, { useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import AppText from './AppText';
import { useAppTheme } from '../../theme/ThemeContext';
import { RADII, SPACING } from '../../theme/theme';

const SIZE_MAP = {
  sm: { height: 38, paddingHorizontal: 14, fontSize: 13, iconSize: 15, radius: RADII.sm },
  md: { height: 48, paddingHorizontal: 18, fontSize: 15, iconSize: 18, radius: RADII.md },
  lg: { height: 54, paddingHorizontal: 22, fontSize: 16, iconSize: 20, radius: RADII.lg },
};

export default function AppButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  style,
  textStyle,
  accessibilityLabel,
}) {
  const { colors, gradients } = useAppTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;
  const isPrimaryGradient = variant === 'primary';

  const sizeConfig = SIZE_MAP[size] || SIZE_MAP.md;

  const variantStyle = useMemo(() => {
    switch (variant) {
      case 'secondary':
        return {
          bg: colors.primaryLight,
          border: colors.primaryBorder,
          text: colors.primaryDark || colors.primary,
          borderWidth: 1,
        };
      case 'outline':
        return {
          bg: 'transparent',
          border: colors.border,
          text: colors.title,
          borderWidth: 1.5,
        };
      case 'ghost':
        return {
          bg: 'transparent',
          border: 'transparent',
          text: colors.primary,
          borderWidth: 0,
        };
      case 'danger':
        return {
          bg: colors.danger,
          border: colors.danger,
          text: '#FFFFFF',
          borderWidth: 0,
        };
      case 'dark':
        return {
          bg: colors.title,
          border: colors.title,
          text: colors.surface,
          borderWidth: 0,
        };
      case 'primary':
      default:
        return {
          bg: colors.primary,
          border: colors.primary,
          text: colors.onPrimary || '#FFFFFF',
          borderWidth: 0,
        };
    }
  }, [colors, variant]);

  const handlePressIn = () => {
    if (isDisabled) return;
    Animated.spring(scale, {
      toValue: 0.97,
      tension: 240,
      friction: 14,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      tension: 200,
      friction: 12,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View
      style={[
        fullWidth && styles.fullWidth,
        { transform: [{ scale }] },
        style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          styles.button,
          {
            minHeight: sizeConfig.height,
            paddingHorizontal: isPrimaryGradient ? 0 : sizeConfig.paddingHorizontal,
            borderRadius: sizeConfig.radius,
            backgroundColor: isPrimaryGradient ? 'transparent' : variantStyle.bg,
            borderColor: variantStyle.border,
            borderWidth: variantStyle.borderWidth,
            opacity: isDisabled ? 0.55 : pressed ? 0.92 : 1,
            overflow: 'hidden',
          },
          isPrimaryGradient && !isDisabled && {
            shadowColor: colors.primaryShadow || colors.primary,
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.24,
            shadowRadius: 12,
            elevation: 5,
          },
        ]}
      >
        {isPrimaryGradient ? (
          <LinearGradient
            colors={gradients?.primary || [colors.primary, colors.primaryDark || colors.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[
              styles.gradientFill,
              {
                minHeight: sizeConfig.height,
                paddingHorizontal: sizeConfig.paddingHorizontal,
                borderRadius: sizeConfig.radius,
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={variantStyle.text} />
            ) : (
              <View style={styles.content}>
                {leftIcon ? (
                  <Ionicons
                    name={leftIcon}
                    size={sizeConfig.iconSize}
                    color={variantStyle.text}
                    style={styles.leftIcon}
                  />
                ) : null}
                <AppText
                  numberOfLines={1}
                  style={[
                    styles.label,
                    { fontSize: sizeConfig.fontSize, color: variantStyle.text },
                    textStyle,
                  ]}
                >
                  {title}
                </AppText>
                {rightIcon ? (
                  <Ionicons
                    name={rightIcon}
                    size={sizeConfig.iconSize}
                    color={variantStyle.text}
                    style={styles.rightIcon}
                  />
                ) : null}
              </View>
            )}
          </LinearGradient>
        ) : loading ? (
          <ActivityIndicator size="small" color={variantStyle.text} />
        ) : (
          <View style={styles.content}>
            {leftIcon ? (
              <Ionicons
                name={leftIcon}
                size={sizeConfig.iconSize}
                color={variantStyle.text}
                style={styles.leftIcon}
              />
            ) : null}
            <AppText
              numberOfLines={1}
              style={[
                styles.label,
                { fontSize: sizeConfig.fontSize, color: variantStyle.text },
                textStyle,
              ]}
            >
              {title}
            </AppText>
            {rightIcon ? (
              <Ionicons
                name={rightIcon}
                size={sizeConfig.iconSize}
                color={variantStyle.text}
                style={styles.rightIcon}
              />
            ) : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradientFill: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  leftIcon: {
    marginRight: SPACING.sm,
  },
  rightIcon: {
    marginLeft: SPACING.sm,
  },
});
