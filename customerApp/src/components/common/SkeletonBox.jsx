import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useAppTheme } from '../../theme/ThemeContext';
import { RADII, SPACING } from '../../theme/theme';

export function SkeletonBox({
  width = '100%',
  height = 16,
  radius = RADII.sm,
  style,
}) {
  const { colors, isDark } = useAppTheme();
  const shimmerX = useRef(new Animated.Value(-160)).current;
  const opacity = useRef(new Animated.Value(0.75)).current;

  useEffect(() => {
    let loopAnim = null;
    let shimmerLoop = null;
    let mounted = true;

    const start = async () => {
      try {
        const reduced = await AccessibilityInfo.isReduceMotionEnabled();
        if (!mounted || reduced) return;
      } catch {
        // Proceed with subtle shimmer
      }
      loopAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 850,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.65,
            duration: 850,
            useNativeDriver: true,
          }),
        ]),
      );
      shimmerLoop = Animated.loop(
        Animated.timing(shimmerX, {
          toValue: 320,
          duration: 1350,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      );
      loopAnim.start();
      shimmerLoop.start();
    };

    start();

    return () => {
      mounted = false;
      loopAnim?.stop?.();
      shimmerLoop?.stop?.();
    };
  }, [opacity, shimmerX]);

  const baseBg = isDark ? colors.elevatedSurface : colors.borderLight;
  const highlightColors = isDark
    ? ['transparent', 'rgba(255,255,255,0.06)', 'transparent']
    : ['transparent', 'rgba(255,255,255,0.7)', 'transparent'];

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: baseBg,
          opacity,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          { transform: [{ translateX: shimmerX }] },
        ]}
      >
        <LinearGradient
          colors={highlightColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ width: 140, height: '100%' }}
        />
      </Animated.View>
    </Animated.View>
  );
}

export function SkeletonCard({ style }) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.borderLight },
        style,
      ]}
    >
      <SkeletonBox height={132} radius={RADII.md} />
      <View style={styles.cardBody}>
        <SkeletonBox width="72%" height={15} />
        <SkeletonBox width="45%" height={12} style={styles.mt6} />
        <View style={styles.cardRow}>
          <SkeletonBox width={54} height={18} />
          <SkeletonBox width={68} height={28} radius={RADII.sm} />
        </View>
      </View>
    </View>
  );
}

export function SkeletonListRow({ style }) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.listRow,
        { backgroundColor: colors.surface, borderColor: colors.borderLight },
        style,
      ]}
    >
      <SkeletonBox width={68} height={68} radius={RADII.md} />
      <View style={styles.listContent}>
        <SkeletonBox width="68%" height={15} />
        <SkeletonBox width="46%" height={12} style={styles.mt6} />
        <SkeletonBox width="32%" height={14} style={styles.mt8} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.sm,
  },
  cardBody: {
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
    gap: SPACING.md,
  },
  listContent: {
    flex: 1,
  },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
});
