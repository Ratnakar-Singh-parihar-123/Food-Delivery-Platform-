import React, {useCallback, useEffect, useState} from 'react';
import {Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {AppState} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useAuth} from '../../auth/AuthContext';
import {vendorDashboardApi, vendorOrdersApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {connectVendorRealtime, registerVendorPushToken, stopVendorPushTokenRefresh} from '../../services/realtime';
import OrderCard from '../../components/OrderCard';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import {IconButton, ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

function PopularItemImage({uri}: {uri: string | null}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.popularImage, styles.imageFallback]}>
        <Ionicons name="restaurant-outline" size={17} color={colors.textTertiary} />
      </View>
    );
  }
  return (
    <Image
      source={{uri}}
      style={styles.popularImage}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

export default function DashboardScreen({navigation}: any) {
  const {vendor} = useAuth();
  const [data, setData] = useState<any>(null);
  const [recent, setRecent] = useState<any[]>([]);
  const [settlementData, setSettlementData] = useState<any>(null);
  const [settlementError, setSettlementError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [dashboard, orders] = await Promise.all([
        vendorDashboardApi.get(),
        vendorOrdersApi.list({page: 1, limit: 5}),
      ]);
      setData(dashboard);
      setRecent(orders?.orders || []);
      try {
        setSettlementData(await vendorDashboardApi.settlements());
        setSettlementError('');
      } catch (settlementLoadError: any) {
        setSettlementData(null);
        setSettlementError(settlementLoadError?.message || 'Settlement summary is unavailable.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const unsubscribeNet = NetInfo.addEventListener(state => setOffline(!state.isConnected));
    let unsubscribeSocket: (() => void) | undefined;
    connectVendorRealtime(() => load(), () => load())
      .then(cleanup => { unsubscribeSocket = cleanup; })
      .catch(realtimeError => console.warn('Unable to connect vendor realtime updates.', realtimeError));
    registerVendorPushToken().catch(pushError => console.warn('Unable to register vendor push notifications.', pushError));
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') load();
    }, 30000);
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') load();
    });
    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
      unsubscribeNet();
      unsubscribeSocket?.();
      stopVendorPushTokenRefresh();
    };
  }, [load]);

  if (loading) {
    return (
      <ScrollView style={styles.page} contentContainerStyle={styles.skeletonContent}>
        <Skeleton style={styles.skeletonHeader} />
        <View style={styles.skeletonGrid}>
          {[0, 1, 2, 3].map(key => (
            <Skeleton key={key} style={styles.skeletonStat} />
          ))}
        </View>
        <Skeleton style={styles.skeletonPanel} />
        <Skeleton style={styles.skeletonPanel} />
      </ScrollView>
    );
  }
  if (error && !data) return <StateView title="Dashboard unavailable" message={error} onAction={load} />;

  const stats = data?.stats || data || {};
  const cards = [
    ['Today', stats.todayOrders ?? 0],
    ['Pending', stats.pendingOrders ?? 0],
    ['Completed today', stats.completedToday ?? 0],
    ['Today revenue', `₹${Number(stats.todayRevenue ?? 0).toLocaleString('en-IN')}`],
    ['All-time revenue', `₹${Number(stats.totalRevenue ?? 0).toLocaleString('en-IN')}`],
    ['Your earnings', `₹${Number(stats.totalVendorEarnings ?? 0).toLocaleString('en-IN')}`],
    ['Monthly commission', `₹${Number(stats.monthlyPlatformCommission ?? 0).toLocaleString('en-IN')}`],
    ['Average order', `₹${Number(stats.averageOrderValue ?? 0).toLocaleString('en-IN')}`],
  ];
  const revenueTrends = data?.revenueTrends || [];
  const maxRevenue = Math.max(...revenueTrends.map((item: any) => Number(item.revenue || 0)), 1);
  const popularItems = data?.popularItems || [];
  const bookings = data?.bookingSummary || {};
  const orderTrends = data?.orderTrends || [];
  const statusBreakdown = data?.statusBreakdown || {};
  const settlementMetrics = settlementData?.metrics || {};

  return (
    <ScrollView
      style={styles.page}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}>
      {offline && <View style={styles.offline}><Text style={styles.offlineText}>Offline — showing last available data</Text></View>}
      <ScreenHeader
        title={data?.vendor?.businessName || vendor?.businessName || 'FoodMitra Vendor'}
        subtitle="Your store at a glance"
        icon="storefront-outline"
        right={
          <IconButton
            icon="person-outline"
            label="Open profile"
            onPress={() => navigation.navigate('Profile')}
          />
        }
      />
      <View style={styles.statusRow}>
        <View style={[styles.statusDot, {backgroundColor: data?.vendor?.isOnline ? colors.success : colors.textTertiary}]} />
        <Text style={styles.statusText}>{data?.vendor?.isOnline ? 'Store online' : 'Store offline'}</Text>
      </View>
      <View style={styles.grid}>
        {cards.map(([label, value]) => (
          <View key={label} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardLabel}>{label}</Text>
              <View style={styles.statIcon}>
                <Ionicons
                  name={String(label).toLowerCase().includes('revenue') || String(label).toLowerCase().includes('earnings') ? 'cash-outline' : String(label).toLowerCase().includes('commission') ? 'receipt-outline' : 'bag-handle-outline'}
                  size={16}
                  color={colors.brand}
                />
              </View>
            </View>
            <Text style={styles.cardValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
          </View>
        ))}
      </View>
      <Surface style={styles.panel}>
        <SectionHeading title="Revenue · last 7 days" subtitle="Daily revenue from completed orders" />
        {revenueTrends.map((day: any) => (
          <View key={day.date} style={styles.trendRow}>
            <Text style={styles.trendDay}>{day.day}</Text>
            <View style={styles.trendTrack}>
              <View style={[styles.trendBar, {width: `${(Number(day.revenue || 0) / maxRevenue) * 100}%`}]} />
            </View>
            <Text style={styles.trendAmount}>₹{Number(day.revenue || 0).toLocaleString('en-IN')}</Text>
          </View>
        ))}
      </Surface>
      <Surface style={styles.panel}>
        <SectionHeading title="Order activity · last 7 days" />
        {orderTrends.length ? orderTrends.map((day: any) => (
          <View key={`orders-${day.date}`} style={styles.orderTrendRow}>
            <Text style={styles.trendDay}>{day.day}</Text>
            <Text style={styles.orderCount}>{Number(day.orders || 0)} orders</Text>
            <Text style={styles.orderTrendMeta}>{Number(day.delivered || 0)} delivered · {Number(day.cancelled || 0)} cancelled</Text>
          </View>
        )) : <Text style={styles.empty}>No order history is available for this period.</Text>}
        <Text style={styles.sectionSubtitle}>All-time status breakdown</Text>
        {Object.keys(statusBreakdown).length ? Object.entries(statusBreakdown).map(([status, count]) => (
          <View key={status} style={styles.statusLine}>
            <Text style={styles.bookingLine}>{status.replaceAll('_', ' ')}</Text>
            <Text style={styles.orderCount}>{Number(count || 0)}</Text>
          </View>
        )) : <Text style={styles.empty}>No order status data is available.</Text>}
      </Surface>
      <Surface style={styles.panel}>
        <SectionHeading title="Popular items this month" />
        {popularItems.length ? popularItems.map((item: any, index: number) => {
          const image = resolveOrderItemImage(item);
          return (
            <View key={`${item.name}-${index}`} style={styles.popularRow}>
              <PopularItemImage uri={image} />
              <Text style={styles.popularName} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.popularQuantity}>{Number(item.quantity || 0)} sold</Text>
            </View>
          );
        }) : <Text style={styles.empty}>No completed item sales this month.</Text>}
      </Surface>
      <Surface style={styles.panel}>
        <SectionHeading title="Booking overview" />
        <Text style={styles.bookingLine}>Table bookings · {Number(bookings.tableBookings || 0)} active</Text>
        <Text style={styles.bookingLine}>Event bookings · {Number(bookings.eventBookings || 0)} active</Text>
      </Surface>
      <Surface style={styles.panel}>
        <SectionHeading title="Settlement snapshot" />
        {settlementError ? (
          <Text style={styles.inlineError}>{settlementError}</Text>
        ) : (
          <>
            <View style={styles.settlementMetrics}>
              <View style={styles.settlementMetric}><Text style={styles.metricLabel}>Pending</Text><Text style={styles.metricValue}>₹{Number(settlementMetrics.pending || 0).toLocaleString('en-IN')}</Text></View>
              <View style={styles.settlementMetric}><Text style={styles.metricLabel}>Paid</Text><Text style={styles.metricValue}>₹{Number(settlementMetrics.paid || 0).toLocaleString('en-IN')}</Text></View>
            </View>
            {(settlementData?.recent || []).slice(0, 3).map((settlement: any) => (
              <View key={settlement._id} style={styles.settlementRow}>
                <Text style={styles.bookingLine}>Order {settlement.orderId?.orderNumber || String(settlement.orderId?._id || settlement.orderId || '').slice(-6)}</Text>
                <Text style={styles.orderTrendMeta}>Net payable ₹{Number(settlement.netPayable || 0).toLocaleString('en-IN')} · {settlement.status}</Text>
              </View>
            ))}
            {!settlementData?.recent?.length && <Text style={styles.empty}>No settlement history yet.</Text>}
          </>
        )}
        <TouchableOpacity onPress={() => navigation.navigate('Earnings')} accessibilityRole="button"><Text style={styles.link}>View earnings and settlements</Text></TouchableOpacity>
      </Surface>
      <SectionHeading
        title="Recent orders"
        action={
          <TouchableOpacity onPress={() => navigation.navigate('Orders')} accessibilityRole="button">
            <Text style={styles.link}>View all</Text>
          </TouchableOpacity>
        }
      />
      {recent.length === 0 ? (
        <Text style={styles.empty}>No recent orders</Text>
      ) : recent.map(order => (
        <OrderCard
          key={order._id}
          order={order}
          isNew={order.status === 'placed'}
          onPress={() => navigation.navigate('OrderDetail', {orderId: order._id})}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonContent: {padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.lg, width: '70%'},
  skeletonGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  skeletonStat: {height: 100, width: '48%'},
  skeletonPanel: {height: 170, marginTop: spacing.md, width: '100%'},
  offline: {backgroundColor: colors.warningSoft, borderRadius: radii.sm, marginBottom: spacing.sm, padding: spacing.sm},
  offlineText: {color: colors.warning, fontSize: 12, fontWeight: '700', textAlign: 'center'},
  statusRow: {alignItems: 'center', flexDirection: 'row', marginTop: spacing.xs},
  statusDot: {borderRadius: radii.pill, height: 9, marginRight: spacing.xs, width: 9},
  statusText: {color: colors.textSecondary, fontSize: 12, fontWeight: '700'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md},
  card: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, flexBasis: '48%', flexGrow: 1, minWidth: 130, padding: spacing.md},
  cardTop: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between'},
  cardLabel: {color: colors.textSecondary, flex: 1, fontSize: 11, fontWeight: '700'},
  statIcon: {alignItems: 'center', backgroundColor: colors.brandSoft, borderRadius: radii.sm, height: 30, justifyContent: 'center', width: 30},
  cardValue: {color: colors.text, fontSize: 20, fontWeight: '900', marginTop: spacing.sm},
  panel: {marginTop: spacing.md},
  trendRow: {alignItems: 'center', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm},
  trendDay: {color: colors.textSecondary, fontSize: 11, fontWeight: '700', width: 46},
  trendTrack: {backgroundColor: colors.surfaceMuted, borderRadius: radii.pill, flex: 1, height: 8, overflow: 'hidden'},
  trendBar: {backgroundColor: colors.brand, borderRadius: radii.pill, height: 8},
  trendAmount: {color: colors.text, fontSize: 10, fontWeight: '800', textAlign: 'right', width: 76},
  orderTrendRow: {borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm},
  orderCount: {color: colors.text, fontWeight: '900'},
  orderTrendMeta: {color: colors.textSecondary, fontSize: 11, marginTop: 3},
  sectionSubtitle: {color: colors.text, fontSize: 12, fontWeight: '800', marginBottom: spacing.xs, marginTop: spacing.md},
  statusLine: {flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs},
  settlementMetrics: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs},
  settlementMetric: {backgroundColor: colors.surfaceMuted, borderRadius: radii.md, flex: 1, padding: spacing.sm},
  metricLabel: {color: colors.textSecondary, fontSize: 11, fontWeight: '700'},
  metricValue: {color: colors.text, fontSize: 16, fontWeight: '900', marginTop: spacing.xs},
  settlementRow: {borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm},
  inlineError: {color: colors.danger, fontSize: 12, marginTop: spacing.xs},
  popularRow: {alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', paddingVertical: spacing.sm},
  popularImage: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, height: 40, width: 40},
  imageFallback: {alignItems: 'center', justifyContent: 'center'},
  popularName: {color: colors.text, flex: 1, fontWeight: '700', marginLeft: spacing.sm},
  popularQuantity: {color: colors.textSecondary, fontSize: 11, fontWeight: '700'},
  bookingLine: {color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginTop: spacing.sm},
  link: {color: colors.brand, fontSize: 12, fontWeight: '800'},
  empty: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, color: colors.textSecondary, padding: spacing.md, textAlign: 'center'},
});
