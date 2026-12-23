import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Platform,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { getRiderProfile, clearToken } from '../../api/riderApi';
import { RiderConfirmModal } from '../../components/RiderUI';

const COLORS = {
  // Fresh, Bright Royal Blue & Clean White Theme (No Orange, No Black)
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  primaryBorder: '#DBEAFE',
  background: '#F3F6FB',
  white: '#FFFFFF',
  title: '#1E293B',
  text: '#334155',
  muted: '#64748B',
  lightMuted: '#94A3B8',
  border: '#E5EAF2',
  success: '#059669',
  successBg: '#ECFDF5',
  successBorder: '#A7F3D0',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',
};

const MENU_GROUPS = [
  {
    title: 'Account & KYC',
    items: [
      {
        key: 'personal',
        label: 'Personal Information',
        subLabel: 'Name, phone number & email',
        icon: 'person-outline',
        iconBg: '#EFF6FF',
        iconColor: '#2563EB',
        screen: 'RiderEditProfile',
      },
      {
        key: 'documents',
        label: 'My Documents',
        subLabel: 'Driving license, RC & Aadhaar',
        icon: 'document-text-outline',
        iconBg: '#F5F3FF',
        iconColor: '#7C3AED',
        screen: 'RiderDocuments',
      },
      {
        key: 'bank',
        label: 'Bank & Payouts',
        subLabel: 'Manage UPI & bank account',
        icon: 'card-outline',
        iconBg: '#ECFDF5',
        iconColor: '#059669',
        screen: 'RiderBankDetails',
        screenParams: { tab: 'bank' },
      },
    ],
  },
  {
    title: 'App & Support',
    items: [
      {
        key: 'settings',
        label: 'App Settings',
        subLabel: 'Sound, language & order alerts',
        icon: 'settings-outline',
        iconBg: '#F0F9FF',
        iconColor: '#0284C7',
        screen: 'RiderSettings',
      },
      {
        key: 'notifications',
        label: 'Notifications',
        subLabel: 'Delivery & account updates',
        icon: 'notifications-outline',
        iconBg: '#FEF3C7',
        iconColor: '#D97706',
        screen: 'RiderNotifications',
      },
      {
        key: 'support',
        label: 'Help & Support',
        subLabel: 'FAQs, chat & issue reporting',
        icon: 'headset-outline',
        iconBg: '#FDF2F8',
        iconColor: '#DB2777',
        screen: 'RiderSupport',
      },
    ],
  },
];

