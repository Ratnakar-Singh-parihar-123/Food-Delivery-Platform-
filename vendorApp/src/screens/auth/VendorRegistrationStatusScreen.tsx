import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import RazorpayCheckout from 'react-native-razorpay';
import {useAuth} from '../../auth/AuthContext';
import {vendorAuthApi, vendorRegistrationFeeApi} from '../../api/vendorApi';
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
  const [fee, setFee] = useState<any>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const paymentIdempotencyKey = useRef('');

  useEffect(() => {
    if (!vendor) {
      setRefreshing(true);
      refreshProfile()
        .catch((profileError: any) => setError(profileError?.message || 'Unable to load vendor verification status.'))
        .finally(() => setRefreshing(false));
    }
  }, [refreshProfile, vendor]);

  const loadFeeStatus = useCallback(async () => {
    setFeeLoading(true);
    setError('');
    try {
      const status = await vendorRegistrationFeeApi.status();
      setFee(status);
    } catch (feeError: any) {
      setError(feeError?.message || 'Unable to load registration fee status.');
    } finally {
      setFeeLoading(false);
    }
  }, []);

  useEffect(() => {
    if (vendor) {
      loadFeeStatus();
    }
  }, [loadFeeStatus, vendor]);

  const payRegistrationFee = async () => {
    setFeeLoading(true);
    setError('');
    try {
      if (!paymentIdempotencyKey.current) {
        paymentIdempotencyKey.current = `vendor-fee-${String(vendor?._id)}-${Date.now()}`;
      }
      const result = await vendorRegistrationFeeApi.createPaymentOrder({
        paymentMethod: 'razorpay',
        idempotencyKey: paymentIdempotencyKey.current,
      });
      const payment = result?.payment;
      if (!result?.keyId || !payment?.providerOrderId) {
        throw new Error('The server did not return a provider-confirmed payment order.');
      }
      const callback = await RazorpayCheckout.open({
        key: result.keyId,
        order_id: payment.providerOrderId,
        amount: payment.amountPaise,
        currency: 'INR',
        name: 'FoodMitra',
        description: 'Vendor registration fee',
        theme: {color: colors.brand},
      });
      await vendorRegistrationFeeApi.verifyPayment(String(payment._id), {
        razorpayOrderId: callback.razorpay_order_id,
        razorpayPaymentId: callback.razorpay_payment_id,
        razorpaySignature: callback.razorpay_signature,
      });
      paymentIdempotencyKey.current = '';
      Alert.alert('Payment verified', 'Your registration fee is verified. FoodMitra approval is still required.');
      await loadFeeStatus();
      await refreshProfile();
    } catch (paymentError: any) {
      const cancelled =
        paymentError?.code === 2 ||
        /cancelled|closed/i.test(paymentError?.description || '');
      if (!cancelled) {
        setError(
          paymentError?.description ||
            paymentError?.message ||
            'Registration fee payment was not verified.',
        );
      }
    } finally {
      setFeeLoading(false);
    }
  };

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
  const canPayWithRazorpay =
    fee?.availablePaymentMethods?.includes('razorpay') === true;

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

          <Text style={styles.section}>Registration fee</Text>
          {feeLoading ? (
            <Text style={styles.message}>Checking fee status…</Text>
          ) : fee?.required ? (
            <View style={styles.feeBox}>
              <Text style={styles.feeAmount}>
                ₹{(Number(fee.amountPaise || 0) / 100).toLocaleString('en-IN', {minimumFractionDigits: 2})}
              </Text>
              <Text style={styles.reasonText}>
                Status: {fee.status === 'verified' ? 'Paid and verified' : 'Payment required'}
              </Text>
              {fee.status !== 'verified' && canPayWithRazorpay && (
                <AppButton
                  title="Pay with Razorpay"
                  icon="card-outline"
                  loading={feeLoading}
                  onPress={payRegistrationFee}
                  style={styles.button}
                />
              )}
              {fee.status !== 'verified' && !canPayWithRazorpay && (
                <Text style={styles.error}>
                  Online payment is unavailable right now. Please contact FoodMitra Admin.
                </Text>
              )}
            </View>
          ) : (
            <View style={styles.feeBox}>
              <Text style={styles.reasonText}>
                {fee?.status === 'exempt'
                  ? 'Registration fee waived'
                  : 'No registration fee is required'}
              </Text>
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
  feeBox: {backgroundColor: colors.surfaceMuted, borderRadius: radii.md, marginTop: spacing.sm, padding: spacing.md},
  feeAmount: {color: colors.text, fontSize: 20, fontWeight: '900'},
});
