import React, { useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from './AppText';
import { useFeedback } from '../../context/FeedbackContext';
import { useAppTheme } from '../../theme/ThemeContext';
import { RADII, SPACING } from '../../theme/theme';

const TONE_MAP = {
  success: {
    icon: 'checkmark-circle',
    colorKey: 'success',
    bgKey: 'successLight',
    borderKey: 'successBorder',
  },
  error: {
    icon: 'alert-circle',
    colorKey: 'danger',
    bgKey: 'dangerLight',
    borderKey: 'danger',
  },
  warning: {
    icon: 'warning',
    colorKey: 'warning',
    bgKey: 'warningLight',
    borderKey: 'warning',
  },
  info: {
    icon: 'information-circle',
    colorKey: 'info',
    bgKey: 'infoLight',
    borderKey: 'info',
  },
  loading: {
    icon: 'sync',
    colorKey: 'primary',
    bgKey: 'primaryLight',
    borderKey: 'primaryBorder',
  },
};

function ToastItem({ toast, onDismiss, colors, shadows, isDark }) {
  const translateY = useRef(new Animated.Value(-24)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const iconScale = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        tension: 120,
        friction: 11,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.spring(iconScale, {
        toValue: 1,
        tension: 180,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
  }, [iconScale, opacity, translateY, toast.type, toast.title]);

  const tone = TONE_MAP[toast.type] || TONE_MAP.info;
  const accentColor = colors[tone.colorKey] || colors.primary;
  const badgeBg = colors[tone.bgKey] || colors.primaryLight;
  const iconName = toast.icon || tone.icon;

  const surfaceBg = isDark ? colors.elevatedSurface : colors.surface;
  const borderColor = isDark ? colors.border : colors.borderLight;

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.toastCard,
        shadows.lg,
        {
          backgroundColor: surfaceBg,
          borderColor,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View style={[styles.accentBar, { backgroundColor: accentColor }]} />

      <Animated.View
        style={[
          styles.iconWrap,
          { backgroundColor: badgeBg, transform: [{ scale: iconScale }] },
        ]}
      >
        {toast.type === 'loading' ? (
          <ActivityIndicator size="small" color={accentColor} />
        ) : (
          <Ionicons name={iconName} size={20} color={accentColor} />
        )}
      </Animated.View>

      <View style={styles.textWrap}>
        {toast.title ? (
          <AppText
            numberOfLines={2}
            style={[styles.title, { color: colors.title }]}
          >
            {toast.title}
          </AppText>
        ) : null}
        {toast.message ? (
          <AppText
            numberOfLines={2}
            style={[styles.message, { color: colors.muted }]}
          >
            {toast.message}
          </AppText>
        ) : null}
      </View>

      {toast.action?.label && typeof toast.action?.onPress === 'function' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={toast.action.label}
          onPress={() => {
            onDismiss(toast.id);
            toast.action.onPress();
          }}
          hitSlop={8}
          style={({ pressed }) => [
            styles.actionBtn,
            { backgroundColor: badgeBg },
            pressed && styles.pressed,
          ]}
        >
          <AppText style={[styles.actionText, { color: accentColor }]}>
            {toast.action.label}
          </AppText>
        </Pressable>
      ) : null}

      {toast.type !== 'loading' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          onPress={() => onDismiss(toast.id)}
          hitSlop={10}
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={16} color={colors.subtle} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

export default function ToastViewport() {
  const { toasts, dismissToast } = useFeedback();
  const { colors, shadows, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();

  const topOffset = useMemo(
    () => Math.max(insets?.top || 0, Platform.OS === 'android' ? 12 : 8) + 8,
    [insets?.top],
  );

  if (!toasts || toasts.length === 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.viewport, { top: topOffset }]}
    >
      {toasts.map(toast => (
        <ToastItem
          key={toast.id}
          toast={toast}
          onDismiss={dismissToast}
          colors={colors}
          shadows={shadows}
          isDark={isDark}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    zIndex: 9999,
    gap: 8,
  },
  toastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingVertical: 11,
    paddingRight: 10,
    paddingLeft: 14,
    overflow: 'hidden',
    minHeight: 52,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  textWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  message: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
    lineHeight: 16,
  },
  actionBtn: {
    marginLeft: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.sm,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    marginLeft: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
