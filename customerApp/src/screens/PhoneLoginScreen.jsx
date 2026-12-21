import AppText from '../components/common/AppText';
import AppTextInput from '../components/common/AppTextInput';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { getAuth, signInWithPhoneNumber } from '@react-native-firebase/auth';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppLogo from '../components/AppLogo';
import { useAppTheme } from '../theme/ThemeContext';
import { normalizeIndianPhoneInput } from '../utils/indianPhone';

const HERO_BG = require('../assets/bg.png');

export default function PhoneLoginScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();

  const styles = useMemo(
    () => createStyles(colors, isDark, insets),
    [colors, isDark, insets],
  );

  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [bgLoaded, setBgLoaded] = useState(false);

  // Keyboard state: height + whether Android already resized the window
  const [kbState, setKbState] = useState({ height: 0, windowResized: false });

  /* ── Refs ── */
  // Base window height (only updated when keyboard is NOT open)
  const baseWindowHeightRef = useRef(Dimensions.get('window').height);

  /* ── Animations ── */
  const heroScale = useRef(new Animated.Value(1.04)).current;
  const heroTextOpacity = useRef(new Animated.Value(0)).current;
  const heroTextTranslateY = useRef(new Animated.Value(18)).current;

  const sheetRevealY = useRef(new Animated.Value(screenHeight * 0.65)).current;
  const keyboardLiftY = useRef(new Animated.Value(0)).current;

  const logoShiftY = useRef(new Animated.Value(0)).current;
  const badgeOpacity = useRef(new Animated.Value(1)).current;
  const statsOpacity = useRef(new Animated.Value(1)).current;

  const buttonScale = useRef(new Animated.Value(1)).current;
  const errorShake = useRef(new Animated.Value(0)).current;

  /* ── Track base window height (ignore shrinks caused by keyboard) ── */
  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window, screen }) => {
      // If window is close to screen height → keyboard not open → safe to update base
      if (Math.abs(screen.height - window.height) < 200) {
        baseWindowHeightRef.current = window.height;
      }
    });
    return () => sub?.remove();
  }, []);

  /* ── Entry sequence ── */
  useEffect(() => {
    Animated.sequence([
      Animated.timing(heroScale, {
        toValue: 1,
        duration: 650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(heroTextOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(heroTextTranslateY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(180),
      Animated.spring(sheetRevealY, {
        toValue: 0,
        damping: 24,
        stiffness: 170,
        mass: 0.75,
        useNativeDriver: true,
      }),
    ]).start();
  }, [heroScale, heroTextOpacity, heroTextTranslateY, sheetRevealY]);

  /* ── Keyboard Show/Hide ── */
  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, e => {
      const kbHeight = e?.endCoordinates?.height || 0;
      const duration = Platform.OS === 'ios' ? e?.duration || 280 : 240;

      // Did Android already shrink the window (adjustResize)?
      const currentWindowHeight = Dimensions.get('window').height;
      const windowResized =
        Platform.OS === 'android' &&
        baseWindowHeightRef.current - currentWindowHeight > kbHeight * 0.5;

      setKbState({ height: kbHeight, windowResized });

      if (windowResized) {
        // 🎯 System already pushed the sheet up — no manual lift (prevents double-lift)
        return;
      }

      // iOS / Android adjustPan → we lift manually
      const liftDistance =
        Platform.OS === 'ios'
          ? Math.max(0, kbHeight - insets.bottom)
          : kbHeight;

      const logoShift = -Math.min(liftDistance * 0.55, 200);

      Animated.parallel([
        Animated.timing(keyboardLiftY, {
          toValue: -liftDistance,
          duration,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(logoShiftY, {
          toValue: logoShift,
          duration,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(badgeOpacity, {
          toValue: 0,
          duration: Math.min(duration, 200),
          useNativeDriver: true,
        }),
        Animated.timing(statsOpacity, {
          toValue: 0,
          duration: Math.min(duration, 200),
          useNativeDriver: true,
        }),
      ]).start();
    });

    const hideSub = Keyboard.addListener(hideEvent, e => {
      const duration = Platform.OS === 'ios' ? e?.duration || 260 : 220;
      setIsFocused(false);
      setKbState({ height: 0, windowResized: false });

      Animated.parallel([
        Animated.timing(keyboardLiftY, {
          toValue: 0,
          duration,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(logoShiftY, {
          toValue: 0,
          duration,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(badgeOpacity, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(statsOpacity, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
      ]).start();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom, keyboardLiftY, logoShiftY, badgeOpacity, statsOpacity]);

  /* ── Error Shake ── */
  useEffect(() => {
    if (!error) return;
    Animated.sequence([
      Animated.timing(errorShake, {
        toValue: 8,
        duration: 42,
        useNativeDriver: true,
      }),
      Animated.timing(errorShake, {
        toValue: -8,
        duration: 42,
        useNativeDriver: true,
      }),
      Animated.timing(errorShake, {
        toValue: 5,
        duration: 42,
        useNativeDriver: true,
      }),
      Animated.timing(errorShake, {
        toValue: -5,
        duration: 42,
        useNativeDriver: true,
      }),
      Animated.timing(errorShake, {
        toValue: 0,
        duration: 42,
        useNativeDriver: true,
      }),
    ]).start();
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
      setError(err?.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const animateButton = pressed => {
    Animated.spring(buttonScale, {
      toValue: pressed ? 0.96 : 1,
      damping: 16,
      stiffness: 340,
      useNativeDriver: true,
    }).start();
  };

  const inputValid = phoneNumber.length === 10;
  const buttonDisabled = loading || !inputValid;
  const progressPercent = `${Math.min(phoneNumber.length * 10, 100)}%`;
  const combinedSheetY = Animated.add(sheetRevealY, keyboardLiftY);

  /* ── Max height of the scroll area (keeps content visible above keyboard) ── */
  const sheetScrollMaxHeight = useMemo(() => {
    const topSafe = Math.max(insets.top, 16) + 24; // status bar + small buffer
    if (kbState.height > 0 && !kbState.windowResized) {
      // iOS / adjustPan: screenHeight is full-screen, subtract keyboard manually
      return Math.max(220, screenHeight - kbState.height - topSafe);
    }
    // Android adjustResize: screenHeight already excludes keyboard
    return Math.max(220, screenHeight - topSafe);
  }, [screenHeight, kbState, insets.top]);

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      {/* 1. FULL-SCREEN BACKGROUND */}
      <View style={styles.bgContainer} pointerEvents="none">
        {!bgLoaded ? (
          <LinearGradient
            colors={['#2B1407', '#190D06', '#0B0B0B']}
            style={StyleSheet.absoluteFillObject}
          />
        ) : null}

        <Animated.View
          style={[
            StyleSheet.absoluteFillObject,
            { transform: [{ scale: heroScale }] },
          ]}
        >
          <Image
            source={HERO_BG}
            resizeMode="cover"
            style={styles.heroBgImage}
            onLoad={() => setBgLoaded(true)}
            onError={e => {
              console.warn(
                'HERO IMAGE FAILED:',
                e?.nativeEvent?.error || 'unknown',
              );
            }}
          />
        </Animated.View>

        <LinearGradient
          colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0.10)', 'rgba(0,0,0,0.72)']}
          locations={[0, 0.48, 1]}
          style={StyleSheet.absoluteFillObject}
        />
      </View>

      {/* 2. TAP-TO-DISMISS */}
      <Pressable
        style={StyleSheet.absoluteFillObject}
        onPress={Keyboard.dismiss}
        accessible={false}
      />

      {/* 3. BOTTOM FORM SHEET */}
      <Animated.View
        style={[
          styles.formSheetOuter,
          { transform: [{ translateY: combinedSheetY }] },
        ]}
      >
        <View style={styles.sheetBottomFiller} pointerEvents="none" />

        {/* Drag handle stays fixed (doesn't scroll away) */}
        <View style={styles.dragHandleContainer}>
          <View style={styles.dragHandle} />
        </View>

        {/* Scrollable form body — capped so content never goes off-screen */}
        <ScrollView
          style={{ maxHeight: sheetScrollMaxHeight }}
          contentContainerStyle={styles.formSection}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
        >
          <AppText style={styles.formTitle}>Log in or sign up</AppText>
          <AppText style={styles.formSubtitle}>
            Enter your mobile number to get a one-time verification code.
          </AppText>

          <Animated.View
            style={[
              styles.inputCard,
              isFocused && styles.inputCardFocused,
              inputValid && !error && styles.inputCardValid,
              error && styles.inputCardError,
              { transform: [{ translateX: errorShake }] },
            ]}
          >
            <View
              accessible
              accessibilityLabel="Country code India, plus 91"
              style={styles.countryPrefix}
            >
              <AppText style={styles.flag}>🇮🇳</AppText>
              <AppText style={styles.countryCode}>+91</AppText>
            </View>

            <View style={styles.inputVerticalDivider} />

            <AppTextInput
              value={phoneNumber}
              onChangeText={handlePhoneChange}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="Enter 10-digit number"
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

            {phoneNumber.length > 0 && !loading ? (
              <TouchableOpacity
                onPress={() => setPhoneNumber('')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={inputValid ? 'checkmark-circle' : 'close-circle'}
                  size={20}
                  color={inputValid ? '#22C55E' : colors.subtle}
                />
              </TouchableOpacity>
            ) : null}
          </Animated.View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: progressPercent,
                  backgroundColor: inputValid
                    ? '#22C55E'
                    : error
                    ? colors.danger
                    : colors.primary,
                },
              ]}
            />
          </View>

          <View style={styles.counterRow}>
            <AppText
              style={[
                styles.counterText,
                inputValid && styles.counterTextValid,
              ]}
            >
              {inputValid
                ? 'Ready to continue'
                : `${phoneNumber.length}/10 digits entered`}
            </AppText>
            <AppText style={styles.hintText}>SMS OTP verification</AppText>
          </View>

          {error ? (
            <View style={styles.errorWrapper}>
              <Ionicons name="alert-circle" size={14} color={colors.danger} />
              <AppText style={styles.errorText}>{error}</AppText>
            </View>
          ) : null}

          <Animated.View
            style={{ transform: [{ scale: buttonScale }], marginTop: 20 }}
          >
            <Pressable
              onPress={handleContinue}
              onPressIn={() => animateButton(true)}
              onPressOut={() => animateButton(false)}
              disabled={buttonDisabled}
              style={[
                styles.continueButton,
                buttonDisabled && !loading && styles.continueButtonDisabled,
              ]}
            >
              <LinearGradient
                colors={
                  buttonDisabled && !loading
                    ? [
                        isDark ? '#334155' : '#CBD5E1',
                        isDark ? '#1E293B' : '#94A3B8',
                      ]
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
                          buttonDisabled
                            ? isDark
                              ? '#334155'
                              : '#94A3B8'
                            : colors.primary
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
              Secured by Firebase Phone Auth
            </AppText>
          </View>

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
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const createStyles = (colors, isDark, insets) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: '#1a0f08',
      justifyContent: 'flex-end',
      overflow: 'hidden',
    },

    /* ───── BACKGROUND ───── */
    bgContainer: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: '100%',
      height: '100%',
    },
    heroBgImage: { width: '100%', height: '100%' },

    /* ───── BOTTOM FORM SHEET ───── */
    formSheetOuter: {
      width: '100%',
      backgroundColor: isDark ? colors.background : '#FFFFFF',
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -8 },
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 20,
      position: 'relative',
      zIndex: 3,
    },
    sheetBottomFiller: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: -400,
      height: 400,
      backgroundColor: isDark ? colors.background : '#FFFFFF',
    },
    dragHandleContainer: {
      alignItems: 'center',
      paddingTop: 12,
      paddingBottom: 8,
    },
    dragHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: isDark ? colors.borderLight : '#E2E8F0',
    },
    formSection: {
      paddingHorizontal: 22,
      paddingTop: 6,
      paddingBottom: Math.max(insets.bottom, 16) + 12,
    },
    formTitle: {
      fontSize: 23,
      fontWeight: '800',
      color: isDark ? colors.title : '#0F172A',
      letterSpacing: -0.4,
    },
    formSubtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.muted,
      marginTop: 5,
      marginBottom: 20,
      fontWeight: '500',
    },

    /* Phone Input Card */
    inputCard: {
      height: 58,
      borderRadius: 16,
      borderWidth: 1.2,
      borderColor: isDark ? colors.borderLight : '#E2E8F0',
      backgroundColor: isDark ? colors.surface : '#F8FAFC',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
    },
    inputCardFocused: {
      borderColor: colors.primary,
      backgroundColor: isDark ? colors.surface : '#FFFFFF',
    },
    inputCardValid: { borderColor: '#22C55E' },
    inputCardError: { borderColor: colors.danger },
    countryPrefix: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingRight: 10,
    },
    flag: { fontSize: 20 },
    countryCode: {
      color: isDark ? colors.title : '#0F172A',
      fontSize: 15,
      fontWeight: '800',
    },
    inputVerticalDivider: {
      width: 1,
      height: 26,
      backgroundColor: isDark ? colors.borderLight : '#CBD5E1',
      marginRight: 12,
    },
    phoneInput: {
      flex: 1,
      fontSize: 16,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: isDark ? colors.title : '#0F172A',
      paddingVertical: 0,
    },

    /* Progress Bar */
    progressTrack: {
      height: 2.5,
      borderRadius: 2,
      backgroundColor: isDark ? colors.borderLight : '#E2E8F0',
      marginTop: 10,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 2 },
    counterRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 7,
      marginHorizontal: 2,
    },
    counterText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.muted,
    },
    counterTextValid: { color: '#22C55E', fontWeight: '700' },
    hintText: { fontSize: 11, fontWeight: '500', color: colors.muted },
    errorWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 10,
      marginLeft: 2,
      gap: 6,
    },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '600' },

    /* CTA */
    continueButton: {
      borderRadius: 16,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.28,
      shadowRadius: 14,
      elevation: 6,
    },
    continueButtonDisabled: { shadowOpacity: 0.05, elevation: 1 },
    continueInner: {
      height: 54,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 10,
    },
    continueButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    arrowBubble: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },

    signInNote: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6,
      marginTop: 14,
    },
    signInNoteText: { fontSize: 12, fontWeight: '500', color: colors.muted },
    termsText: {
      marginTop: 16,
      fontSize: 11.5,
      lineHeight: 17,
      color: isDark ? colors.muted : '#64748B',
      textAlign: 'center',
      fontWeight: '500',
    },
    termsLink: {
      color: isDark ? colors.title : '#0F172A',
      fontWeight: '700',
      textDecorationLine: 'underline',
    },
  });
