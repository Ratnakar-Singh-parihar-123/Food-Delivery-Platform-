import AppText from '../../components/common/AppText';
import React, { useMemo } from 'react';
import {
  Alert,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';

import ScreenHeader from '../../components/ScreenHeader';
import SettingRow from '../../components/SettingRow';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

const APP_VERSION = require('../../../package.json').version;

const HIGHLIGHTS = [
  {
    icon: 'restaurant-outline',
    title: 'Local Restaurants',
    subtitle: 'Top rated eateries nearby',
  },
  {
    icon: 'briefcase-outline',
    title: 'Homely Tiffins',
    subtitle: 'Fresh daily meal services',
  },
  {
    icon: 'flash-outline',
    title: 'Express Delivery',
    subtitle: 'Fast doorstep delivery',
  },
  {
    icon: 'calendar-outline',
    title: 'Easy Bookings',
    subtitle: 'Tables, hotels & events',
  },
];

export default function AboutKhaoJiScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);

  const handleShare = async () => {
    try {
      await Share.share({
        title: 'FoodMitra',
        message: 'Discover FoodMitra for local restaurants and homely tiffins.',
      });
    } catch {
      Alert.alert('Share unavailable', 'Could not open the share sheet.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="About FoodMitra"
        subtitle="Fresh, Hot, Delivered to Your Doorstep"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {/* ─── Clean Brand Card ──────────────────────────────── */}
        <View style={styles.heroCard}>
          <View style={styles.logoWrap}>
            <Ionicons name="restaurant" size={32} color={COLORS.primary} />
          </View>

          <AppText style={styles.brand}>FoodMitra</AppText>

          <View style={styles.versionPill}>
            <AppText style={styles.versionText}>Version {APP_VERSION}</AppText>
          </View>

          <AppText style={styles.description}>
            FoodMitra connects you with top nearby restaurants, homely tiffin
            services, and superfast door-to-door delivery — all in one app.
          </AppText>
        </View>

        {/* ─── What We Offer (2x2 Mini Grid) ─────────────────── */}
        <AppText style={styles.sectionLabel}>WHAT WE OFFER</AppText>
        <View style={styles.grid}>
          {HIGHLIGHTS.map(item => (
            <View key={item.title} style={styles.gridCard}>
              <View style={styles.gridIconWrap}>
                <Ionicons name={item.icon} size={20} color={COLORS.primary} />
              </View>
              <AppText style={styles.gridTitle}>{item.title}</AppText>
              <AppText style={styles.gridSubtitle}>{item.subtitle}</AppText>
            </View>
          ))}
        </View>

        {/* ─── Actions ───────────────────────────────────────── */}
        <AppText style={styles.sectionLabel}>SHARE & SUPPORT</AppText>
        <View style={styles.card}>
          <SettingRow
            icon="share-social-outline"
            label="Share FoodMitra"
            onPress={handleShare}
          />
        </View>

        {/* ─── Footer ────────────────────────────────────────── */}
        <AppText style={styles.footer}>
          Made with ❤️ for food lovers in India.
        </AppText>
        <AppText style={styles.copyright}>
          © {new Date().getFullYear()} FoodMitra. All rights reserved.
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (COLORS, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    content: {
      paddingHorizontal: 18,
      paddingTop: 8,
      paddingBottom: 80,
    },

    // ─── Brand Hero Card ───
    heroCard: {
      alignItems: 'center',
      paddingVertical: 28,
      paddingHorizontal: 20,
      borderRadius: 24,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 12,
      elevation: 2,
    },
    logoWrap: {
      width: 68,
      height: 68,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.soft,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    brand: {
      marginTop: 14,
      color: COLORS.title,
      fontSize: 24,
      fontWeight: '900',
      letterSpacing: -0.4,
    },
    versionPill: {
      marginTop: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    versionText: {
      color: COLORS.muted,
      fontSize: 11,
      fontWeight: '700',
    },
    description: {
      maxWidth: 300,
      marginTop: 14,
      color: COLORS.muted,
      fontSize: 13,
      lineHeight: 20,
      textAlign: 'center',
      fontWeight: '500',
    },

    // ─── Section Label ───
    sectionLabel: {
      marginTop: 24,
      marginBottom: 10,
      paddingHorizontal: 4,
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.muted,
      letterSpacing: 0.6,
    },

    // ─── 2x2 Highlights Grid ───
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    gridCard: {
      width: '48%',
      padding: 14,
      borderRadius: 18,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    gridIconWrap: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.soft,
      marginBottom: 10,
    },
    gridTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: COLORS.title,
    },
    gridSubtitle: {
      marginTop: 2,
      fontSize: 11,
      fontWeight: '500',
      color: COLORS.muted,
    },

    // ─── Actions Card ───
    card: {
      overflow: 'hidden',
      borderRadius: 20,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },

    // ─── Footer ───
    footer: {
      marginTop: 28,
      color: COLORS.title,
      fontSize: 12,
      textAlign: 'center',
      fontWeight: '600',
    },
    copyright: {
      marginTop: 4,
      color: COLORS.subtle,
      fontSize: 11,
      textAlign: 'center',
      fontWeight: '500',
    },
  });
