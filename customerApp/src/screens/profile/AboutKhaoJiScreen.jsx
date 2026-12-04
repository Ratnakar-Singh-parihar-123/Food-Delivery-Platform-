import AppText from '../../components/common/AppText';
import React, { useMemo } from 'react';

import { Alert, ScrollView, Share, StatusBar, StyleSheet, View } from "react-native";

import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';

import ScreenHeader from '../../components/ScreenHeader';
import SettingRow from '../../components/SettingRow';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

export default function AboutKhaoJiScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);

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

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.logo}>
            <Ionicons name="restaurant" size={36} color={COLORS.onPrimary} />
          </View>
          <AppText style={styles.brand}>FoodMitra</AppText>
          <AppText style={styles.version}>FoodMitra customer app</AppText>
          <AppText style={styles.description}>
            FoodMitra connects you with top nearby restaurants, homely tiffin services, and superfast door-to-door delivery.
          </AppText>
        </View>

        <View style={styles.card}>
          <SettingRow
            icon="share-social-outline"
            label="Share FoodMitra"
            onPress={handleShare}
          />
        </View>

        <AppText style={styles.footer}>
          Made with ❤️ for food lovers in India.
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = COLORS => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 100 },
  hero: {
    padding: 28,
    alignItems: 'center',
    borderRadius: 30,
    backgroundColor: COLORS.primaryDark,
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
  },
  brand: {
    marginTop: 16,
    color: COLORS.onPrimary,
    fontSize: 24,
    fontWeight: '900',
  },
  version: {
    marginTop: 5,
    color: COLORS.onImage,
    fontSize: 12,
    fontWeight: '600',
  },
  description: {
    maxWidth: 290,
    marginTop: 14,
    color: COLORS.onImage,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    fontWeight: '500',
  },
  card: {
    marginTop: 18,
    overflow: 'hidden',
    borderRadius: 24,
    backgroundColor: COLORS.surface,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 68,
    backgroundColor: COLORS.borderLight,
  },
  footer: {
    marginTop: 24,
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
  },
});
