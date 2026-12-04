import React, { useMemo } from 'react';
import { ScrollView, StatusBar, StyleSheet, View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ScreenHeader from '../../components/ScreenHeader';
import SettingRow from '../../components/SettingRow';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

export default function PrivacySecurityScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);

  const handleChangePhone = () => {
    Alert.alert(
      'Update Phone Number',
      'To change your registered mobile number, you will need to re-verify via OTP.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Proceed',
          onPress: () => navigation.navigate('PersonalInformation'),
        },
      ],
    );
  };

  const handleDownloadData = () => {
    Alert.alert(
      'Data Export Unavailable',
      'Account data export is not configured on this app yet.',
      [{ text: 'OK' }],
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Account Deletion Unavailable',
      'Account deletion is not configured yet. Contact support before removing your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'View Help',
          style: 'destructive',
          onPress: () => navigation.navigate('HelpSupport'),
        },
      ],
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
        title="Privacy & Security"
        subtitle="Account safety and data controls"
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <SettingRow
            icon="key-outline"
            label="Change login number"
            subtitle="Update your registered phone number"
            onPress={handleChangePhone}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="document-text-outline"
            label="Download my data"
            subtitle="Request a copy of your personal data & order history"
            onPress={handleDownloadData}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="trash-outline"
            label="Delete account"
            subtitle="Permanently erase your account and history"
            onPress={handleDeleteAccount}
            danger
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
