import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  StatusBar,
  Animated,
  Easing,
  ActivityIndicator,
  RefreshControl,
  Alert,
  PermissionsAndroid,
  Platform,
  Dimensions,
  Modal,
  Vibration,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import Geolocation from '@react-native-community/geolocation';
import Sound from 'react-native-sound';
import io from 'socket.io-client';

import {
  getRiderProfile,
  toggleRiderOnline,
  getNearbyOrders,
  updateRiderLocation,
  riderAcceptOrder,
  riderRejectOrder,
  getToken,
  getRiderEarnings,
  getRiderBanners,
  SERVER_ORIGIN,
  SOCKET_URL,
} from '../../api/riderApi';
import { RiderBannerCarousel } from '../../components/RiderUI';
import { riderTheme } from '../../theme/riderTheme';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width - 40;
const MAX_ORDERS = 10;

// ─── Base URL for images ──────────────────────────────────
const BASE_URL = SERVER_ORIGIN;

const getImageUrl = url => {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  if (url.startsWith('/')) return BASE_URL + url;
  return BASE_URL + '/' + url;
};

const COLORS = {
  primary: riderTheme.primary,
  primaryDark: riderTheme.primaryDark,
  primaryLight: riderTheme.primarySoft,
  background: riderTheme.background,
  white: riderTheme.surface,
  title: riderTheme.title,
  text: riderTheme.text,
  muted: riderTheme.muted,
  lightMuted: '#94A3B8',
  border: riderTheme.border,
  success: riderTheme.success,
  danger: riderTheme.danger,
  warning: riderTheme.warning,
  info: riderTheme.info,
};

const STATUS_CONFIG = {
  ready_for_pickup: {
    label: 'Ready to Pick',
    color: '#059669',
    bg: '#D1FAE5',
    icon: 'bag-handle-outline',
  },
  rider_assigned: {
    label: 'Assigned',
    color: '#0284C7',
    bg: '#E0F2FE',
    icon: 'bicycle-outline',
  },
  picked_up: {
    label: 'Picked Up',
    color: '#D97706',
    bg: '#FEF3C7',
    icon: 'cube-outline',
  },
  on_the_way: {
    label: 'On The Way',
    color: '#FF6B35',
    bg: '#FFF0EA',
    icon: 'navigate-outline',
  },
  delivered: {
    label: 'Delivered',
    color: '#16A34A',
    bg: '#DCFCE7',
    icon: 'checkmark-done-circle-outline',
  },
  cancelled: {
    label: 'Cancelled',
    color: '#DC2626',
    bg: '#FEE2E2',
    icon: 'close-circle-outline',
  },
  rejected: {
    label: 'Rejected',
    color: '#475569',
    bg: '#F1F5F9',
    icon: 'ban-outline',
  },
};

const lightHaptic = () => {
  try {
    Vibration.vibrate(20);
  } catch {
    /* ignore */
  }
};

// ⭐ Banner loading skeleton component
function BannerSkeleton() {
  const shimmer = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.ease),
        }),
        Animated.timing(shimmer, {
          toValue: 0.4,
          duration: 700,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.ease),
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);

  return (
    <View style={styles.bannerSkeleton}>
      <Animated.View style={[styles.bannerSkeletonInner, { opacity: shimmer }]}>
        <View style={styles.bannerSkeletonBadge} />
        <View style={styles.bannerSkeletonTitle} />
        <View style={styles.bannerSkeletonSub} />
      </Animated.View>
    </View>
  );
}

