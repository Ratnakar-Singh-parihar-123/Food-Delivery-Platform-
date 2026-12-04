import AppText from '../components/common/AppText';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Alert,
  Animated,
  Easing,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { getCustomerProfile } from '../api/customerApi';
import { getCustomerToken } from '../utils/authStorage';
import { connectCustomerSocket } from '../services/socket';
import AppLogo from '../components/AppLogo';
import { useAppTheme } from '../theme/ThemeContext';

const SPLASH_HOLD_TIME = 750;

// Fallback gradient used when the theme doesn't provide colors.gradients.brand
const FALLBACK_BRAND_GRADIENT = ['#F97316', '#EA580C', '#C2410C'];
const DARK_GRADIENT = ['#0F141C', '#161F2A', '#0D1117'];

// Helper: safely read a nested value with a fallback
const safe = (value, fallback) =>
  value === undefined || value === null ? fallback : value;

export default function SplashScreen({ navigation }) {
  const theme = useAppTheme() || {};
  const { isDark } = theme;

  // Resolve colors defensively – some theme builds expose `gradients`
  // separately, some nest it inside `colors`, some omit it entirely.
  const colors = useMemo(() => {
    const c = theme.colors || {};
    const g = theme.gradients || c.gradients || {};
    return {
      primary: c.primary ?? '#F97316',
      background: c.background ?? '#0F141C',
      gradients: {
        brand:
          Array.isArray(g.brand) && g.brand.length >= 2
            ? g.brand
            : FALLBACK_BRAND_GRADIENT,
      },
    };
  }, [theme.colors, theme.gradients]);

  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const screenOpacity = useRef(new Animated.Value(1)).current;
  const backgroundScale = useRef(new Animated.Value(1)).current;
  const circleOneScale = useRef(new Animated.Value(0.7)).current;
  const circleTwoScale = useRef(new Animated.Value(0.8)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;

  const hasStartedNavigation = useRef(false);
  const holdTimerRef = useRef(null);

  useEffect(() => {
    Animated.timing(footerOpacity, {
      toValue: 1,
      duration: 800,
      delay: 400,
      useNativeDriver: true,
    }).start();

    const backgroundAnimation = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(backgroundScale, {
            toValue: 1.06,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(circleOneScale, {
            toValue: 1.18,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(circleTwoScale, {
            toValue: 1.1,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(backgroundScale, {
            toValue: 1,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(circleOneScale, {
            toValue: 0.7,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(circleTwoScale, {
            toValue: 0.8,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]),
    );

    backgroundAnimation.start();

    return () => {
      backgroundAnimation.stop();
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
      }
    };
  }, [backgroundScale, circleOneScale, circleTwoScale, footerOpacity]);

  const checkLogin = useCallback(() => {
    const navigateTo = routeName => {
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: 400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) navigation.replace(routeName);
      });
    };

    const verifySession = async () => {
      try {
        const token = await getCustomerToken();
        if (!token) {
          navigateTo('PhoneLogin');
          return;
        }

        const response = await getCustomerProfile();
        const customer = response?.data?.customer;
        const profileCompleted =
          response?.data?.profileCompleted ??
          (customer?.firstName !== 'Customer' &&
            customer?.email &&
            !customer.email.includes('@temp.com'));

        await connectCustomerSocket(token);
        navigateTo(profileCompleted ? 'MainTabs' : 'CustomerProfile');
      } catch (error) {
        if (error?.response?.status === 401) {
          navigateTo('PhoneLogin');
          return;
        }

        Alert.alert(
          'Unable to verify your session',
          error?.response?.data?.message ||
            'Check your connection and try again. Your saved session has not been cleared.',
          [
            { text: 'Retry', onPress: () => checkLogin() },
            { text: 'Sign in', onPress: () => navigateTo('PhoneLogin') },
          ],
        );
      }
    };

    verifySession();
  }, [navigation, screenOpacity]);

  const handleAnimationComplete = useCallback(() => {
    if (hasStartedNavigation.current) {
      return;
    }

    hasStartedNavigation.current = true;

    holdTimerRef.current = setTimeout(() => {
      checkLogin();
    }, SPLASH_HOLD_TIME);
  }, [checkLogin]);

  const gradientColors = useMemo(() => {
    if (isDark) return DARK_GRADIENT;
    // Ensure at least 2 colors (LinearGradient requirement)
    const brand = colors?.gradients?.brand;
    const base =
      Array.isArray(brand) && brand.length >= 2
        ? brand
        : FALLBACK_BRAND_GRADIENT;
    return [...base, '#C2410C'];
  }, [colors, isDark]);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: screenOpacity,
          transform: [{ scale: backgroundScale }],
        },
      ]}
    >
      <LinearGradient colors={gradientColors} style={StyleSheet.absoluteFill} />

      <StatusBar
        translucent
        barStyle="light-content"
        backgroundColor="transparent"
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.backgroundCircleOne,
          {
            transform: [{ scale: circleOneScale }],
          },
        ]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.backgroundCircleTwo,
          {
            transform: [{ scale: circleTwoScale }],
          },
        ]}
      />

      <View pointerEvents="none" style={styles.topHighlight} />

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <AppLogo
            size={134}
            light
            showName
            showTagline
            autoPlay
            animationDelay={30}
            onAnimationComplete={handleAnimationComplete}
          />
        </View>

        <Animated.View style={[styles.footerPill, { opacity: footerOpacity }]}>
          <View style={styles.bulletDot} />
          <AppText style={styles.footerText}>
            Fresh Food • Express Delivery • Homely Tiffins
          </AppText>
        </Animated.View>
      </SafeAreaView>
    </Animated.View>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDark
        ? safe(colors?.background, '#0F141C')
        : safe(colors?.primary, '#F97316'),
      overflow: 'hidden',
    },
    safeArea: {
      flex: 1,
    },
    content: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    backgroundCircleOne: {
      position: 'absolute',
      width: 340,
      height: 340,
      top: -120,
      right: -110,
      borderRadius: 170,
      backgroundColor: isDark
        ? 'rgba(255,255,255,0.03)'
        : 'rgba(255,255,255,0.09)',
    },
    backgroundCircleTwo: {
      position: 'absolute',
      width: 290,
      height: 290,
      bottom: -110,
      left: -90,
      borderRadius: 145,
      backgroundColor: isDark
        ? 'rgba(255,255,255,0.02)'
        : 'rgba(255,255,255,0.07)',
    },
    topHighlight: {
      position: 'absolute',
      width: 230,
      height: 230,
      top: 110,
      left: -130,
      borderRadius: 115,
      backgroundColor: isDark
        ? 'rgba(255,107,0,0.08)'
        : 'rgba(255,255,255,0.12)',
    },
    footerPill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: 'rgba(0,0,0,0.18)',
      marginBottom: 24,
      gap: 6,
    },
    bulletDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#FFB800',
    },
    footerText: {
      color: 'rgba(255,255,255,0.92)',
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.3,
    },
  });
