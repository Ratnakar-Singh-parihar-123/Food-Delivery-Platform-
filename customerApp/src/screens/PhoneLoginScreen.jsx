import AppText from '../components/common/AppText';
import AppTextInput from '../components/common/AppTextInput';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  ImageBackground,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { getAuth, signInWithPhoneNumber } from '@react-native-firebase/auth';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppLogo from '../components/AppLogo';
import { useAppTheme } from '../theme/ThemeContext';
import { normalizeIndianPhoneInput } from '../utils/indianPhone';

const HERO_BG = require('../assets/bg.png');

export default function PhoneLoginScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const heroHeight = Math.min(Math.max(screenHeight * 0.62, 440), 620);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  /* ── Background image load state ── */
  const [bgLoaded, setBgLoaded] = useState(false);

  /* ── Entry animations ── */
  const screenOpacity = useRef(new Animated.Value(0)).current;
  const screenTranslateY = useRef(new Animated.Value(16)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;
  const formTranslateY = useRef(new Animated.Value(120)).current;

  /* ── Interactions ── */
  const buttonScale = useRef(new Animated.Value(1)).current;
  const errorShake = useRef(new Animated.Value(0)).current;

  /* ── Keyboard collapse (hero height) ── */
  const heroHeightAnim = useRef(new Animated.Value(heroHeight)).current;
  const formMarginAnim = useRef(new Animated.Value(-48)).current;
  const formPaddingAnim = useRef(new Animated.Value(20)).current;

  /* ── Ambient ── */
  const logoGlow = useRef(new Animated.Value(0)).current;
  const chipFloat = useRef(new Animated.Value(0)).current;

  const scrollViewRef = useRef(null);

  /* ══════════════════════════════════════════════
     ENTRY SEQUENCE
     ══════════════════════════════════════════════ */
  useEffect(() => {
    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 550,
        useNativeDriver: true,
      }),
      Animated.timing(screenTranslateY, {
        toValue: 0,
        duration: 650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(formOpacity, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(formTranslateY, {
          toValue: 0,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }, 450);

    return () => clearTimeout(timer);
  }, [screenOpacity, screenTranslateY, formOpacity, formTranslateY]);

  /* ── Logo pulse ── */
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(logoGlow, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(logoGlow, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [logoGlow]);

  /* ── Trust chip float ── */
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(chipFloat, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(chipFloat, {
          toValue: 0,
          duration: 2600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [chipFloat]);

  /* ── KEYBOARD HIDE ── */
  useEffect(() => {
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const sub = Keyboard.addListener(hideEvent, () => {
      setIsFocused(false);
    });
    return () => sub.remove();
  }, []);

  /* ── HERO COLLAPSE / RESTORE ── */
  useEffect(() => {
    const easing = Easing.bezier(0.25, 0.1, 0.25, 1);
    Animated.parallel([
      Animated.timing(heroHeightAnim, {
        toValue: isFocused ? 0 : heroHeight,
        duration: 340,
        easing,
        useNativeDriver: false,
      }),
      Animated.timing(formMarginAnim, {
        toValue: isFocused ? 0 : -48,
        duration: 340,
        easing,
        useNativeDriver: false,
      }),
      Animated.timing(formPaddingAnim, {
        toValue: isFocused ? Math.max(insets.top, 24) + 14 : 20,
        duration: 340,
        easing,
        useNativeDriver: false,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      }
    });
  }, [
    isFocused,
    heroHeight,
    insets.top,
    heroHeightAnim,
    formMarginAnim,
    formPaddingAnim,
  ]);

  /* ── Error shake ── */
  useEffect(() => {
    if (error) {
      Animated.sequence([
        Animated.timing(errorShake, {
          toValue: 10,
          duration: 50,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: -10,
          duration: 50,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: 8,
          duration: 50,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: -8,
          duration: 50,
          useNativeDriver: true,
        }),
        Animated.timing(errorShake, {
          toValue: 0,
          duration: 50,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [error, errorShake]);

  const handlePhoneChange = value => {
    setPhoneNumber(normalizeIndianPhoneInput(value));
    if (error) setError('');
  };

  const handleContinue = async () => {
    if (phoneNumber.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    try {
      setLoading(true);
      setError('');
      const auth = getAuth();
      const confirmation = await signInWithPhoneNumber(
        auth,
        '+91' + phoneNumber,
      );
      navigation.navigate('OtpVerification', { phoneNumber, confirmation });
    } catch (err) {
      console.log('Firebase OTP Error:', err);
      setError(err.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const animateButton = pressed => {
    Animated.spring(buttonScale, {
      toValue: pressed ? 0.96 : 1,
      useNativeDriver: true,
    }).start();
  };

  const glowOpacity = logoGlow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.75],
  });
  const glowScale = logoGlow.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.1],
  });
  const chipTranslate = chipFloat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -7],
  });

  const inputValid = phoneNumber.length === 10;
  const buttonDisabled = loading || !inputValid;

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollViewRef}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <Animated.View
            style={{
              opacity: screenOpacity,
              transform: [{ translateY: screenTranslateY }],
            }}
          >
            {/* ══════════════════════════════════════
                HERO
                ══════════════════════════════════════ */}
            <Animated.View
              style={[styles.heroContainer, { height: heroHeightAnim }]}
            >
              {/* Fallback gradient — dikhta hai jab tak image load ho ya fail ho */}
              {!bgLoaded && (
                <LinearGradient
                  colors={['#2A1508', '#1A0F08', '#000000']}
                  style={StyleSheet.absoluteFillObject}
                />
              )}

              <ImageBackground
                source={HERO_BG}
                resizeMode="cover"
                style={StyleSheet.absoluteFillObject}
                onLoad={() => {
                  setBgLoaded(true);
                }}
                onError={e => {
                  console.warn(
                    '❌ HERO IMAGE FAILED:',
                    e?.nativeEvent?.error || 'unknown',
                  );
                }}
              >
                {/* Dark gradient overlay for text readability */}
                <LinearGradient
                  colors={[
                    'rgba(0,0,0,0.94)',
                    'rgba(0,0,0,0.42)',
                    'rgba(0,0,0,0.08)',
                    'rgba(0,0,0,0.96)',
                  ]}
                  locations={[0, 0.35, 0.62, 1]}
                  style={StyleSheet.absoluteFillObject}
                />
                {/* Warm brand tint at bottom */}
                <LinearGradient
                  colors={['transparent', 'rgba(255,92,0,0.22)']}
                  style={StyleSheet.absoluteFillObject}
                />
              </ImageBackground>

              <View
                style={[styles.heroContent, { paddingTop: insets.top + 16 }]}
              >
                <View style={styles.heroBadge}>
                  <View style={styles.badgeDot} />
                  <AppText style={styles.badgeText}>
                    FRESHLY MADE • DELIVERED FAST
                  </AppText>
                </View>

                <View style={styles.logoWrapper}>
                  <Animated.View
                    style={[
                      styles.logoGlow,
                      {
                        backgroundColor: colors.primary,
                        opacity: glowOpacity,
                        transform: [{ scale: glowScale }],
                      },
                    ]}
                  />
                  <LinearGradient
                    colors={[colors.primary, '#FFB86B', colors.primary]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.logoRing}
                  >
                    <View style={styles.logoBadge}>
                      <AppLogo
                        size={86}
                        light
                        showName={false}
                        showTagline={false}
                        autoPlay
                      />
                    </View>
                  </LinearGradient>
                </View>

                <AppText style={styles.heroTitle}>
                  Good Food,{'\n'}Closer To Home
                </AppText>
                <AppText style={styles.heroSubtitle}>
                  Order from your favourite kitchens,{'\n'}delivered hot in
                  minutes.
                </AppText>

                <Animated.View
                  style={[
                    styles.chipRow,
                    { transform: [{ translateY: chipTranslate }] },
                  ]}
                >
                  <View style={styles.trustChip}>
                    <Ionicons name="star" size={12} color="#FFC942" />
                    <AppText style={styles.trustChipText}>4.8 rating</AppText>
                  </View>
                  <View style={styles.trustChip}>
                    <Ionicons name="people" size={12} color="#7DD3FC" />
                    <AppText style={styles.trustChipText}>2M+ orders</AppText>
                  </View>
                  <View style={styles.trustChip}>
                    <Ionicons name="time" size={12} color="#86EFAC" />
                    <AppText style={styles.trustChipText}>30 min avg</AppText>
                  </View>
                </Animated.View>
              </View>
            </Animated.View>

            {/* ══════════════════════════════════════
                FORM SHEET
                ══════════════════════════════════════ */}
            <Animated.View
              style={{
                opacity: formOpacity,
                transform: [{ translateY: formTranslateY }],
              }}
            >
              <Animated.View
                style={[
                  styles.formSection,
                  { marginTop: formMarginAnim, paddingTop: formPaddingAnim },
                ]}
              >
                <LinearGradient
                  colors={[colors.primary, '#FF8A3D']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.dragHandle}
                />

                <AppText style={styles.greeting}>Hey there 👋</AppText>
                <AppText style={styles.formTitle}>Log in or sign up</AppText>
                <AppText style={styles.formSubtitle}>
                  Enter your mobile number to receive a secure verification
                  code.
                </AppText>

                <View style={styles.phoneRow}>
                  <View
                    accessible
                    accessibilityLabel="Country code India, plus 91"
                    style={styles.countryBox}
                  >
                    <AppText style={styles.flag}>🇮🇳</AppText>
                    <AppText style={styles.countryCode}>+91</AppText>
                    <Ionicons
                      name="chevron-down"
                      size={12}
                      color={colors.muted}
                    />
                  </View>

                  <Animated.View
                    style={[
                      styles.phoneInputBox,
                      isFocused && styles.phoneInputBoxFocused,
                      inputValid && !error && styles.phoneInputBoxValid,
                      error && styles.phoneInputBoxError,
                      { transform: [{ translateX: errorShake }] },
                    ]}
                  >
                    <Ionicons
                      name="call-outline"
                      size={18}
                      color={
                        isFocused
                          ? colors.primary
                          : inputValid
                          ? '#22C55E'
                          : colors.subtle
                      }
                    />
                    <AppTextInput
                      value={phoneNumber}
                      onChangeText={handlePhoneChange}
                      onFocus={() => setIsFocused(true)}
                      onBlur={() => setIsFocused(false)}
                      placeholder="Phone Number"
                      placeholderTextColor={colors.subtle}
                      keyboardType="number-pad"
                      maxLength={20}
                      style={styles.phoneInput}
                      selectionColor={colors.primary}
                      editable={!loading}
                      returnKeyType="done"
                      onSubmitEditing={Keyboard.dismiss}
                      autoComplete="tel"
                      textContentType="telephoneNumber"
                    />
                    {phoneNumber.length > 0 && !loading && (
                      <TouchableOpacity
                        onPress={() => setPhoneNumber('')}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons
                          name="close-circle"
                          size={18}
                          color={colors.subtle}
                        />
                      </TouchableOpacity>
                    )}
                  </Animated.View>
                </View>

                <View style={styles.counterRow}>
                  <AppText
                    style={[
                      styles.counterText,
                      inputValid && styles.counterTextValid,
                    ]}
                  >
                    {phoneNumber.length}/10 digits
                  </AppText>
                  {isFocused && !inputValid && (
                    <AppText style={styles.hintText}>
                      Auto-verifies via SMS
                    </AppText>
                  )}
                </View>

                {error ? (
                  <View style={styles.errorWrapper}>
                    <Ionicons
                      name="alert-circle"
                      size={13}
                      color={colors.danger}
                    />
                    <AppText style={styles.errorText}>{error}</AppText>
                  </View>
                ) : null}

                <Animated.View
                  style={{ transform: [{ scale: buttonScale }], marginTop: 22 }}
                >
                  <Pressable
                    onPress={handleContinue}
                    onPressIn={() => animateButton(true)}
                    onPressOut={() => animateButton(false)}
                    disabled={buttonDisabled}
                    style={[
                      styles.continueButton,
                      buttonDisabled &&
                        !loading &&
                        styles.continueButtonDisabled,
                    ]}
                  >
                    <LinearGradient
                      colors={
                        buttonDisabled && !loading
                          ? ['#D1D5DB', '#9CA3AF']
                          : [colors.primary, '#FF8A3D']
                      }
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.continueInner}
                    >
                      {loading ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <AppText style={styles.continueButtonText}>
                            Continue
                          </AppText>
                          <View style={styles.arrowBubble}>
                            <Ionicons
                              name="arrow-forward"
                              size={14}
                              color={
                                buttonDisabled ? '#9CA3AF' : colors.primary
                              }
                            />
                          </View>
                        </>
                      )}
                    </LinearGradient>
                  </Pressable>
                </Animated.View>

                <View style={styles.signInNote}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={14}
                    color={colors.muted}
                  />
                  <AppText style={styles.signInNoteText}>
                    Encrypted &amp; verified by Firebase Auth
                  </AppText>
                </View>

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <AppText style={styles.dividerText}>NEW HERE?</AppText>
                  <View style={styles.dividerLine} />
                </View>

                <AppText style={styles.welcomeText}>
                  Signing up creates an account instantly — no password needed.
                </AppText>

                <AppText style={styles.termsText}>
                  By continuing, you agree to our{' '}
                  <AppText
                    onPress={() =>
                      navigation.navigate('LegalPolicies', {
                        documentName: 'Terms of Service',
                      })
                    }
                    style={styles.termsLink}
                  >
                    Terms
                  </AppText>
                  {', '}
                  <AppText
                    onPress={() =>
                      navigation.navigate('LegalPolicies', {
                        documentName: 'Privacy Policy',
                      })
                    }
                    style={styles.termsLink}
                  >
                    Privacy
                  </AppText>
                  {' and '}
                  <AppText
                    onPress={() =>
                      navigation.navigate('LegalPolicies', {
                        documentName: 'Content Policy',
                      })
                    }
                    style={styles.termsLink}
                  >
                    Content Policy
                  </AppText>
                  .
                </AppText>
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────
const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#000' },
    scrollContent: {
      flexGrow: 1,
      backgroundColor: '#000',
    },

    /* ───── HERO ───── */
    heroContainer: {
      width: '100%',
      overflow: 'hidden',
      backgroundColor: '#1a0f08',
    },
    heroContent: {
      flex: 1,
      paddingHorizontal: 24,
      paddingBottom: 96,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.10)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
      marginBottom: 24,
    },
    badgeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#7CFFB2',
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.6,
      color: 'rgba(255,255,255,0.94)',
    },

    logoWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 28,
    },
    logoGlow: {
      position: 'absolute',
      width: 160,
      height: 160,
      borderRadius: 80,
    },
    logoRing: {
      width: 132,
      height: 132,
      borderRadius: 66,
      padding: 3,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#FF5C00',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.45,
      shadowRadius: 20,
      elevation: 12,
    },
    logoBadge: {
      flex: 1,
      alignSelf: 'stretch',
      borderRadius: 63,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(15,15,15,0.85)',
      overflow: 'hidden',
    },

    heroTitle: {
      fontSize: 34,
      lineHeight: 42,
      fontWeight: '900',
      color: '#FFFFFF',
      textAlign: 'center',
      letterSpacing: 0.2,
      textShadowColor: 'rgba(0,0,0,0.55)',
      textShadowOffset: { width: 0, height: 3 },
      textShadowRadius: 10,
    },
    heroSubtitle: {
      marginTop: 14,
      fontSize: 13.5,
      lineHeight: 20,
      color: 'rgba(255,255,255,0.82)',
      textAlign: 'center',
      fontWeight: '500',
    },
    chipRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 24,
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    trustChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
    },
    trustChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: 'rgba(255,255,255,0.95)',
      letterSpacing: 0.2,
    },

    /* ───── FORM SHEET ───── */
    formSection: {
      backgroundColor: isDark ? colors.background : '#FFFFFF',
      paddingHorizontal: 24,
      paddingBottom: 44,
      borderTopLeftRadius: 36,
      borderTopRightRadius: 36,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -12 },
      shadowOpacity: 0.24,
      shadowRadius: 30,
      elevation: 30,
    },
    dragHandle: {
      alignSelf: 'center',
      width: 48,
      height: 5,
      borderRadius: 3,
      marginBottom: 24,
      opacity: 0.9,
    },
    greeting: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.muted,
      letterSpacing: 0.3,
      marginBottom: 4,
    },
    formTitle: {
      fontSize: 24,
      fontWeight: '800',
      color: isDark ? colors.title : '#0F0F0F',
      letterSpacing: -0.4,
    },
    formSubtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.muted,
      marginTop: 6,
      marginBottom: 26,
      fontWeight: '500',
    },

    phoneRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
    countryBox: {
      minWidth: 96,
      height: 60,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: isDark ? colors.borderLight : '#EDEDED',
      backgroundColor: isDark ? colors.surface : '#F7F7F9',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
      gap: 6,
    },
    flag: { fontSize: 22 },
    countryCode: {
      color: isDark ? colors.title : '#111111',
      fontSize: 14,
      fontWeight: '800',
    },
    phoneInputBox: {
      flex: 1,
      height: 60,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: isDark ? colors.borderLight : '#EDEDED',
      backgroundColor: isDark ? colors.surface : '#F7F7F9',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      gap: 8,
    },
    phoneInputBoxFocused: {
      borderColor: colors.primary,
      backgroundColor: isDark ? colors.surface : '#FFFFFF',
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.22,
      shadowRadius: 12,
      elevation: 4,
    },
    phoneInputBoxValid: { borderColor: '#22C55E' },
    phoneInputBoxError: { borderColor: colors.danger },
    phoneInput: {
      flex: 1,
      fontSize: 16,
      fontWeight: '700',
      letterSpacing: 1.2,
      color: isDark ? colors.title : '#111111',
      paddingVertical: 0,
    },

    counterRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 8,
      marginHorizontal: 4,
    },
    counterText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.muted,
      letterSpacing: 0.3,
    },
    counterTextValid: { color: '#22C55E' },
    hintText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      fontStyle: 'italic',
    },

    errorWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 10,
      marginLeft: 4,
      gap: 6,
    },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '600' },

    continueButton: {
      borderRadius: 18,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.38,
      shadowRadius: 18,
      elevation: 10,
    },
    continueButtonDisabled: {
      shadowOpacity: 0.1,
      elevation: 2,
    },
    continueInner: {
      height: 58,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 10,
    },
    continueButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    arrowBubble: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },

    signInNote: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 7,
      marginTop: 18,
    },
    signInNoteText: { fontSize: 12, fontWeight: '500', color: colors.muted },

    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 30,
      marginBottom: 14,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: isDark ? colors.borderLight : '#EFEFEF',
    },
    dividerText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.6,
      color: colors.muted,
    },
    welcomeText: {
      fontSize: 12.5,
      lineHeight: 18,
      textAlign: 'center',
      color: colors.muted,
      fontWeight: '500',
      marginBottom: 18,
    },

    termsText: {
      fontSize: 11.5,
      lineHeight: 17,
      color: isDark ? colors.muted : '#8A8A8A',
      textAlign: 'center',
      fontWeight: '500',
    },
    termsLink: {
      color: isDark ? colors.title : '#2A2A2A',
      fontWeight: '700',
      textDecorationLine: 'underline',
    },
  });
