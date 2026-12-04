import AppText from '../../components/common/AppText';
import React, { useMemo } from 'react';

import { Pressable, ScrollView, StatusBar, StyleSheet, View } from "react-native";

import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';

import ScreenHeader from '../../components/ScreenHeader';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

export default function BasicListScreen({
  navigation,
  title,
  subtitle,
  items,
  emptyTitle,
  emptyText,
  actionLabel,
  onAction,
}) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title={title}
        subtitle={subtitle}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {items?.length ? (
          items.map((item, index) => (
            <View key={item.id || `${item.title}-${index}`} style={styles.card}>
              <View style={styles.icon}>
                <Ionicons
                  name={item.icon || 'ellipse-outline'}
                  size={21}
                  color={COLORS.primary}
                />
              </View>

              <View style={styles.cardContent}>
                <AppText style={styles.cardTitle}>{item.title}</AppText>
                {item.subtitle ? (
                  <AppText style={styles.cardSubtitle}>{item.subtitle}</AppText>
                ) : null}
                {item.badge ? (
                  <AppText style={styles.badge}>{item.badge}</AppText>
                ) : null}
              </View>

              <Ionicons
                name="chevron-forward"
                size={18}
                color={COLORS.subtle}
              />
            </View>
          ))
        ) : (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="restaurant-outline"
                size={34}
                color={COLORS.primary}
              />
            </View>
            <AppText style={styles.emptyTitle}>{emptyTitle}</AppText>
            <AppText style={styles.emptyText}>{emptyText}</AppText>
          </View>
        )}

        {actionLabel ? (
          <Pressable onPress={onAction} style={styles.actionButton}>
            <Ionicons name="add" size={20} color={COLORS.onPrimary} />
            <AppText style={styles.actionText}>{actionLabel}</AppText>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = COLORS => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 18,
    paddingBottom: 120,
  },
  card: {
    minHeight: 82,
    marginBottom: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 21,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
  },
  cardContent: {
    flex: 1,
    marginLeft: 12,
  },
  cardTitle: {
    color: COLORS.title,
    fontSize: 15,
    fontWeight: '800',
  },
  cardSubtitle: {
    marginTop: 4,
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
    borderRadius: 8,
    color: COLORS.success,
    fontSize: 10,
    fontWeight: '800',
    backgroundColor: COLORS.successLight,
  },
  empty: {
    paddingTop: 90,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 78,
    height: 78,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
  },
  emptyTitle: {
    marginTop: 18,
    color: COLORS.title,
    fontSize: 18,
    fontWeight: '900',
  },
  emptyText: {
    maxWidth: 270,
    marginTop: 8,
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
  },
  actionButton: {
    height: 56,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: COLORS.primary,
  },
  actionText: {
    marginLeft: 7,
    color: COLORS.onPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
});
