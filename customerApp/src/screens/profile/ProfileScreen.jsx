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
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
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
  {
    route: 'Addresses',
    icon: 'location-outline',
    label: 'Addresses',
  },
  {
    route: 'Payments',
    icon: 'card-outline',
    label: 'Payments',
  },
  {
    route: 'Coupons',
    icon: 'ticket-outline',
    label: 'Coupons',
  },
  {
    route: 'Favourites',
    icon: 'heart-outline',
    label: 'Favourites',
  },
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
  const styles = useMemo(() => createStyles(colors), [colors]);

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
      const fullName = `${customer.firstName || ''} ${customer.lastName || ''}`.trim();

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

  const openRootRoute = (route, params) => {
    const rootNavigation = navigation.getParent()?.getParent?.() || navigation.getParent();
    if (rootNavigation?.navigate) {
      rootNavigation.navigate(route, params);
      return;
    }
    navigation.navigate(route, params);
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
        <View style={{ padding: 16, gap: 16 }}>
          <SkeletonBox height={132} radius={24} />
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
        barStyle="light-content"
        backgroundColor="#FF6B00"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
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

        {/* ─── Premium Gradient Header ──────────────────────────── */}
        <LinearGradient
          colors={['#FF6B00', '#FF8C3A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradientHeader}
        >
          {/* Top bar: title + settings */}
          <View style={styles.topBar}>
            <AppText style={styles.screenTitle}>Profile</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open settings"
              onPress={() => openRootRoute('Settings')}
              style={styles.settingsBtn}
            >
              <Ionicons name="settings-outline" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Arc decoration circles */}
          <View style={styles.arcCircle1} />
          <View style={styles.arcCircle2} />

          {/* Avatar + name section */}
          <FadeInView duration={420} distance={12} style={styles.avatarSection}>
            {/* Avatar */}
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

            {/* Name & phone */}
            <AppText style={styles.profileName}>{profile.name}</AppText>
            {profile.phone ? (
              <AppText style={styles.profilePhone}>{profile.phone}</AppText>
            ) : null}
            {profile.email ? (
              <AppText style={styles.profileEmail}>{profile.email}</AppText>
            ) : null}

            {/* Edit Profile pill */}
            <ScalePressable
              onPress={() => openRootRoute('PersonalInformation')}
              style={styles.editPill}
            >
              <Ionicons name="create-outline" size={13} color="#FF6B00" />
              <AppText style={styles.editPillText}>Edit Profile</AppText>
            </ScalePressable>
          </FadeInView>
        </LinearGradient>

        {/* ─── Quick Actions Row ────────────────────────────────── */}
        <View style={styles.quickSection}>
          <View style={styles.quickRow}>
            {QUICK_ACTIONS.map((item, idx) => (
              <StaggeredItem
                key={item.route}
                index={idx}
                stepMs={45}
                distance={12}
                style={{ flex: 1 }}
              >
                <ScalePressable
                  onPress={() => openRootRoute(item.route)}
                  style={styles.quickCard}
                >
                  <View style={styles.quickIconCircle}>
                    <Ionicons name={item.icon} size={22} color={colors.primary} />
                  </View>
                  <AppText style={styles.quickLabel}>{item.label}</AppText>
                </ScalePressable>
              </StaggeredItem>
            ))}
          </View>
        </View>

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
                      <Ionicons name={item.icon} size={19} color={colors.primary} />
                    </View>
                    <View style={styles.menuTextBlock}>
                      <AppText style={styles.menuLabel}>{item.label}</AppText>
                      <AppText style={styles.menuSubtitle}>{item.subtitle}</AppText>
                    </View>
                    {item.route === 'Notifications' && unreadCount > 0 ? (
                      <View style={styles.notifBadge}>
                        <AppText style={styles.notifBadgeText}>
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </AppText>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={16} color={colors.subtle} />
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
          style={({ pressed }) => [styles.logoutBtn, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          <AppText style={styles.logoutText}>Log Out</AppText>
        </Pressable>

        {/* ─── Footer ───────────────────────────────────────────── */}
        <AppText style={styles.footerText}>
          FoodMitra • Good food, good mood
        </AppText>
        <AppText style={styles.versionText}>
          App version {APP_VERSION}
        </AppText>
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
const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    scrollContent: { paddingBottom: 150 },
    profileError: {
      marginHorizontal: 18,
      marginTop: 12,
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

    // ── Gradient Header ──
    gradientHeader: {
      paddingTop: 20,
      paddingBottom: 46,
      paddingHorizontal: 22,
      overflow: 'hidden',
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 28,
    },
    screenTitle: {
      fontSize: 22,
      fontWeight: '900',
      color: '#FFFFFF',
      letterSpacing: -0.4,
    },
    settingsBtn: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
    },

    // ── Arc decorations ──
    arcCircle1: {
      position: 'absolute',
      top: -60,
      right: -40,
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: 'rgba(255,255,255,0.10)',
    },
    arcCircle2: {
      position: 'absolute',
      bottom: -80,
      left: -50,
      width: 200,
      height: 200,
      borderRadius: 100,
      backgroundColor: 'rgba(255,255,255,0.07)',
    },

    // ── Avatar section ──
    avatarSection: {
      alignItems: 'center',
    },
    avatarRing: {
      width: 102,
      height: 102,
      borderRadius: 51,
      padding: 3,
      backgroundColor: '#FFFFFF',
      shadowColor: '#4C3322',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 14,
      elevation: 8,
      marginBottom: 12,
    },
    avatar: {
      width: '100%',
      height: '100%',
      borderRadius: 44,
    },
    profileName: {
      fontSize: 24,
      fontWeight: '900',
      color: '#FFFFFF',
      letterSpacing: -0.4,
    },
    profilePhone: {
      marginTop: 4,
      fontSize: 13,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.78)',
    },
    profileEmail: {
      marginTop: 3,
      fontSize: 12,
      fontWeight: '500',
      color: 'rgba(255,255,255,0.72)',
    },
    initialsAvatar: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 44,
      backgroundColor: '#FFF4E8',
    },
    initialsText: {
      color: '#FF6B00',
      fontSize: 30,
      fontWeight: '900',
    },
    editPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 12,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 20,
      backgroundColor: '#FFFFFF',
    },
    editPillText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#FF6B00',
      letterSpacing: 0.1,
    },

    // ── Quick actions ──
    quickSection: {
      marginHorizontal: 18,
      marginTop: -24,
      backgroundColor: colors.surface,
      borderRadius: 24,
      paddingVertical: 20,
      paddingHorizontal: 10,
      shadowColor: '#4C3322',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.07,
      shadowRadius: 14,
      elevation: 4,
    },
    quickRow: {
      flexDirection: 'row',
      justifyContent: 'space-around',
    },
    quickCard: {
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    quickIconCircle: {
      width: 58,
      height: 58,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    quickLabel: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.title,
      textAlign: 'center',
    },

    // ── Section header ──
    sectionHeader: {
      marginTop: 24,
      marginBottom: 10,
      paddingHorizontal: 20,
    },
    sectionTitle: {
      fontSize: 17,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.2,
    },

    // ── Menu card ──
    menuCard: {
      marginHorizontal: 18,
      borderRadius: 22,
      backgroundColor: colors.surface,
      shadowColor: '#4C3322',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.04,
      shadowRadius: 12,
      elevation: 2,
      overflow: 'hidden',
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 15,
    },
    menuRowPressed: {
      opacity: 0.7,
      backgroundColor: colors.elevatedSurface,
    },
    menuIconBubble: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    menuTextBlock: {
      flex: 1,
      marginLeft: 12,
      marginRight: 8,
    },
    menuLabel: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.title,
    },
    menuSubtitle: {
      marginTop: 2,
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
    },
    notifBadge: {
      minWidth: 22,
      height: 22,
      marginRight: 8,
      paddingHorizontal: 5,
      borderRadius: 11,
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
      marginLeft: 68,
      backgroundColor: colors.borderLight,
    },

    // ── Logout button ──
    logoutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginHorizontal: 18,
      marginTop: 20,
      height: 54,
      borderRadius: 18,
      borderWidth: 1.5,
      borderColor: colors.danger,
      backgroundColor: colors.dangerLight,
    },
    logoutText: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.danger,
      letterSpacing: 0.1,
    },

    // ── Footer ──
    footerText: {
      marginTop: 24,
      color: colors.muted,
      fontSize: 12,
      textAlign: 'center',
    },
    versionText: {
      marginTop: 5,
      color: colors.subtle,
      fontSize: 10,
      fontWeight: '600',
      textAlign: 'center',
    },

    // ── Shared ──
    pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  });
