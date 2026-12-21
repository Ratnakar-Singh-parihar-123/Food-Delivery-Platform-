import AppText from '../../components/common/AppText';
import React, { useState, useCallback, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { getCustomerProfile, logoutCustomer } from '../../api/customerApi';
import { unregisterCustomerMessaging } from '../../services/firebaseMessaging';
import { removeCustomerToken } from '../../utils/authStorage';
import { disconnectCustomerSocket } from '../../services/socket';
import { useAppTheme } from '../../theme/ThemeContext';
import { useNotificationBadge } from '../../context/NotificationBadgeContext';
import { useFeedback } from '../../context/FeedbackContext';
import ConfirmationSheet from '../../components/common/ConfirmationSheet';
import { SkeletonBox } from '../../components/common/SkeletonBox';
import {
  FadeInView,
  ScalePressable,
  StaggeredItem,
} from '../../components/common/MotionPrimitives';
import { buildImageUrl } from '../../utils/foodImageHelper';

const DEFAULT_IMAGE = require('../../assets/logo/foodmitra.png');
const APP_VERSION = require('../../../package.json').version;

// ── Quick Actions ──────────────────────────────────────────────────────────────
const QUICK_ACTIONS = [
  { route: 'Addresses', icon: 'location-outline', label: 'Addresses' },
  { route: 'Payments', icon: 'card-outline', label: 'Payments' },
  { route: 'Coupons', icon: 'ticket-outline', label: 'Coupons' },
  { route: 'Favourites', icon: 'heart-outline', label: 'Favourites' },
];

const MENU_SECTIONS = [
  {
    title: 'My Account',
    items: [
      {
        route: 'PersonalInformation',
        icon: 'person-circle-outline',
        label: 'Personal Information',
        subtitle: 'Name, email, phone and profile photo',
      },
      {
        route: 'Addresses',
        icon: 'location-outline',
        label: 'Saved Addresses',
        subtitle: 'Manage delivery locations',
      },
      {
        route: 'Payments',
        icon: 'card-outline',
        label: 'Payment Methods',
        subtitle: 'Saved cards and UPI',
      },
    ],
  },
  {
    title: 'My Activity',
    items: [
      {
        tab: 'Orders',
        icon: 'receipt-outline',
        label: 'My Orders',
        subtitle: 'Track and review orders',
      },
      {
        route: 'MyTableBookings',
        icon: 'calendar-outline',
        label: 'Table Reservations',
        subtitle: 'View restaurant bookings',
      },
      {
        route: 'MyEventBookings',
        icon: 'ticket-outline',
        label: 'Event Bookings',
        subtitle: 'View your event reservations',
      },
    ],
  },
  {
    title: 'Preferences',
    items: [
      {
        route: 'Settings',
        icon: 'settings-outline',
        label: 'Settings',
        subtitle: 'Appearance and app preferences',
      },
      {
        route: 'Notifications',
        icon: 'notifications-outline',
        label: 'Notifications',
        subtitle: 'Order and offer alerts',
      },
      {
        route: 'PrivacySecurity',
        icon: 'shield-checkmark-outline',
        label: 'Privacy & Security',
        subtitle: 'Account safety controls',
      },
    ],
  },
  {
    title: 'Help & Information',
    items: [
      {
        route: 'HelpSupport',
        icon: 'headset-outline',
        label: 'Help & Support',
        subtitle: 'Contact us anytime',
      },
      {
        route: 'AboutFoodMitra',
        icon: 'information-circle-outline',
        label: 'About FoodMitra',
        subtitle: 'Learn about FoodMitra',
      },
      {
        route: 'LegalPolicies',
        params: { documentName: 'Terms of Service' },
        icon: 'document-text-outline',
        label: 'Terms of Service',
        subtitle: 'Read the current terms',
      },
      {
        route: 'LegalPolicies',
        params: { documentName: 'Privacy Policy' },
        icon: 'document-lock-outline',
        label: 'Privacy Policy',
        subtitle: 'Read the data and privacy notice',
      },
    ],
  },
];

// ── Main Component ─────────────────────────────────────────────────────────────
export default function ProfileScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { showInfo } = useFeedback();
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { unreadCount } = useNotificationBadge();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [profile, setProfile] = useState({
    name: '',
    phone: '',
    email: '',
    image: DEFAULT_IMAGE,
  });
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState('');

  // ── Fetch Profile ──
  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setProfileError('');
      const response = await getCustomerProfile();
      const customer = response.data.customer;
      const fullName = `${customer.firstName || ''} ${
        customer.lastName || ''
      }`.trim();

      const imageUrl = buildImageUrl(customer.profileImage) || DEFAULT_IMAGE;

      setProfile({
        name: fullName || 'Customer',
        phone: customer.phone || '',
        email: customer.email || '',
        image: imageUrl,
      });
    } catch {
      setProfileError('We could not load your profile. Tap to try again.');
      setProfile({
        name: 'Customer',
        phone: '',
        email: '',
        image: DEFAULT_IMAGE,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Logout ──
  const handleLogout = () => {
    setConfirmLogoutOpen(true);
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    try {
      await unregisterCustomerMessaging();
      await logoutCustomer();
    } catch (error) {
      console.warn('Logout API error:', error);
    } finally {
      setLoggingOut(false);
      setConfirmLogoutOpen(false);
      disconnectCustomerSocket();
      await removeCustomerToken();
      showInfo('Signed out', 'You have been logged out of FoodMitra.');
      navigation.reset({
        index: 0,
        routes: [{ name: 'PhoneLogin' }],
      });
    }
  };

  // ── Refresh profile on focus ──
  useFocusEffect(
    useCallback(() => {
      fetchProfile();
    }, [fetchProfile]),
  );

  // ── Fixed & Safe Navigation Helper ──
  const openRootRoute = (route, params) => {
    try {
      const parent1 = navigation.getParent();
      const parent2 = parent1?.getParent?.();
      const state2 = parent2?.getState?.();
      const state1 = parent1?.getState?.();

      if (state2?.routeNames?.includes(route)) {
        parent2.navigate(route, params);
        return;
      }
      if (state1?.routeNames?.includes(route)) {
        parent1.navigate(route, params);
        return;
      }
      navigation.navigate(route, params);
    } catch {
      navigation.navigate(route, params);
    }
  };

  const openMenuItem = item => {
    if (item.tab) {
      openRootRoute('MainTabs', { screen: item.tab });
      return;
    }
    openRootRoute(item.route, item.params);
  };

  const initials = profile.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('');

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={colors.background}
        />
        <View style={{ padding: 18, gap: 16 }}>
          <SkeletonBox height={100} radius={22} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[0, 1, 2, 3].map(i => (
              <SkeletonBox key={i} width="23%" height={76} radius={16} />
            ))}
          </View>
          <SkeletonBox height={160} radius={20} />
          <SkeletonBox height={160} radius={20} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ─── Clean Top Bar ────────────────────────────────────── */}
        <View style={styles.topBar}>
          <AppText style={styles.screenTitle}>Account</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={() => openRootRoute('Settings')}
            style={({ pressed }) => [
              styles.settingsBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="settings-outline" size={20} color={colors.title} />
          </Pressable>
        </View>

        {profileError ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry loading profile"
            onPress={fetchProfile}
            style={styles.profileError}
          >
            <Ionicons
              name="alert-circle-outline"
              size={19}
              color={colors.danger}
            />
            <AppText style={styles.profileErrorText}>{profileError}</AppText>
            <Ionicons name="refresh-outline" size={17} color={colors.danger} />
          </Pressable>
        ) : null}

        {/* ─── Clean Side-Profile Card (No Orange Gradient) ─────── */}
        <FadeInView duration={380} distance={10} style={styles.profileCard}>
          <ScalePressable
            onPress={() => openRootRoute('PersonalInformation')}
            style={styles.profileCardInner}
          >
            {/* Left Side: Avatar */}
            <View style={styles.avatarRing}>
              {profile.image && profile.image !== DEFAULT_IMAGE ? (
                <Image
                  source={{ uri: profile.image }}
                  style={styles.avatar}
                  onError={() =>
                    setProfile(prev => ({ ...prev, image: DEFAULT_IMAGE }))
                  }
                />
              ) : (
                <View style={styles.initialsAvatar}>
                  <AppText style={styles.initialsText}>
                    {initials || 'C'}
                  </AppText>
                </View>
              )}
            </View>

            {/* Right Side: User Info */}
            <View style={styles.profileInfo}>
              <AppText style={styles.profileName} numberOfLines={1}>
                {profile.name}
              </AppText>
              {profile.phone ? (
                <AppText style={styles.profileMeta} numberOfLines={1}>
                  {profile.phone}
                </AppText>
              ) : null}
              {profile.email ? (
                <AppText style={styles.profileEmail} numberOfLines={1}>
                  {profile.email}
                </AppText>
              ) : null}

              <View style={styles.editRow}>
                <AppText style={styles.editText}>Edit profile</AppText>
                <Ionicons
                  name="chevron-forward"
                  size={13}
                  color={colors.primary}
                />
              </View>
            </View>
          </ScalePressable>
        </FadeInView>

        {/* ─── Quick Actions Row (Single Line) ──────────────────── */}
        <View style={styles.quickSection}>
          <View style={styles.quickRow}>
            {QUICK_ACTIONS.map((item, idx) => (
              <StaggeredItem
                key={item.route}
                index={idx}
                stepMs={40}
                distance={10}
                style={{ flex: 1 }}
              >
                <ScalePressable
                  onPress={() => openRootRoute(item.route)}
                  style={styles.quickCard}
                >
                  <View style={styles.quickIconCircle}>
                    <Ionicons name={item.icon} size={20} color={colors.title} />
                  </View>
                  <AppText style={styles.quickLabel} numberOfLines={1}>
                    {item.label}
                  </AppText>
                </ScalePressable>
              </StaggeredItem>
            ))}
          </View>
        </View>

        {/* ─── Menu Sections ────────────────────────────────────── */}
        {MENU_SECTIONS.map(section => (
          <View key={section.title}>
            <View style={styles.sectionHeader}>
              <AppText style={styles.sectionTitle}>{section.title}</AppText>
            </View>
            <View style={styles.menuCard}>
              {section.items.map((item, index) => (
                <React.Fragment key={`${item.route || item.tab}-${item.label}`}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      item.route === 'Notifications' && unreadCount > 0
                        ? `${item.label}, ${unreadCount} unread`
                        : item.label
                    }
                    onPress={() => openMenuItem(item)}
                    style={({ pressed }) => [
                      styles.menuRow,
                      pressed && styles.menuRowPressed,
                    ]}
                  >
                    <View style={styles.menuIconBubble}>
                      <Ionicons
                        name={item.icon}
                        size={19}
                        color={colors.title}
                      />
                    </View>
                    <View style={styles.menuTextBlock}>
                      <AppText style={styles.menuLabel}>{item.label}</AppText>
                      <AppText style={styles.menuSubtitle}>
                        {item.subtitle}
                      </AppText>
                    </View>
                    {item.route === 'Notifications' && unreadCount > 0 ? (
                      <View style={styles.notifBadge}>
                        <AppText style={styles.notifBadgeText}>
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </AppText>
                      </View>
                    ) : null}
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.subtle}
                    />
                  </Pressable>
                  {index < section.items.length - 1 ? (
                    <View style={styles.menuDivider} />
                  ) : null}
                </React.Fragment>
              ))}
            </View>
          </View>
        ))}

        {/* ─── Logout Button ────────────────────────────────────── */}
        <Pressable
          onPress={handleLogout}
          style={({ pressed }) => [
            styles.logoutBtn,
            pressed && { opacity: 0.8 },
          ]}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          <AppText style={styles.logoutText}>Log Out</AppText>
        </Pressable>

        {/* ─── Footer ───────────────────────────────────────────── */}
        <AppText style={styles.footerText}>
          FoodMitra • Good food, good mood
        </AppText>
        <AppText style={styles.versionText}>App version {APP_VERSION}</AppText>
      </ScrollView>

      <ConfirmationSheet
        visible={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={confirmLogout}
        loading={loggingOut}
        title="Sign out of FoodMitra?"
        message="You can sign back in anytime using your phone number."
        confirmLabel="Sign Out"
        cancelLabel="Stay Signed In"
        destructive
        icon="log-out-outline"
      />
    </SafeAreaView>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────
const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      paddingBottom: 140,
    },

    // ── Clean Top Bar ──
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 12,
      zIndex: 10,
    },
    screenTitle: {
      fontSize: 24,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.5,
    },
    settingsBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },

    // ── Error Banner ──
    profileError: {
      marginHorizontal: 18,
      marginBottom: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: 14,
      backgroundColor: colors.dangerLight,
    },
    profileErrorText: {
      flex: 1,
      color: colors.danger,
      fontSize: 12,
      fontWeight: '600',
      lineHeight: 17,
    },

    // ── Side-Profile Card ──
    profileCard: {
      marginHorizontal: 18,
      marginTop: 4,
      borderRadius: 22,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 12,
      elevation: 2,
    },
    profileCardInner: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      gap: 14,
    },
    avatarRing: {
      width: 68,
      height: 68,
      borderRadius: 34,
      overflow: 'hidden',
      backgroundColor: colors.elevatedSurface,
      borderWidth: 2,
      borderColor: colors.borderLight,
    },
    avatar: {
      width: '100%',
      height: '100%',
    },
    initialsAvatar: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    initialsText: {
      color: colors.primary,
      fontSize: 22,
      fontWeight: '900',
    },
    profileInfo: {
      flex: 1,
      justifyContent: 'center',
    },
    profileName: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: -0.2,
    },
    profileMeta: {
      marginTop: 2,
      fontSize: 13,
      fontWeight: '500',
      color: colors.muted,
    },
    profileEmail: {
      marginTop: 1,
      fontSize: 12,
      fontWeight: '500',
      color: colors.subtle,
    },
    editRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      marginTop: 6,
    },
    editText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },

    // ── Quick Actions (Single Line) ──
    quickSection: {
      marginHorizontal: 18,
      marginTop: 14,
      backgroundColor: colors.surface,
      borderRadius: 20,
      paddingVertical: 14,
      paddingHorizontal: 8,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    quickRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    quickCard: {
      alignItems: 'center',
      gap: 6,
      flex: 1,
    },
    quickIconCircle: {
      width: 46,
      height: 46,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.elevatedSurface,
    },
    quickLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.title,
      textAlign: 'center',
    },

    // ── Section Header ──
    sectionHeader: {
      marginTop: 22,
      marginBottom: 8,
      paddingHorizontal: 22,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.muted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },

    // ── Menu Card ──
    menuCard: {
      marginHorizontal: 18,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderLight,
      overflow: 'hidden',
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 13,
    },
    menuRowPressed: {
      backgroundColor: colors.elevatedSurface,
    },
    menuIconBubble: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.elevatedSurface,
    },
    menuTextBlock: {
      flex: 1,
      marginLeft: 12,
      marginRight: 8,
    },
    menuLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.title,
    },
    menuSubtitle: {
      marginTop: 1,
      fontSize: 12,
      fontWeight: '400',
      color: colors.muted,
    },
    notifBadge: {
      minWidth: 20,
      height: 20,
      marginRight: 8,
      paddingHorizontal: 5,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.danger,
    },
    notifBadgeText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '800',
    },
    menuDivider: {
      height: 1,
      marginLeft: 64,
      backgroundColor: colors.borderLight,
    },

    // ── Logout Button ──
    logoutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginHorizontal: 18,
      marginTop: 22,
      height: 50,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.danger,
      backgroundColor: colors.dangerLight,
    },
    logoutText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.danger,
    },

    // ── Footer ──
    footerText: {
      marginTop: 22,
      color: colors.muted,
      fontSize: 12,
      textAlign: 'center',
    },
    versionText: {
      marginTop: 4,
      color: colors.subtle,
      fontSize: 10,
      fontWeight: '600',
      textAlign: 'center',
    },

    pressed: {
      opacity: 0.7,
      transform: [{ scale: 0.96 }],
    },
  });
