import AppText from '../../components/common/AppText';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import ScreenHeader from '../../components/ScreenHeader';
import SettingRow from '../../components/SettingRow';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

const PREFERENCES_KEY = '@foodmitra/notification-preferences';

export default function NotificationsScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);

  const [orderUpdates, setOrderUpdates] = useState(true);
  const [offers, setOffers] = useState(true);
  const [sms, setSms] = useState(false);
  const [email, setEmail] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PREFERENCES_KEY)
      .then(value => {
        if (!active || !value) return;
        const preferences = JSON.parse(value);
        setOrderUpdates(preferences.orderUpdates !== false);
        setOffers(preferences.offers !== false);
        setSms(preferences.sms === true);
        setEmail(preferences.email === true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const savePreference = async patch => {
    const preferences = {
      orderUpdates,
      offers,
      sms,
      email,
      ...patch,
    };
    try {
      await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    } catch {
      // Keep the in-memory preference usable even if persistence fails.
    }
  };

  const activeCount = [orderUpdates, offers, sms, email].filter(Boolean).length;
  const allEnabled = activeCount === 4;

  const handleToggleAll = () => {
    const next = !allEnabled;
    setOrderUpdates(next);
    setOffers(next);
    setSms(next);
    setEmail(next);
    savePreference({
      orderUpdates: next,
      offers: next,
      sms: next,
      email: next,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="Notifications"
        subtitle="Choose which updates you want to receive"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {/* ─── Summary Status Card ───────────────────────────── */}
        <View style={styles.summaryCard}>
          <View
            style={[
              styles.summaryIconWrap,
              activeCount > 0 && styles.summaryIconWrapActive,
            ]}
          >
            <Ionicons
              name={
                activeCount > 0
                  ? 'notifications-outline'
                  : 'notifications-off-outline'
              }
              size={22}
              color={activeCount > 0 ? COLORS.primary : COLORS.muted}
            />
          </View>

          <View style={styles.summaryTextCol}>
            <AppText style={styles.summaryTitle}>
              {activeCount === 0
                ? 'All alerts paused'
                : `${activeCount} of 4 alerts enabled`}
            </AppText>
            <AppText style={styles.summarySubtitle}>
              {activeCount === 0
                ? 'Turn on updates so you do not miss order status'
                : 'Your notification preferences are saved'}
            </AppText>
          </View>

          <Pressable
            onPress={handleToggleAll}
            style={({ pressed }) => [
              styles.toggleAllPill,
              allEnabled && styles.toggleAllPillActive,
              pressed && styles.pressed,
            ]}
          >
            <AppText
              style={[
                styles.toggleAllText,
                allEnabled && styles.toggleAllTextActive,
              ]}
            >
              {allEnabled ? 'Mute all' : 'Allow all'}
            </AppText>
          </Pressable>
        </View>

        {/* ─── Section 1: Activity & Offers ──────────────────── */}
        <AppText style={styles.sectionLabel}>ACTIVITY & OFFERS</AppText>
        <View style={styles.card}>
          <SettingRow
            icon="receipt-outline"
            label="Order updates"
            subtitle="Order confirmed, prepared, and delivered alerts"
            switchValue={orderUpdates}
            onSwitchChange={value => {
              setOrderUpdates(value);
              savePreference({ orderUpdates: value });
            }}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="pricetag-outline"
            label="Offers & discounts"
            subtitle="Coupons and restaurant deals"
            switchValue={offers}
            onSwitchChange={value => {
              setOffers(value);
              savePreference({ offers: value });
            }}
          />
        </View>

        {/* ─── Section 2: Channels ───────────────────────────── */}
        <AppText style={styles.sectionLabel}>DELIVERY CHANNELS</AppText>
        <View style={styles.card}>
          <SettingRow
            icon="chatbubble-outline"
            label="SMS updates"
            subtitle="Important alerts by SMS"
            switchValue={sms}
            onSwitchChange={value => {
              setSms(value);
              savePreference({ sms: value });
            }}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="mail-outline"
            label="Email updates"
            subtitle="Receipts and monthly updates"
            switchValue={email}
            onSwitchChange={value => {
              setEmail(value);
              savePreference({ email: value });
            }}
          />
        </View>

        {/* ─── Info Note ─────────────────────────────────────── */}
        <View style={styles.infoBox}>
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={COLORS.muted}
          />
          <AppText style={styles.infoText}>
            Critical account and security alerts may still be sent even if
            promotional notifications are turned off.
          </AppText>
        </View>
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
      paddingBottom: 60,
    },

    // ─── Summary Card ───
    summaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      borderRadius: 20,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 10,
      elevation: 2,
      gap: 12,
    },
    summaryIconWrap: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.background,
    },
    summaryIconWrapActive: {
      backgroundColor: COLORS.soft,
    },
    summaryTextCol: {
      flex: 1,
    },
    summaryTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: COLORS.title,
    },
    summarySubtitle: {
      marginTop: 2,
      fontSize: 11,
      fontWeight: '500',
      color: COLORS.muted,
    },
    toggleAllPill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 12,
      backgroundColor: COLORS.soft,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    toggleAllPillActive: {
      backgroundColor: COLORS.background,
    },
    toggleAllText: {
      fontSize: 11,
      fontWeight: '800',
      color: COLORS.primary,
    },
    toggleAllTextActive: {
      color: COLORS.title,
    },

    // ─── Section Label ───
    sectionLabel: {
      marginTop: 22,
      marginBottom: 10,
      paddingHorizontal: 4,
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.muted,
      letterSpacing: 0.6,
    },

    // ─── Card ───
    card: {
      overflow: 'hidden',
      borderRadius: 20,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 66,
      backgroundColor: COLORS.borderLight,
    },

    // ─── Info Box ───
    infoBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 20,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    infoText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 17,
      color: COLORS.muted,
      fontWeight: '500',
    },

    pressed: {
      opacity: 0.75,
      transform: [{ scale: 0.97 }],
    },
  });
