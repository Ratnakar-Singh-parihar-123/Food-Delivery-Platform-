// screens/partner/HomeScreen.js
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  StatusBar,
  Switch,
  Image,
  Dimensions,
  FlatList,
  Animated,
  Easing,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../../constants/colors';
import { getUserData } from '../../utils/storage';
import {
  API_BASE_URL,
  tiffinHouseApi,
} from '../../api/tiffinHouseApi';
import { getDiscoveryReadinessPresentation } from '../../utils/discoveryReadiness';
import { resolveBannerImageUrl } from '../../utils/bannerImageUrl';

const { width } = Dimensions.get('window');

const formatTimeAgo = createdAt => {
  const diffInMinutes = Math.max(
    1,
    Math.round((Date.now() - new Date(createdAt).getTime()) / 60000),
  );

  if (diffInMinutes < 60) return `${diffInMinutes} min ago`;
  const diffInHours = Math.round(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours} hr ago`;
  return `${Math.round(diffInHours / 24)} day ago`;
};

const mapOrder = order => {
  const customerName =
    order?.customer?.name ||
    order?.customer?.phone ||
    `Customer #${(order?.orderNumber || 'unknown').slice(-4)}`;
  const items = Array.isArray(order?.items)
    ? order.items
        .map(item => `${item?.quantity || 1} x ${item?.name || 'Item'}`)
        .join(' + ')
    : 'Kitchen order';

  return {
    id: order?._id || order?.id,
    customer: customerName,
    items,
    time: formatTimeAgo(order?.createdAt || new Date()),
    image:
      order?.items?.[0]?.image ||
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=200&q=80',
  };
};

