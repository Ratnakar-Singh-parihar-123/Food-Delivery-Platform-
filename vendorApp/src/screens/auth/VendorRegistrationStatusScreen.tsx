import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useAuth} from '../../auth/AuthContext';
import {vendorAuthApi} from '../../api/vendorApi';
import {AppButton} from '../../components/ui/AppButton';
import {Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

const documentLabels: Record<string, string> = {
  fssaiCertificate: 'FSSAI certificate',
  ownerIdProof: 'Owner ID proof',
  panCard: 'PAN card',
  businessFrontPhoto: 'Business front photo',
};

export default function VendorRegistrationStatusScreen() {
  const {vendor, refreshProfile, logout} = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!vendor) {
      setRefreshing(true);
      refreshProfile()
        .catch((profileError: any) => setError(profileError?.message || 'Unable to load vendor verification status.'))
        .finally(() => setRefreshing(false));
    }
  }, [refreshProfile, vendor]);

  const refresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      await refreshProfile();
    } catch (profileError: any) {
      setError(profileError?.message || 'Unable to refresh vendor verification status.');
    } finally {
      setRefreshing(false);
    }
  };

  const signOut = async () => {
    try {
      await vendorAuthApi.logout();
    } catch (logoutError: any) {
      Alert.alert('Remote sign out could not be confirmed', logoutError?.message || 'The local session will still be cleared.');
    } finally {
      await logout();
    }
  };

  const rejected = vendor?.approvalStatus === 'rejected';
  const documents = vendor?.documents || {};
  const statusColor = rejected ? colors.danger : colors.warning;
  const statusBackground = rejected ? colors.dangerSoft : colors.warningSoft;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.content}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Ionicons name="restaurant" size={23} color={colors.white} />
          </View>
          <Text style={styles.brand}>FoodMitra <Text style={styles.brandAccent}>Partner</Text></Text>
        </View>
        <Surface style={styles.card}>
          <View style={[styles.statusIcon, {backgroundColor: statusBackground}]}>
            <Ionicons
              name={rejected ? 'alert-circle-outline' : 'time-outline'}
              size={28}
              color={statusColor}
            />
          </View>
          <Text style={[styles.eyebrow, {color: statusColor}]}>Registration status</Text>
          <Text style={styles.title}>{rejected ? 'Review required' : 'Verification in progress'}</Text>
          <Text style={styles.message}>
            {rejected
              ? 'FoodMitra could not approve this registration. The current vendor API does not provide a resubmission workflow.'
              : 'Your email is verified. Vendor operations remain locked until FoodMitra approves this business.'}
          </Text>
          {!!vendor?.rejectionReason && (
            <View style={styles.reason}>
              <Text style={styles.reasonLabel}>Review note</Text>
              <Text style={styles.reasonText}>{vendor.rejectionReason}</Text>
            </View>
          )}
          <Text style={styles.section}>Submitted documents</Text>
          {Object.entries(documentLabels).map(([field, label]) => (
            <View key={field} style={styles.documentRow}>
              <View style={styles.documentLabelRow}>
                <Ionicons
                  name={documents[field] ? 'checkmark-circle' : 'ellipse-outline'}
                  size={17}
                  color={documents[field] ? colors.success : colors.textTertiary}
                />
                <Text style={styles.documentName}>{label}</Text>
              </View>
              <Text style={[
                styles.documentStatus,
                documents[field] ? styles.submitted : styles.notSubmitted,
              ]}>
                {documents[field] ? 'Submitted' : 'Not submitted'}
              </Text>
            </View>
          ))}
          {!!error && (
            <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
          )}
          <AppButton
            title="Refresh status"
            icon="refresh-outline"
            loading={refreshing}
            onPress={refresh}
            style={styles.button}
          />
          <TouchableOpacity style={styles.signOut} onPress={signOut} accessibilityRole="button">
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </Surface>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flexGrow: 1, justifyContent: 'center', padding: spacing.lg},
  content: {alignSelf: 'center', maxWidth: 580, width: '100%'},
  brandRow: {alignItems: 'center', flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', marginBottom: spacing.lg},
  brandMark: {
    alignItems: 'center',
    backgroundColor: colors.brand,
    borderRadius: radii.md,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  brand: {color: colors.text, fontSize: 18, fontWeight: '900'},
  brandAccent: {color: colors.brand},
  card: {padding: spacing.xl},
  statusIcon: {alignItems: 'center', borderRadius: radii.xl, height: 58, justifyContent: 'center', width: 58},
  eyebrow: {fontSize: 10, fontWeight: '900', letterSpacing: 1, marginTop: spacing.lg, textTransform: 'uppercase'},
  title: {color: colors.text, fontSize: 23, fontWeight: '900', marginTop: spacing.xs},
  message: {color: colors.textSecondary, lineHeight: 20, marginTop: spacing.sm},
  reason: {backgroundColor: colors.dangerSoft, borderRadius: radii.sm, marginTop: spacing.md, padding: spacing.md},
  reasonLabel: {color: colors.danger, fontSize: 11, fontWeight: '900', marginBottom: spacing.xxs},
  reasonText: {color: colors.danger, lineHeight: 18},
  section: {color: colors.text, fontWeight: '900', marginBottom: spacing.xs, marginTop: spacing.xl},
  documentRow: {alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm},
  documentLabelRow: {alignItems: 'center', flexDirection: 'row', flex: 1, gap: spacing.xs},
  documentName: {color: colors.textSecondary, flex: 1, fontSize: 12},
  documentStatus: {fontSize: 11, fontWeight: '700', marginLeft: spacing.xs},
  submitted: {color: colors.success},
  notSubmitted: {color: colors.textTertiary},
  error: {color: colors.danger, fontSize: 12, marginTop: spacing.md},
  button: {marginTop: spacing.lg},
  signOut: {alignItems: 'center', padding: spacing.md},
  signOutText: {color: colors.textSecondary, fontWeight: '800'},
});
