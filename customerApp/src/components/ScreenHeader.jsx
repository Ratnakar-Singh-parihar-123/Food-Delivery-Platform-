import AppText from './common/AppText';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../theme/ThemeContext';

export default function ScreenHeader({
  navigation,
  title,
  subtitle,
  rightIcon,
  onRightPress,
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(
    () => createStyles(colors),
    [colors],
  );

  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={() => navigation.goBack()}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="arrow-back" size={20} color={colors.primary} />
      </Pressable>

      <View style={styles.content}>
        <AppText style={styles.title} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {rightIcon ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRightPress}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name={rightIcon} size={20} color={colors.primary} />
        </Pressable>
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    header: {
      minHeight: 72,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.borderLight,
    },
    button: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 6,
      elevation: 2,
    },
    buttonPressed: {
      transform: [{ scale: 0.93 }],
      opacity: 0.85,
    },
    placeholder: {
      width: 42,
    },
    content: {
      flex: 1,
      paddingHorizontal: 14,
    },
    title: {
      color: colors.title,
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: -0.45,
    },
    subtitle: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 12,
      fontWeight: '500',
    },
  });
