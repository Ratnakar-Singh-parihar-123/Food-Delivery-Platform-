import React, {useEffect, useRef} from 'react';
import {Animated, StyleProp, StyleSheet, ViewStyle} from 'react-native';
import {colors, radii} from '../../theme/tokens';

export function Skeleton({style}: {style?: StyleProp<ViewStyle>}) {
  const opacity = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {toValue: 1, duration: 650, useNativeDriver: true}),
        Animated.timing(opacity, {toValue: 0.55, duration: 650, useNativeDriver: true}),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  return <Animated.View style={[styles.block, {opacity}, style]} />;
}

const styles = StyleSheet.create({
  block: {backgroundColor: colors.line, borderRadius: radii.sm},
});