export default function RiderProfileScreen({ navigation }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(14)).current;

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getRiderProfile();
      setProfile(res.data.rider);
    } catch (error) {
      console.error('Profile fetch error:', error);
      Alert.alert('Error', 'Failed to load profile');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 360,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 18,
          stiffness: 160,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [loading, fadeAnim, slideAnim]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfile();
  };

  const getInitials = () => {
    if (!profile) return 'R';
    return `${profile.firstName?.[0] || ''}${
      profile.lastName?.[0] || ''
    }`.toUpperCase();
  };

  const handleLogout = () => setLogoutVisible(true);

  const confirmLogout = async () => {
    try {
      setLogoutBusy(true);
      await clearToken();
      navigation.reset({ index: 0, routes: [{ name: 'RiderWelcome' }] });
    } catch (error) {
      console.error('Logout error:', error);
      setLogoutBusy(false);
      Alert.alert('Could not log out', 'Please try again.');
    }
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* ── CLEAN LIGHT HEADER BAR ── */}
        <View style={styles.topHeaderNav}>
          <Text style={styles.headerTitle}>Profile</Text>
          <View style={styles.verifiedPill}>
            <Ionicons
              name="checkmark-circle"
              size={14}
              color={COLORS.success}
            />
            <Text style={styles.verifiedPillText}>Verified Partner</Text>
          </View>
        </View>

        <Animated.View
          style={{
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          }}
        >
          {/* ── ELEVATED WHITE PROFILE CARD ── */}
          <View style={styles.profileCard}>
            <View style={styles.profileRow}>
              <View style={styles.avatarWrapper}>
                <View style={styles.avatarContainer}>
                  <Text style={styles.avatarText}>{getInitials()}</Text>
                </View>
                <Pressable
                  onPress={() => navigation.navigate('RiderEditProfile')}
                  style={({ pressed }) => [
                    styles.editBadge,
                    pressed && { transform: [{ scale: 0.92 }] },
                  ]}
                >
                  <Ionicons name="pencil" size={12} color="#FFFFFF" />
                </Pressable>
              </View>

              <View style={styles.identityBlock}>
                <Text style={styles.name} numberOfLines={1}>
                  {profile?.firstName} {profile?.lastName}
                </Text>
                <Text style={styles.phone}>
                  {profile?.phone || 'Phone not added'}
                </Text>
                <Text style={styles.email} numberOfLines={1}>
                  {profile?.email || 'Email not added'}
                </Text>
              </View>
            </View>

            {/* Hairline Divider */}
            <View style={styles.cardDivider} />

            {/* Integrated Quick Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <View
                  style={[styles.statIconBg, { backgroundColor: '#EFF6FF' }]}
                >
                  <Ionicons name="bicycle" size={17} color="#2563EB" />
                </View>
                <Text style={styles.statValue}>
                  {profile?.stats?.completedDeliveries ?? '0'}
                </Text>
                <Text style={styles.statLabel}>Deliveries</Text>
              </View>

              <View style={styles.statDivider} />

              <View style={styles.statItem}>
                <View
                  style={[styles.statIconBg, { backgroundColor: '#ECFDF5' }]}
                >
                  <Ionicons name="wallet" size={17} color="#059669" />
                </View>
                <Text style={styles.statValue}>
                  {profile?.earnings?.total != null
                    ? `₹${profile.earnings.total}`
                    : '₹0'}
                </Text>
                <Text style={styles.statLabel}>Earnings</Text>
              </View>

              <View style={styles.statDivider} />

              <View style={styles.statItem}>
                <View
                  style={[styles.statIconBg, { backgroundColor: '#FEF3C7' }]}
                >
                  <Ionicons name="star" size={17} color="#D97706" />
                </View>
                <Text style={styles.statValue}>
                  {profile?.rating?.average || '5.0'}
                </Text>
                <Text style={styles.statLabel}>Rating</Text>
              </View>
            </View>
          </View>

          {/* ── MENU GROUPS ── */}
          {MENU_GROUPS.map((group, groupIdx) => (
            <View key={groupIdx} style={styles.menuGroup}>
              <Text style={styles.groupTitle}>{group.title}</Text>
              <View style={styles.menuCard}>
                {group.items.map((item, index) => {
                  const isLast = index === group.items.length - 1;
                  return (
                    <Pressable
                      key={item.key}
                      style={({ pressed }) => [
                        styles.menuItem,
                        !isLast && styles.menuItemBorder,
                        pressed && styles.menuItemPressed,
                      ]}
                      onPress={() =>
                        navigation.navigate(item.screen, item.screenParams)
                      }
                    >
                      <View style={styles.menuLeft}>
                        <View
                          style={[
                            styles.menuIconBg,
                            { backgroundColor: item.iconBg },
                          ]}
                        >
                          <Ionicons
                            name={item.icon}
                            size={19}
                            color={item.iconColor}
                          />
                        </View>
                        <View style={styles.menuTextBlock}>
                          <Text style={styles.menuLabel}>{item.label}</Text>
                          <Text style={styles.menuSubLabel}>
                            {item.subLabel}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.chevronCircle}>
                        <Ionicons
                          name="chevron-forward"
                          size={15}
                          color={COLORS.muted}
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          {/* ── LOGOUT BUTTON ── */}
          <Pressable
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && {
                backgroundColor: '#FEE2E2',
                transform: [{ scale: 0.99 }],
              },
            ]}
            onPress={handleLogout}
          >
            <View style={styles.logoutIconCircle}>
              <Ionicons
                name="log-out-outline"
                size={18}
                color={COLORS.danger}
              />
            </View>
            <Text style={styles.logoutText}>Log Out</Text>
          </Pressable>

          <Text style={styles.versionText}>
            FoodMitra Rider • Version 2.4.0
          </Text>
        </Animated.View>
      </ScrollView>

      <RiderConfirmModal
        visible={logoutVisible}
        title="Log out of FoodMitra?"
        message="You can sign back in anytime with your registered mobile number."
        confirmLabel="Log out"
        destructive
        busy={logoutBusy}
        onCancel={() => setLogoutVisible(false)}
        onConfirm={confirmLogout}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 110,
  },

  /* Header Bar */
  topHeaderNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 8 : 14,
    paddingBottom: 16,
    paddingHorizontal: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.title,
    letterSpacing: -0.4,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  verifiedPillText: {
    color: COLORS.success,
    fontSize: 11.5,
    fontWeight: '700',
  },

  /* Unified Profile + Stats Card */
  profileCard: {
    backgroundColor: COLORS.white,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...Platform.select({
      ios: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.06,
        shadowRadius: 18,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.primaryBorder,
  },
  avatarText: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.primary,
  },
  editBadge: {
    position: 'absolute',
    bottom: 0,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    borderWidth: 2.5,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  identityBlock: {
    flex: 1,
  },
  name: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.title,
    letterSpacing: -0.2,
  },
  phone: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 2,
  },
  email: {
    fontSize: 12.5,
    fontWeight: '500',
    color: COLORS.muted,
    marginTop: 1,
  },
  cardDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 16,
  },

  /* Stats Row */
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statIconBg: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.title,
    letterSpacing: -0.2,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: '62%',
    backgroundColor: COLORS.border,
  },

  /* Menu Section */
  menuGroup: {
    marginTop: 22,
  },
  groupTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
    marginBottom: 10,
    marginLeft: 6,
  },
  menuCard: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 10,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuItemPressed: {
    backgroundColor: '#F8FAFC',
  },
  menuItemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    flex: 1,
  },
  menuTextBlock: {
    flex: 1,
  },
  menuIconBg: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.title,
  },
  menuSubLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.muted,
    marginTop: 2,
  },
  chevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Logout Button */
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 24,
    paddingVertical: 14,
    backgroundColor: COLORS.dangerBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
  },
  logoutIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.danger,
  },
  versionText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.lightMuted,
    textAlign: 'center',
    marginTop: 18,
  },
});
