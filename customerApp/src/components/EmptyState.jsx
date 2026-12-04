import AppText from './common/AppText';
import React from 'react';
import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../theme/ThemeContext';

/**
 * EmptyState: Reusable state display for empty screens, missing data, or zero search results
 */
export default function EmptyState({
  icon = 'restaurant-outline',
  title = 'No items found',
  subtitle = 'Try exploring other categories or search terms.',
  buttonText,
  onButtonPress,
  actionLabel,
  onAction,
  style,
}) {
  const { colors, isDark } = useAppTheme();
  const resolvedButtonText = buttonText || actionLabel;
  const resolvedButtonPress = onButtonPress || onAction;

  return (
    <View style={[styles.container, style]}>
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: isDark
              ? colors.elevatedSurface
              : colors.primaryLight,
          },
        ]}
      >
        <Ionicons name={icon} size={42} color={colors.primary} />
      </View>
      <AppText style={[styles.title, { color: colors.title }]}>{title}</AppText>
      {subtitle ? (
        <AppText style={[styles.subtitle, { color: colors.muted }]}>
          {subtitle}
        </AppText>
      ) : null}
      {resolvedButtonText && resolvedButtonPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={resolvedButtonPress}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.primary },
            pressed && styles.buttonPressed,
          ]}
        >
          <AppText style={[styles.buttonText, { color: colors.onPrimary }]}>
            {resolvedButtonText}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  button: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 16,
  },
  buttonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
