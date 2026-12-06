import AppText from '../components/common/AppText';
import AppTextInput from '../components/common/AppTextInput';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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

export default function PhoneLoginScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const insets = useSafeAreaInsets();

  // Live responsive sizing
  const { height: screenHeight } = useWindowDimensions();
  const heroHeight = Math.min(Math.max(screenHeight * 0.55, 340), 520);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  // ── Animations ──
  const screenOpacity = useRef(new Animated.Value(0)).current;
  const screenTranslateY = useRef(new Animated.Value(20)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const errorShake = useRef(new Animated.Value(0)).current;

  // ── ScrollView ref (keyboard push ke liye) ──
  const scrollViewRef = useRef(null);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.timing(screenTranslateY, {
        toValue: 0,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [screenOpacity, screenTranslateY]);

  // 🔽 Keyboard open होते ही white form + Continue button smooth ऊपर slide हो
  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';

    const sub = Keyboard.addListener(showEvent, () => {
      // iOS पर KAV padding animate होने का थोड़ा wait
      setTimeout(
        () => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        },
        Platform.OS === 'ios' ? 120 : 60,
      );
    });

    return () => sub.remove();
  }, []);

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
    const cleaned = value.replace(/[^0-9]/g, '');
    setPhoneNumber(cleaned.slice(0, 10));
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
      navigation.navigate('OtpVerification', {
        phoneNumber,
        confirmation,
      });
    } catch (err) {
      console.log('Firebase OTP Error:', err);
      setError(err.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const animateButton = pressed => {
    Animated.spring(buttonScale, {
      toValue: pressed ? 0.97 : 1,
      useNativeDriver: true,
    }).start();
  };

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
            {/* ────── BRANDED HERO ────── */}
            <View
              style={[
                styles.heroContainer,
                { height: heroHeight, paddingTop: insets.top + 24 },
              ]}
            >
              <LinearGradient
                colors={['#111111', '#3B1A05', '#101010']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFillObject}
              />

              <View style={styles.heroContent}>
                <AppText style={styles.heroTitle}>
                  GOOD FOOD,{'\n'}CLOSER TO HOME
                </AppText>

                <AppLogo
                  size={72}
                  light
                  showName={false}
                  showTagline={false}
                  autoPlay={false}
                />
              </View>
            </View>

            {/* ────── WHITE FORM SECTION ────── */}
            <View style={styles.formSection}>
              <AppText style={styles.formTitle}>Log in or sign up</AppText>

              {/* Fixed country code + phone input */}
              <View style={styles.phoneRow}>
                <View
                  accessible
                  accessibilityLabel="Country code India, plus 91"
                  style={styles.countryBox}
                >
                  <AppText style={styles.flag}>🇮🇳</AppText>
                  <AppText style={styles.countryCode}>+91</AppText>
                </View>

                <Animated.View
                  style={[
                    styles.phoneInputBox,
                    isFocused && styles.phoneInputBoxFocused,
                    error && styles.phoneInputBoxError,
                    { transform: [{ translateX: errorShake }] },
                  ]}
                >
                  <AppTextInput
                    value={phoneNumber}
                    onChangeText={handlePhoneChange}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    placeholder="Enter Phone Number"
                    placeholderTextColor={colors.subtle}
                    keyboardType="number-pad"
                    maxLength={10}
                    style={styles.phoneInput}
                    selectionColor={colors.primary}
                    editable={!loading}
                    returnKeyType="done"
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

              {/* Error / helper */}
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

              {/* Continue button */}
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <Pressable
                  onPress={handleContinue}
                  onPressIn={() => animateButton(true)}
                  onPressOut={() => animateButton(false)}
                  disabled={loading}
                  style={styles.continueButton}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <AppText style={styles.continueButtonText}>
                      Continue
                    </AppText>
                  )}
                </Pressable>
              </Animated.View>

              <View style={styles.signInNote}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={15}
                  color={colors.muted}
                />
                <AppText style={styles.signInNoteText}>
                  We&apos;ll verify your number with a one-time code.
                </AppText>
              </View>

              {/* Terms & policies */}
              <AppText style={styles.termsText}>
                Policy documents are not currently available in the app.{'\n'}
                <AppText
                  onPress={() =>
                    navigation.navigate('LegalPolicies', {
                      documentName: 'Terms of Service',
                    })
                  }
                  style={styles.termsLink}
                >
                  Terms of Service
                </AppText>
                {'  '}
                <AppText
                  onPress={() =>
                    navigation.navigate('LegalPolicies', {
                      documentName: 'Privacy Policy',
                    })
                  }
                  style={styles.termsLink}
                >
                  Privacy Policy
                </AppText>
                {'  '}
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
              </AppText>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────