// ─── SKELETON COMPONENT WITH SHIMMER ──────────────────────
const Shimmer = ({ style }) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1200,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [shimmerAnim]);

  const translateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, width],
  });

  return (
    <View style={[styles.skeletonCard, style]}>
      <Animated.View
        style={[
          styles.shimmerLayer,
          {
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
};

// ─── MAIN SCREEN ──────────────────────────────────────────
const HomeScreen = ({ navigation }) => {
  const [isOnline, setIsOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [newOrders, setNewOrders] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [stats, setStats] = useState([]);
  const [profileName, setProfileName] = useState('Tiffin House');
  const [todayEarnings, setTodayEarnings] = useState('₹0');
  const [todayOrdersCount, setTodayOrdersCount] = useState(0);
  const [discoveryReadiness, setDiscoveryReadiness] = useState(null);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const earningsAnim = useRef(new Animated.Value(0)).current;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [userData, dashboardResponse, bannersResponse] = await Promise.all([
        getUserData(),
        tiffinHouseApi.getDashboard().catch(() => ({ data: { data: {} } })),
        tiffinHouseApi.getBanners().catch(error => {
          console.error('Unable to load Tiffin House banners:', error.message);
          return null;
        }),
      ]);

      const dashboard = dashboardResponse?.data?.data || {};
      setBanner(bannersResponse?.data?.data?.banners?.[0] || null);
      const statsData = dashboard.stats || {};
      const user = userData || {};
      const nextProfileName =
        user.businessName ||
        user.ownerName ||
        user.name ||
        user.email ||
        'Tiffin House';

      setProfileName(nextProfileName);
      setIsOnline(Boolean(statsData.isOnline));
      setDiscoveryReadiness(dashboard.discoveryReadiness || null);
      setTodayOrdersCount(Number(statsData.todayOrders || 0));
      setTodayEarnings(
        typeof statsData.totalEarnings === 'number'
          ? `₹${statsData.totalEarnings}`
          : `₹${Number(statsData.totalEarnings || 0).toFixed(2)}`,
      );
      setStats([
        {
          label: 'Rating',
          value: `${Number(statsData.rating || 0).toFixed(1)} ⭐`,
          icon: 'star',
        },
        {
          label: 'Orders Today',
          value: String(statsData.todayOrders || 0),
          icon: 'receipt',
        },
        {
          label: 'Completion',
          value: `${Math.min(Number(statsData.pendingOrders || 0) ? 98 : 100, 100)}%`,
          icon: 'checkmark-circle',
        },
      ]);
      setMenuItems(
        Array.isArray(dashboard.menuItems) && dashboard.menuItems.length > 0
          ? dashboard.menuItems
          : [],
      );
      setNewOrders((dashboard.recentOrders || []).map(mapOrder));

      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 40,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(earningsAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]).start();
    } catch (error) {
      Alert.alert('Dashboard unavailable', error.message || 'Unable to load data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fadeAnim, earningsAnim, scaleAnim]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    fadeAnim.setValue(0);
    scaleAnim.setValue(0.95);
    await fetchData();
  };

  const readinessPresentation = getDiscoveryReadinessPresentation(
    discoveryReadiness,
    isOnline,
  );

  // ─── HANDLERS ────────────────────────────────────────────
  const handleAccept = async id => {
    try {
      await tiffinHouseApi.acceptOrder(id);
      setNewOrders(prev => prev.filter(order => order.id !== id));
    } catch (error) {
      Alert.alert('Accept failed', error.message || 'Unable to accept order');
    }
  };

  const handleReject = async id => {
    try {
      await tiffinHouseApi.rejectOrder(id, 'Rejected by kitchen');
      setNewOrders(prev => prev.filter(order => order.id !== id));
    } catch (error) {
      Alert.alert('Reject failed', error.message || 'Unable to reject order');
    }
  };

  // ─── RENDER FUNCTIONS ────────────────────────────────────
  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <Image
          source={{
            uri: 'https://ui-avatars.com/api/?name=Tiffin+House&background=ff5a1f&color=fff&size=100',
          }}
          style={styles.avatar}
        />
        <View style={styles.headerText}>
          <Text style={styles.greeting}>Good Morning 👋</Text>
          <Text style={styles.kitchenName}>{profileName}</Text>
        </View>
      </View>
      <View style={styles.headerRight}>
        <Pressable
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.iconPressed,
          ]}
          onPress={() => navigation.navigate('Notifications')}
        >
          <Ionicons
            name="notifications-outline"
            size={22}
            color={COLORS.title}
          />
          <View style={styles.notifDot} />
        </Pressable>
        <Pressable
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.iconPressed,
          ]}
          onPress={() => navigation.navigate('KitchenProfile')}
        >
          <Ionicons name="person-outline" size={22} color={COLORS.title} />
        </Pressable>
      </View>
    </View>
  );

  const renderStatusToggle = () => (
    <LinearGradient
      colors={[
        isOnline ? COLORS.success : '#ef4444',
        isOnline ? '#22c55e' : '#dc2626',
      ]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.statusCard}
    >
      <View style={styles.statusRow}>
        <View style={styles.statusIconWrapper}>
          <Ionicons name="radio-button-on" size={24} color={COLORS.white} />
        </View>
        <View>
          <Text style={[styles.statusLabel, { color: COLORS.white }]}>
            {isOnline ? 'Online' : 'Offline'}
          </Text>
          <Text style={[styles.statusSub, { color: 'rgba(255,255,255,0.85)' }]}>
            {isOnline
              ? readinessPresentation.ready
                ? 'Eligible for nearby discovery'
                : 'Online, but not discoverable yet'
              : 'Not accepting orders'}
          </Text>
        </View>
        <Switch
          trackColor={{
            false: 'rgba(255,255,255,0.3)',
            true: 'rgba(255,255,255,0.4)',
          }}
          thumbColor={isOnline ? COLORS.white : '#f4f3f4'}
          onValueChange={async value => {
            setIsOnline(value);
            try {
              await tiffinHouseApi.updateOnlineStatus(value);
            } catch (error) {
              setIsOnline(!value);
              Alert.alert('Status update failed', error.message || 'Unable to update status');
            }
          }}
          value={isOnline}
          style={{ marginLeft: 'auto' }}
        />
      </View>
    </LinearGradient>
  );

  const renderBanner = () => {
    if (!banner) return null;

    return (
      <Pressable
        style={({ pressed }) => [
          styles.bannerCard,
          pressed && styles.bannerPressed,
        ]}
        onPress={() => Alert.alert('Offer', 'Banner action is coming soon.')}
      >
        <Image
          source={{
            uri: resolveBannerImageUrl(banner.image, API_BASE_URL),
          }}
          style={styles.bannerImage}
        />
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.7)']}
          style={styles.bannerGradient}
        />
        <View style={styles.bannerOverlay}>
          <View style={styles.bannerTextContainer}>
            <Text style={styles.bannerTitle}>{banner.title}</Text>
            <Text style={styles.bannerSubtitle}>{banner.subtitle}</Text>
          </View>
          <View style={styles.bannerCta}>
            <Text style={styles.bannerCtaText}>View Offer</Text>
            <Ionicons name="arrow-forward" size={14} color={COLORS.white} />
          </View>
        </View>
      </Pressable>
    );
  };

  const renderEarnings = () => (
    <Animated.View
      style={[
        styles.earningsCard,
        {
          opacity: earningsAnim,
          transform: [
            {
              scale: earningsAnim.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0.8, 1.05, 1],
              }),
            },
          ],
        },
      ]}
    >
      <LinearGradient
        colors={[COLORS.primary, COLORS.primaryDark]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.earningsGradient}
      >
        <View style={styles.earningsRow}>
          <View>
            <Text style={styles.earningsLabel}>Today's Earnings</Text>
            <Text style={styles.earningsAmount}>{todayEarnings}</Text>
            <View style={styles.earningsGrowth}>
              <Ionicons name="trending-up" size={14} color={COLORS.white} />
              <Text style={styles.earningsGrowthText}>Live performance</Text>
            </View>
          </View>
          <View style={styles.orderCount}>
            <Ionicons name="receipt" size={18} color={COLORS.white} />
            <Text style={styles.orderCountValue}>{todayOrdersCount}</Text>
            <Text style={styles.orderCountLabel}>Orders</Text>
          </View>
        </View>
      </LinearGradient>
    </Animated.View>
  );

  const renderStats = () => (
    <View style={styles.statsContainer}>
      {stats.map((stat, idx) => (
        <Pressable
          key={idx}
          style={({ pressed }) => [
            styles.statItem,
            pressed && styles.statPressed,
          ]}
          onPress={() => alert(`${stat.label}: ${stat.value}`)}
        >
          <View style={styles.statIconBg}>
            <Ionicons name={stat.icon} size={18} color={COLORS.primary} />
          </View>
          <Text style={styles.statValue}>{stat.value}</Text>
          <Text style={styles.statLabel}>{stat.label}</Text>
        </Pressable>
      ))}
    </View>
  );

  const renderOrder = ({ item }) => (
    <Pressable
      style={({ pressed }) => [
        styles.orderCardWrapper,
        pressed && styles.orderPressed,
      ]}
      onPress={() => navigation.navigate('OrderDetail', { order: item })}
    >
      <View style={styles.orderCard}>
        <Image source={{ uri: item.image }} style={styles.orderImage} />
        <View style={styles.orderContent}>
          <View style={styles.orderHeader}>
            <Text style={styles.orderCustomer}>{item.customer}</Text>
            <Text style={styles.orderTime}>{item.time}</Text>
          </View>
          <Text style={styles.orderItems}>{item.items}</Text>
          <View style={styles.orderActions}>
            <Pressable
              style={[styles.actionBtn, { backgroundColor: COLORS.success }]}
              onPress={() => handleAccept(item.id)}
            >
              <Text style={styles.actionText}>Accept</Text>
            </Pressable>
            <Pressable
              style={[styles.actionBtn, { backgroundColor: '#ef4444' }]}
              onPress={() => handleReject(item.id)}
            >
              <Text style={styles.actionText}>Reject</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Pressable>
  );

  const renderMenuChip = ({ item }) => (
    <View style={styles.menuChip}>
      <Text style={styles.menuChipIcon}>{item.icon}</Text>
      <Text style={styles.menuChipText}>{item.name}</Text>
    </View>
  );

  const renderSkeleton = () => (
    <View style={styles.skeletonContainer}>
      <Shimmer style={styles.skeletonStatus} />
      <Shimmer style={styles.skeletonBanner} />
      <Shimmer style={styles.skeletonEarnings} />
      <Shimmer style={styles.skeletonStats} />
      <Shimmer style={styles.skeletonOrders} />
      <Shimmer style={styles.skeletonMenu} />
    </View>
  );

  // ─── MAIN RENDER ─────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 80 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
            progressBackgroundColor={COLORS.white}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        {renderHeader()}

        {loading ? (
          renderSkeleton()
        ) : (
          <Animated.View
            style={{ opacity: fadeAnim, transform: [{ scale: scaleAnim }] }}
          >
            {/* Status Toggle */}
            {renderStatusToggle()}

            <View
              style={[
                styles.discoveryReadinessCard,
                readinessPresentation.ready && styles.discoveryReadinessReady,
              ]}
            >
              <View style={styles.discoveryReadinessHeader}>
                <Ionicons
                  name={
                    readinessPresentation.ready
                      ? 'checkmark-circle'
                      : 'information-circle'
                  }
                  size={20}
                  color={readinessPresentation.ready ? COLORS.success : COLORS.primary}
                />
                <Text style={styles.discoveryReadinessTitle}>
                  {readinessPresentation.ready
                    ? 'Customer visibility: ready'
                    : 'Customer visibility: action needed'}
                </Text>
              </View>
              {readinessPresentation.messages.map((message, index) => (
                <Text
                  key={`${index}-${message}`}
                  style={styles.discoveryReadinessMessage}
                >
                  {message}
                </Text>
              ))}
              {readinessPresentation.ready ? (
                <Text style={styles.discoveryReadinessHint}>
                  Customers must still be within the configured service area and radius.
                </Text>
              ) : null}
            </View>

            {/* Banner */}
            {renderBanner()}

            {/* Earnings */}
            {renderEarnings()}

            {/* Stats */}
            {renderStats()}

            {/* New Orders Section */}
            {newOrders.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>🆕 New Orders</Text>
                  <Pressable
                    style={({ pressed }) => [
                      styles.seeAllBtn,
                      pressed && styles.seeAllPressed,
                    ]}
                    onPress={() => navigation.navigate('AllOrders')}
                  >
                    <Text style={styles.seeAllText}>See All</Text>
                    <Ionicons
                      name="chevron-forward"
                      size={14}
                      color={COLORS.primary}
                    />
                  </Pressable>
                </View>
                <FlatList
                  data={newOrders}
                  renderItem={renderOrder}
                  keyExtractor={item => item.id}
                  scrollEnabled={false}
                />
              </View>
            )}

            {/* Today's Menu */}
            {/* Today's Menu */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>🍽️ Today's Menu</Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.seeAllBtn,
                    pressed && styles.seeAllPressed,
                  ]}
                  onPress={() => navigation.navigate('Menu')} // 👈 Changed here
                >
                  <Text style={styles.seeAllText}>Manage</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={COLORS.primary}
                  />
                </Pressable>
              </View>
              {menuItems.length > 0 ? (
                <FlatList
                  data={menuItems}
                  renderItem={renderMenuChip}
                  keyExtractor={item => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.menuList}
                />
              ) : (
                <Text style={styles.emptyText}>No menu items added yet.</Text>
              )}
            </View>
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

