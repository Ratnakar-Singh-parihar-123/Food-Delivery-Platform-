import React, {useState} from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {colors, radii, spacing} from '../../theme/tokens';

type AppInputProps = Omit<TextInputProps, 'style'> & {
  label?: string;
  icon?: string;
  error?: string;
  hint?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

export function AppInput({
  label,
  icon,
  error,
  hint,
  containerStyle,
  inputStyle,
  onFocus,
  onBlur,
  ...inputProps
}: AppInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={containerStyle}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.inputShell,
          focused && styles.inputFocused,
          error && styles.inputError,
        ]}>
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={focused ? colors.brand : colors.textTertiary}
          />
        ) : null}
        <TextInput
          {...inputProps}
          onFocus={event => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={event => {
            setFocused(false);
            onBlur?.(event);
          }}
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, inputStyle]}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  inputShell: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: 50,
    paddingHorizontal: spacing.md,
  },
  inputFocused: {
    borderColor: colors.brand,
    shadowColor: colors.brand,
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  inputError: {borderColor: colors.danger},
  input: {
    color: colors.text,
    flex: 1,
    fontSize: 15,
    minHeight: 48,
    paddingHorizontal: 0,
    paddingVertical: spacing.sm,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
    marginTop: spacing.xxs,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: spacing.xxs,
  },
});
