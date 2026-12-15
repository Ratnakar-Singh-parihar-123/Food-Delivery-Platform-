import React from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { RiderPage, RiderScroll, RiderCard } from '../../components/RiderUI';
import { riderTheme as C } from '../../theme/riderTheme';

const REASONS = {
  permission_denied: {
    icon: 'location-outline',
    title: 'Location permission is off',
    body: 'FoodMitra needs your location to update your position and find nearby delivery requests.',
    action: 'Open app settings',
  },
  gps_disabled: {
    icon: 'navigate-outline',
    title: 'Turn on device location',
    body: 'Your phone location service appears to be turned off. Enable it, then return and retry.',
    action: 'Open location settings',
  },
  error: {
    icon: 'cloud-offline-outline',
    title: 'Location is unavailable',
    body: 'We could not get a fresh location. Check device settings and try again.',
    action: 'Open location settings',
  },
};

export default function RiderLocationAccessScreen({ navigation, route }) {
  const reason = route.params?.reason || 'error';
  const content = REASONS[reason] || REASONS.error;

  const openSettings = async () => {
    try {
      if (Platform.OS === 'android' && reason !== 'permission_denied') {
        await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
      } else {
        await Linking.openSettings();
      }
    } catch {
      Alert.alert('Unable to open settings', 'Open your device Settings and enable FoodMitra location access.');
    }
  };

  return (
    <RiderPage navigation={navigation} title="Location access" subtitle="Required for delivery discovery">
      <RiderScroll>
        <RiderCard style={styles.card}>
          <View style={styles.icon}><Ionicons name={content.icon} size={34} color={C.primary} /></View>
          <Text style={styles.title}>{content.title}</Text>
          <Text style={styles.body}>{content.body}</Text>
          <Pressable style={styles.primary} onPress={openSettings}>
            <Text style={styles.primaryText}>{content.action}</Text>
          </Pressable>
          <Pressable style={styles.retry} onPress={() => navigation.navigate('RiderTabs', { screen: 'Home', params: { retryLocation: Date.now() } })}>
            <Ionicons name="refresh-outline" size={17} color={C.primaryDark} />
            <Text style={styles.retryText}>I’ve updated settings — retry</Text>
          </Pressable>
        </RiderCard>
      </RiderScroll>
    </RiderPage>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', paddingVertical: 28, marginTop: 8 },
  icon: { width: 78, height: 78, borderRadius: 26, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { color: C.title, fontSize: 19, fontWeight: '900', textAlign: 'center', marginTop: 16 },
  body: { color: C.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  primary: { width: '100%', height: 48, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  primaryText: { color: C.surface, fontSize: 13, fontWeight: '900' },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginTop: 8, paddingHorizontal: 8 },
  retryText: { color: C.primaryDark, fontSize: 12, fontWeight: '900' },
});
