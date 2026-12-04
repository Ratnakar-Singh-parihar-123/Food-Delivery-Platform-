import React from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppText from '../../components/common/AppText';
import ScreenHeader from '../../components/ScreenHeader';
import { useAppTheme } from '../../theme/ThemeContext';

export default function CouponsScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const styles = React.useMemo(
    () => createStyles(colors, isDark),
    [colors, isDark],
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title="Coupons & Offers"
        subtitle="Offers available for your orders"
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="pricetag" size={25} color={colors.onPrimary} />
          </View>
          <AppText style={styles.heroTitle}>A little something extra</AppText>
          <AppText style={styles.heroSubtitle}>
            When offers are available for your account, you&apos;ll find them here.
          </AppText>
        </View>
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}>
            <Ionicons
              name="ticket-outline"
              size={30}
              color={colors.primary}
            />
          </View>
          <AppText style={styles.emptyTitle}>No active offers</AppText>
          <AppText style={styles.emptyText}>
            There are no coupons to show right now. Check back later.
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 40,
    },
    hero: {
      minHeight: 190,
      padding: 22,
      justifyContent: 'center',
      borderRadius: 28,
      backgroundColor: colors.primaryDark,
      overflow: 'hidden',
    },
    heroIcon: {
      width: 50,
      height: 50,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 17,
      backgroundColor: colors.primary,
    },
    heroTitle: {
      marginTop: 16,
      color: colors.onPrimary,
      fontSize: 21,
      fontWeight: '900',
    },
    heroSubtitle: {
      maxWidth: 280,
      marginTop: 6,
      color: colors.onImage,
      fontSize: 13,
      lineHeight: 19,
    },
    emptyState: {
      alignItems: 'center',
      paddingHorizontal: 24,
      paddingTop: 56,
    },
    emptyIcon: {
      width: 72,
      height: 72,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 24,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primaryLight,
    },
    emptyTitle: {
      marginTop: 18,
      color: colors.title,
      fontSize: 18,
      fontWeight: '900',
    },
    emptyText: {
      marginTop: 7,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
    },
  });
