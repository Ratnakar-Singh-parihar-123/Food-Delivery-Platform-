import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import AppLogo from '../../components/AppLogo';
import { riderSendOtp } from '../../api/riderApi';
import {
  isDevelopmentOtpEnabled,
  isSixDigitOtp,
} from '../../utils/developmentOtp';
import { riderTheme } from '../../theme/riderTheme';

const COLORS = {
  primary: riderTheme.primary,
  primaryDark: riderTheme.primaryDark,
  primaryLight: riderTheme.primaryLight,
  primarySoft: '#FFF0EA',
  primaryBorder: '#FFD6C4',
  title: riderTheme.title,
  text: riderTheme.text,
  muted: riderTheme.muted,
  lightMuted: '#94A3B8',
  border: riderTheme.border,
  inputBg: '#F8FAFC',
  danger: riderTheme.danger,
  dangerBg: '#FEF2F2',
  success: riderTheme.success,
  white: riderTheme.surface || '#FFFFFF',
};

export default function RiderPhoneLoginScreen({ navigation }) {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const inputRef = useRef(null);
  const scrollViewRef = useRef(null);

  // ── Animations ──
  const screenOpacity = useRef(new Animated.Value(0)).current;
  const screenTranslateY = useRef(new Animated.Value(20)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const errorShake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(screenTranslateY, {
        toValue: 0,
        damping: 18,
        stiffness: 140,
        useNativeDriver: true,
      }),
    ]).start();
  }, [screenOpacity, screenTranslateY]);

  // ── Keyboard Show/Hide Listener ──
  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      }, 80);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (error) {
      errorShake.setValue(0);
      Animated.sequence([
        Animated.timing(errorShake, {
          toValue: 8,
          duration: 60,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: -8,
          duration: 60,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: 5,
          duration: 60,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: -5,
          duration: 60,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: 0,
          duration: 60,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [error, errorShake]);

  const handlePhoneChange = value => {
    const cleaned = value.replace(/[^0-9]/g, '');
    setPhone(cleaned.slice(0, 10));
    if (error) setError('');
  };

  const handleContinue = async () => {
    const trimmedPhone = phone.trim();
    if (trimmedPhone.length !== 10) {
      setError('Please enter a valid 10‑digit mobile number.');
      inputRef.current?.focus();
      return;
    }
    try {
      Keyboard.dismiss();
      setLoading(true);
      setError('');
      const response = await riderSendOtp({ phone: trimmedPhone });
      const responseData = response?.data || {};
      const riderId = responseData.riderId || response.riderId;
      if (!riderId) {
        throw new Error('Invalid server response – riderId missing.');
      }
      const developmentOtp = isDevelopmentOtpEnabled()
        ? responseData.otp
        : null;
      const developmentOtpExpiresAt = isDevelopmentOtpEnabled()
        ? responseData.otpExpiresAt
        : null;

      navigation.navigate('RiderOtpVerification', {
        phoneNumber: trimmedPhone,
        riderId,
        ...(isSixDigitOtp(developmentOtp) && developmentOtpExpiresAt
          ? { developmentOtp, developmentOtpExpiresAt }
          : {}),
      });
    } catch (err) {
      const status = err.response?.status;
      const message =
        err.response?.data?.message ||
        (status === 429
          ? 'Too many OTP requests. Please wait before trying again.'
          : err.message || 'Failed to send OTP. Please try again.');
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handlePressIn = () => {
    Animated.spring(buttonScale, {
      toValue: 0.96,
      friction: 6,
      tension: 180,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(buttonScale, {
      toValue: 1,
      friction: 5,
      tension: 150,
      useNativeDriver: true,
    }).start();
  };

  const isValid = phone.length === 10;

  return (
    <LinearGradient
      colors={['#FFFFFF', '#FFF8F4', '#FFF2EB']}
      style={styles.gradientBackground}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <ScrollView
              ref={scrollViewRef}
              contentContainerStyle={[
                styles.scrollContent,
                keyboardVisible && styles.scrollContentKeyboard,
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              bounces={false}
            >
              <Animated.View
                style={[
                  styles.container,
                  {
                    opacity: screenOpacity,
                    transform: [{ translateY: screenTranslateY }],
                  },
                ]}
              >
                {/* ── TOP BAR ── */}
                <View style={styles.topBar}>
                  <Pressable
                    onPress={() => navigation.goBack()}
                    style={({ pressed }) => [
                      styles.backButton,
                      pressed && styles.backButtonPressed,
                    ]}
                    accessibilityLabel="Go back"
                  >
                    <Ionicons
                      name="arrow-back"
                      size={21}
                      color={COLORS.title}
                    />
                  </Pressable>

                  <View style={styles.stepPill}>
                    <Text style={styles.stepPillText}>STEP 1 OF 2</Text>
                  </View>
                </View>

                {/* ── HERO SECTION (Keyboard khulne par compact ho jayega) ── */}
                <View
                  style={[
                    styles.heroSection,
                    keyboardVisible && styles.heroSectionCompact,
                  ]}
                >
                  {!keyboardVisible && (
                    <View style={styles.logoWrapper}>
                      <AppLogo
                        size={76}
                        showName
                        brandLetters={[
                          'F',
                          'o',
                          'o',
                          'd',
                          'M',
                          'i',
                          't',
                          'r',
                          'a',
                        ]}
                        showTagline={false}
                        textColor={COLORS.title}
                        highlightColor={COLORS.primary}
                        underlineColor={COLORS.primary}
                        showGlow={false}
                      />
                    </View>
                  )}

                  <Text
                    style={[
                      styles.heading,
                      keyboardVisible && styles.headingCompact,
                    ]}
                  >
                    Enter your mobile number
                  </Text>
                  <Text style={styles.subHeading}>
                    We’ll send a 6‑digit OTP via SMS to verify your rider
                    account
                  </Text>
                </View>

                {/* ── FORM CARD (Hamesha keyboard ke upar visible) ── */}
                <View
                  style={[
                    styles.formCard,
                    keyboardVisible && styles.formCardCompact,
                  ]}
                >
                  <Text style={styles.label}>MOBILE NUMBER</Text>

                  <Animated.View
                    style={[
                      styles.inputWrapper,
                      isFocused && styles.inputWrapperFocused,
                      error && styles.inputWrapperError,
                      { transform: [{ translateX: errorShake }] },
                    ]}
                  >
                    <View style={styles.countryCodeBadge}>
                      <Text style={styles.flag}>🇮🇳</Text>
                      <Text style={styles.countryCodeText}>+91</Text>
                    </View>

                    <View style={styles.verticalDivider} />

                    <TextInput
                      ref={inputRef}
                      value={phone}
                      onChangeText={handlePhoneChange}
                      placeholder="00000 00000"
                      placeholderTextColor={COLORS.lightMuted}
                      keyboardType="number-pad"
                      maxLength={10}
                      returnKeyType="done"
                      onSubmitEditing={handleContinue}
                      style={styles.input}
                      selectionColor={COLORS.primary}
                      editable={!loading}
                      onFocus={() => setIsFocused(true)}
                      onBlur={() => setIsFocused(false)}
                      accessibilityLabel="Phone number input"
                    />

                    {isValid && !loading ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={22}
                        color={COLORS.success}
                      />
                    ) : phone.length > 0 && !loading ? (
                      <Pressable
                        onPress={() => {
                          setPhone('');
                          setError('');
                        }}
                        hitSlop={10}
                      >
                        <Ionicons
                          name="close-circle"
                          size={20}
                          color={COLORS.lightMuted}
                        />
                      </Pressable>
                    ) : null}
                  </Animated.View>

                  {error ? (
                    <View style={styles.errorWrapper}>
                      <Ionicons
                        name="alert-circle"
                        size={15}
                        color={COLORS.danger}
                      />
                      <Text style={styles.errorText}>{error}</Text>
                    </View>
                  ) : (
                    <View style={styles.helperRow}>
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={14}
                        color={COLORS.muted}
                      />
                      <Text style={styles.helperText}>
                        Your number is safe and encrypted
                      </Text>
                    </View>
                  )}

                  {/* CTA Button */}
                  <Animated.View
                    style={{ transform: [{ scale: buttonScale }] }}
                  >
                    <Pressable
                      onPress={handleContinue}
                      onPressIn={handlePressIn}
                      onPressOut={handlePressOut}
                      disabled={loading || !isValid}
                      style={[
                        styles.buttonTouchArea,
                        (!isValid || loading) && styles.disabledButtonState,
                      ]}
                      accessibilityLabel="Get OTP"
                    >
                      <LinearGradient
                        colors={
                          isValid
                            ? [COLORS.primary, COLORS.primaryDark]
                            : ['#CBD5E1', '#CBD5E1']
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.continueButton}
                      >
                        {loading ? (
                          <ActivityIndicator color="#FFF" size="small" />
                        ) : (
                          <View style={styles.buttonContent}>
                            <Text style={styles.continueButtonText}>
                              Get OTP
                            </Text>
                            <View
                              style={[
                                styles.arrowCircle,
                                !isValid && {
                                  backgroundColor: 'rgba(255,255,255,0.6)',
                                },
                              ]}
                            >
                              <Ionicons
                                name="arrow-forward"
                                size={17}
                                color={isValid ? COLORS.primary : '#94A3B8'}
                              />
                            </View>
                          </View>
                        )}
                      </LinearGradient>
                    </Pressable>
                  </Animated.View>
                </View>

                {/* ── FOOTER (Keyboard open hone par hide taaki space bache) ── */}
                {!keyboardVisible && (
                  <View style={styles.footer}>
                    <Ionicons
                      name="lock-closed-outline"
                      size={13}
                      color={COLORS.muted}
                      style={{ marginRight: 5, marginTop: 1 }}
                    />
                    <Text style={styles.termsText}>
                      By continuing, you agree to our{' '}
                      <Text style={styles.termsLink}>Terms of Service</Text> &{' '}
                      <Text style={styles.termsLink}>Privacy Policy</Text>
                    </Text>
                  </View>
                )}
              </Animated.View>
            </ScrollView>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

// ─── Styles ──────────────────────────────────────────────────
const styles = StyleSheet.create({
  gradientBackground: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingBottom: 24,
  },
  scrollContentKeyboard: {
    paddingBottom: 32,
  },
  container: {
    flex: 1,
  },

  /* Top Bar */
  topBar: {
    paddingTop: Platform.OS === 'ios' ? 8 : 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
      },
      android: { elevation: 2 },
    }),
  },
  backButtonPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.95 }],
  },
  stepPill: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
  },
  stepPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 1,
  },

  /* Hero Section */
  heroSection: {
    alignItems: 'center',
    marginTop: 22,
    paddingHorizontal: 8,
  },
  heroSectionCompact: {
    alignItems: 'flex-start',
    marginTop: 18,
    paddingHorizontal: 2,
  },
  logoWrapper: {
    marginBottom: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.title,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  headingCompact: {
    fontSize: 22,
    textAlign: 'left',
  },
  subHeading: {
    marginTop: 6,
    fontSize: 13.5,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 20,
    fontWeight: '500',
  },

  /* Form Card */
  formCard: {
    backgroundColor: COLORS.white,
    borderRadius: 24,
    padding: 20,
    marginTop: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.06,
        shadowRadius: 20,
      },
      android: { elevation: 4 },
    }),
  },
  formCardCompact: {
    marginTop: 18,
    padding: 18,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.muted,
    marginBottom: 10,
    letterSpacing: 1.1,
  },
  inputWrapper: {
    height: 58,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.inputBg,
  },
  inputWrapperFocused: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
  },
  inputWrapperError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
  },
  countryCodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flag: {
    marginRight: 6,
    fontSize: 19,
  },
  countryCodeText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.title,
  },
  verticalDivider: {
    width: 1,
    height: 26,
    marginHorizontal: 12,
    backgroundColor: COLORS.border,
  },
  input: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.title,
    paddingVertical: 0,
    letterSpacing: 1.4,
  },
  helperRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  helperText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  errorWrapper: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },

  /* Button */
  buttonTouchArea: {
    marginTop: 22,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 5,
  },
  disabledButtonState: {
    shadowOpacity: 0,
    elevation: 0,
  },
  continueButton: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    paddingHorizontal: 16,
  },
  buttonContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  continueButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  arrowCircle: {
    position: 'absolute',
    right: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Footer */
  footer: {
    marginTop: 'auto',
    paddingTop: 28,
    paddingBottom: Platform.OS === 'ios' ? 4 : 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  termsText: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 18,
    fontWeight: '500',
  },
  termsLink: {
    color: COLORS.primary,
    fontWeight: '700',
  },
});