// ─── STYLES ──────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },

  // ─── HEADER ──────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  headerText: {
    marginLeft: 12,
  },
  greeting: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '500',
  },
  kitchenName: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.title,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  iconPressed: {
    transform: [{ scale: 0.92 }],
  },
  notifDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
    borderWidth: 1,
    borderColor: COLORS.white,
  },

  // ─── STATUS TOGGLE ──────────────────────────────────────
  statusCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIconWrapper: {
    marginRight: 10,
  },
  statusLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  statusSub: {
    fontSize: 11,
    marginTop: 1,
  },
  discoveryReadinessCard: {
    backgroundColor: '#fff7ed',
    borderColor: '#fed7aa',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  discoveryReadinessReady: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  discoveryReadinessHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  discoveryReadinessTitle: {
    marginLeft: 8,
    color: COLORS.title,
    fontSize: 13,
    fontWeight: '700',
  },
  discoveryReadinessMessage: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },
  discoveryReadinessHint: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 6,
  },

  // ─── BANNER ──────────────────────────────────────────────
  bannerCard: {
    height: 150,
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 16,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  bannerPressed: {
    transform: [{ scale: 0.98 }],
  },
  bannerImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  bannerGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '60%',
  },
  bannerOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bannerTextContainer: {
    flex: 1,
  },
  bannerTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  bannerSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    marginTop: 2,
  },
  bannerCta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 30,
    marginLeft: 10,
  },
  bannerCtaText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
    marginRight: 4,
  },

  // ─── EARNINGS ────────────────────────────────────────────
  earningsCard: {
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  earningsGradient: {
    padding: 18,
  },
  earningsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  earningsLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    fontWeight: '500',
  },
  earningsAmount: {
    color: COLORS.white,
    fontSize: 28,
    fontWeight: '900',
    marginTop: 2,
  },
  earningsGrowth: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  earningsGrowthText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    marginLeft: 4,
  },
  orderCount: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    minWidth: 72,
  },
  orderCountValue: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '900',
  },
  orderCountLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
    fontWeight: '600',
  },

  // ─── STATS ──────────────────────────────────────────────
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  statItem: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  statPressed: {
    transform: [{ scale: 0.92 }],
  },
  statIconBg: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.soft,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.title,
    marginTop: 2,
  },
  statLabel: {
    fontSize: 10,
    color: COLORS.muted,
    fontWeight: '500',
    marginTop: 1,
  },

  // ─── SECTION ─────────────────────────────────────────────
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.title,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  seeAllPressed: {
    opacity: 0.7,
  },
  seeAllText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '700',
    marginRight: 2,
  },

  // ─── ORDER CARD ──────────────────────────────────────────
  orderCardWrapper: {
    marginBottom: 10,
  },
  orderPressed: {
    transform: [{ scale: 0.98 }],
  },
  orderCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  orderImage: {
    width: 60,
    height: 60,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: '#f0ece8',
  },
  orderContent: {
    flex: 1,
    justifyContent: 'space-between',
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderCustomer: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.title,
  },
  orderTime: {
    fontSize: 11,
    color: COLORS.muted,
  },
  orderItems: {
    fontSize: 13,
    color: COLORS.text,
    marginVertical: 2,
  },
  orderActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  actionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  actionText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },

  // ─── MENU CHIPS ──────────────────────────────────────────
  menuList: {
    paddingVertical: 4,
  },
  menuChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 30,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  menuChipIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  menuChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },

  // ─── SKELETON LOADING ────────────────────────────────────
  skeletonContainer: {
    marginTop: 8,
  },
  skeletonCard: {
    backgroundColor: '#e5e7eb',
    borderRadius: 16,
    marginBottom: 16,
    height: 70,
    overflow: 'hidden',
  },
  shimmerLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.6)',
    width: width * 1.5,
    transform: [{ skewX: '-20deg' }],
  },
  skeletonStatus: { height: 64 },
  skeletonBanner: { height: 150 },
  skeletonEarnings: { height: 100 },
  skeletonStats: { height: 80 },
  skeletonOrders: { height: 200 },
  skeletonMenu: { height: 60 },
});

export default HomeScreen;
