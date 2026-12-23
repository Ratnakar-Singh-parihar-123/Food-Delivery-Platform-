// src/screen/splash/RiderSplashScreen.js
import React, { useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  StatusBar,
  Animated,
  Text,
  Platform,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import AppLogo from '../../components/AppLogo';

const COLORS = {
  bgTop: '#FFFFFF',
  bgBottom: '#FFF6F1',
  primary: '#FF5722',
  text: '#1E293B',
  muted: '#64748B',
  lightMuted: '#94A3B8',
};

export default function RiderSplashScreen() {
  const navigation = useNavigation();
  const timerRef = useRef(null);

  const screenOpacity = useRef(new Animated.Value(1)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(footerOpacity, {
      toValue: 1,
      duration: 500,
      delay: 250,
      useNativeDriver: true,
    }).start();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [footerOpacity]);

  const handleAnimationComplete = () => {
    timerRef.current = setTimeout(() => {
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: 260,
        useNativeDriver: true,
      }).start(() => {
        navigation.replace('RiderAuthLoading');
      });
    }, 300);
  };

  return (
    <LinearGradient
      colors={[COLORS.bgTop, COLORS.bgBottom]}
      style={styles.gradient}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
    >
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.bgTop}
        translucent={false}
      />

      <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
        {/* Center Brand Logo */}
        <AppLogo
          size={130}
          autoPlay={true}
          onAnimationComplete={handleAnimationComplete}
          showTagline={true}
          showGlow={false}
          textColor={COLORS.text}
          highlightColor={COLORS.primary}
          underlineColor={COLORS.primary}
          taglineColor={COLORS.muted}
        />

        {/* Minimal Footer */}
        <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
          <View style={styles.dotsRow}>
            <View style={[styles.dot, styles.dotActive]} />
            <View style={styles.dot} />
            <View style={styles.dot} />
          </View>
          <Text style={styles.brandText}>
            FOODMITRA <Text style={styles.brandAccent}>RIDER</Text>
          </Text>
          <Text style={styles.versionText}>v2.4.0</Text>
        </Animated.View>
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 48 : 32,
    alignItems: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFD6C4',
  },
  dotActive: {
    width: 18,
    backgroundColor: COLORS.primary,
  },
  brandText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
    letterSpacing: 1.8,
  },
  brandAccent: {
    color: COLORS.primary,
    fontWeight: '900',
  },
  versionText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.lightMuted,
    marginTop: 4,
  },
});
