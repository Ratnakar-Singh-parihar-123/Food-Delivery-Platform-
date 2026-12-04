// screens/partner/OrdersScreen.js
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  StatusBar,
  Image,
  TextInput,
  RefreshControl,
  Animated,
  Dimensions,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';
import { connectTiffinHouseSocket } from '../../api/tiffinHouseSocket';
import { normalizeTiffinOrder } from '../../utils/tiffinOrder';

const { width } = Dimensions.get('window');

// ─── TAB CONFIG ───────────────────────────────────────────
const TAB_DATA = [
  { id: 'Active', label: 'Active', icon: 'time-outline' },
  { id: 'New', label: 'New', icon: 'calendar-outline' },
  { id: 'Completed', label: 'Completed', icon: 'checkmark-done-outline' },
  { id: 'Cancelled', label: 'Cancelled', icon: 'close-outline' },
];

const STATUS_COLORS = {
  placed: '#8b5cf6',
  confirmed: '#3b82f6',
  preparing: '#f59e0b',
  ready_for_pickup: '#3b82f6',
  rider_assigned: '#3b82f6',
  picked_up: '#3b82f6',
  on_the_way: '#3b82f6',
  delivered: '#22c55e',
  cancelled: '#ef4444',
  rejected: '#ef4444',
};

const STATUS_ICONS = {
  placed: 'alert-circle',
  confirmed: 'checkmark-circle',
  preparing: 'time',
  ready_for_pickup: 'checkmark-circle',
  rider_assigned: 'bicycle',
  picked_up: 'bicycle',
  on_the_way: 'bicycle',
  delivered: 'checkmark-done',
  cancelled: 'close-circle',
  rejected: 'close-circle',
};

