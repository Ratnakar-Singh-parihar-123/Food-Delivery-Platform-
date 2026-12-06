import React, {useEffect, useState} from 'react';
import {RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {vendorDashboardApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

export default function EarningsScreen({navigation}: any) {
  const [data, setData] = useState<any>(null);
  const [eventSettlements, setEventSettlements] = useState<any[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const [settlements, events, dashboardResult] = await Promise.all([
        vendorDashboardApi.settlements(),
        vendorDashboardApi.eventSettlements(),
        vendorDashboardApi.get(),
      ]);
      setData(settlements);
      setEventSettlements(events?.settlements || []);
      setDashboard(dashboardResult);
    } catch (err: any) {
      setError(err?.message || 'Unable to load settlements');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {load();}, []);
  if (loading) {
    return (
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <Skeleton style={styles.skeletonHeader} />
        <View style={styles.skeletonGrid}>
          {[0, 1, 2, 3].map(key => <Skeleton key={key} style={styles.skeletonStat} />)}
        </View>
        <Skeleton style={styles.skeletonPanel} />
        <Skeleton style={styles.skeletonPanel} />
      </ScrollView>
    );
  }
  if (error) return <StateView title="Earnings unavailable" message={error} onAction={load} />;

  const metrics = data?.metrics || {};
  const recent = data?.recent || [];
  const stats = dashboard?.stats || {};
  const trends = dashboard?.orderTrends || [];
  const maxEarning = Math.max(...trends.map((item: any) => Number(item.earnings || 0)), 1);
  const money = (value: unknown) => `₹${Number(value || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

  return (
    <ScrollView style={styles.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}>
      <ScreenHeader title="Earnings & settlements" subtitle="Track net earnings, deductions and payouts." icon="wallet-outline" />
      <View style={styles.grid}>
        <Surface style={styles.card}><Text style={styles.label}>Total net earnings</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(stats.totalVendorEarnings ?? stats.vendorEarning)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Gross sales</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(stats.totalRevenue)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Today's earning</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(stats.vendorEarning)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Average order value</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(stats.averageOrderValue)}</Text></Surface>
      </View>
      <View style={styles.grid}>
        <Surface style={styles.card}><Text style={styles.label}>Net earnings</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.netEarnings)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Paid settlements</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.paid)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Pending settlements</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.pending)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Platform commission</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.platformCommission)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Gross sales</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.grossSales)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Refund deductions</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.refundDeductions)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>Gateway / route fees</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.gatewayFees)}</Text></Surface>
        <Surface style={styles.card}><Text style={styles.label}>This month</Text><Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>{money(metrics.thisMonth)}</Text></Surface>
      </View>
      <SectionHeading title="Daily net earnings · last 7 days" style={styles.sectionHeading} />
      {trends.length ? trends.map((day: any) => (
        <View key={day.date} style={styles.trendRow}>
          <Text style={styles.trendDay}>{day.day}</Text>
          <View style={styles.trendTrack}><View style={[styles.trendBar, {width: `${(Number(day.earnings || 0) / maxEarning) * 100}%`}]} /></View>
          <Text style={styles.trendAmount}>{money(day.earnings)}</Text>
        </View>
      )) : <Text style={styles.empty}>No earnings trend is available for this period.</Text>}
      <SectionHeading title="Recent order settlements" style={styles.sectionHeading} />
      {recent.length ? recent.map((settlement: any) => (
        <Surface key={settlement._id} style={styles.row}>
          <View style={styles.settlementCopy}>
            <Text style={styles.rowTitle}>Order #{settlement.orderId?.orderNumber || String(settlement.orderId?._id || settlement.orderId || '').slice(-6) || '—'}</Text>
            <Text style={styles.rowMeta}>{new Date(settlement.createdAt || settlement.periodEnd).toLocaleDateString()} · Gross {money(settlement.grossAmount)} · Commission {money(settlement.commission)}</Text>
            <Text style={styles.rowMeta}>Refund {money(settlement.vendorRefundAmount)} · Gateway {settlement.gatewayFeePaise == null ? 'not recorded' : money(Number(settlement.gatewayFeePaise) / 100)} · Route {money(Number(settlement.routeFeePaise || 0) / 100)}</Text>
            <Text style={styles.payable}>Payable {money(settlement.netPayable)}</Text>
          </View>
          <Text style={[styles.badge, settlement.status === 'paid' ? styles.paid : styles.pending]}>{settlement.status}</Text>
        </Surface>
      )) : <Text style={styles.empty}>No settlement history</Text>}
      <SectionHeading title="Event advance settlements" style={styles.sectionHeading} />
      {eventSettlements.length ? eventSettlements.map((settlement: any) => {
        const event = settlement.eventBookingId || {};
        return (
          <Surface key={settlement._id} style={styles.row}>
            <View style={styles.settlementCopy}>
              <Text style={styles.rowTitle}>{event.customEventType || event.eventType || 'Event booking'}</Text>
              <Text style={styles.rowMeta}>{event.dateKey || 'Date unavailable'} · Gross {money(Number(settlement.grossAmountPaise || 0) / 100)} · Commission {money(Number(settlement.commissionPaise || 0) / 100)}</Text>
              <Text style={styles.rowMeta}>Refund {money(Number(settlement.vendorRefundAmountPaise || 0) / 100)} · Settled {money(Number(settlement.settledAmountPaise || 0) / 100)}</Text>
              <Text style={styles.payable}>Remaining {money(Number(settlement.remainingSettlementPaise || 0) / 100)}</Text>
            </View>
            <Text style={[styles.badge, settlement.status === 'completed' ? styles.paid : styles.pending]}>{settlement.status}</Text>
          </Surface>
        );
      }) : <Text style={styles.empty}>No event advance settlements</Text>}
      <TouchableOpacity style={styles.bankLink} onPress={() => navigation.navigate('Profile')}>
        <Text style={styles.bankLinkText}>Manage payout bank details in Store Profile</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  content: {padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '80%'},
  skeletonGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  skeletonStat: {height: 90, width: '48%'},
  skeletonPanel: {height: 175, marginTop: spacing.md, width: '100%'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md},
  card: {flexBasis: '48%', flexGrow: 1, minWidth: 140, padding: spacing.md},
  label: {color: colors.textSecondary, fontSize: 11, fontWeight: '700'},
  value: {color: colors.text, fontSize: 18, fontWeight: '900', marginTop: spacing.sm},
  sectionHeading: {marginTop: spacing.lg},
  row: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm, padding: spacing.md},
  rowTitle: {color: colors.text, fontWeight: '900'},
  rowMeta: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.xs},
  settlementCopy: {flex: 1, marginRight: spacing.sm, minWidth: 0},
  payable: {color: colors.text, fontWeight: '900', marginTop: spacing.xs},
  badge: {borderRadius: radii.pill, fontSize: 10, fontWeight: '800', overflow: 'hidden', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, textTransform: 'capitalize'},
  paid: {backgroundColor: colors.successSoft, color: colors.success},
  pending: {backgroundColor: colors.warningSoft, color: colors.warning},
  empty: {backgroundColor: colors.surface, borderRadius: radii.md, color: colors.textSecondary, padding: spacing.md, textAlign: 'center'},
  trendRow: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs, padding: spacing.sm},
  trendDay: {color: colors.textSecondary, fontSize: 11, fontWeight: '700', width: 50},
  trendTrack: {backgroundColor: colors.surfaceMuted, borderRadius: radii.pill, flex: 1, height: 8, overflow: 'hidden'},
  trendBar: {backgroundColor: colors.success, borderRadius: radii.pill, height: 8},
  trendAmount: {color: colors.text, fontSize: 10, fontWeight: '800', textAlign: 'right', width: 88},
  bankLink: {backgroundColor: colors.brandSoft, borderRadius: radii.md, marginTop: spacing.md, padding: spacing.md},
  bankLinkText: {color: colors.brand, fontWeight: '800', textAlign: 'center'},
});
