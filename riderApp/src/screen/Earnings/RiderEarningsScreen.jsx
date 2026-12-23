import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import RazorpayCheckout from 'react-native-razorpay';
import {
  createRiderCashSettlementPaymentOrder,
  getRiderEarnings,
  getRiderPayouts,
  getRiderWalletTransactions,
  requestWithdrawal,
  verifyRiderCashSettlementPayment,
} from '../../api/riderApi';
import {
  RiderBarChart,
  RiderCard,
  RiderPage,
  RiderPill,
  RiderScroll,
  RiderSectionTitle,
  RiderState,
  RiderStatTile,
} from '../../components/RiderUI';
import { riderTheme as C } from '../../theme/riderTheme';

const formatInr = value => {
  const num = Number(value || 0);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = value => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const PAYOUT_TONE = {
  pending: 'warning',
  approved: 'info',
  processing: 'info',
  paid: 'success',
  rejected: 'danger',
  failed: 'danger',
  cancelled: 'neutral',
};

const TABS = [
  { key: 'overview', label: 'Overview', icon: 'stats-chart-outline' },
  { key: 'wallet', label: 'Wallet', icon: 'wallet-outline' },
  { key: 'payouts', label: 'Payouts', icon: 'cash-outline' },
  { key: 'cod', label: 'COD Cash', icon: 'receipt-outline' },
];

export default function RiderEarningsScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [earnings, setEarnings] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [payouts, setPayouts] = useState([]);

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [earningsRes, txRes, payoutRes] = await Promise.all([
        getRiderEarnings(),
        getRiderWalletTransactions({ limit: 50 }).catch(() => null),
        getRiderPayouts({ limit: 25 }).catch(() => null),
      ]);
      const data = earningsRes?.data || {};
      setEarnings(data);
      setTransactions(
        txRes?.data?.transactions || data.recentTransactions || [],
      );
      setPayouts(payoutRes?.data?.payouts || data.recentPayouts || []);
    } catch (err) {
      setError(
        err?.response?.data?.message || 'Unable to load earnings right now.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const chartData = useMemo(() => {
    const history = Array.isArray(earnings?.earningsHistory)
      ? earnings.earningsHistory
      : [];
    const buckets = new Map();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 3);
      buckets.set(key, { label, value: 0, highlight: i === 0 });
    }
    history.forEach(item => {
      if (item.status === 'reversed' || !item.earnedAt) return;
      const key = new Date(item.earnedAt).toISOString().slice(0, 10);
      if (buckets.has(key)) {
        buckets.get(key).value += Number(item.amount || 0);
      }
    });
    return Array.from(buckets.values());
  }, [earnings]);

  const handleRequestWithdrawal = async () => {
    try {
      setBusy(true);
      const res = await requestWithdrawal({});
      Alert.alert(
        'Payout Requested',
        res?.message || 'Your withdrawal request has been submitted for admin approval.',
      );
      loadData();
    } catch (err) {
      Alert.alert(
        'Cannot Request Payout',
        err?.response?.data?.message || err.message || 'Please try again later.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSettleCodOnline = async () => {
    const availablePaise = Number(earnings?.cash?.availableForDepositPaise || 0);
    if (availablePaise <= 0) {
      Alert.alert('Nothing Due', 'You have no pending COD cash to deposit.');
      return;
    }
    try {
      setBusy(true);
      const idempotencyKey = `cod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const orderRes = await createRiderCashSettlementPaymentOrder({
        amountPaise: availablePaise,
        idempotencyKey,
      });
      const payment = orderRes?.data?.payment;
      const remittance = orderRes?.data?.remittance;
      if (!payment?.keyId || !payment?.razorpayOrderId || !remittance?._id) {
        throw new Error('Payment gateway order could not be created.');
      }
      const razorpayResponse = await RazorpayCheckout.open({
        key: payment.keyId,
        amount: payment.amount,
        currency: payment.currency || 'INR',
        order_id: payment.razorpayOrderId,
        name: 'FoodMitra',
        description: 'COD Cash Settlement',
        theme: { color: C.primary },
      });
      await verifyRiderCashSettlementPayment(remittance._id, {
        razorpayOrderId: razorpayResponse.razorpay_order_id,
        razorpayPaymentId: razorpayResponse.razorpay_payment_id,
        razorpaySignature: razorpayResponse.razorpay_signature,
      });
      Alert.alert('COD Settled', 'Your COD settlement payment has been verified.');
      loadData();
    } catch (err) {
      if (err?.code !== 2) {
        Alert.alert(
          'Settlement Failed',
          err?.response?.data?.message || err?.description || err.message || 'Unable to settle COD cash.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const rates = earnings?.earningRateConfig || {};
  const cash = earnings?.cash || {};
  const outstandingRupees = Number(cash.availableForDepositPaise || 0) / 100;

  return (
    <RiderPage
      navigation={navigation}
      title="Earnings & Wallet"
      subtitle="Live income, ledger & weekly settlements"
    >
      {/* Segment Tabs */}
      <View style={styles.tabBar}>
        {TABS.map(tab => {
          const selected = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tabItem, selected && styles.tabItemActive]}
            >
              <Ionicons
                name={tab.icon}
                size={15}
                color={selected ? C.surface : C.muted}
              />
              <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <RiderScroll
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.primary}
            colors={[C.primary]}
          />
        }
      >
        {loading ? (
          <RiderState
            icon="wallet-outline"
            title="Loading earnings..."
            subtitle="Fetching your live wallet balance, orders, and settlements."
          />
        ) : error ? (
          <RiderState
            icon="cloud-offline-outline"
            title="Unable to load earnings"
            subtitle={error}
            actionLabel="Retry"
            onAction={loadData}
          />
        ) : activeTab === 'overview' ? (
          <>
            {/* Hero Wallet Card */}
            <LinearGradient
              colors={[C.primary, C.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroCard}
            >
              <Text style={styles.heroEyebrow}>AVAILABLE WALLET BALANCE</Text>
              <Text style={styles.heroValue}>
                {formatInr(earnings?.availableWalletBalance ?? earnings?.eligible)}
              </Text>
              <View style={styles.heroStats}>
                <View>
                  <Text style={styles.heroMetaLabel}>Pending Payout</Text>
                  <Text style={styles.heroMetaValue}>
                    {formatInr(earnings?.pendingPayout)}
                  </Text>
                </View>
                <View style={styles.heroDivider} />
                <View>
                  <Text style={styles.heroMetaLabel}>Paid Out</Text>
                  <Text style={styles.heroMetaValue}>
                    {formatInr(earnings?.paidOut)}
                  </Text>
                </View>
              </View>
              <Pressable
                disabled={busy}
                onPress={handleRequestWithdrawal}
                style={({ pressed }) => [
                  styles.heroButton,
                  pressed && { opacity: 0.9 },
                  busy && { opacity: 0.65 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={C.primaryDark} />
                ) : (
                  <>
                    <Ionicons name="arrow-up-circle-outline" size={18} color={C.primaryDark} />
                    <Text style={styles.heroButtonText}>Request Payout</Text>
                  </>
                )}
              </Pressable>
            </LinearGradient>

            {/* Period Stats Grid */}
            <View style={styles.grid}>
              <RiderStatTile
                label="Today"
                value={formatInr(earnings?.today)}
                icon="sunny-outline"
                tone="primary"
              />
              <RiderStatTile
                label="This Week"
                value={formatInr(earnings?.week)}
                icon="calendar-outline"
                tone="info"
              />
              <RiderStatTile
                label="This Month"
                value={formatInr(earnings?.month)}
                icon="trending-up-outline"
                tone="success"
              />
              <RiderStatTile
                label="Total Earned"
                value={formatInr(earnings?.total)}
                icon="trophy-outline"
                tone="warning"
              />
            </View>

            {/* Last 7 Days Chart */}
            <RiderSectionTitle title="Last 7 Days" />
            <RiderCard>
              <RiderBarChart data={chartData} height={96} />
            </RiderCard>

            {/* Breakdown */}
            <RiderSectionTitle title="Earnings Breakdown" />
            <RiderCard style={styles.breakdownCard}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Completed Deliveries</Text>
                <Text style={styles.kvValue}>
                  {earnings?.deliveries || 0} ({earnings?.todayDeliveries || 0} today)
                </Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Online Payment Earnings</Text>
                <Text style={styles.kvValue}>{formatInr(earnings?.onlineEarnings)}</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>COD Delivery Earnings</Text>
                <Text style={styles.kvValue}>{formatInr(earnings?.codEarnings)}</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Bonuses & Incentives</Text>
                <Text style={[styles.kvValue, { color: C.success }]}>
                  +{formatInr(earnings?.incentives)}
                </Text>
              </View>
              {Number(earnings?.penalties || 0) !== 0 && (
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Penalties / Adjustments</Text>
                  <Text style={[styles.kvValue, { color: C.danger }]}>
                    {formatInr(earnings?.penalties)}
                  </Text>
                </View>
              )}
            </RiderCard>

            {/* Rate Card */}
            <RiderSectionTitle title="Configured Earning Rates" />
            <RiderCard style={styles.breakdownCard}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Base per delivery</Text>
                <Text style={styles.kvValue}>{formatInr(rates.baseRupees)}</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Per KM (vendor → customer)</Text>
                <Text style={styles.kvValue}>{formatInr(rates.perKmRupees)}/km</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Minimum per delivery</Text>
                <Text style={styles.kvValue}>{formatInr(rates.minimumRupees)}</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Minimum payout threshold</Text>
                <Text style={styles.kvValue}>{formatInr(rates.payoutMinimumRupees)}</Text>
              </View>
            </RiderCard>
          </>
        ) : activeTab === 'wallet' ? (
          <>
            <RiderSectionTitle title="Wallet Transactions" />
            {transactions.length === 0 ? (
              <RiderState
                icon="swap-vertical-outline"
                title="No transactions yet"
                subtitle="Your delivery credits, bonuses, penalties, and payouts will appear here."
                compact
              />
            ) : (
              <View style={styles.list}>
                {transactions.map(tx => {
                  const isCredit = tx.direction === 'credit';
                  return (
                    <RiderCard key={tx._id} style={styles.listCard}>
                      <View style={styles.txRow}>
                        <View
                          style={[
                            styles.txIcon,
                            { backgroundColor: isCredit ? C.successSoft : C.dangerSoft },
                          ]}
                        >
                          <Ionicons
                            name={isCredit ? 'arrow-down-outline' : 'arrow-up-outline'}
                            size={18}
                            color={isCredit ? C.success : C.danger}
                          />
                        </View>
                        <View style={styles.txCopy}>
                          <Text style={styles.txTitle} numberOfLines={1}>
                            {tx.description || tx.type?.replace(/_/g, ' ')}
                          </Text>
                          <Text style={styles.txSub}>
                            {tx.referenceId} • {formatDate(tx.createdAt)}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.txAmount,
                            { color: isCredit ? C.success : C.danger },
                          ]}
                        >
                          {isCredit ? '+' : '-'}
                          {formatInr(tx.amount)}
                        </Text>
                      </View>
                    </RiderCard>
                  );
                })}
              </View>
            )}
          </>
        ) : activeTab === 'payouts' ? (
          <>
            <RiderSectionTitle title="Weekly Settlements" />
            {payouts.length === 0 ? (
              <RiderState
                icon="cash-outline"
                title="No payouts yet"
                subtitle="Completed weekly settlements and payout requests will appear here."
                compact
              />
            ) : (
              <View style={styles.list}>
                {payouts.map(payout => (
                  <RiderCard key={payout._id} style={styles.listCard}>
                    <View style={styles.payoutTop}>
                      <View>
                        <Text style={styles.txTitle}>
                          {formatInr(payout.netPayable)}
                        </Text>
                        <Text style={styles.txSub}>
                          {payout.referenceId || String(payout._id).slice(-8).toUpperCase()}
                        </Text>
                      </View>
                      <RiderPill
                        label={payout.status}
                        tone={PAYOUT_TONE[payout.status] || 'neutral'}
                      />
                    </View>
                    <View style={styles.payoutMeta}>
                      <Text style={styles.txSub}>
                        {formatDate(payout.periodStart)} – {formatDate(payout.periodEnd)}
                      </Text>
                      {!!payout.paymentReference && (
                        <Text style={styles.txSub}>UTR: {payout.paymentReference}</Text>
                      )}
                    </View>
                  </RiderCard>
                ))}
              </View>
            )}
          </>
        ) : (
          <>
            <RiderCard style={styles.codHero}>
              <Text style={styles.codLabel}>COD CASH DUE TO PLATFORM</Text>
              <Text style={styles.codAmount}>{formatInr(outstandingRupees)}</Text>
              <Text style={styles.codSub}>
                Collected today: {formatInr(Number(cash.collectedTodayPaise || 0) / 100)}
              </Text>
              {outstandingRupees > 0 && (
                <Pressable
                  disabled={busy}
                  onPress={handleSettleCodOnline}
                  style={styles.codButton}
                >
                  <Text style={styles.codButtonText}>
                    {busy ? 'Processing…' : 'Settle COD Online'}
                  </Text>
                </Pressable>
              )}
            </RiderCard>

            <RiderSectionTitle title="COD Collections" />
            {(earnings?.cashCollections || []).length === 0 ? (
              <RiderState
                icon="receipt-outline"
                title="No COD collections"
                subtitle="Cash-on-delivery orders you complete will be listed here."
                compact
              />
            ) : (
              <View style={styles.list}>
                {earnings.cashCollections.map(col => (
                  <RiderCard key={col._id} style={styles.listCard}>
                    <View style={styles.txRow}>
                      <View style={styles.txCopy}>
                        <Text style={styles.txTitle}>
                          Order #{col.orderId?.orderNumber || String(col.orderId || '').slice(-6)}
                        </Text>
                        <Text style={styles.txSub}>{formatDate(col.collectedAt)}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Text style={styles.txAmount}>
                          {formatInr(Number(col.amountPaise || 0) / 100)}
                        </Text>
                        <RiderPill
                          label={col.status}
                          tone={col.status === 'remitted' ? 'success' : 'warning'}
                        />
                      </View>
                    </View>
                  </RiderCard>
                ))}
              </View>
            )}
          </>
        )}
      </RiderScroll>
    </RiderPage>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 4,
    backgroundColor: C.canvas,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  tabItem: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabItemActive: { backgroundColor: C.primary },
  tabLabel: { color: C.muted, fontSize: 11, fontWeight: '800' },
  tabLabelActive: { color: C.surface },
  heroCard: { borderRadius: 24, padding: 20, marginBottom: 14 },
  heroEyebrow: { color: 'rgba(255,255,255,0.82)', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroValue: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', marginTop: 4, letterSpacing: -0.6 },
  heroStats: { flexDirection: 'row', alignItems: 'center', marginTop: 16, gap: 18 },
  heroDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.28)' },
  heroMetaLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '700' },
  heroMetaValue: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', marginTop: 2 },
  heroButton: {
    marginTop: 18,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  heroButtonText: { color: C.primaryDark, fontSize: 14, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  breakdownCard: { gap: 12 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kvLabel: { color: C.muted, fontSize: 13, fontWeight: '700' },
  kvValue: { color: C.title, fontSize: 14, fontWeight: '900' },
  list: { gap: 10 },
  listCard: { padding: 14 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  txIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  txCopy: { flex: 1 },
  txTitle: { color: C.title, fontSize: 14, fontWeight: '800' },
  txSub: { color: C.muted, fontSize: 11, fontWeight: '600', marginTop: 2 },
  txAmount: { color: C.title, fontSize: 15, fontWeight: '900' },
  payoutTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  payoutMeta: { marginTop: 8, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  codHero: { alignItems: 'center', paddingVertical: 22, marginBottom: 8 },
  codLabel: { color: C.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  codAmount: { color: C.title, fontSize: 32, fontWeight: '900', marginTop: 4 },
  codSub: { color: C.text, fontSize: 13, fontWeight: '600', marginTop: 4 },
  codButton: {
    marginTop: 16,
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 13,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
});
