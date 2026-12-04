import AppText from '../../components/common/AppText';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StatusBar, StyleSheet, View } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import ScreenHeader from '../../components/ScreenHeader';
import SettingRow from '../../components/SettingRow';
import { useAppUI } from '../../context/AppUIContext';
import { useAppTheme } from '../../theme/ThemeContext';

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', description: 'Always use the light theme' },
  { value: 'dark', label: 'Dark', description: 'Always use the dark theme' },
  {
    value: 'system',
    label: 'System default',
    description: 'Follow your device appearance',
  },
];

export default function SettingsScreen({ navigation }) {
  const { showFloatingCart, setShowFloatingCart } = useAppUI();
  const { colors, isDark, preference, setPreference } = useAppTheme();
  const [autoPlayVideos, setAutoPlayVideos] = useState(true);
  const [useLocation, setUseLocation] = useState(true);
  const [themeDialogVisible, setThemeDialogVisible] = useState(false);
  const preferenceKey = '@foodmitra/app-preferences';
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(preferenceKey)
      .then(value => {
        if (!active || !value) return;
        const preferences = JSON.parse(value);
        setAutoPlayVideos(preferences.autoPlayVideos !== false);
        setUseLocation(preferences.useLocation !== false);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const savePreference = async patch => {
    try {
      const existing = await AsyncStorage.getItem(preferenceKey);
      const preferences = existing ? JSON.parse(existing) : {};
      await AsyncStorage.setItem(
        preferenceKey,
        JSON.stringify({
          autoPlayVideos,
          useLocation,
          ...preferences,
          ...patch,
        }),
      );
    } catch {
      // The switch remains responsive even if persistence fails.
    }
  };

  const selectTheme = async value => {
    try {
      await setPreference(value);
      setThemeDialogVisible(false);
    } catch (error) {
      Alert.alert(
        'Could not save appearance',
        'Please try selecting your theme again.',
      );
    }
  };
  const selectedTheme =
    THEME_OPTIONS.find(option => option.value === preference)?.label ||
    'System default';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title="Settings"
        subtitle="Personalize your app experience"
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <AppText style={styles.sectionTitle}>App preferences</AppText>
        <View style={styles.card}>
          <SettingRow
            icon="cart-outline"
            label="Floating cart bar"
            subtitle="Display quick cart access on the main tabs"
            switchValue={showFloatingCart}
            onSwitchChange={setShowFloatingCart}
          />
          <SettingRow
            icon="contrast-outline"
            label="Appearance"
            subtitle={`Currently: ${selectedTheme}`}
            onPress={() => setThemeDialogVisible(true)}
          />
          <SettingRow
            icon="play-circle-outline"
            label="Auto-play videos"
            subtitle="Play food previews automatically in the feed"
            switchValue={autoPlayVideos}
            onSwitchChange={value => {
              setAutoPlayVideos(value);
              savePreference({ autoPlayVideos: value });
            }}
          />
          <SettingRow
            icon="navigate-outline"
            label="Precise location"
            subtitle="Used for accurate delivery time estimates"
            switchValue={useLocation}
            onSwitchChange={value => {
              setUseLocation(value);
              savePreference({ useLocation: value });
            }}
          />
        </View>

        <View style={styles.footerContainer}>
          <AppText style={styles.versionText}>FoodMitra</AppText>
          <AppText style={styles.copyrightText}>
            Crafted for great food lovers
          </AppText>
        </View>
      </ScrollView>

      <Modal
        visible={themeDialogVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setThemeDialogVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close appearance options"
            onPress={() => setThemeDialogVisible(false)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeading}>
              <View style={styles.modalIcon}>
                <Ionicons
                  name="color-palette-outline"
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.modalHeadingText}>
                <AppText style={styles.modalTitle}>Appearance</AppText>
                <AppText style={styles.modalSubtitle}>
                  Choose how FoodMitra looks
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setThemeDialogVisible(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>

            {THEME_OPTIONS.map(option => {
              const selected = preference === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => selectTheme(option.value)}
                  style={[
                    styles.themeOption,
                    selected && styles.themeOptionSelected,
                  ]}
                >
                  <View
                    style={[
                      styles.radio,
                      selected && styles.radioSelected,
                    ]}
                  >
                    {selected ? <View style={styles.radioDot} /> : null}
                  </View>
                  <View style={styles.themeOptionCopy}>
                    <AppText style={styles.themeOptionTitle}>{option.label}</AppText>
                    <AppText style={styles.themeOptionDescription}>
                      {option.description}
                    </AppText>
                  </View>
                  {option.value === 'system' ? (
                    <Ionicons
                      name="phone-portrait-outline"
                      size={18}
                      color={colors.muted}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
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
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 40,
    },
    sectionTitle: {
      marginBottom: 10,
      marginTop: 18,
      marginLeft: 4,
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.7,
      textTransform: 'uppercase',
    },
    card: {
      borderRadius: 24,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    footerContainer: {
      alignItems: 'center',
      marginTop: 36,
      marginBottom: 20,
    },
    versionText: {
      color: colors.subtle,
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 0.4,
    },
    copyrightText: {
      marginTop: 4,
      color: colors.muted,
      fontSize: 11,
      fontWeight: '500',
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: 'center',
      padding: 22,
      backgroundColor: colors.scrim,
    },
    modalCard: {
      padding: 20,
      borderRadius: 28,
      backgroundColor: colors.surface,
    },
    modalHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
    },
    modalIcon: {
      width: 42,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: colors.primaryLight,
    },
    modalHeadingText: {
      flex: 1,
      marginLeft: 12,
    },
    modalTitle: {
      color: colors.title,
      fontSize: 18,
      fontWeight: '800',
    },
    modalSubtitle: {
      marginTop: 3,
      color: colors.muted,
      fontSize: 12,
    },
    themeOption: {
      minHeight: 72,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 16,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    themeOptionSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    radio: {
      width: 20,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
      borderWidth: 2,
      borderColor: colors.subtle,
    },
    radioSelected: {
      borderColor: colors.primary,
    },
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.primary,
    },
    themeOptionCopy: {
      flex: 1,
      marginLeft: 12,
    },
    themeOptionTitle: {
      color: colors.title,
      fontSize: 14,
      fontWeight: '700',
    },
    themeOptionDescription: {
      marginTop: 3,
      color: colors.muted,
      fontSize: 12,
    },
  });
