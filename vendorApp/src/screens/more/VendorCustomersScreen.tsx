import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {FlatList, RefreshControl, StyleSheet, Text, View} from 'react-native';
import {vendorEngagementApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

export default function VendorCustomersScreen() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await vendorEngagementApi.customers();
      setCustomers(result?.customers || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your customers');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {load();}, [load]);
  const visible = useMemo(() => customers.filter(({customer}) =>
    `${customer?.firstName || ''} ${customer?.lastName || ''} ${customer?.phone || ''}`.toLowerCase().includes(search.toLowerCase()),
  ), [customers, search]);

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonSearch} />
        <Skeleton style={styles.skeletonRow} />
        <Skeleton style={styles.skeletonRow} />
      </View>
    );
  }
  if (error && !customers.length) return <StateView title="Customers unavailable" message={error} onAction={load} />;

  return (
    <View style={styles.page}>
      <ScreenHeader title="Your customers" subtitle={`${customers.length} customers with orders from this store`} icon="people-outline" />
      <AppInput icon="search-outline" value={search} onChangeText={setSearch} containerStyle={styles.search} placeholder="Search name or phone" />
      <FlatList
        data={visible}
        keyExtractor={(item, index) => String(item.customer?._id || index)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}
        renderItem={({item}) => (
          <Surface style={styles.card}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(item.customer?.firstName || 'C').slice(0, 1).toUpperCase()}</Text></View>
            <View style={styles.customerCopy}>
              <Text style={styles.name}>{[item.customer?.firstName, item.customer?.lastName].filter(Boolean).join(' ') || 'Customer'}</Text>
              {!!item.customer?.phone && <Text style={styles.meta}>{item.customer.phone}</Text>}
              <Text style={styles.meta}>{item.totalOrders || 0} orders · {item.deliveredOrders || 0} delivered</Text>
            </View>
            <Text style={styles.spend}>₹{Number(item.totalSpent || 0).toLocaleString('en-IN')}</Text>
          </Surface>
        )}
        ListEmptyComponent={<Text style={styles.empty}>{search ? 'No matching customers.' : 'No customers yet.'}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '75%'},
  skeletonSearch: {height: 48, marginBottom: spacing.md, width: '100%'},
  skeletonRow: {height: 74, marginBottom: spacing.sm, width: '100%'},
  search: {marginBottom: spacing.sm, marginTop: spacing.sm},
  card: {alignItems: 'center', flexDirection: 'row', marginBottom: spacing.sm, padding: spacing.sm},
  avatar: {alignItems: 'center', backgroundColor: colors.brandSoft, borderRadius: radii.pill, height: 44, justifyContent: 'center', width: 44},
  avatarText: {color: colors.brand, fontSize: 17, fontWeight: '900'},
  customerCopy: {flex: 1, marginLeft: spacing.sm, minWidth: 0},
  name: {color: colors.text, fontWeight: '900'},
  meta: {color: colors.textSecondary, fontSize: 11, marginTop: 3},
  spend: {color: colors.text, fontSize: 12, fontWeight: '900', marginLeft: spacing.xs},
  empty: {color: colors.textSecondary, padding: spacing.xl, textAlign: 'center'},
});
