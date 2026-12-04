// src/components/VegFilterToggle.jsx
// ─── Animated Veg-Only toggle used in every header / filter bar ─────────────
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import AppText from './common/AppText';
import { useVegFilter } from '../context/VegFilterContext';
import { useAppTheme } from '../theme/ThemeContext';

const TRACK_W = 42;
const TRACK_H = 24;
const THUMB_SIZE = 18;
const THUMB_TRAVEL = TRACK_W - THUMB_SIZE - 4; // 20px

export default function VegFilterToggle({ style, labelStyle }) {
  const { vegFilterEnabled, toggleVegFilter } = useVegFilter();
  const { colors } = useAppTheme();

  const translateX = useRef(
    new Animated.Value(vegFilterEnabled ? THUMB_TRAVEL : 0),
  ).current;
  const trackColor = useRef(
    new Animated.Value(vegFilterEnabled ? 1 : 0),
  ).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(translateX, {
        toValue: vegFilterEnabled ? THUMB_TRAVEL : 0,
        tension: 90,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(trackColor, {
        toValue: vegFilterEnabled ? 1 : 0,
        duration: 200,
        useNativeDriver: false,
      }),
    ]).start();
  }, [vegFilterEnabled, translateX, trackColor]);

  const interpolatedTrack = trackColor.interpolate({
    inputRange: [0, 1],
    outputRange: ['#D0CCc7', '#23865B'],
  });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: vegFilterEnabled }}
      accessibilityLabel="Veg only filter"
      onPress={toggleVegFilter}
      style={[styles.container, style]}
      hitSlop={8}
    >
      {/* Green dot indicator */}
      <View style={styles.vegDotWrap}>
        <View style={styles.vegDotOuter}>
          <View style={styles.vegDotInner} />
        </View>
      </View>
      <AppText
        style={[
          styles.label,
          { color: vegFilterEnabled ? '#23865B' : colors.muted },
          labelStyle,
        ]}
      >
        Veg
      </AppText>
      <Animated.View
        style={[styles.track, { backgroundColor: interpolatedTrack }]}
      >
        <Animated.View
          style={[styles.thumb, { transform: [{ translateX }] }]}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  vegDotWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegDotOuter: {
    width: 14,
    height: 14,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: '#23865B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegDotInner: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#23865B',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    padding: 3,
    justifyContent: 'center',
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
});
