import React, {useState} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {vendorAuthApi} from '../../api/vendorApi';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

type RecoveryStage = 'email' | 'otp' | 'password';

export default function PasswordRecoveryScreen({navigation}: any) {
  const [stage, setStage] = useState<RecoveryStage>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const run = async (operation: () => Promise<unknown>, success: () => void) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await operation();
      success();
    } catch (err: any) {
      setError(err?.message || 'Unable to continue password recovery.');
    } finally {
      setBusy(false);
    }
  };

  const requestOtp = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid vendor email address.');
      return;
    }
    run(
      () => vendorAuthApi.requestPasswordReset(email.trim()),
      () => {
        setStage('otp');
        setNotice('If an account exists for this email, a reset code has been sent.');
      },
    );
  };

  const verifyOtp = () => {
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the 6-digit reset code.');
      return;
    }
    run(
      () => vendorAuthApi.verifyPasswordResetOtp(email.trim(), otp),
      () => {
        setStage('password');
        setNotice('Code verified. Choose a new password.');
      },
    );
  };

  const resetPassword = () => {
    if (password.length < 8) {
      setError('Use at least 8 characters for the new password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    run(
      () => vendorAuthApi.resetPassword(email.trim(), password, confirmPassword),
      () => {
        setNotice('Password reset. Sign in with your new password.');
        navigation.replace('Login');
      },
    );
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <ScreenHeader
            title="Reset password"
            subtitle="Verify your email before choosing a new password."
            icon="key-outline"
            onBack={() => navigation.goBack()}
            style={styles.header}
          />
          <Surface style={styles.card}>
            <View style={styles.stepHeader}>
              <Text style={styles.step}>
                STEP {stage === 'email' ? '1' : stage === 'otp' ? '2' : '3'} OF 3
              </Text>
              <View style={styles.progressRow}>
                {[0, 1, 2].map(index => (
                  <View
                    key={index}
                    style={[
                      styles.progressSegment,
                      index <= (stage === 'email' ? 0 : stage === 'otp' ? 1 : 2) &&
                        styles.progressActive,
                    ]}
                  />
                ))}
              </View>
            </View>
            <AppInput
              label="Vendor email"
              icon="mail-outline"
              value={email}
              onChangeText={setEmail}
              editable={stage === 'email'}
              placeholder="vendor@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              containerStyle={styles.field}
            />
            {stage === 'otp' && (
              <AppInput
                label="6-digit reset code"
                icon="shield-checkmark-outline"
                value={otp}
                onChangeText={value => setOtp(value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter code"
                keyboardType="number-pad"
                maxLength={6}
                containerStyle={styles.field}
              />
            )}
            {stage === 'password' && (
              <>
                <AppInput
                  label="New password"
                  icon="lock-closed-outline"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  secureTextEntry
                  autoComplete="new-password"
                  containerStyle={styles.field}
                />
                <AppInput
                  label="Confirm new password"
                  icon="lock-closed-outline"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Repeat new password"
                  secureTextEntry
                  autoComplete="new-password"
                  containerStyle={styles.field}
                />
              </>
            )}
            {!!notice && (
              <View style={styles.noticeBox}>
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
                <Text style={styles.notice}>{notice}</Text>
              </View>
            )}
            {!!error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
              </View>
            )}
            <AppButton
              title={stage === 'email' ? 'Send reset code' : stage === 'otp' ? 'Verify code' : 'Reset password'}
              icon={stage === 'password' ? 'checkmark' : 'arrow-forward'}
              onPress={stage === 'email' ? requestOtp : stage === 'otp' ? verifyOtp : resetPassword}
              loading={busy}
              style={styles.button}
            />
            {stage !== 'email' && (
              <TouchableOpacity
                disabled={busy}
                onPress={() => {setStage('email'); setOtp(''); setError(''); setNotice('');}}
                accessibilityRole="button">
                <Text style={styles.changeEmail}>Use a different email</Text>
              </TouchableOpacity>
            )}
          </Surface>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1},
  content: {flexGrow: 1, justifyContent: 'center', padding: spacing.lg},
  inner: {alignSelf: 'center', maxWidth: 500, width: '100%'},
  header: {marginBottom: spacing.md},
  card: {padding: spacing.xl},
  stepHeader: {marginBottom: spacing.md},
  step: {color: colors.brand, fontSize: 10, fontWeight: '900', letterSpacing: 1.4},
  progressRow: {flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm},
  progressSegment: {backgroundColor: colors.surfaceMuted, borderRadius: radii.pill, flex: 1, height: 5},
  progressActive: {backgroundColor: colors.brand},
  field: {marginBottom: spacing.md},
  noticeBox: {
    alignItems: 'flex-start',
    backgroundColor: colors.successSoft,
    borderRadius: radii.sm,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
    padding: spacing.sm,
  },
  notice: {color: colors.success, flex: 1, fontSize: 12, lineHeight: 18},
  errorBox: {
    alignItems: 'flex-start',
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.sm,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
    padding: spacing.sm,
  },
  error: {color: colors.danger, flex: 1, fontSize: 12, lineHeight: 18},
  button: {marginTop: spacing.lg},
  changeEmail: {color: colors.brand, fontSize: 13, fontWeight: '800', paddingVertical: spacing.md, textAlign: 'center'},
});