// ─── ORDER CARD COMPONENT ────────────────────────────────
const OrderCard = ({ item, activeTab, navigation, onAction, busy }) => {
  const statusColor = STATUS_COLORS[item.status] || COLORS.muted;
  const statusIcon = STATUS_ICONS[item.status] || 'help-circle';
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
      tension: 150,
      friction: 15,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 150,
      friction: 15,
    }).start();
  };

  const handlePress = () => {
    navigation.navigate('OrderDetail', { order: item });
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.orderCard,
          pressed && styles.orderCardPressed,
        ]}
      >
        {/* Header: Order ID + Status */}
        <View style={styles.orderHeader}>
          <Text style={styles.orderId}>#{item.displayId}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
            <Ionicons name={statusIcon} size={12} color={COLORS.white} />
            <Text style={styles.statusText}>
              {item.status?.replace(/_/g, ' ')}
            </Text>
          </View>
        </View>

        {/* Body: Customer + Items */}
        <View style={styles.orderBody}>
          <Image source={require('../../assets/logo.png')} style={styles.avatar} />
          <View style={styles.orderInfo}>
            <Text style={styles.customer}>{item.customerName}</Text>
            <Text style={styles.items}>{item.itemsSummary}</Text>
            <View style={styles.metaRow}>
              <Ionicons
                name="location-outline"
                size={14}
                color={COLORS.muted}
              />
              <Text style={styles.address} numberOfLines={1}>
                {item.addressText || 'Address unavailable'}
              </Text>
            </View>
          </View>
        </View>

        {/* Footer: Time + Total + Actions */}
        <View style={styles.orderFooter}>
          <View style={styles.footerLeft}>
            <Ionicons name="time-outline" size={14} color={COLORS.muted} />
            <Text style={styles.time}>{item.time}</Text>
            <View style={styles.divider} />
            <Text style={styles.total}>{item.totalText}</Text>
          </View>
          {activeTab === 'New' && (
            <View style={styles.actionButtons}>
              <Pressable
                style={[styles.actionBtn, { backgroundColor: COLORS.success }]}
                disabled={busy}
                onPress={() => onAction(item, 'accept')}
              >
                <Text style={styles.actionText}>Accept</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, { backgroundColor: '#ef4444' }]}
                disabled={busy}
                onPress={() => onAction(item, 'reject')}
              >
                <Text style={styles.actionText}>Reject</Text>
              </Pressable>
            </View>
          )}
          {activeTab === 'Active' && item.status === 'confirmed' && (
            <Pressable
              style={[styles.actionBtn, { backgroundColor: COLORS.primary }]}
              disabled={busy}
              onPress={() => onAction(item, 'preparing')}
            >
              <Text style={styles.actionText}>Start Preparing</Text>
            </Pressable>
          )}
          {activeTab === 'Active' && item.status === 'preparing' && (
            <Pressable
              style={[styles.actionBtn, { backgroundColor: COLORS.success }]}
              disabled={busy}
              onPress={() => onAction(item, 'ready_for_pickup')}
            >
              <Text style={styles.actionText}>Ready for Pickup</Text>
            </Pressable>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
};

// ─── MAIN SCREEN ──────────────────────────────────────────
const OrdersScreen = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState('Active');
  const [searchQuery, setSearchQuery] = useState('');
  const [orders, setOrders] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState(null);

  // Animation for tab indicator
  const translateX = useRef(new Animated.Value(0)).current;

  const loadOrders = useCallback(async () => {
    try {
      const response = await tiffinHouseApi.getOrders({ limit: 100 });
      setOrders((response.data?.data || []).map(normalizeTiffinOrder));
    } catch (error) {
      Alert.alert('Orders unavailable', error.message || 'Unable to load orders');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    let active = true;
    let currentSocket;
    const refreshOrders = () => {
      if (active) loadOrders();
    };
    connectTiffinHouseSocket()
      .then(socket => {
        if (!active || !socket) return;
        currentSocket = socket;
        socket.on('order:new', refreshOrders);
        socket.on('order:updated', refreshOrders);
      })
      .catch(error => {
        if (active) {
          Alert.alert('Live orders unavailable', error.message || 'Socket connection failed');
        }
      });

    return () => {
      active = false;
      currentSocket?.off('order:new', refreshOrders);
      currentSocket?.off('order:updated', refreshOrders);
    };
  }, [loadOrders]);

  const matchingStatus = order => {
    if (activeTab === 'New') return order.status === 'placed';
    if (activeTab === 'Active') {
      return [
        'confirmed',
        'preparing',
        'ready_for_pickup',
        'rider_assigned',
        'picked_up',
        'on_the_way',
      ].includes(order.status);
    }
    if (activeTab === 'Completed') return order.status === 'delivered';
    return ['cancelled', 'rejected'].includes(order.status);
  };
  const filteredOrders = orders.filter(order => {
    const query = searchQuery.trim().toLowerCase();
    return (
      matchingStatus(order) &&
      (!query ||
        order.customerName.toLowerCase().includes(query) ||
        order.itemsSummary.toLowerCase().includes(query) ||
        order.displayId.toLowerCase().includes(query))
    );
  });

  const handleAction = async (order, action) => {
    if (busyOrderId) return;
    setBusyOrderId(order.id);
    try {
      if (action === 'accept') {
        await tiffinHouseApi.acceptOrder(order.id);
      } else if (action === 'reject') {
        await tiffinHouseApi.rejectOrder(order.id, 'Rejected by kitchen');
      } else {
        await tiffinHouseApi.updateOrderStatus(order.id, action);
      }
      await loadOrders();
    } catch (error) {
      Alert.alert('Order update failed', error.message || 'Please refresh and retry');
    } finally {
      setBusyOrderId(null);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadOrders();
  };

  // ─── RENDER: EMPTY STATE ────────────────────────────────
  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="clipboard-outline" size={60} color={COLORS.muted} />
      <Text style={styles.emptyTitle}>No orders here</Text>
      <Text style={styles.emptySubtitle}>
        {activeTab === 'Active'
          ? 'You have no active orders right now.'
          : activeTab === 'New'
          ? 'No new orders need your response.'
          : activeTab === 'Completed'
          ? 'Your completed orders will appear here.'
          : 'No cancelled orders.'}
      </Text>
    </View>
  );

  // ─── RENDER: TABS ────────────────────────────────────────
  const renderTabs = () => {
    return (
      <View style={styles.tabContainer}>
        {TAB_DATA.map((tab, index) => {
          const isActive = activeTab === tab.id;
          const count = orders.filter(order => {
            if (tab.id === 'New') return order.status === 'placed';
            if (tab.id === 'Active') {
              return [
                'confirmed',
                'preparing',
                'ready_for_pickup',
                'rider_assigned',
                'picked_up',
                'on_the_way',
              ].includes(order.status);
            }
            if (tab.id === 'Completed') return order.status === 'delivered';
            return ['cancelled', 'rejected'].includes(order.status);
          }).length;
          return (
            <Pressable
              key={tab.id}
              style={[styles.tab, isActive && styles.activeTab]}
              onPress={() => {
                setActiveTab(tab.id);
                // Animate indicator
                Animated.spring(translateX, {
                  toValue: index * (width / TAB_DATA.length),
                  useNativeDriver: true,
                  tension: 50,
                  friction: 12,
                }).start();
              }}
            >
              <Ionicons
                name={tab.icon}
                size={16}
                color={isActive ? COLORS.white : COLORS.muted}
              />
              <Text style={[styles.tabText, isActive && styles.activeTabText]}>
                {tab.label}
              </Text>
              {count > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{count}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Orders</Text>
          <Text style={styles.headerCount}>{orders.length} total</Text>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search orders..."
            placeholderTextColor="#9ca3af"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.muted} />
            </Pressable>
          )}
        </View>

        {/* Tabs */}
        {renderTabs()}

        {/* Orders List with Pull‑to‑Refresh */}
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.loader} />
        ) : (
          <FlatList
            data={filteredOrders}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <OrderCard
                item={item}
                activeTab={activeTab}
                navigation={navigation}
                onAction={handleAction}
                busy={busyOrderId !== null}
              />
            )}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={renderEmpty}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[COLORS.primary]}
                tintColor={COLORS.primary}
              />
            }
          />
        )}
      </View>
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
  headerTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.title,
  },
  headerCount: { color: COLORS.muted, fontSize: 13 },
  loader: { flex: 1, marginTop: 40 },
  filterButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },

  // ─── SEARCH ──────────────────────────────────────────────
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: COLORS.title,
    paddingVertical: 4,
  },

  // ─── TABS ─────────────────────────────────────────────────
  tabContainer: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#f0ece8',
    gap: 4,
  },
  activeTab: {
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  activeTabText: {
    color: COLORS.white,
  },
  tabBadge: {
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
    minWidth: 18,
    alignItems: 'center',
  },
  tabBadgeText: {
    color: COLORS.white,
    fontSize: 9,
    fontWeight: '700',
  },

  // ─── ORDER CARD ──────────────────────────────────────────
  listContent: {
    paddingBottom: 80,
  },
  orderCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  orderCardPressed: {
    opacity: 0.8,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  orderId: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  statusText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },

  orderBody: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
    backgroundColor: '#f0ece8',
  },
  orderInfo: {
    flex: 1,
  },
  customer: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
  },
  items: {
    fontSize: 13,
    color: COLORS.text,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  address: {
    fontSize: 11,
    color: COLORS.muted,
    marginLeft: 4,
    flex: 1,
  },

  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f1f3f5',
    paddingTop: 10,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  time: {
    fontSize: 12,
    color: COLORS.muted,
  },
  divider: {
    width: 1,
    height: 16,
    backgroundColor: '#e5e7eb',
  },
  total: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  actionText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '700',
  },

  // ─── EMPTY STATE ─────────────────────────────────────────
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.title,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 4,
    textAlign: 'center',
  },
});

export default OrdersScreen;
