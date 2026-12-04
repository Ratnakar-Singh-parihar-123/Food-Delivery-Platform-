import React, { useEffect, useMemo, useState } from 'react';

import {
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import ScreenHeader from '../../components/ScreenHeader';
import SettingRow from '../../components/SettingRow';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

export default function NotificationsScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const [orderUpdates, setOrderUpdates] = useState(true);
  const [offers, setOffers] = useState(true);
  const [sms, setSms] = useState(false);
  const [email, setEmail] = useState(false);
  const preferencesKey = '@foodmitra/notification-preferences';

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(preferencesKey)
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
      await AsyncStorage.setItem(preferencesKey, JSON.stringify(preferences));
    } catch {
      // Keep the in-memory preference usable even if persistence fails.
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
        title="Notifications"
        subtitle="Choose which updates you want to receive"
      />

      <ScrollView contentContainerStyle={styles.content}>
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
          <View style={styles.divider} />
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
            subtitle="Receipts aur monthly updates"
            switchValue={email}
            onSwitchChange={value => {
              setEmail(value);
              savePreference({ email: value });
            }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = COLORS => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18 },
  card: {
    overflow: 'hidden',
    borderRadius: 24,
    backgroundColor: COLORS.surface,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 68,
    backgroundColor: COLORS.borderLight,
  },
});
