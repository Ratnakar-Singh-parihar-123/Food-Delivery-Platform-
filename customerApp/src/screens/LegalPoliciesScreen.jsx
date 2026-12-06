import React, { useMemo } from 'react';
import { Pressable, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppText from '../components/common/AppText';
import ScreenHeader from '../components/ScreenHeader';
import { useAppTheme } from '../theme/ThemeContext';

export default function LegalPoliciesScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const documentName = route.params?.documentName || 'Policy documents';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader navigation={navigation} title={documentName} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.notice}>
          <View style={styles.iconWrap}>
            <Ionicons
              name="document-text-outline"
              size={24}
              color={colors.primary}
            />
          </View>
          <AppText style={styles.title}>Document not available</AppText>
          <AppText style={styles.body}>
            An approved {documentName} document is not included in this app
            build. We will not substitute or summarize legal terms here.
          </AppText>
          <AppText style={styles.body}>
            Contact FoodMitra support for the current official document.
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('HelpSupport')}
          style={({ pressed }) => [
            styles.supportButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={18}
            color={colors.onPrimary}
          />
          <AppText style={styles.supportButtonText}>Contact support</AppText>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = colors =>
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
      padding: 22,
      borderRadius: 24,
      backgroundColor: colors.surface,
    },
    iconWrap: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 16,
      backgroundColor: colors.primaryLight,
    },
    title: {
      marginTop: 20,
      color: colors.title,
      fontSize: 20,
      fontWeight: '800',
    },
    body: {
      marginTop: 12,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 21,
    },
    supportButton: {
      minHeight: 50,
      marginTop: 18,
      paddingHorizontal: 18,
      borderRadius: 16,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    supportButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: '800',
    },
    pressed: {
      opacity: 0.82,
    },
  });