const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: '#000',
    },
    scrollContent: {
      flexGrow: 1,
      backgroundColor: isDark ? colors.background : '#FFFFFF',
    },

    // ── HERO ──
    heroContainer: {
      width: '100%',
      backgroundColor: '#000',
      overflow: 'hidden',
      justifyContent: 'flex-start',
    },
    heroContent: {
      marginTop: 72,
      paddingHorizontal: 22,
      alignItems: 'center',
    },
    heroTitle: {
      fontSize: 31,
      lineHeight: 39,
      fontWeight: '900',
      color: '#FFFFFF',
      textAlign: 'center',
      letterSpacing: 0.3,
      textShadowColor: 'rgba(0,0,0,0.4)',
      textShadowOffset: { width: 0, height: 2 },
      textShadowRadius: 6,
    },
    // ── FORM SECTION ──
    formSection: {
      backgroundColor: isDark ? colors.background : '#FFFFFF',
      paddingHorizontal: 22,
      paddingTop: 30,
      paddingBottom: 32,
    },
    formTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: isDark ? colors.title : '#1A1A1A',
      textAlign: 'center',
      marginBottom: 18,
      letterSpacing: 0.1,
    },

    phoneRow: {
      flexDirection: 'row',
      gap: 12,
    },
    countryBox: {
      width: 82,
      height: 56,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: isDark ? colors.borderLight : '#E0E0E0',
      backgroundColor: isDark ? colors.surface : '#FFFFFF',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    flag: {
      fontSize: 22,
    },
    countryCode: {
      marginLeft: 4,
      color: isDark ? colors.title : '#1A1A1A',
      fontSize: 13,
      fontWeight: '700',
    },
    phoneInputBox: {
      flex: 1,
      height: 56,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? colors.borderLight : '#E0E0E0',
      backgroundColor: isDark ? colors.surface : '#FFFFFF',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
    },
    phoneInputBoxFocused: {
      borderColor: colors.primary,
      backgroundColor: isDark ? colors.surface : '#FFFFFF',
    },
    phoneInputBoxError: {
      borderColor: colors.danger,
    },
    phoneInput: {
      flex: 1,
      fontSize: 15,
      fontWeight: '700',
      color: isDark ? colors.title : '#1A1A1A',
      paddingVertical: 0,
    },

    errorWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
      marginLeft: 4,
    },
    errorText: {
      marginLeft: 5,
      color: colors.danger,
      fontSize: 12,
      fontWeight: '600',
    },


    continueButton: {
      height: 54,
      borderRadius: 17,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 20,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.28,
      shadowRadius: 10,
      elevation: 5,
    },
    continueButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 0.3,
    },

    signInNote: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 7,
      marginTop: 18,
    },
    signInNoteText: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
    },

    termsText: {
      fontSize: 12,
      lineHeight: 18,
      color: isDark ? colors.muted : '#8A8A8A',
      textAlign: 'center',
      marginTop: 20,
      fontWeight: '500',
    },
    termsLink: {
      color: isDark ? colors.title : '#2A2A2A',
      fontWeight: '600',
      textDecorationLine: 'underline',
    },
  });
