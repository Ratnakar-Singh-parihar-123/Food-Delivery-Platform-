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
      minHeight: 76,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 14,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    button: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    buttonPressed: {
      transform: [{ scale: 0.94 }],
      opacity: 0.8,
    },
    placeholder: {
      width: 42,
    },
    content: {
      flex: 1,
      paddingHorizontal: 12,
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
