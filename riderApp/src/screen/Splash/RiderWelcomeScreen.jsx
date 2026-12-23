import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StatusBar,
  StyleSheet,
  Text,
  View,
  Dimensions,
  ImageBackground,
  Pressable,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';

const { width, height } = Dimensions.get('window');

const LOGO_IMAGE = require('../../assets/logo/foodmitra.png');
const RIDER_IMAGE = require('../../assets/image/riderbg.png');

const PERKS = [
  { icon: 'flash-outline', label: 'Instant Payouts' },
  { icon: 'time-outline', label: 'Flexible Hours' },
  { icon: 'shield-checkmark-outline', label: 'Partner Support' },
];

export default function RiderWelcomeScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [tokenExists, setTokenExists] = useState(false);

  // Animations
  const topFade = useRef(new Animated.Value(0)).current;
  const topSlide = useRef(new Animated.Value(-20)).current;
  const bottomFade = useRef(new Animated.Value(0)).current;
  const bottomSlide = useRef(new Animated.Value(36)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;

  const startAnimation = useCallback(() => {
    Animated.stagger(120, [
      Animated.parallel([
        Animated.timing(topFade, {
          toValue: 1,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(topSlide, {
          toValue: 0,
          damping: 16,
          stiffness: 120,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(bottomFade, {
          toValue: 1,
          duration: 650,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(bottomSlide, {
          toValue: 0,
          damping: 18,
          stiffness: 110,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [topFade, topSlide, bottomFade, bottomSlide]);

  // ─── Token Check ────────────────────────────────────────
  useEffect(() => {
    const checkToken = async () => {
      try {
        const token = await AsyncStorage.getItem('riderToken');
        if (token) {
          setTokenExists(true);
          navigation.reset({
            index: 0,
            routes: [{ name: 'RiderTabs' }],
          });
        } else {
          setTokenExists(false);
          startAnimation();
        }
      } catch (error) {
        console.warn('Token check error:', error);
        setTokenExists(false);
        startAnimation();
      } finally {
        setLoading(false);
      }
    };

    checkToken();
  }, [navigation, startAnimation]);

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

  // ─── Loading State ──────────────────────────────────────
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF5722" />
      </View>
    );
  }

  if (tokenExists) {
    return null;
  }

  return (
    <ImageBackground
      source={RIDER_IMAGE}
      style={styles.backgroundImage}
      resizeMode="cover"
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />

      {/* ── CINEMATIC GRADIENT SCRIM FOR READABILITY ── */}
      <LinearGradient
        colors={[
          'rgba(15, 23, 42, 0.55)',
          'rgba(15, 23, 42, 0.12)',
          'rgba(15, 23, 42, 0.65)',
          'rgba(15, 23, 42, 0.94)',
        ]}
        locations={[0, 0.35, 0.68, 1]}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.container}>
          {/* ── TOP BRAND HEADER ── */}
          <Animated.View
            style={[
              styles.topSection,
              {
                opacity: topFade,
                transform: [{ translateY: topSlide }],
              },
            ]}
          >
            <View style={styles.logoRing}>
              <View style={styles.logoCircle}>
                <Animated.Image
                  source={LOGO_IMAGE}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
            </View>

            <View style={styles.brandTextWrap}>
              <Text style={styles.brandText}>
                Food<Text style={styles.brandHighlight}>Mitra</Text>
              </Text>
              <View style={styles.partnerBadge}>
                <Text style={styles.partnerBadgeText}>RIDER PARTNER</Text>
              </View>
            </View>
          </Animated.View>

          {/* ── BOTTOM HERO & CTA SECTION ── */}
          <Animated.View
            style={[
              styles.bottomSection,
              {
                opacity: bottomFade,
                transform: [{ translateY: bottomSlide }],
              },
            ]}
          >
            <Text style={styles.heroHeadline}>
              Deliver on your{'\n'}
              <Text style={styles.heroHighlight}>own schedule</Text>
            </Text>

            <Text style={styles.heroSubtext}>
              Earn daily with flexible shifts, transparent payouts, and live
              order support on every trip.
            </Text>

            {/* Quick Perk Pills */}
            <View style={styles.perksRow}>
              {PERKS.map((perk, idx) => (
                <View key={idx} style={styles.perkChip}>
                  <Ionicons name={perk.icon} size={13} color="#FFAB91" />
                  <Text style={styles.perkText}>{perk.label}</Text>
                </View>
              ))}
            </View>

            {/* Get Started CTA */}
            <Animated.View
              style={{ width: '100%', transform: [{ scale: buttonScale }] }}
            >
              <Pressable
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                onPress={() => navigation?.navigate('RiderPhoneLogin')}
                style={styles.button}
              >
                <LinearGradient
                  colors={['#FF5722', '#FF7043']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.buttonGradient}
                >
                  <Text style={styles.buttonText}>Get Started</Text>
                  <View style={styles.arrowCircle}>
                    <Ionicons name="arrow-forward" size={19} color="#FF5722" />
                  </View>
                </LinearGradient>
              </Pressable>
            </Animated.View>

            {/* Footer Terms */}
            <View style={styles.footerContainer}>
              <Ionicons
                name="lock-closed"
                size={13}
                color="rgba(255,255,255,0.65)"
              />
              <Text style={styles.terms}>
                By continuing, you agree to our{' '}
                <Text style={styles.link}>Terms & Privacy Policy</Text>
              </Text>
            </View>
          </Animated.View>
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

// ── STYLES ────────────────────────────────────────────────
const styles = StyleSheet.create({
  backgroundImage: {
    flex: 1,
    width: width,
    height: height,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: Platform.OS === 'ios' ? 12 : 20,
    paddingBottom: Platform.OS === 'ios' ? 14 : 24,
    justifyContent: 'space-between',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF8F5',
  },

  /* Top Header */
  topSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  logoRing: {
    padding: 3,
    borderRadius: 34,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  logoCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  logoImage: {
    width: 48,
    height: 48,
  },
  brandTextWrap: {
    justifyContent: 'center',
  },
  brandText: {
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.4,
    lineHeight: 30,
  },
  brandHighlight: {
    color: '#FF7043',
  },
  partnerBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 87, 34, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255, 112, 67, 0.5)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginTop: 3,
  },
  partnerBadgeText: {
    color: '#FFE0D3',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  /* Bottom Hero Section */
  bottomSection: {
    width: '100%',
  },
  heroHeadline: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 40,
    letterSpacing: -0.6,
  },
  heroHighlight: {
    color: '#FF7043',
  },
  heroSubtext: {
    fontSize: 14.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.8)',
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 18,
  },

  /* Perk Chips */
  perksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  perkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
  },
  perkText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },

  /* CTA Button */
  button: {
    width: '100%',
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#FF5722',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
  },
  buttonGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 26,
    paddingRight: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  arrowCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Footer Terms */
  footerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
  },
  terms: {
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.7)',
    fontWeight: '500',
  },
  link: {
    color: '#FFCC80',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
