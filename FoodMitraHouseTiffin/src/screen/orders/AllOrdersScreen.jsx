// screens/partner/AllOrdersScreen.js
import React, { useState, useEffect } from 'react';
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
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';
import { normalizeTiffinOrder } from '../../utils/tiffinOrder';

const AllOrdersScreen = ({ navigation }) => {
  const [orders, setOrders] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    try {
      const response = await tiffinHouseApi.getOrders({ limit: 100 });
      setOrders((response.data?.data || []).map(normalizeTiffinOrder));
    } catch (error) {
      Alert.alert('Orders unavailable', error.message || 'Unable to load orders');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadOrders();
  };

  const query = searchQuery.trim().toLowerCase();
  const filteredOrders = orders.filter(
    order =>
      !query ||
      order.customerName.toLowerCase().includes(query) ||
      order.itemsSummary.toLowerCase().includes(query) ||
      order.displayId.toLowerCase().includes(query),
  );

  const renderOrder = ({ item }) => (
    <Pressable
      style={styles.orderCard}
      onPress={() => navigation.navigate('OrderDetail', { order: item })}
    >
      <Image source={require('../../assets/logo.png')} style={styles.orderImage} />
      <View style={styles.orderContent}>
        <View style={styles.orderHeader}>
          <Text style={styles.orderCustomer}>{item.customerName}</Text>
          <Text style={styles.orderTime}>{item.time}</Text>
        </View>
        <Text style={styles.orderItems}>{item.itemsSummary}</Text>
        <View style={styles.orderFooter}>
          <Text style={styles.orderTotal}>{item.totalText}</Text>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor:
                  item.status === 'delivered'
                    ? COLORS.success
                    : ['cancelled', 'rejected'].includes(item.status)
                    ? '#ef4444'
                    : item.status === 'preparing'
                    ? '#f59e0b'
                    : '#3b82f6',
              },
            ]}
          >
            <Text style={styles.statusText}>{item.status?.replace(/_/g, ' ')}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={COLORS.title} />
          </Pressable>
          <Text style={styles.headerTitle}>All Orders</Text>
          <View style={{ width: 40 }} />
        </View>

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

        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.loader} />
        ) : (
          <FlatList
            data={filteredOrders}
            keyExtractor={item => item.id}
            renderItem={renderOrder}
            contentContainerStyle={{ paddingBottom: 80 }}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No orders found.</Text>
            }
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

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: COLORS.title },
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
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: COLORS.title },
  orderCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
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
  orderContent: { flex: 1, justifyContent: 'space-between' },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderCustomer: { fontSize: 15, fontWeight: '700', color: COLORS.title },
  orderTime: { fontSize: 11, color: COLORS.muted },
  orderItems: { fontSize: 13, color: COLORS.text, marginVertical: 2 },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  orderTotal: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  loader: { flex: 1, marginTop: 40 },
  emptyText: { marginTop: 40, textAlign: 'center', color: COLORS.muted },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  statusText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});

export default AllOrdersScreen;
