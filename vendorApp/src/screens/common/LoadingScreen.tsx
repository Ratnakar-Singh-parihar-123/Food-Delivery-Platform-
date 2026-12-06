import React, {useEffect, useRef} from 'react';
import {ActivityIndicator, Animated, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {colors, radii, spacing} from '../../theme/tokens';

export default function LoadingScreen() {
  const pulse = useRef(new Animated.Value(0.94)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, {toValue: 1, duration: 720, useNativeDriver: true}),
      Animated.timing(pulse, {toValue: 0.94, duration: 720, useNativeDriver: true}),
    ]));
    animation.start();
    const entrance = Animated.timing(opacity, {
      toValue: 1,
      duration: 320,
      useNativeDriver: true,
    });
    entrance.start();
    return () => {
      animation.stop();
      entrance.stop();
    };
  }, [opacity, pulse]);

  return (
    <View style={styles.container} accessibilityLabel="Restoring FoodMitra Vendor session">
      <Animated.View
        style={[
          styles.brandPresentation,
          {
            opacity,
            transform: [
              {
                translateY: opacity.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          },
        ]}>
      <Animated.View style={[styles.brandMark, {transform: [{scale: pulse}]}]}>
        <Icon name="restaurant" size={34} color={colors.white} />
      </Animated.View>
      <Text style={styles.brand}>Food<Text style={styles.brandAccent}>Mitra</Text></Text>
      <Text style={styles.subtitle}>VENDOR PARTNER</Text>
      <ActivityIndicator style={styles.loader} size="small" color={colors.brand} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: colors.canvas,
    flex: 1,
    justifyContent: 'center',
  },
  brandPresentation: {alignItems: 'center'},
  brandMark: {
    alignItems: 'center',
    backgroundColor: colors.brand,
    borderRadius: radii.xl,
    elevation: 5,
    height: 76,
    justifyContent: 'center',
    shadowColor: colors.brandPressed,
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.18,
    shadowRadius: 16,
    width: 76,
  },
  brand: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.8,
    marginTop: spacing.md,
  },
  brandAccent: {color: colors.brand},
  subtitle: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: 3,
  },
  loader: {marginTop: spacing.xl},
});
