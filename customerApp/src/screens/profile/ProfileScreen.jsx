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
import { removeCustomerToken } from '../../utils/authStorage';
import { disconnectCustomerSocket } from '../../services/socket';
import { useAppTheme } from '../../theme/ThemeContext';
import { useNotificationBadge } from '../../context/NotificationBadgeContext';
import { SOCKET_BASE } from '../../config/api';

const STATIC_BASE = SOCKET_BASE || 'http://192.168.2.137:9000';
const DEFAULT_IMAGE = require('../../assets/logo/foodmitra.png');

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

// ── Menu Items ─────────────────────────────────────────────────────────────────
const MENU_ITEMS = [
  {
    route: 'PersonalInformation',
    icon: 'person-circle-outline',
    label: 'Personal Information',
    subtitle: 'Name, email, phone & profile photo',
  },
  {
    route: 'MyTableBookings',
    icon: 'calendar-outline',
    label: 'Table reservations',
    subtitle: 'View and manage your restaurant reservations',
  },
  {
    route: 'Notifications',
    icon: 'notifications-outline',
    label: 'Notifications',
    subtitle: 'Order & offer alerts',
  },
  {
    route: 'PrivacySecurity',
    icon: 'shield-checkmark-outline',
    label: 'Privacy & Security',
    subtitle: 'Account safety controls',
  },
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
];

// ── Main Component ─────────────────────────────────────────────────────────────
export default function ProfileScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { unreadCount } = useNotificationBadge();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [profile, setProfile] = useState({
    name: '',
    phone: '',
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

      let imageUrl = DEFAULT_IMAGE;
      if (customer.profileImage) {
        if (customer.profileImage.startsWith('http')) {
          imageUrl = customer.profileImage;
        } else {
          const path = customer.profileImage.startsWith('/')
            ? customer.profileImage
            : `/${customer.profileImage}`;
          imageUrl = `${STATIC_BASE}${path}`;
        }
      }

      setProfile({
        name: fullName || 'Customer',
        phone: customer.phone || '',
        image: imageUrl,
      });
    } catch {
      setProfileError('We could not load your profile. Tap to try again.');
      setProfile({
        name: 'Customer',
        phone: '',
        image: DEFAULT_IMAGE,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Logout ──
  const handleLogout = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            try {
              await logoutCustomer();
            } catch (error) {
              console.warn('Logout API error:', error);
            } finally {
              disconnectCustomerSocket();
              await removeCustomerToken();
              navigation.reset({
                index: 0,
                routes: [{ name: 'PhoneLogin' }],
              });
            }
          },
        },
      ],
      { cancelable: true },
    );
  };

  // ── Refresh profile on focus ──
  useFocusEffect(
    useCallback(() => {
      fetchProfile();
    }, [fetchProfile]),
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={colors.background}
        />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary} />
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
              onPress={() => navigation.navigate('Settings')}
              style={styles.settingsBtn}
            >
              <Ionicons name="settings-outline" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Arc decoration circles */}
          <View style={styles.arcCircle1} />
          <View style={styles.arcCircle2} />

          {/* Avatar + name section */}
          <View style={styles.avatarSection}>
            {/* Avatar */}
            <View style={styles.avatarRing}>
              <Image
                source={
                  typeof profile.image === 'string'
                    ? { uri: profile.image }
                    : profile.image
                }
                style={styles.avatar}
                onError={() =>
                  setProfile(prev => ({ ...prev, image: DEFAULT_IMAGE }))
                }
              />
            </View>

            {/* Name & phone */}
            <AppText style={styles.profileName}>{profile.name}</AppText>
            {profile.phone ? (
              <AppText style={styles.profilePhone}>{profile.phone}</AppText>
            ) : null}

            {/* Edit Profile pill */}
            <Pressable
              onPress={() => navigation.navigate('PersonalInformation')}
              style={({ pressed }) => [styles.editPill, pressed && { opacity: 0.75 }]}
            >
              <Ionicons name="create-outline" size={13} color="#FF6B00" />
              <AppText style={styles.editPillText}>Edit Profile</AppText>
            </Pressable>
          </View>
        </LinearGradient>

        {/* ─── Quick Actions Row ────────────────────────────────── */}
        <View style={styles.quickSection}>
          <View style={styles.quickRow}>
            {QUICK_ACTIONS.map(item => (
              <Pressable
                key={item.route}
                onPress={() => navigation.navigate(item.route)}
                style={({ pressed }) => [
                  styles.quickCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.quickIconCircle}>
                  <Ionicons name={item.icon} size={22} color={colors.primary} />
                </View>
                <AppText style={styles.quickLabel}>{item.label}</AppText>
              </Pressable>
            ))}
          </View>
        </View>

        {/* ─── Account & Support Menu ───────────────────────────── */}
        <View style={styles.sectionHeader}>
          <AppText style={styles.sectionTitle}>Account & Support</AppText>
        </View>

        <View style={styles.menuCard}>
          {MENU_ITEMS.map((item, index) => (
            <React.Fragment key={item.route}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  item.route === 'Notifications' && unreadCount > 0
                    ? `${item.label}, ${unreadCount} unread`
                    : item.label
                }
                onPress={() => navigation.navigate(item.route)}
                style={({ pressed }) => [
                  styles.menuRow,
                  pressed && styles.menuRowPressed,
                ]}
              >
                {/* Left icon bubble */}
                <View style={styles.menuIconBubble}>
                  <Ionicons name={item.icon} size={19} color={colors.primary} />
                </View>

                {/* Text */}
                <View style={styles.menuTextBlock}>
                  <AppText style={styles.menuLabel}>{item.label}</AppText>
                  <AppText style={styles.menuSubtitle}>{item.subtitle}</AppText>
                </View>

                {/* Notification badge */}
                {item.route === 'Notifications' && unreadCount > 0 ? (
                  <View style={styles.notifBadge}>
                    <AppText style={styles.notifBadgeText}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </AppText>
                  </View>
                ) : null}

                <Ionicons name="chevron-forward" size={16} color={colors.subtle} />
              </Pressable>

              {index < MENU_ITEMS.length - 1 ? (
                <View style={styles.menuDivider} />
              ) : null}
            </React.Fragment>
          ))}
        </View>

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
          FoodMitra.in • Good food, good mood
        </AppText>
      </ScrollView>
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

    // ── Shared ──
    pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  });
