import AppText from './common/AppText';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Switch, View } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../theme/ThemeContext';

export default function SettingRow({
  icon,
  label,
  subtitle,
  onPress,
  switchValue,
  onSwitchChange,
  danger = false,
  isLast = false,
  rightText,
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const hasSwitch = typeof switchValue === 'boolean';

  return (
    <Pressable
      accessibilityRole={hasSwitch ? 'switch' : 'button'}
      accessibilityState={hasSwitch ? { checked: switchValue } : undefined}
      disabled={hasSwitch}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        isLast && styles.lastRow,
        pressed && !hasSwitch && styles.pressed,
      ]}
    >
      <View style={[styles.icon, danger && styles.dangerIcon]}>
        <Ionicons
          name={icon}
          size={20}
          color={danger ? colors.danger : colors.primary}
        />
      </View>

      <View style={styles.content}>
        <AppText style={[styles.label, danger && styles.dangerLabel]}>{label}</AppText>
        {subtitle ? <AppText style={styles.subtitle}>{subtitle}</AppText> : null}
      </View>

      {hasSwitch ? (
        <Switch
          value={switchValue}
          onValueChange={onSwitchChange}
          trackColor={{ false: colors.border, true: colors.primaryBorder }}
          thumbColor={switchValue ? colors.primary : colors.surface}
        />
      ) : (
        <View style={styles.rightCluster}>
          {rightText ? (
            <View style={styles.rightBadge}>
              <AppText style={styles.rightBadgeText}>{rightText}</AppText>
            </View>
          ) : null}
          <View style={styles.chevronWrapper}>
            <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    row: {
      minHeight: 68,
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.borderLight,
    },
    lastRow: {
      borderBottomWidth: 0,
    },
    rightCluster: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    rightBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
    },
    rightBadgeText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '700',
    },
    pressed: {
      backgroundColor: colors.elevatedSurface,
    },
    icon: {
      width: 42,
      height: 42,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    dangerIcon: {
      backgroundColor: colors.dangerLight,
    },
    content: {
      flex: 1,
      marginLeft: 14,
      marginRight: 10,
    },
    label: {
      color: colors.title,
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: -0.2,
    },
    dangerLabel: {
      color: colors.danger,
    },
    subtitle: {
      marginTop: 3,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '400',
    },
    chevronWrapper: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
