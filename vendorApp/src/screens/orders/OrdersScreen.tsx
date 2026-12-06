import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {vendorOrdersApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import OrderCard from '../../components/OrderCard';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

const filters = ['', 'placed', 'preparing', 'ready_for_pickup', 'picked_up', 'delivered', 'rejected', 'cancelled'];

export default function OrdersScreen({navigation}: any) {
  const [orders, setOrders] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const loadingMoreRef = useRef(false);

  const load = useCallback(async (nextPage = 1, append = false) => {
    if (append && loadingMoreRef.current) return;
    if (append) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
    }
    setError('');
    try {
      const result = await vendorOrdersApi.list({
        page: nextPage,
        limit: 20,
        ...(status ? {status} : {}),
        ...(search.trim() ? {search: search.trim()} : {}),
      });
      const next = result?.orders || [];
      setOrders(current => append ? [...current, ...next] : next);
      setPage(result?.pagination?.page || nextPage);
      setPages(result?.pagination?.pages || 1);
    } catch (err: any) {
      setError(err?.message || 'Unable to load orders');
    } finally {
      setLoading(false);
      setRefreshing(false);
      if (append) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [status, search]);

  useEffect(() => {load(1, false);}, [load]);

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonSearch} />
        <Skeleton style={styles.skeletonFilter} />
        <Skeleton style={styles.skeletonOrder} />
        <Skeleton style={styles.skeletonOrder} />
      </View>
    );
  }
  if (error && orders.length === 0) return <StateView title="Orders unavailable" message={error} onAction={() => load(1, false)} />;

  return (
    <View style={styles.page}>
      <ScreenHeader title="Orders" subtitle="Review and manage incoming orders" icon="receipt-outline" />
      <AppInput
        icon="search-outline"
        value={search}
        onChangeText={setSearch}
        onSubmitEditing={() => load(1, false)}
        placeholder="Search order number"
        returnKeyType="search"
        containerStyle={styles.search}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {filters.map(filter => (
          <TouchableOpacity key={filter || 'all'} style={[styles.filter, status === filter && styles.filterActive]} onPress={() => setStatus(filter)}>
            <Text style={[styles.filterText, status === filter && styles.filterTextActive]}>{filter ? filter.replaceAll('_', ' ') : 'All'}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <FlatList
        data={orders}
        keyExtractor={item => item._id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load(1, false);}} />}
        onEndReached={() => {if (page < pages) load(page + 1, true);}}
        onEndReachedThreshold={0.5}
        renderItem={({item}) => (
          <OrderCard
            order={item}
            isNew={item.status === 'placed'}
            onPress={() => navigation.navigate('OrderDetail', {orderId: item._id})}
          />
        )}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="receipt-outline" size={25} color={colors.brand} />
            </View>
            <Text style={styles.emptyTitle}>No matching orders</Text>
            <Text style={styles.emptyText}>Try another status or search term.</Text>
          </View>
        )}
        ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.brand} style={styles.footerLoader} /> : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 55, marginBottom: spacing.md, width: '70%'},
  skeletonSearch: {height: 50, marginBottom: spacing.sm, width: '100%'},
  skeletonFilter: {height: 36, marginBottom: spacing.md, width: '90%'},
  skeletonOrder: {height: 190, marginBottom: spacing.sm, width: '100%'},
  search: {marginTop: spacing.sm},
  filters: {flexDirection: 'row', gap: spacing.xs, paddingBottom: spacing.md, paddingTop: spacing.sm},
  filter: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  filterActive: {backgroundColor: colors.brand, borderColor: colors.brand},
  filterText: {color: colors.textSecondary, fontSize: 11, fontWeight: '700', textTransform: 'capitalize'},
  filterTextActive: {color: colors.white},
  empty: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, marginTop: spacing.md, padding: spacing.xl},
  emptyIcon: {alignItems: 'center', backgroundColor: colors.brandSoft, borderRadius: radii.xl, height: 54, justifyContent: 'center', width: 54},
  emptyTitle: {color: colors.text, fontSize: 15, fontWeight: '800', marginTop: spacing.md},
  emptyText: {color: colors.textSecondary, fontSize: 12, marginTop: spacing.xs, textAlign: 'center'},
  footerLoader: {paddingVertical: spacing.md},
});
