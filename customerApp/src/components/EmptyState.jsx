import AppText from './common/AppText';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { useAppTheme } from '../theme/ThemeContext';
import { FadeInView, FloatingView } from './common/MotionPrimitives';
import AppButton from './common/AppButton';

/**
 * EmptyState: Polished, animated state display for empty screens, missing data, or zero search results.
 */
export default function EmptyState({
  icon = 'restaurant-outline',
  title = 'No items found',
  subtitle = 'Try exploring other categories or search terms.',
  buttonText,
  onButtonPress,
  actionLabel,
  onAction,
  style,
}) {
  const { colors, isDark } = useAppTheme();
  const resolvedButtonText = buttonText || actionLabel;
  const resolvedButtonPress = onButtonPress || onAction;

  return (
    <FadeInView duration={420} distance={18} style={[styles.container, style]}>
      <FloatingView amplitude={5} duration={2600}>
        <View
          style={[
            styles.haloOuter,
            {
              backgroundColor: isDark
                ? 'rgba(255,138,50,0.08)'
                : 'rgba(255,107,0,0.07)',
              borderColor: isDark
                ? 'rgba(255,138,50,0.16)'
                : 'rgba(255,107,0,0.12)',
            },
          ]}
        >
          <LinearGradient
            colors={
              isDark
                ? ['#2A2018', '#1E1A16']
                : ['#FFF2E6', '#FFE5CE']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.iconCircle}
          >
            <Ionicons name={icon} size={38} color={colors.primary} />
          </LinearGradient>
        </View>
      </FloatingView>

      <AppText style={[styles.title, { color: colors.title }]}>{title}</AppText>
      {subtitle ? (
        <AppText style={[styles.subtitle, { color: colors.muted }]}>
          {subtitle}
        </AppText>
      ) : null}

      {resolvedButtonText && resolvedButtonPress ? (
        <AppButton
          title={resolvedButtonText}
          onPress={resolvedButtonPress}
          size="md"
          style={styles.buttonWrap}
        />
      ) : null}
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  haloOuter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  iconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.35,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
    maxWidth: 280,
  },
  buttonWrap: {
    minWidth: 168,
  },
});