export default function RiderHomeScreen({ navigation, route }) {
  // ─── State ──────────────────────────────────────────────
  const [profile, setProfile] = useState(null);
  const [isOnline, setIsOnline] = useState(false);
  const [nearbyOrders, setNearbyOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [locationStatus, setLocationStatus] = useState('loading');
  const [networkError, setNetworkError] = useState('');
  const [address, setAddress] = useState('Fetching location...');
  const [addressLoading, setAddressLoading] = useState(false);
  const [todayStats, setTodayStats] = useState({
    deliveries: 0,
    earnings: null,
    rating: 0,
  });
  const [banners, setBanners] = useState([]);
  const [bannersLoading, setBannersLoading] = useState(true);

  const [newOrder, setNewOrder] = useState(null);
  const [showOrderPopup, setShowOrderPopup] = useState(false);
  const [orderCountdown, setOrderCountdown] = useState(30);
  const orderCountdownRef = useRef(30);

  const [togglingOnline, setTogglingOnline] = useState(false);
  const [acceptingOrderId, setAcceptingOrderId] = useState(null);
  const [rejectingOrderId, setRejectingOrderId] = useState(null);

  // ─── Animations & Refs ────────────────────────────────────
  const topSlide = useRef(new Animated.Value(-500)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(20)).current;

  // ⭐ NEW: Toggle switch thumb animation (0 = offline, 1 = online)
  const toggleAnim = useRef(new Animated.Value(0)).current;

  const previousOrderIds = useRef(new Set());
  const soundRef = useRef(null);
  const vibrationIntervalRef = useRef(null);
  const socketRef = useRef(null);
  const pollIntervalRef = useRef(null);
  const countdownIntervalRef = useRef(null);

  const isOnlineRef = useRef(false);
  const profileRef = useRef(null);
  const newOrderRef = useRef(null);
  const closePopupRef = useRef(null);

  isOnlineRef.current = isOnline;
  profileRef.current = profile;
  newOrderRef.current = newOrder;

  // ⭐ NEW: Animate the toggle thumb whenever isOnline changes
  useEffect(() => {
    Animated.spring(toggleAnim, {
      toValue: isOnline ? 1 : 0,
      useNativeDriver: true,
      tension: 80,
      friction: 8,
    }).start();
  }, [isOnline, toggleAnim]);

  // ⭐ NEW: Interpolate thumb position (0 → 24px travel)
  const thumbTranslate = toggleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 24],
  });

  // ─── Helper: Sort by latest createdAt and limit ──────
  const sortAndLimitOrders = useCallback(orders => {
    if (!orders || orders.length === 0) return [];
    const sorted = [...orders].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    );
    return sorted.slice(0, MAX_ORDERS);
  }, []);

  // ─── Banners ───────────────────────────────────────────
  const loadBanners = useCallback(async () => {
    try {
      setBannersLoading(true);
      const res = await getRiderBanners();
      const list =
        res?.data?.banners ||
        res?.banners ||
        (Array.isArray(res?.data) ? res.data : []);
      setBanners(Array.isArray(list) ? list : []);
    } catch {
      setBanners([]);
    } finally {
      setBannersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  // ─── Ringtone ──────────────────────────────────────────
  const stopRingtone = () => {
    try {
      if (soundRef.current) {
        const s = soundRef.current;
        s.stop(() => {
          try {
            s.release();
          } catch {
            /* ignore */
          }
          if (soundRef.current === s) soundRef.current = null;
        });
      }
    } catch {
      /* ignore */
    }
    if (vibrationIntervalRef.current) {
      clearInterval(vibrationIntervalRef.current);
      vibrationIntervalRef.current = null;
    }
    try {
      Vibration.cancel();
    } catch {
      /* ignore */
    }
  };

  const playRingtone = () => {
    try {
      if (soundRef.current) {
        const old = soundRef.current;
        old.stop(() => {
          try {
            old.release();
          } catch {
            /* ignore */
          }
        });
        soundRef.current = null;
      }
      const fileName =
        Platform.OS === 'android' ? 'new_order' : 'new_order.mp3';
      const newSound = new Sound(fileName, Sound.MAIN_BUNDLE, error => {
        if (error) return;
        try {
          newSound.setNumberOfLoops(-1);
          newSound.play();
        } catch {
          /* ignore */
        }
      });
      soundRef.current = newSound;
    } catch {
      /* fall back to vibration only */
    }
    if (vibrationIntervalRef.current)
      clearInterval(vibrationIntervalRef.current);
    try {
      Vibration.vibrate(500);
    } catch {
      /* ignore */
    }
    vibrationIntervalRef.current = setInterval(() => {
      try {
        Vibration.vibrate(500);
      } catch {
        /* ignore */
      }
    }, 2000);
  };

  // ─── Popup control ─────────────────────────────────────
  const closePopup = useCallback(() => {
    stopRingtone();
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    Animated.timing(topSlide, {
      toValue: -500,
      duration: 250,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setShowOrderPopup(false);
      setNewOrder(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topSlide]);
  closePopupRef.current = closePopup;

  const triggerNewOrderPopup = useCallback(
    order => {
      setNewOrder(order);
      setShowOrderPopup(true);
      orderCountdownRef.current = 30;
      setOrderCountdown(orderCountdownRef.current);
      playRingtone();
      topSlide.setValue(-500);
      Animated.timing(topSlide, {
        toValue: 0,
        duration: 350,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      if (countdownIntervalRef.current)
        clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = setInterval(() => {
        orderCountdownRef.current -= 1;
        setOrderCountdown(Math.max(orderCountdownRef.current, 0));
        if (orderCountdownRef.current <= 0) closePopupRef.current?.();
      }, 1000);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [topSlide],
  );

  // ─── Reverse Geocoding ────────────────────────────────────
  const reverseGeocode = async (lat, lng) => {
    try {
      setAddressLoading(true);
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
      const response = await fetch(url, {
        headers: { 'User-Agent': 'FoodMitra Delivery Partner/1.0' },
      });
      const data = await response.json();
      if (data && data.display_name) return data.display_name;
      return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    } catch {
      return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    } finally {
      setAddressLoading(false);
    }
  };

  // ─── Location ──────────────────────────────────────────
  const requestLocationPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch {
        return false;
      }
    }
    return true;
  };

  const getCurrentLocation = async () => {
    const hasPermission = await requestLocationPermission();
    if (!hasPermission) {
      setAddress('Location permission denied');
      setLocationStatus('permission_denied');
      return;
    }
    const isGeolocationAvailable =
      Geolocation && typeof Geolocation.getCurrentPosition === 'function';
    if (!isGeolocationAvailable) {
      setAddress('Location unavailable');
      setLocationStatus('error');
      return;
    }
    Geolocation.getCurrentPosition(
      async pos => {
        const { latitude, longitude } = pos.coords;
        setLocationStatus('ready');
        const addr = await reverseGeocode(latitude, longitude);
        setAddress(addr);
        updateRiderLocation({ latitude, longitude }).catch(() => {});
      },
      error => {
        const gpsDisabled = error?.code === 2;
        setLocationStatus(gpsDisabled ? 'gps_disabled' : 'error');
        setAddress(
          gpsDisabled
            ? 'Device location is turned off'
            : 'Unable to fetch live location',
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  };

  // ─── Fetch Data ──────────────────────────────────────────
  const fetchData = async () => {
    try {
      setLoading(true);
      const profileRes = await getRiderProfile();
      setProfile(profileRes.data.rider);
      setIsOnline(profileRes.data.rider.isOnline || false);
      setNetworkError('');

      const ordersRes = await getNearbyOrders();
      const orders = ordersRes.data.orders || [];
      const sortedLimited = sortAndLimitOrders(orders);
      setNearbyOrders(sortedLimited);
      sortedLimited.forEach(o => previousOrderIds.current.add(o._id));

      try {
        const earningsRes = await getRiderEarnings();
        const todayEarnings = earningsRes.data?.today;
        setTodayStats({
          deliveries: Number(earningsRes.data?.deliveries || 0),
          earnings:
            todayEarnings == null || !Number.isFinite(Number(todayEarnings))
              ? null
              : Number(todayEarnings),
          rating: Number(
            earningsRes.data?.rating ||
              profileRes.data?.rider?.rating?.average ||
              0,
          ),
        });
      } catch {
        setTodayStats({
          deliveries: Number(
            profileRes.data?.rider?.stats?.completedDeliveries || 0,
          ),
          earnings: null,
          rating: Number(profileRes.data?.rider?.rating?.average || 0),
        });
      }
    } catch (error) {
      console.error('Fetch Home Error:', error);
      setNetworkError(
        error.response?.data?.message ||
          'We could not load your latest rider data.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ─── Polling ────────────────────────────────────────────
  const checkForNewOrders = useCallback(async () => {
    if (!isOnlineRef.current) return;
    try {
      const ordersRes = await getNearbyOrders();
      const orders = ordersRes.data.orders || [];
      const sortedLimited = sortAndLimitOrders(orders);

      const newOrders = sortedLimited.filter(
        o => !previousOrderIds.current.has(o._id),
      );
      if (newOrders.length > 0) {
        triggerNewOrderPopup(newOrders[0]);
        newOrders.forEach(o => previousOrderIds.current.add(o._id));
      }
      setNearbyOrders(sortedLimited);
    } catch (error) {
      console.warn('Polling error:', error);
    }
  }, [sortAndLimitOrders, triggerNewOrderPopup]);

  // ─── Mount effect ────────────────────────────────────────
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(slideUp, {
        toValue: 0,
        tension: 50,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();

    getCurrentLocation();
    fetchData();

    pollIntervalRef.current = setInterval(checkForNewOrders, 5000);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      stopRingtone();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Socket effect ───────────────────────────────────────
  useEffect(() => {
    if (!isOnline) return undefined;
    let active = true;

    (async () => {
      const token = await getToken();
      if (!active || !token) return;

      const socket = io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket', 'polling'],
        tryAllTransports: true,
        reconnection: true,
      });
      socketRef.current = socket;

      socket.on('new_ready_order', order => {
        if (!previousOrderIds.current.has(order._id)) {
          setNearbyOrders(prev => {
            const updated = [order, ...prev];
            const sortedLimited = sortAndLimitOrders(updated);
            const currentIds = new Set(sortedLimited.map(o => o._id));
            previousOrderIds.current.forEach(id => {
              if (!currentIds.has(id)) previousOrderIds.current.delete(id);
            });
            previousOrderIds.current.add(order._id);
            return sortedLimited;
          });
          triggerNewOrderPopup(order);
        }
      });

      socket.on('order:taken', payload => {
        const takenId = String(payload?.orderId || '');
        if (!takenId) return;
        setNearbyOrders(prev => prev.filter(o => String(o._id) !== takenId));
        previousOrderIds.current.delete(takenId);

        const currentNew = newOrderRef.current;
        if (currentNew && String(currentNew._id) === takenId) {
          closePopupRef.current?.();
        }
      });

      socket.on('order:available', payload => {
        const excluded = payload?.excludedRiderId;
        const currentProfile = profileRef.current;
        if (
          excluded &&
          currentProfile &&
          String(excluded) === String(currentProfile._id)
        ) {
          return;
        }
        checkForNewOrders();
      });

      socket.on('connect', () => {
        checkForNewOrders();
      });

      socket.on('connect_error', err => {
        console.warn('Socket connection error:', err.message);
      });
    })();

    return () => {
      active = false;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchData(), loadBanners()]);
    getCurrentLocation();
  };

  useEffect(() => {
    if (route?.params?.retryLocation) getCurrentLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.retryLocation]);

  // ─── Order Actions ───────────────────────────────────────
  const handleToggleOnline = async () => {
    if (togglingOnline) return;
    const newStatus = !isOnline;
    try {
      setTogglingOnline(true);
      lightHaptic();
      await toggleRiderOnline({ isOnline: newStatus });
      setIsOnline(newStatus);
    } catch (error) {
      Alert.alert('Status Error', 'Could not update online status.');
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleAcceptOrder = async orderId => {
    if (acceptingOrderId === orderId || rejectingOrderId === orderId) return;
    try {
      setAcceptingOrderId(orderId);
      lightHaptic();
      await riderAcceptOrder({ orderId });
      setNearbyOrders(prev =>
        prev.filter(o => String(o._id) !== String(orderId)),
      );
      previousOrderIds.current.delete(orderId);

      const currentNew = newOrderRef.current;
      if (currentNew && String(currentNew._id) === String(orderId)) {
        closePopup();
      }
      Alert.alert('Order Accepted!', 'Navigating to pickup details.');
    } catch (error) {
      Alert.alert(
        'Order not accepted',
        error.response?.data?.message || 'Failed to accept order.',
      );
    } finally {
      setAcceptingOrderId(null);
    }
  };

  const handleRejectOrder = async orderId => {
    if (rejectingOrderId === orderId || acceptingOrderId === orderId) return;
    try {
      setRejectingOrderId(orderId);
      lightHaptic();
      await riderRejectOrder({ orderId, reason: 'Rider unavailable' });
      setNearbyOrders(prev =>
        prev.filter(o => String(o._id) !== String(orderId)),
      );
      previousOrderIds.current.delete(orderId);

      const currentNew = newOrderRef.current;
      if (currentNew && String(currentNew._id) === String(orderId)) {
        closePopup();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to reject order.');
    } finally {
      setRejectingOrderId(null);
    }
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  // ─── Render Order Card ──────────────────────────────────
  const renderOrderCard = order => {
    const statusMeta = STATUS_CONFIG[order.status] || {
      label: order.status?.replace(/_/g, ' ') || 'Order',
      color: COLORS.muted,
      bg: '#F1F5F9',
      icon: 'receipt-outline',
    };

    const firstItem = order.items?.[0];
    const imageUri =
      getImageUrl(firstItem?.image) ||
      getImageUrl(firstItem?.foodItem?.image) ||
      getImageUrl(order.vendor?.logo) ||
      null;

    const totalItems = order.items?.length || 0;
    const distance = order.distance
      ? `${order.distance.toFixed(1)} km`
      : 'Distance unavailable';
    const isAccepting = acceptingOrderId === order._id;
    const isRejecting = rejectingOrderId === order._id;

    return (
      <Pressable
        key={order._id}
        style={styles.orderCard}
        onPress={() =>
          navigation.navigate('RiderOrderDetails', { orderId: order._id })
        }
      >
        <View style={styles.orderCardInner}>
          <View style={styles.orderImageContainer}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.orderImage} />
            ) : (
              <View style={styles.orderImagePlaceholder}>
                <Ionicons
                  name="fast-food-outline"
                  size={28}
                  color={COLORS.lightMuted}
                />
              </View>
            )}
            {totalItems > 1 && (
              <View style={styles.orderItemCountBadge}>
                <Text style={styles.orderItemCountText}>+{totalItems - 1}</Text>
              </View>
            )}
          </View>

          <View style={styles.orderInfo}>
            <View style={styles.orderHeaderRow}>
              <Text style={styles.orderId}>#{order.orderNumber || '0000'}</Text>
              <View
                style={[
                  styles.orderStatusBadge,
                  { backgroundColor: statusMeta.bg },
                ]}
              >
                <Ionicons
                  name={statusMeta.icon}
                  size={12}
                  color={statusMeta.color}
                />
                <Text
                  style={[styles.orderStatusText, { color: statusMeta.color }]}
                >
                  {statusMeta.label}
                </Text>
              </View>
            </View>

            <Text style={styles.orderVendorName} numberOfLines={1}>
              {order.vendor?.businessName || 'FoodMitra Partner'}
            </Text>

            <Text style={styles.orderItemsSummary} numberOfLines={1}>
              {firstItem
                ? `${firstItem.quantity}x ${firstItem.name || 'Item'}`
                : 'Multiple items'}
              {totalItems > 1 ? ` +${totalItems - 1} more` : ''}
            </Text>

            <View style={styles.orderMetaRow}>
              <View style={styles.orderMetaItem}>
                <Ionicons
                  name="navigate-outline"
                  size={14}
                  color={COLORS.muted}
                />
                <Text style={styles.orderMetaText}>{distance}</Text>
              </View>
              <View style={styles.orderMetaItem}>
                <Ionicons name="cash-outline" size={14} color={COLORS.muted} />
                <Text style={styles.orderMetaText}>
                  ₹{order.pricing?.grandTotal || 0}
                </Text>
              </View>
            </View>

            <View style={styles.orderActionRow}>
              <Pressable
                style={[styles.orderActionBtn, styles.orderRejectBtn]}
                onPress={() => handleRejectOrder(order._id)}
                disabled={isAccepting || isRejecting}
              >
                {isRejecting ? (
                  <ActivityIndicator size="small" color={COLORS.text} />
                ) : (
                  <Text style={styles.orderRejectText}>Decline</Text>
                )}
              </Pressable>
              <Pressable
                style={[styles.orderActionBtn, styles.orderAcceptBtn]}
                onPress={() => handleAcceptOrder(order._id)}
                disabled={isAccepting || isRejecting}
              >
                <LinearGradient
                  colors={[COLORS.primary, COLORS.primaryDark]}
                  style={styles.orderAcceptGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  {isAccepting ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.orderAcceptText}>Accept</Text>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  const isPopupOrderAccepting = !!(
    newOrder && acceptingOrderId === newOrder._id
  );
  const isPopupOrderRejecting = !!(
    newOrder && rejectingOrderId === newOrder._id
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <Animated.View
        style={[
          styles.container,
          { opacity: fadeAnim, transform: [{ translateY: slideUp }] },
        ]}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.primary}
            />
          }
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                style={styles.avatar}
              >
                <Text style={styles.avatarText}>
                  {profile?.firstName?.[0] || 'R'}
                </Text>
              </LinearGradient>
              <View>
                <Text style={styles.greeting}>{getGreeting()}</Text>
                <Text style={styles.riderName}>
                  {profile?.firstName} {profile?.lastName}
                </Text>
              </View>
            </View>

            {/* ⭐ NEW: Premium animated toggle switch */}
            <Pressable
              style={styles.onlineToggleContainer}
              onPress={handleToggleOnline}
              disabled={togglingOnline}
              accessibilityRole="switch"
              accessibilityState={{ checked: isOnline }}
              hitSlop={6}
            >
              <LinearGradient
                colors={
                  isOnline ? ['#22C55E', '#16A34A'] : ['#E2E8F0', '#CBD5E1']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.toggleTrack}
              >
                <Animated.View
                  style={[
                    styles.toggleThumb,
                    { transform: [{ translateX: thumbTranslate }] },
                  ]}
                >
                  {togglingOnline && (
                    <ActivityIndicator
                      size="small"
                      color={isOnline ? COLORS.success : COLORS.muted}
                    />
                  )}
                </Animated.View>
              </LinearGradient>
              <Text
                style={[
                  styles.toggleLabel,
                  isOnline && styles.toggleLabelActive,
                ]}
              >
                {isOnline ? 'ONLINE' : 'OFFLINE'}
              </Text>
            </Pressable>
          </View>

          {/* Dynamic Rider Banners */}
          {bannersLoading ? (
            <View style={styles.bannerSection}>
              <BannerSkeleton />
            </View>
          ) : banners.length > 0 ? (
            <View style={styles.bannerSection}>
              <RiderBannerCarousel
                banners={banners}
                serverOrigin={SERVER_ORIGIN}
              />
            </View>
          ) : null}

          {/* Location */}
          <View style={styles.locationCard}>
            <View style={styles.locationIconWrap}>
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                style={styles.locationIconGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="location" size={18} color="#FFF" />
              </LinearGradient>
            </View>

            <View style={styles.locationInfo}>
              <View style={styles.locationLabelRow}>
                <View style={styles.locationLiveDot} />
                <Text style={styles.locationLabel}>CURRENT LOCATION</Text>
              </View>

              <Text style={styles.locationText} numberOfLines={2}>
                {addressLoading
                  ? 'Fetching your current location...'
                  : address || 'Location not available'}
              </Text>
              {locationStatus !== 'ready' && locationStatus !== 'loading' && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    navigation.navigate('RiderLocationAccess', {
                      reason: locationStatus,
                    })
                  }
                  style={styles.locationFix}
                >
                  <Text style={styles.locationFixText}>
                    Fix location access
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={COLORS.primaryDark}
                  />
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={getCurrentLocation}
              disabled={addressLoading}
              hitSlop={10}
              style={({ pressed }) => [
                styles.refreshLocation,
                pressed && styles.refreshLocationPressed,
                addressLoading && styles.refreshLocationDisabled,
              ]}
            >
              {addressLoading ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Ionicons name="refresh" size={18} color={COLORS.primary} />
              )}
            </Pressable>
          </View>

          {/* Stats */}
          <View style={styles.statsRow}>
            <LinearGradient
              colors={['#FFF5EF', '#FFFFFF']}
              style={styles.statCard}
            >
              <View
                style={[styles.statIconWrap, { backgroundColor: '#FFE9DD' }]}
              >
                <Ionicons name="bicycle" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.statValue}>{todayStats.deliveries}</Text>
              <Text style={styles.statLabel}>Deliveries</Text>
            </LinearGradient>
            <LinearGradient
              colors={['#F0FDF4', '#FFFFFF']}
              style={styles.statCard}
            >
              <View
                style={[styles.statIconWrap, { backgroundColor: '#DCFCE7' }]}
              >
                <Ionicons
                  name="wallet-outline"
                  size={18}
                  color={COLORS.success}
                />
              </View>
              <Text style={styles.statValue}>
                {todayStats.earnings == null ? '—' : `₹${todayStats.earnings}`}
              </Text>
              <Text style={styles.statLabel}>Earnings</Text>
            </LinearGradient>
            <LinearGradient
              colors={['#FEFCE8', '#FFFFFF']}
              style={styles.statCard}
            >
              <View
                style={[styles.statIconWrap, { backgroundColor: '#FEF9C3' }]}
              >
                <Ionicons name="star" size={18} color="#EAB308" />
              </View>
              <Text style={styles.statValue}>{todayStats.rating}</Text>
              <Text style={styles.statLabel}>Rating</Text>
            </LinearGradient>
          </View>

          {/* Nearby Orders List */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionTitle}>Nearby Orders</Text>
              {nearbyOrders.length > 0 && (
                <View style={styles.sectionCountBadge}>
                  <Text style={styles.sectionCountText}>
                    {nearbyOrders.length}
                  </Text>
                </View>
              )}
            </View>
            <Pressable onPress={() => navigation.navigate('Orders')}>
              <Text style={styles.sectionAction}>View All</Text>
            </Pressable>
          </View>

          {networkError && nearbyOrders.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={38}
                  color={COLORS.danger}
                />
              </View>
              <Text style={styles.emptyText}>Connection issue</Text>
              <Text style={styles.emptySubtext}>{networkError}</Text>
              <Pressable
                onPress={onRefresh}
                style={styles.retryButton}
                accessibilityRole="button"
              >
                <Ionicons name="refresh-outline" size={16} color="#FFF" />
                <Text style={styles.retryButtonText}>Try again</Text>
              </Pressable>
            </View>
          ) : nearbyOrders.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <Ionicons
                  name="cube-outline"
                  size={42}
                  color={COLORS.lightMuted}
                />
              </View>
              <Text style={styles.emptyText}>No Orders Available</Text>
              <Text style={styles.emptySubtext}>
                Stay online! New orders will pop up automatically.
              </Text>
            </View>
          ) : (
            nearbyOrders.map(order => renderOrderCard(order))
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      </Animated.View>

      {/* ─── NEW ORDER POPUP (Premium) ─────────────────── */}
      {showOrderPopup && newOrder && (
        <Modal transparent visible={showOrderPopup} animationType="none">
          <View style={styles.modalOverlay}>
            <Animated.View
              style={[
                styles.modalContainer,
                { transform: [{ translateY: topSlide }] },
              ]}
            >
              <LinearGradient
                colors={['#FFFFFF', '#FFFAF8']}
                style={styles.modalContent}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                {/* Header */}
                <View style={styles.modalHeader}>
                  <LinearGradient
                    colors={[COLORS.primary, COLORS.primaryDark]}
                    style={styles.modalAlertBadge}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Ionicons name="flash" size={14} color="#FFF" />
                    <Text style={styles.modalAlertText}>NEW ORDER</Text>
                  </LinearGradient>
                  <View style={styles.modalCountdown}>
                    <Ionicons
                      name="time-outline"
                      size={14}
                      color={COLORS.danger}
                    />
                    <Text style={styles.modalCountdownText}>
                      {orderCountdown}s
                    </Text>
                  </View>
                  <Pressable onPress={closePopup} style={styles.modalCloseBtn}>
                    <Ionicons name="close" size={22} color={COLORS.title} />
                  </Pressable>
                </View>

                {/* Image */}
                <View style={styles.modalImageContainer}>
                  <View style={styles.modalImageWrapper}>
                    {(() => {
                      const firstItem = newOrder.items?.[0];
                      const imageUrl =
                        getImageUrl(firstItem?.image) ||
                        getImageUrl(firstItem?.foodItem?.image) ||
                        getImageUrl(newOrder.vendor?.logo);
                      return imageUrl ? (
                        <Image
                          source={{ uri: imageUrl }}
                          style={styles.modalImage}
                        />
                      ) : (
                        <View style={styles.modalImagePlaceholder}>
                          <Ionicons
                            name="fast-food-outline"
                            size={40}
                            color={COLORS.lightMuted}
                          />
                        </View>
                      );
                    })()}
                    <View style={styles.modalItemCount}>
                      <Text style={styles.modalItemCountText}>
                        {newOrder.items?.length || 1} Items
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Main Info */}
                <View style={styles.modalMainInfo}>
                  <Text style={styles.modalOrderTitle}>
                    Order #{newOrder.orderNumber || '0000'}
                  </Text>
                  <Text style={styles.modalVendorName}>
                    {newOrder.vendor?.businessName || 'FoodMitra Restaurant'}
                  </Text>
                  <Text style={styles.modalItemsSummary} numberOfLines={2}>
                    {newOrder.items
                      ?.map(i => `${i.quantity}x ${i.name}`)
                      .join(', ')}
                  </Text>

                  {newOrder.pickupCode && (
                    <View style={styles.modalPickupRow}>
                      <Ionicons
                        name="key-outline"
                        size={16}
                        color={COLORS.primary}
                      />
                      <Text style={styles.modalPickupText}>
                        Pickup Code:{' '}
                        <Text style={{ fontWeight: '900' }}>
                          {newOrder.pickupCode}
                        </Text>
                      </Text>
                    </View>
                  )}

                  <View style={styles.modalMetaRow}>
                    <View style={styles.modalMetaChip}>
                      <Ionicons
                        name="navigate-outline"
                        size={14}
                        color={COLORS.muted}
                      />
                      <Text style={styles.modalMetaText}>
                        {newOrder.distance
                          ? `${newOrder.distance.toFixed(1)} km`
                          : 'Distance unavailable'}
                      </Text>
                    </View>
                    <View style={styles.modalMetaChip}>
                      <Ionicons
                        name="cash-outline"
                        size={14}
                        color={COLORS.muted}
                      />
                      <Text style={styles.modalMetaText}>
                        ₹{newOrder.pricing?.grandTotal || 0}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Address */}
                <Pressable
                  style={styles.modalAddressContainer}
                  onPress={() => {
                    const loc = newOrder.deliveryAddress?.location;
                    if (loc?.coordinates) {
                      const [lng, lat] = loc.coordinates;
                      const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
                      Linking.openURL(url).catch(() =>
                        Alert.alert('Error', 'Unable to open maps'),
                      );
                    } else {
                      Alert.alert('Info', 'Location not available');
                    }
                  }}
                >
                  <Ionicons
                    name="location-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                  <View style={styles.modalAddressTextContainer}>
                    <Text style={styles.modalAddressLine} numberOfLines={1}>
                      {newOrder.deliveryAddress?.addressLine ||
                        'Customer address'}
                    </Text>
                    {(newOrder.deliveryAddress?.landmark ||
                      newOrder.deliveryAddress?.city) && (
                      <Text style={styles.modalAddressSub} numberOfLines={1}>
                        {[
                          newOrder.deliveryAddress?.landmark,
                          newOrder.deliveryAddress?.city,
                          newOrder.deliveryAddress?.pincode,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </Text>
                    )}
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={COLORS.muted}
                  />
                </Pressable>

                {/* Actions */}
                <View style={styles.modalActionRow}>
                  <Pressable
                    style={[styles.modalActionBtn, styles.modalRejectBtn]}
                    onPress={() => handleRejectOrder(newOrder._id)}
                    disabled={isPopupOrderAccepting || isPopupOrderRejecting}
                  >
                    {isPopupOrderRejecting ? (
                      <ActivityIndicator size="small" color={COLORS.text} />
                    ) : (
                      <Text style={styles.modalRejectText}>Decline</Text>
                    )}
                  </Pressable>
                  <Pressable
                    style={[styles.modalActionBtn, styles.modalAcceptBtn]}
                    onPress={() => handleAcceptOrder(newOrder._id)}
                    disabled={isPopupOrderAccepting || isPopupOrderRejecting}
                  >
                    <LinearGradient
                      colors={[COLORS.primary, COLORS.primaryDark]}
                      style={styles.modalAcceptGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                    >
                      {isPopupOrderAccepting ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <>
                          <Text style={styles.modalAcceptText}>
                            Accept Order
                          </Text>
                          <Ionicons
                            name="arrow-forward-circle"
                            size={20}
                            color="#FFF"
                          />
                        </>
                      )}
                    </LinearGradient>
                  </Pressable>
                </View>
              </LinearGradient>
            </Animated.View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background, paddingBottom: 30 },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  avatarText: { fontSize: 20, fontWeight: '800', color: '#FFF' },
  greeting: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },
  riderName: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.title,
    letterSpacing: -0.3,
  },

  /* ─── ⭐ NEW: TOGGLE SWITCH ────────────────────────── */
  onlineToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  toggleTrack: {
    width: 54,
    height: 30,
    borderRadius: 15,
    padding: 2,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  toggleThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  toggleLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.muted,
    letterSpacing: 0.6,
  },
  toggleLabelActive: {
    color: COLORS.success,
  },

  /* ─── BANNERS ─────────────────────────────────────── */
  bannerSection: {
    marginBottom: 16,
  },
  bannerSkeleton: {
    width: '100%',
    height: 130,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bannerSkeletonInner: {
    flex: 1,
    padding: 16,
    justifyContent: 'flex-end',
  },
  bannerSkeletonBadge: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 70,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
  },
  bannerSkeletonTitle: {
    width: '65%',
    height: 18,
    borderRadius: 6,
    backgroundColor: '#E2E8F0',
    marginBottom: 8,
  },
  bannerSkeletonSub: {
    width: '45%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E2E8F0',
  },

  /* Location */
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFE4D6',
    marginBottom: 16,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  locationIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFF0EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationIconGradient: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  locationInfo: { flex: 1 },
  locationLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  locationLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.success,
  },
  locationLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.muted,
    letterSpacing: 0.9,
  },
  locationText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.title,
    lineHeight: 18,
  },
  locationFix: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  locationFixText: {
    color: COLORS.primaryDark,
    fontSize: 11,
    fontWeight: '900',
  },
  refreshLocation: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFF0EA',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FFD9C7',
  },
  refreshLocationPressed: {
    backgroundColor: '#FFE4D6',
    transform: [{ scale: 0.94 }],
  },
  refreshLocationDisabled: { opacity: 0.6 },

  /* Stats */
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 22,
  },
  statCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.title,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 2,
  },

  /* Section */
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.title },
  sectionCountBadge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: '#FFF0EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  sectionAction: { fontSize: 13, fontWeight: '700', color: COLORS.primary },

  /* Empty */
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyText: { fontSize: 15, fontWeight: '700', color: COLORS.title },
  emptySubtext: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  retryButton: {
    height: 40,
    marginTop: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  retryButtonText: { color: '#FFF', fontSize: 12, fontWeight: '900' },

  /* ─── Order Card ─────────────────────────────────────── */
  orderCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 3,
  },
  orderCardInner: { flexDirection: 'row', gap: 14 },
  orderImageContainer: {
    position: 'relative',
    width: 80,
    height: 80,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
  },
  orderImage: { width: '100%', height: '100%' },
  orderImagePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  orderItemCountBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderTopLeftRadius: 8,
  },
  orderItemCountText: { fontSize: 10, fontWeight: '800', color: '#FFF' },
  orderInfo: { flex: 1, justifyContent: 'space-between' },
  orderHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderId: { fontSize: 14, fontWeight: '800', color: COLORS.title },
  orderStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  orderStatusText: { fontSize: 10, fontWeight: '800' },
  orderVendorName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
    marginTop: 2,
  },
  orderItemsSummary: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '500',
    marginTop: 1,
  },
  orderMetaRow: { flexDirection: 'row', gap: 14, marginTop: 4 },
  orderMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  orderMetaText: { fontSize: 12, fontWeight: '600', color: COLORS.muted },
  orderActionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  orderActionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderRejectBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  orderRejectText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  orderAcceptGradient: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderAcceptText: { fontSize: 13, fontWeight: '800', color: '#FFF' },

  /* ─── POPUP MODAL ────────────────────────────────────── */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 50 : 30,
  },
  modalContainer: { width: width - 28 },
  modalContent: {
    borderRadius: 28,
    padding: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 107, 53, 0.3)',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalAlertBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  modalAlertText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 0.8,
  },
  modalCountdown: {
    marginLeft: 'auto',
    marginRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  modalCountdownText: { color: COLORS.danger, fontSize: 12, fontWeight: '900' },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalImageContainer: {
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  modalImageWrapper: {
    position: 'relative',
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  modalImagePlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  modalItemCount: {
    position: 'absolute',
    bottom: -6,
    right: -12,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 12,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  modalItemCountText: { fontSize: 10, fontWeight: '800', color: '#FFF' },
  modalMainInfo: { alignItems: 'center', marginVertical: 8 },
  modalOrderTitle: { fontSize: 20, fontWeight: '900', color: COLORS.title },
  modalVendorName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 2,
  },
  modalItemsSummary: {
    fontSize: 14,
    color: COLORS.muted,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 2,
  },
  modalPickupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: '#FFF0EA',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  modalPickupText: { fontSize: 13, color: COLORS.title, fontWeight: '700' },
  modalMetaRow: { flexDirection: 'row', gap: 16, marginTop: 6 },
  modalMetaChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  modalMetaText: { fontSize: 13, fontWeight: '600', color: COLORS.muted },
  modalAddressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    marginTop: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalAddressTextContainer: { flex: 1 },
  modalAddressLine: { fontSize: 14, fontWeight: '700', color: COLORS.title },
  modalAddressSub: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  modalActionRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  modalActionBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    overflow: 'hidden',
  },
  modalRejectBtn: {
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalRejectText: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  modalAcceptGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalAcceptText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 0.2,
  },
});
