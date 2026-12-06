import React, {useEffect, useState} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useAuth} from '../../auth/AuthContext';
import {vendorAuthApi} from '../../api/vendorApi';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

export default function RegistrationVerificationScreen({route}: any) {
  const email = String(route.params?.email || '');
  const {acceptSession} = useAuth();
  const [otp, setOtp] = useState('');
  const [seconds, setSeconds] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => setSeconds(value => Math.max(value - 1, 0)), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const verify = async () => {
    if (otp.length !== 6) {
      setError('Enter the 6-digit email verification code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await vendorAuthApi.verifyRegistrationEmail(email.trim().toLowerCase(), otp);
      if (!result?.token || !result?.vendor) {
        throw new Error('Email verification did not return a vendor session.');
      }
      setSuccess('Email verified. Your vendor profile remains pending approval.');
      await acceptSession(result.token, result.vendor);
    } catch (verifyError: any) {
      setError(verifyError?.message || 'Unable to verify this code.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (seconds > 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      await vendorAuthApi.resendRegistrationOtp(email.trim().toLowerCase());
      setOtp('');
      setSeconds(60);
      setSuccess('A new verification code was sent.');
    } catch (resendError: any) {
      setError(resendError?.message || 'Unable to resend the verification code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.content}>
        <Surface style={styles.card}>
          <View style={styles.mark}>
            <Ionicons name="mail-open-outline" size={27} color={colors.brand} />
          </View>
          <Text style={styles.eyebrow}>One more step</Text>
          <Text style={styles.title}>Verify your email</Text>
          <Text style={styles.subtitle}>Enter the 6-digit code sent to</Text>
          <Text style={styles.email}>{email}</Text>
          <AppInput
            inputStyle={styles.otp}
            value={otp}
            onChangeText={value => {setOtp(value.replace(/\D/g, '').slice(0, 6)); setError('');}}
            keyboardType="number-pad"
            maxLength={6}
            textContentType="oneTimeCode"
            accessibilityLabel="Email verification code"
            placeholder="000000"
            autoFocus
            containerStyle={styles.otpField}
          />
          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
              <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
            </View>
          )}
          {!!success && (
            <View style={styles.successBox}>
              <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
              <Text style={styles.success}>{success}</Text>
            </View>
          )}
          <AppButton
            title="Verify email"
            icon="checkmark"
            loading={busy}
            onPress={verify}
            style={styles.button}
          />
          <TouchableOpacity style={styles.resend} disabled={seconds > 0 || busy} onPress={resend}>
            <Text style={[styles.resendText, seconds > 0 && styles.resendDisabled]}>
              {seconds ? `Resend code in ${seconds}s` : 'Resend verification code'}
            </Text>
          </TouchableOpacity>
          <View style={styles.securityBox}>
            <Ionicons name="shield-checkmark-outline" size={17} color={colors.textTertiary} />
            <Text style={styles.security}>
              Never share your verification code. Email verification does not bypass FoodMitra approval.
            </Text>
          </View>
        </Surface>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, justifyContent: 'center', padding: spacing.lg},
  content: {alignSelf: 'center', maxWidth: 480, width: '100%'},
  card: {alignItems: 'center', padding: spacing.xl},
  mark: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radii.xl,
    height: 58,
    justifyContent: 'center',
    width: 58,
  },
  eyebrow: {color: colors.brand, fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginTop: spacing.md, textTransform: 'uppercase'},
  title: {color: colors.text, fontSize: 23, fontWeight: '900', marginTop: spacing.xs, textAlign: 'center'},
  subtitle: {color: colors.textSecondary, marginTop: spacing.md, textAlign: 'center'},
  email: {color: colors.text, fontWeight: '800', marginTop: 3, textAlign: 'center'},
  otpField: {alignSelf: 'stretch', marginTop: spacing.lg},
  otp: {fontSize: 23, fontWeight: '900', letterSpacing: 8, textAlign: 'center'},
  errorBox: {
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.sm,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  error: {color: colors.danger, flex: 1, fontSize: 12, lineHeight: 18},
  successBox: {
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    backgroundColor: colors.successSoft,
    borderRadius: radii.sm,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  success: {color: colors.success, flex: 1, fontSize: 12, lineHeight: 18},
  button: {alignSelf: 'stretch', marginTop: spacing.lg},
  resend: {alignItems: 'center', paddingVertical: spacing.md},
  resendText: {color: colors.brand, fontWeight: '800'},
  resendDisabled: {color: colors.textTertiary},
  securityBox: {alignItems: 'flex-start', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs},
  security: {color: colors.textSecondary, flex: 1, fontSize: 11, lineHeight: 16, textAlign: 'center'},
});
