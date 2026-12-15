import React, { useMemo } from 'react';
import { ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';

import AppText from '../components/common/AppText';
import AppButton from '../components/common/AppButton';
import ScreenHeader from '../components/ScreenHeader';
import { FadeInView, FloatingView } from '../components/common/MotionPrimitives';
import { useAppTheme } from '../theme/ThemeContext';

export default function LegalPoliciesScreen({ navigation, route }) {
  const { colors, isDark, shadows } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const documentName = route.params?.documentName || 'Policy documents';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title={documentName}
        subtitle="FoodMitra Legal & Compliance"
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <FadeInView duration={400} distance={18}>
          <View style={[styles.notice, shadows.md]}>
            <FloatingView amplitude={4} duration={2600}>
              <LinearGradient
                colors={isDark ? ['#3A2416', '#2A1B12'] : ['#FFF1E5', '#FFE2CA']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.iconWrap}
              >
                <Ionicons
                  name="document-text-outline"
                  size={28}
                  color={colors.primary}
                />
              </LinearGradient>
            </FloatingView>
            <AppText style={styles.title}>Document not available</AppText>
            <AppText style={styles.body}>
              An approved {documentName} document is not included in this app
              build. We will not substitute or summarize legal terms here.
            </AppText>
            <View style={styles.infoBanner}>
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={colors.primary}
              />
              <AppText style={styles.infoText}>
                Contact FoodMitra support for the current official document.
              </AppText>
            </View>
          </View>
        </FadeInView>

        <FadeInView delay={120} duration={400} distance={14}>
          <AppButton
            title="Contact support"
            leftIcon="chatbubble-ellipses-outline"
            onPress={() => navigation.navigate('HelpSupport')}
            fullWidth
            size="lg"
            style={styles.supportButton}
          />
        </FadeInView>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: 24,
      paddingBottom: 32,
    },
    notice: {
      padding: 24,
      borderRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    iconWrap: {
      width: 64,
      height: 64,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 22,
    },
    title: {
      marginTop: 20,
      color: colors.title,
      fontSize: 21,
      fontWeight: '800',
      letterSpacing: -0.35,
      textAlign: 'center',
    },
    body: {
      marginTop: 10,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 21,
      textAlign: 'center',
    },
    infoBanner: {
      marginTop: 18,
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 14,
      borderRadius: 14,
      backgroundColor: isDark ? colors.elevatedSurface : colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    infoText: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
    },
    supportButton: {
      marginTop: 20,
    },
  });
