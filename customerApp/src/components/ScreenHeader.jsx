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
  rightComponent,
  transparent = false,
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(
    () => createStyles(colors, transparent),
    [colors, transparent],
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
        <Ionicons name="arrow-back" size={20} color={colors.title} />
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

      {rightComponent || (rightIcon ? (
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
      ))}
    </View>
  );
}

const createStyles = (colors, transparent) =>
  StyleSheet.create({
    header: {
      minHeight: 64,
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: transparent ? 'transparent' : colors.background,
      borderBottomWidth: transparent ? 0 : StyleSheet.hairlineWidth,
      borderBottomColor: colors.borderLight,
    },
    button: {
      width: 40,
      height: 40,
      borderRadius: 13,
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
      width: 40,
    },
    content: {
      flex: 1,
      paddingHorizontal: 14,
    },
    title: {
      color: colors.title,
      fontSize: 19,
      fontWeight: '800',
      letterSpacing: -0.4,
    },
    subtitle: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 12,
      fontWeight: '500',
    },
  });
