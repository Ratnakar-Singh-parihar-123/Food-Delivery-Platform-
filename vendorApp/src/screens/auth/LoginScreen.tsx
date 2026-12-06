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
import {useAuth} from '../../auth/AuthContext';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

export default function LoginScreen({navigation}: any) {
  const {login} = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!email.trim() || !password) {
      setError('Enter your vendor email and password');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await login(email.trim(), password);
    } catch (err: any) {
      setError(err?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Ionicons name="restaurant" size={30} color={colors.white} />
            </View>
            <View style={styles.brandPill}>
              <View style={styles.brandDot} />
              <Text style={styles.brandPillText}>VENDOR PARTNER</Text>
            </View>
            <Text style={styles.title}>Welcome to FoodMitra</Text>
            <Text style={styles.subtitle}>Your business, beautifully managed.</Text>
          </View>
          <Surface style={styles.form}>
            <Text style={styles.formTitle}>Sign in to your account</Text>
            <Text style={styles.formSubtitle}>Use your registered vendor credentials.</Text>
            <AppInput
              containerStyle={styles.field}
              label="Email address"
              icon="mail-outline"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              placeholder="vendor@example.com"
              returnKeyType="next"
            />
            <AppInput
              containerStyle={styles.field}
              label="Password"
              icon="lock-closed-outline"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              placeholder="Enter your password"
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            {!!error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
              </View>
            )}
            <AppButton
              title="Sign in"
              icon="arrow-forward"
              onPress={submit}
              loading={loading}
              style={styles.submit}
            />
            <TouchableOpacity
              style={styles.forgot}
              onPress={() => navigation.navigate('PasswordRecovery')}
              accessibilityRole="button">
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>
          </Surface>
          <TouchableOpacity
            style={styles.register}
            onPress={() => navigation.navigate('VendorRegistration')}
            accessibilityRole="button">
            <Text style={styles.registerHint}>New to FoodMitra?</Text>
            <Text style={styles.registerText}> Register your business</Text>
          </TouchableOpacity>
          <View style={styles.secureNote}>
            <Ionicons name="shield-checkmark-outline" size={15} color={colors.textTertiary} />
            <Text style={styles.secureText}>Secure vendor access</Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {backgroundColor: colors.canvas, flex: 1},
  content: {flexGrow: 1, justifyContent: 'center', padding: spacing.lg},
  inner: {alignSelf: 'center', maxWidth: 460, width: '100%'},
  brand: {alignItems: 'center', marginBottom: spacing.xl},
  brandMark: {
    alignItems: 'center',
    backgroundColor: colors.brand,
    borderRadius: radii.xl,
    elevation: 4,
    height: 66,
    justifyContent: 'center',
    shadowColor: colors.brand,
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.18,
    shadowRadius: 12,
    width: 66,
  },
  brandPill: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radii.pill,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  brandDot: {backgroundColor: colors.brand, borderRadius: 3, height: 6, width: 6},
  brandPillText: {color: colors.brand, fontSize: 10, fontWeight: '900', letterSpacing: 1},
  title: {color: colors.text, fontSize: 25, fontWeight: '900', marginTop: spacing.sm},
  subtitle: {color: colors.textSecondary, fontSize: 14, marginTop: spacing.xs},
  form: {padding: spacing.xl},
  formTitle: {color: colors.text, fontSize: 18, fontWeight: '800'},
  formSubtitle: {color: colors.textSecondary, fontSize: 13, marginBottom: spacing.lg, marginTop: 4},
  field: {marginBottom: spacing.md},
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
  submit: {marginTop: spacing.md},
  forgot: {alignItems: 'center', paddingTop: spacing.md},
  forgotText: {color: colors.brand, fontSize: 13, fontWeight: '800'},
  register: {alignItems: 'center', flexDirection: 'row', justifyContent: 'center', paddingTop: spacing.xl},
  registerHint: {color: colors.textSecondary, fontSize: 13},
  registerText: {color: colors.brand, fontSize: 13, fontWeight: '800'},
  secureNote: {alignItems: 'center', flexDirection: 'row', gap: 5, justifyContent: 'center', marginTop: spacing.xl},
  secureText: {color: colors.textTertiary, fontSize: 11, fontWeight: '600'},
});
