import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';

const formatRupees = amount => `₹${Number(amount || 0).toFixed(2)}`;
const formatPaise = amount => `₹${(Number(amount || 0) / 100).toFixed(2)}`;
const formatDate = value =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Date(value).toLocaleString()
    : 'Date unavailable';

const EarningsScreen = ({ navigation }) => {
  const [summary, setSummary] = useState({
    today: 0,
    week: 0,
    month: 0,
    total: 0,
  });
  const [transactions, setTransactions] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [bankDetails, setBankDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadFinance = useCallback(async () => {
    try {
      const [
        earningsResponses,
        transactionResponse,
        settlementResponse,
        payoutResponse,
        bankResponse,
      ] = await Promise.all([
        tiffinHouseApi.getEarnings(),
        tiffinHouseApi.getTransactions({ limit: 50 }),
        tiffinHouseApi.getSettlements(),
        tiffinHouseApi.getPayouts(),
        tiffinHouseApi.getBankDetails(),
      ]);
      const [today, week, month, total] = earningsResponses.map(
        response => response.data?.data || {},
      );
      setSummary({
        today: today.todayEarnings || 0,
        week: week.weeklyEarnings || 0,
        month: month.monthlyEarnings || 0,
        total: total.totalEarnings || 0,
      });
      setTransactions(transactionResponse.data?.data || []);
      setSettlements(settlementResponse.data?.data || []);
      setPayouts(payoutResponse.data?.data || []);
      setBankDetails(bankResponse.data?.data || null);
    } catch (error) {
      Alert.alert('Financial data unavailable', error.message || 'Unable to load earnings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const renderTransaction = item => {
    const amountPaise =
      item.amountPaise ?? Math.round(Number(item.amount || 0) * 100);
    return (
      <View key={item._id} style={styles.listCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.itemTitle}>
            {item.order?.orderNumber || item.description || item.type}
          </Text>
          <Text style={styles.amount}>{formatPaise(amountPaise)}</Text>
        </View>
        <Text style={styles.mutedText}>{item.type} · {item.status}</Text>
        <Text style={styles.mutedText}>{formatDate(item.createdAt)}</Text>
      </View>
    );
  };

  const renderSettlement = item => (
    <View key={item._id} style={styles.listCard}>
      <View style={styles.rowBetween}>
        <Text style={styles.itemTitle}>
          {item.orderId?.orderNumber || 'Order settlement'}
        </Text>
        <Text style={styles.status}>{item.status}</Text>
      </View>
      <Text style={styles.mutedText}>
        Gross {formatPaise(item.grossAmountPaise)} · Commission {formatPaise(item.commissionPaise)}
      </Text>
      <Text style={styles.mutedText}>
        Refund {formatPaise(item.refundAmountPaise)} · Vendor deduction {formatPaise(item.vendorRefundAmountPaise)}
      </Text>
      <Text style={styles.mutedText}>
        Net payable {formatPaise(item.netPayablePaise)}
      </Text>
      <Text style={styles.mutedText}>{formatDate(item.createdAt)}</Text>
    </View>
  );

  const renderPayout = item => (
    <View key={item._id} style={styles.listCard}>
      <View style={styles.rowBetween}>
        <Text style={styles.itemTitle}>Payout request</Text>
        <Text style={styles.amount}>
          {formatPaise(item.amountPaise ?? Math.round(Number(item.amount || 0) * 100))}
        </Text>
      </View>
      <Text style={styles.mutedText}>
        Status: {item.status === 'processed' ? 'Processed (provider confirmation not exposed)' : item.status}
      </Text>
      <Text style={styles.mutedText}>{formatDate(item.requestDate)}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <Text style={styles.headerTitle}>Earnings & settlements</Text>
        <View style={styles.headerSpacer} />
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={styles.loader} />
      ) : (
        <ScrollView
          style={styles.container}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadFinance();
              }}
              colors={[COLORS.primary]}
            />
          }
        >
          <LinearGradient
            colors={[COLORS.primary, COLORS.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.totalCard}
          >
            <Text style={styles.totalLabel}>Net earnings</Text>
            <Text style={styles.totalAmount}>{formatRupees(summary.total)}</Text>
            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{formatRupees(summary.today)}</Text>
                <Text style={styles.summaryLabel}>Today</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{formatRupees(summary.week)}</Text>
                <Text style={styles.summaryLabel}>7 days</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{formatRupees(summary.month)}</Text>
                <Text style={styles.summaryLabel}>This month</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={styles.payoutCard}>
            <Text style={styles.sectionTitle}>Bank account for payouts</Text>
            <Text style={styles.mutedText}>
              {bankDetails?.accountNumber
                ? `Bank account ending ${String(bankDetails.accountNumber).slice(-4)}`
                : 'No bank account on file'}
            </Text>
            <Pressable
              style={styles.linkButton}
              onPress={() => navigation.navigate('BankDetails')}
            >
              <Text style={styles.linkText}>Manage bank details</Text>
            </Pressable>
            <Text style={styles.disclaimer}>
              Payouts are not initiated here. Their recorded status is shown in payout history; provider confirmation is not inferred.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Settlement history</Text>
            {settlements.length
              ? settlements.map(renderSettlement)
              : <Text style={styles.emptyText}>No settlements recorded.</Text>}
          </View>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Payout history</Text>
            {payouts.length
              ? payouts.map(renderPayout)
              : <Text style={styles.emptyText}>No payout requests.</Text>}
          </View>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Transactions</Text>
            {transactions.length
              ? transactions.map(renderTransaction)
              : <Text style={styles.emptyText}>No financial transactions recorded.</Text>}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '900', color: COLORS.title },
  headerSpacer: { width: 32 },
  container: { flex: 1, paddingHorizontal: 16 },
  loader: { flex: 1, marginTop: 40 },
  totalCard: { borderRadius: 16, padding: 20, marginBottom: 14 },
  totalLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '500' },
  totalAmount: { color: COLORS.white, fontSize: 32, fontWeight: '900', marginTop: 4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)' },
  summaryItem: { alignItems: 'center' },
  summaryValue: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  summaryLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  payoutCard: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 20 },
  section: { marginBottom: 18 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.title, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  amount: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  mutedText: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  linkButton: { alignSelf: 'flex-start', marginTop: 8 },
  linkText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  disclaimer: { color: COLORS.muted, fontSize: 10, marginTop: 8 },
  listCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  itemTitle: { color: COLORS.title, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  status: { color: COLORS.text, fontSize: 11, textTransform: 'capitalize' },
  emptyText: { color: COLORS.muted, textAlign: 'center', paddingVertical: 16, fontSize: 12 },
});

export default EarningsScreen;
