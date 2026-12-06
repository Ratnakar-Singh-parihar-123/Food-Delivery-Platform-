import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {colors, radii, spacing} from '../../theme/tokens';

type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'quiet';

export function AppButton({
  title,
  onPress,
  icon,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
}: {
  title: string;
  onPress: () => void;
  icon?: string;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{disabled: isDisabled, busy: loading}}
      disabled={isDisabled}
      onPress={onPress}
      style={({pressed}) => [
        styles.button,
        variantStyles[variant],
        style,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
      ]}>
      {loading ? (
        <ActivityIndicator
          color={variant === 'primary' || variant === 'success' || variant === 'danger' ? colors.white : colors.brand}
          size="small"
        />
      ) : icon ? (
        <Ionicons
          name={icon}
          size={18}
          color={variant === 'primary' || variant === 'success' || variant === 'danger' ? colors.white : colors.brand}
        />
      ) : null}
      <Text style={[styles.label, labelStyles[variant]]}>{title}</Text>
    </Pressable>
  );
}

const variantStyles = StyleSheet.create({
  primary: {backgroundColor: colors.brand, borderColor: colors.brand},
  secondary: {backgroundColor: colors.brandSoft, borderColor: colors.brandSoft},
  success: {backgroundColor: colors.success, borderColor: colors.success},
  danger: {backgroundColor: colors.danger, borderColor: colors.danger},
  quiet: {backgroundColor: colors.surface, borderColor: colors.line},
});

const labelStyles = StyleSheet.create({
  primary: {color: colors.white},
  secondary: {color: colors.brand},
  success: {color: colors.white},
  danger: {color: colors.white},
  quiet: {color: colors.text},
});

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  label: {fontSize: 14, fontWeight: '700'},
  disabled: {opacity: 0.52},
  pressed: {opacity: 0.82},
});
