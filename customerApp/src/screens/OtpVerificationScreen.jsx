import AppText from '../components/common/AppText';
import AppTextInput from '../components/common/AppTextInput';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';
import { getAuth, signInWithPhoneNumber } from '@react-native-firebase/auth';
import { phoneLogin } from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';

const OTP_LENGTH = 6;
const SUCCESS_GREEN = '#22C55E';
const BRAND = '#ff7300';

export default function OtpVerificationScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const phoneNumber = route.params?.phoneNumber;

  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(''));
  const [status, setStatus] = useState('idle'); // idle | verifying | success | error
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(30);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [confirmationSession, setConfirmationSession] = useState(
    route.params?.confirmation || null,
  );
  const [isResending, setIsResending] = useState(false);

  const inputRefs = useRef([]);
  const submittingRef = useRef(false);

  // ── Animations ──
  const screenOpacity = useRef(new Animated.Value(0)).current;
  const screenTranslateY = useRef(new Animated.Value(14)).current;
  const shakeX = useRef(new Animated.Value(0)).current;
  const successScale = useRef(new Animated.Value(0.4)).current;
  const successOpacity = useRef(new Animated.Value(0)).current;
  const successBgOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(screenTranslateY, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [screenOpacity, screenTranslateY]);

  // Resend timer
  useEffect(() => {
    if (seconds <= 0) return;
    const t = setInterval(() => setSeconds(s => s - 1), 1000);
    return () => clearInterval(t);
  }, [seconds]);

  const shakeError = () => {
    Animated.sequence([
      Animated.timing(shakeX, {
        toValue: 10,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: -10,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: 8,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: -8,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: 0,
        duration: 55,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const showSuccess = () => {
    Animated.parallel([
      Animated.spring(successScale, {
        toValue: 1,
        tension: 65,
        friction: 6,
        useNativeDriver: true,
      }),
      Animated.timing(successOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(successBgOpacity, {
        toValue: 0.12,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleVerifyOtp = async code => {
    if (submittingRef.current) return;
    const finalCode = code || otp.join('');

    if (finalCode.length !== OTP_LENGTH) {
      setError('Please enter complete 6-digit OTP');
      setStatus('error');
      shakeError();
      return;
    }
    if (!confirmationSession) {
      setError('OTP session expired. Please try again.');
      setStatus('error');
      shakeError();
      return;
    }

    try {
      submittingRef.current = true;
      setStatus('verifying');
      setError('');

      const userCredential = await confirmationSession.confirm(finalCode);
      const idToken = await userCredential.user.getIdToken();
      const response = await phoneLogin(idToken);

      setStatus('success');
      showSuccess();

      setTimeout(() => {
        if (response.data.profileCompleted) {
          navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
        } else {
          navigation.reset({ index: 0, routes: [{ name: 'CustomerProfile' }] });
        }
      }, 1300);
    } catch (err) {
      console.log('OTP Verify Error:', err);
      setError(err?.message || 'Invalid OTP. Please try again.');
      setStatus('error');
      shakeError();
    } finally {
      submittingRef.current = false;
    }
  };

  const handleOtpChange = (value, index) => {
    const cleaned = value.replace(/[^0-9]/g, '');
    setError('');
    if (status === 'error') setStatus('idle');

    // Paste / SMS auto-fill
    if (cleaned.length > 1) {
      const digits = cleaned.slice(0, OTP_LENGTH).split('');
      const nextOtp = Array(OTP_LENGTH).fill('');
      digits.forEach((d, i) => {
        nextOtp[i] = d;
      });
      setOtp(nextOtp);
      const finalIndex = Math.min(digits.length, OTP_LENGTH - 1);
      inputRefs.current[finalIndex]?.focus();
      if (nextOtp.join('').length === OTP_LENGTH) {
        setTimeout(() => handleVerifyOtp(nextOtp.join('')), 60);
      }
      return;
    }

    const updated = [...otp];
    updated[index] = cleaned;
    setOtp(updated);

    if (cleaned && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (updated.join('').length === OTP_LENGTH) {
      setTimeout(() => handleVerifyOtp(updated.join('')), 60);
    }
  };

  const handleKeyPress = (event, index) => {
    if (event.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (seconds > 0 || isResending || submittingRef.current) return;
    try {
      setIsResending(true);
      setError('');
      const nextConfirmation = await signInWithPhoneNumber(
        getAuth(),
        `+91${phoneNumber}`,
      );
      setConfirmationSession(nextConfirmation);
      setOtp(Array(OTP_LENGTH).fill(''));
      setSeconds(30);
      setStatus('idle');
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(err?.message || 'Could not resend the verification code.');
      setStatus('error');
    } finally {
      setIsResending(false);
    }
  };

  const isSuccess = status === 'success';
  const isError = status === 'error';
  const isVerifying = status === 'verifying';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* Soft background gradient */}
      <LinearGradient
        colors={
          isDark
            ? [colors.background, colors.surface || '#111']
            : ['#FFF7EF', '#FFFFFF']
        }
        style={StyleSheet.absoluteFillObject}
      />

      {/* Success green glow overlay */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          { backgroundColor: SUCCESS_GREEN, opacity: successBgOpacity },
        ]}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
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
          {/* ── HEADER ── */}
          <View style={styles.headerRow}>
            {!isSuccess ? (
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                activeOpacity={0.6}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={22} color={colors.title} />
              </TouchableOpacity>
            ) : (
              <View style={styles.backBtn} />
            )}
            <AppText style={styles.headerTitle}>Verify OTP</AppText>
            <View style={styles.backBtn} />
          </View>

          {/* ── ICON ── */}
          <View style={styles.iconWrap}>
            <View
              style={[
                styles.iconCircle,
                isSuccess && styles.iconCircleSuccess,
                isError && styles.iconCircleError,
              ]}
            >
              {isSuccess ? (
                <Animated.View
                  style={{
                    transform: [{ scale: successScale }],
                    opacity: successOpacity,
                  }}
                >
                  <Ionicons name="checkmark" size={34} color="#FFFFFF" />
                </Animated.View>
              ) : isError ? (
                <Ionicons name="close" size={32} color={colors.danger} />
              ) : (
                <Ionicons name="lock-closed" size={26} color={BRAND} />
              )}
            </View>
          </View>

          {/* ── TITLES ── */}
          <AppText style={styles.title}>
            {isSuccess
              ? 'Verified!'
              : isError
              ? 'Wrong OTP'
              : 'Enter verification code'}
          </AppText>

          <AppText style={styles.subtitle}>
            {isSuccess ? 'Taking you in…' : 'We sent a 6-digit code to'}
          </AppText>

          {!isSuccess && (
            <AppText style={styles.phoneNumber}>
              +91 {phoneNumber || ''}
            </AppText>
          )}

          {/* ── OTP BOXES ── */}
          <Animated.View
            style={[styles.otpRow, { transform: [{ translateX: shakeX }] }]}
          >
            {otp.map((digit, index) => {
              const isFocused = focusedIndex === index;
              const filled = digit.length > 0;
              return (
                <AppTextInput
                  key={index}
                  ref={r => {
                    inputRefs.current[index] = r;
                  }}
                  value={digit}
                  onChangeText={v => handleOtpChange(v, index)}
                  onKeyPress={e => handleKeyPress(e, index)}
                  onFocus={() => setFocusedIndex(index)}
                  keyboardType="number-pad"
                  maxLength={1}
                  autoFocus={index === 0}
                  editable={!isVerifying && !isSuccess}
                  selectionColor={BRAND}
                  style={[
                    styles.otpInput,
                    filled && styles.otpInputFilled,
                    isFocused &&
                      !isError &&
                      !isSuccess &&
                      styles.otpInputFocused,
                    isSuccess && styles.otpInputSuccess,
                    isError && styles.otpInputError,
                  ]}
                />
              );
            })}
          </Animated.View>

          {/* ── STATUS AREA (fixed height, no layout jump) ── */}
          <View style={styles.statusArea}>
            {isVerifying && (
              <View style={styles.inlineRow}>
                <ActivityIndicator size="small" color={BRAND} />
                <AppText style={styles.loadingText}>Verifying…</AppText>
              </View>
            )}

            {isError && error ? (
              <View style={styles.inlineRow}>
                <Ionicons name="alert-circle" size={15} color={colors.danger} />
                <AppText style={styles.errorText} numberOfLines={2}>
                  {error}
                </AppText>
              </View>
            ) : null}

            {isSuccess && (
              <View style={styles.inlineRow}>
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={SUCCESS_GREEN}
                />
                <AppText style={styles.successText}>
                  OTP verified successfully
                </AppText>
              </View>
            )}
          </View>

          {/* ── RESEND ── */}
          {!isSuccess && (
            <AppText style={styles.resendText}>
              Didn't receive the code?{' '}
              <AppText
                onPress={handleResend}
                style={[
                  styles.resendLink,
                  seconds > 0 && styles.resendLinkDisabled,
                ]}
              >
                {isResending
                  ? 'Sending...'
                  : seconds > 0
                  ? `Resend in ${seconds}s`
                  : 'Resend'}
              </AppText>
            </AppText>
          )}

          <View style={{ flex: 1 }} />

          {/* ── FOOTER ── */}
          {!isSuccess && (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              activeOpacity={0.6}
              style={styles.footerBtn}
            >
              <AppText style={styles.footerText}>Change number</AppText>
            </TouchableOpacity>
          )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────
const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      flexGrow: 1,
    },
    container: {
      flexGrow: 1,
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: 24,
    },

    // HEADER
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
    },
    backBtn: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.title,
      letterSpacing: 0.1,
    },

    // ICON
    iconWrap: {
      alignItems: 'center',
      marginTop: 32,
    },
    iconCircle: {
      width: 84,
      height: 84,
      borderRadius: 42,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isDark ? 'rgba(255,115,0,0.14)' : '#FFF1E5',
      borderWidth: 1.5,
      borderColor: isDark ? 'rgba(255,115,0,0.35)' : 'rgba(255,115,0,0.25)',
    },
    iconCircleSuccess: {
      backgroundColor: SUCCESS_GREEN,
      borderColor: SUCCESS_GREEN,
      shadowColor: SUCCESS_GREEN,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.45,
      shadowRadius: 14,
      elevation: 8,
    },
    iconCircleError: {
      backgroundColor: isDark ? 'rgba(239,68,68,0.14)' : '#FFF0F0',
      borderColor: isDark ? 'rgba(239,68,68,0.4)' : 'rgba(239,68,68,0.3)',
    },

    // TITLES
    title: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.title,
      textAlign: 'center',
      marginTop: 22,
      letterSpacing: -0.2,
    },
    subtitle: {
      fontSize: 14.5,
      fontWeight: '500',
      color: colors.text,
      textAlign: 'center',
      marginTop: 10,
    },
    phoneNumber: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.title,
      textAlign: 'center',
      marginTop: 6,
      letterSpacing: 0.3,
    },

    // OTP BOXES
    otpRow: {
      width: '100%',
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 38,
    },
    otpInput: {
      flex: 1,
      height: 62,
      marginHorizontal: 3,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.18)' : '#E5E5E5',
      backgroundColor: isDark ? colors.surface : '#FFFFFF',
      color: colors.title,
      fontSize: 22,
      fontWeight: '800',
      textAlign: 'center',
      paddingVertical: 0,
    },
    otpInputFilled: {
      borderColor: isDark ? 'rgba(255,255,255,0.4)' : '#C8C8C8',
    },
    otpInputFocused: {
      borderColor: BRAND,
      borderWidth: 2,
    },
    otpInputSuccess: {
      borderColor: SUCCESS_GREEN,
      borderWidth: 2,
      backgroundColor: isDark ? 'rgba(34,197,94,0.12)' : '#F0FDF4',
      color: SUCCESS_GREEN,
    },
    otpInputError: {
      borderColor: colors.danger,
      borderWidth: 2,
      backgroundColor: isDark ? 'rgba(239,68,68,0.1)' : '#FFF5F5',
    },

    // STATUS AREA
    statusArea: {
      minHeight: 40,
      marginTop: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inlineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
    },
    loadingText: {
      fontSize: 13,
      fontWeight: '600',
      color: BRAND,
    },
    errorText: {
      color: colors.danger,
      fontSize: 13,
      fontWeight: '600',
      flexShrink: 1,
      textAlign: 'center',
    },
    successText: {
      color: SUCCESS_GREEN,
      fontSize: 13,
      fontWeight: '700',
    },

    // RESEND
    resendText: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.text,
      textAlign: 'center',
      marginTop: 6,
    },
    resendLink: {
      color: BRAND,
      fontWeight: '800',
    },
    resendLinkDisabled: {
      color: colors.muted,
      fontWeight: '600',
    },

    // FOOTER
    footerBtn: {
      paddingVertical: 14,
      alignItems: 'center',
    },
    footerText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title,
      textDecorationLine: 'underline',
    },
  });
