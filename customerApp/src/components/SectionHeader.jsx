import AppText from './common/AppText';
import React from 'react';
import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../theme/ThemeContext';

/**
 * SectionHeader: Modern title row with optional subtitle and "See all" pill
 */
export default function SectionHeader({
  title,
  subtitle,
  badgeText,
  rightComponent,
  onSeeAll,
  seeAllText = 'See all',
  style,
}) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.container, style]}>
      <View style={styles.titleColumn}>
        <View style={styles.titleRow}>
          <AppText style={[styles.title, { color: colors.title }]}>
            {title}
          </AppText>
          {badgeText ? (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: colors.primaryLight,
                },
              ]}
            >
              <AppText style={[styles.badgeText, { color: colors.primary }]}>
                {badgeText}
              </AppText>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <AppText style={[styles.subtitle, { color: colors.muted }]}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {rightComponent ||
        (onSeeAll ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${seeAllText} for ${title}`}
            onPress={onSeeAll}
            style={({ pressed }) => [
              styles.seeAllBtn,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.primaryBorder,
              },
              pressed && styles.seeAllPressed,
            ]}
          >
            <AppText style={[styles.seeAllLabel, { color: colors.primary }]}>
              {seeAllText}
            </AppText>
            <Ionicons
              name="chevron-forward"
              size={13}
              color={colors.primary}
              style={styles.seeAllIcon}
            />
          </Pressable>
        ) : null)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 10,
  },
  titleColumn: {
    flex: 1,
    marginRight: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  badge: {
    marginLeft: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
  },
  seeAllPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.95 }],
  },
  seeAllLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  seeAllIcon: {
    marginLeft: 3,
  },
});
