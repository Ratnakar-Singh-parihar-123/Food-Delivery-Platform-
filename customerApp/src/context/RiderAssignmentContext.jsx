import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  AppState,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import AppText from '../components/common/AppText';
import { socket } from '../services/socket';
import { getCustomerOrders, getOrderDetails } from '../api/customerApi';
import { buildImageUrl } from '../utils/foodImageHelper';
import { useAppTheme } from '../theme/ThemeContext';
import { getRiderAssignmentKey } from '../utils/riderDetailsUtils';

const RiderAssignmentContext = createContext(null);

export function RiderAssignmentProvider({ children }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const [assignment, setAssignment] = useState(null);
  const seenAssignments = useRef(new Set());
  const timerRef = useRef(null);
  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const dismiss = useCallback(() => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -120,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => setAssignment(null));
  }, [opacity, translateY]);

  const showAssignment = useCallback(
    payload => {
      const assignmentKey = getRiderAssignmentKey(payload);
      if (!assignmentKey || !payload?.rider) return;
      if (seenAssignments.current.has(assignmentKey)) return;
      seenAssignments.current.add(assignmentKey);

      const navState = navigation.getState();
      const currentRoute = navState?.routes?.[navState.index];
      if (
        currentRoute?.name === 'TrackOrder' &&
        String(currentRoute.params?.order?._id || '') ===
          String(payload.parentOrderId || payload.orderId)
      ) {
        return;
      }

      setAssignment(payload);
      translateY.setValue(-120);
      opacity.setValue(0);
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(dismiss, 6500);
    },
    [dismiss, navigation, opacity, translateY],
  );

  const reconcileAssignments = useCallback(async () => {
    try {
      const response = await getCustomerOrders(
        { type: 'current', page: 1, limit: 20 },
      );
      const orders = Array.isArray(response?.data?.orders)
        ? response.data.orders
        : [];
      await Promise.all(
        orders.map(async order => {
          const orderId = order._id || order.id;
          if (!orderId) return;
          try {
            const details = await getOrderDetails(orderId);
            const subOrders = Array.isArray(details?.data?.subOrders)
              ? details.data.subOrders
              : [];
            subOrders.forEach(subOrder => {
              if (subOrder.rider) {
                seenAssignments.current.add(
                  `rider-assignment:${subOrder._id}:${subOrder.rider._id || subOrder.rider}`,
                );
              }
            });
            if (details?.data?.order?.rider) {
              seenAssignments.current.add(
                `rider-assignment:${orderId}:${details.data.order.rider._id || details.data.order.rider}`,
              );
            }
          } catch (_) {}
        }),
      );
    } catch (_) {}
  }, []);

  useEffect(() => {
    socket.on('rider:assigned', showAssignment);
    socket.on('connect', reconcileAssignments);
    reconcileAssignments();
    const appStateSubscription = AppState.addEventListener(
      'change',
      state => {
        if (state === 'active') reconcileAssignments();
      },
    );
    return () => {
      socket.off('rider:assigned', showAssignment);
      socket.off('connect', reconcileAssignments);
      appStateSubscription.remove();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [reconcileAssignments, showAssignment]);

  const openOrder = () => {
    if (!assignment) return;
    const orderId =
      assignment.parentOrderId || assignment.orderId;
    navigation.navigate('TrackOrder', {
      order: { _id: orderId },
    });
    dismiss();
  };

  const riderName = assignment?.rider?.name || 'Delivery partner';
  const riderImage = buildImageUrl(assignment?.rider?.profileImage);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const value = useMemo(() => ({ assignment, dismiss }), [assignment, dismiss]);

  return (
    <RiderAssignmentContext.Provider value={value}>
      {children}
      {assignment ? (
        <Animated.View
          pointerEvents="box-none"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            styles.banner,
            {
              top: insets.top + 10,
              opacity,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.bannerRow}>
            <View style={styles.riderAvatar}>
              {riderImage ? (
                <Image source={{ uri: riderImage }} style={styles.riderImage} />
              ) : (
                <Ionicons name="bicycle" size={24} color={colors.primary} />
              )}
            </View>
            <View style={styles.bannerCopy}>
              <AppText style={styles.bannerTitle}>
                {assignment.reassigned
                  ? 'Your delivery partner has been updated'
                  : 'Your delivery partner has been assigned'}
              </AppText>
              <AppText numberOfLines={2} style={styles.bannerBody}>
                {riderName} is on the way to your order.
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View assigned order"
              onPress={openOrder}
              style={styles.viewButton}
            >
              <AppText style={styles.viewButtonText}>View</AppText>
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </RiderAssignmentContext.Provider>
  );
}

export function useRiderAssignment() {
  const context = useContext(RiderAssignmentContext);
  if (!context) {
    throw new Error(
      'useRiderAssignment must be used within RiderAssignmentProvider.',
    );
  }
  return context;
}

const createStyles = colors =>
  StyleSheet.create({
    banner: {
      position: 'absolute',
      left: 14,
      right: 14,
      zIndex: 100,
      elevation: 12,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      backgroundColor: colors.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 18,
    },
    bannerRow: {
      minHeight: 78,
      paddingHorizontal: 10,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
    },
    riderAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      backgroundColor: colors.primaryLight,
    },
    riderImage: { width: '100%', height: '100%' },
    bannerCopy: { flex: 1, marginHorizontal: 10 },
    bannerTitle: {
      color: colors.title,
      fontSize: 13,
      fontWeight: '900',
    },
    bannerBody: {
      marginTop: 3,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 16,
    },
    viewButton: {
      minHeight: 38,
      minWidth: 58,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    viewButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  });
