import React, { useMemo } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ScreenHeader from '../../components/ScreenHeader';
import SettingRow from '../../components/SettingRow';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

export default function HelpSupportScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);

  const handleOrderHelp = () => {
    navigation.navigate('Orders');
  };

  const handleChat = () => {
    Alert.alert(
      'Live chat unavailable',
      'Live customer chat is not configured for this release.',
      [{ text: 'OK' }],
    );
  };

  const handleCall = () => {
    Alert.alert(
      'Support phone unavailable',
      'A verified FoodMitra support number is not configured for this release.',
      [{ text: 'OK' }],
    );
  };

  const handleFAQ = () => {
    Alert.alert(
      'Frequently Asked Questions',
      '1. Track active orders from the Orders screen.\n2. Check an order payment status in its details.\n3. Cancellation options appear when an order is eligible.',
      [{ text: 'Got it' }],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="Help & Support"
        subtitle="Find help with orders and account questions"
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <SettingRow
            icon="receipt-outline"
            label="Order related help"
            subtitle="Get help with your ongoing or past orders"
            onPress={handleOrderHelp}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="chatbubbles-outline"
            label="Live chat"
            subtitle="Live customer chat is not available in this release"
            onPress={handleChat}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="call-outline"
            label="Phone support"
            subtitle="A verified support number is not configured yet"
            onPress={handleCall}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="help-circle-outline"
            label="Frequently asked questions"
            subtitle="Quick answers to common questions"
            onPress={handleFAQ}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = COLORS => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingBottom: 40 },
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
