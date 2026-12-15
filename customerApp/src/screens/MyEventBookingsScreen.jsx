import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import RazorpayCheckout from 'react-native-razorpay';
import Config from 'react-native-config';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppText from '../components/common/AppText';
import {
  approveEventBookingQuote,
  createEventBookingPaymentOrder,
  getMyEventBookings,
  cancelEventBooking,
  verifyEventBookingPayment,
} from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';

const eventLabels = {
  birthday_party: 'Birthday party',
  anniversary: 'Anniversary',
  family_function: 'Family function',
  corporate_event: 'Corporate event',
  private_gathering: 'Private gathering',
  other: 'Private event',
};

const statusLabels = {
  pending: 'Awaiting quotation',
  quoted: 'Quotation ready',
  awaiting_payment: 'Advance payment due',
  confirmed: 'Confirmed',
  rejected: 'Not accepted',
  cancelled: 'Cancelled',
  completed: 'Completed',
  expired: 'Request expired',
};

const formatDate = dateKey => {
  const date = new Date(`${dateKey}T12:00:00`);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const money = paise =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

export default function MyEventBookingsScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeId, setActiveId] = useState('');
  const [error, setError] = useState('');

  const loadBookings = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const response = await getMyEventBookings();
      setBookings(response?.data?.bookings || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Unable to load your event bookings.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const cancelBooking = booking => {
    Alert.alert(
      'Cancel event booking?',
      'The vendor cancellation policy determines refund eligibility.',
      [
        {text: 'Keep booking', style: 'cancel'},
        {
          text: 'Request cancellation',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelEventBooking(
                booking._id,
                'Cancelled from customer event bookings',
              );
              Alert.alert(
                'Cancellation requested',
                'Refund eligibility and status will appear on this booking.',
              );
              await loadBookings(true);
            } catch (cancelError) {
              Alert.alert(
                'Unable to cancel',
                cancelError?.response?.data?.message ||
                  cancelError?.message ||
                  'Please try again.',
              );
            }
          },
        },
      ],
    );
  };

  const payAdvance = async booking => {
    setActiveId(String(booking._id));
    try {
      let payableBooking = booking;
      if (booking.status === 'quoted') {
        const approval = await approveEventBookingQuote(booking._id);
        payableBooking = approval?.data?.booking || booking;
        setBookings(current =>
          current.map(item =>
            item._id === booking._id
              ? { ...item, ...payableBooking, status: 'awaiting_payment' }
              : item,
          ),
        );
      }

      const orderResponse = await createEventBookingPaymentOrder(booking._id);
      const gatewayOrder = orderResponse?.data;
      if (
        !orderResponse?.success ||
        !gatewayOrder?.razorpayOrderId ||
        !Number.isSafeInteger(Number(gatewayOrder.amount)) ||
        Number(gatewayOrder.amount) <= 0 ||
        gatewayOrder.currency !== 'INR'
      ) {
        throw new Error('The server returned incomplete payment details.');
      }
      if (!Config.RAZORPAY_KEY_ID) {
        throw new Error('Online payments are not configured in this app.');
      }

      const callback = await RazorpayCheckout.open({
        key: Config.RAZORPAY_KEY_ID,
        order_id: gatewayOrder.razorpayOrderId,
        amount: Number(gatewayOrder.amount),
        currency: gatewayOrder.currency,
        name: 'FoodMitra',
        description: `Event advance · ${booking.packageSnapshot?.name || 'venue'}`,
        prefill: {
          name: booking.customerSnapshot?.name || '',
          contact: booking.customerSnapshot?.phone || '',
        },
        theme: { color: colors.primary },
      });

      await verifyEventBookingPayment(booking._id, {
        razorpayOrderId: callback.razorpay_order_id,
        razorpayPaymentId: callback.razorpay_payment_id,
        razorpaySignature: callback.razorpay_signature,
      });
      Alert.alert('Event confirmed', 'Your advance payment has been verified.');
      await loadBookings(true);
    } catch (paymentError) {
      const isCancelled =
        paymentError?.code === 2 ||
        /cancelled|closed/i.test(paymentError?.description || '');
      if (!isCancelled) {
        Alert.alert(
          'Payment not completed',
          paymentError.response?.data?.message ||
            paymentError.message ||
            'You can try the payment again from this booking.',
        );
      }
      await loadBookings(true);
    } finally {
      setActiveId('');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={21} color={colors.title} />
        </Pressable>
        <View style={styles.headerCopy}>
          <AppText style={styles.eyebrow}>YOUR CELEBRATIONS</AppText>
          <AppText style={styles.headerTitle}>Event bookings</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Explore event venues"
          onPress={() => navigation.navigate('CustomerHome')}
          style={styles.backButton}
        >
          <Ionicons name="add" size={23} color={colors.primary} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText style={styles.muted}>Loading your events…</AppText>
        </View>
      ) : error && !bookings.length ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={34} color={colors.muted} />
          <AppText style={styles.emptyTitle}>Couldn’t load your events</AppText>
          <AppText style={styles.muted}>{error}</AppText>
          <Pressable onPress={() => loadBookings()} style={styles.retryButton}>
            <AppText style={styles.retryText}>Try again</AppText>
          </Pressable>
        </View>
      ) : bookings.length === 0 ? (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Ionicons name="sparkles-outline" size={30} color={colors.primary} />
          </View>
          <AppText style={styles.emptyTitle}>Your next celebration starts here</AppText>
          <AppText style={styles.muted}>
            Event requests, quotations and confirmed plans will appear here.
          </AppText>
          <Pressable
            onPress={() => navigation.navigate('CustomerHome')}
            style={styles.retryButton}
          >
            <AppText style={styles.retryText}>Explore restaurants</AppText>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadBookings(true)}
              tintColor={colors.primary}
            />
          }
        >
          {bookings.map(booking => {
            const statusColor =
              booking.status === 'confirmed' || booking.status === 'completed'
                ? colors.success || '#16834A'
                : booking.status === 'rejected' ||
                    booking.status === 'cancelled' ||
                    booking.status === 'expired'
                  ? colors.muted
                  : colors.primary;
            const canPay =
              booking.status === 'quoted' ||
              (booking.status === 'awaiting_payment' &&
                booking.payment?.status !== 'paid');

            return (
              <View key={booking._id} style={styles.booking}>
                <View style={styles.bookingTop}>
                  <View style={styles.bookingIcon}>
                    <Ionicons name="calendar" size={20} color={colors.primary} />
                  </View>
                  <View style={styles.bookingTitleWrap}>
                    <AppText numberOfLines={1} style={styles.venue}>
                      {booking.vendor?.businessName || 'Restaurant'}
                    </AppText>
                    <AppText style={styles.eventType}>
                      {eventLabels[booking.eventType] || booking.customEventType}
                    </AppText>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: `${statusColor}18` }]}>
                    <AppText style={[styles.statusText, { color: statusColor }]}>
                      {statusLabels[booking.status] || booking.status}
                    </AppText>
                  </View>
                </View>

                <View style={styles.details}>
                  <View style={styles.detailRow}>
                    <Ionicons name="time-outline" size={16} color={colors.muted} />
                    <AppText style={styles.detailText}>
                      {formatDate(booking.dateKey)} · {booking.startTime} ·{' '}
                      {booking.durationMinutes % 60 === 0
                        ? `${booking.durationMinutes / 60} hr`
                        : `${booking.durationMinutes} min`}
                    </AppText>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons name="people-outline" size={16} color={colors.muted} />
                    <AppText style={styles.detailText}>
                      {booking.guestCount} guests · {booking.packageSnapshot?.name}
                    </AppText>
                  </View>
                </View>

                {booking.status === 'quoted' ||
                booking.status === 'awaiting_payment' ? (
                  <View style={styles.quote}>
                    <View style={styles.quoteLine}>
                      <AppText style={styles.quoteLabel}>Vendor quotation</AppText>
                      <AppText style={styles.quoteValue}>
                        {money(booking.quote?.totalPaise)}
                      </AppText>
                    </View>
                    <View style={styles.quoteLine}>
                      <AppText style={styles.quoteLabel}>Advance to confirm</AppText>
                      <AppText style={styles.advanceValue}>
                        {money(booking.quote?.advancePaise)}
                      </AppText>
                    </View>
                    {booking.quote?.note ? (
                      <AppText style={styles.quoteNote}>{booking.quote.note}</AppText>
                    ) : null}
                    {booking.quote?.validUntil ? (
                      <AppText style={styles.expiry}>
                        Quote valid until{' '}
                        {new Date(booking.quote.validUntil).toLocaleString()}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}

                {canPay ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => payAdvance(booking)}
                    disabled={activeId === String(booking._id)}
                    style={[
                      styles.payButton,
                      activeId === String(booking._id) && styles.disabled,
                    ]}
                  >
                    {activeId === String(booking._id) ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <AppText style={styles.payButtonText}>
                          Review & pay {money(booking.quote?.advancePaise)}
                        </AppText>
                        <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
                      </>
                    )}
                  </Pressable>
                ) : booking.payment?.status === 'paid' ? (
                  <View style={styles.paidLine}>
                    <Ionicons name="checkmark-circle" size={17} color={colors.success || '#16834A'} />
                    <AppText style={styles.paidText}>Advance payment verified</AppText>
                  </View>
                ) : null}
                {['pending', 'quoted', 'awaiting_payment', 'confirmed'].includes(booking.status) && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => cancelBooking(booking)}
                    style={styles.cancelButton}
                  >
                    <AppText style={styles.cancelButtonText}>Request cancellation</AppText>
                  </Pressable>
                )}
                {!!booking.cancellation && (
                  <View style={styles.cancellationBox}>
                    <AppText style={styles.cancellationTitle}>Cancellation and refund</AppText>
                    <AppText style={styles.cancellationText}>
                      Refund eligibility: {money(booking.cancellation.eligibleRefundPaise)}
                    </AppText>
                    <AppText style={styles.cancellationText}>
                      Refund status: {(booking.cancellation.refundStatus || 'not_requested').replaceAll('_', ' ')}
                    </AppText>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    header: {
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    backButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceSubtle,
    },
    headerCopy: { flex: 1 },
    eyebrow: { color: colors.primary, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
    headerTitle: { color: colors.title, fontSize: 18, fontWeight: '900', marginTop: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
    muted: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 8 },
    emptyIcon: {
      width: 62,
      height: 62,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    emptyTitle: { color: colors.title, fontSize: 18, fontWeight: '900', marginTop: 14, textAlign: 'center' },
    retryButton: {
      minHeight: 42,
      marginTop: 18,
      paddingHorizontal: 17,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    retryText: { color: colors.primary, fontSize: 12, fontWeight: '900' },
    list: { padding: 16, paddingBottom: 36, gap: 14 },
    booking: {
      padding: 15,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    bookingTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    bookingIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    bookingTitleWrap: { flex: 1, minWidth: 0 },
    venue: { color: colors.title, fontSize: 14, fontWeight: '900' },
    eventType: { color: colors.muted, fontSize: 11, marginTop: 3 },
    statusPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 12 },
    statusText: { fontSize: 9, fontWeight: '900' },
    details: { gap: 9, marginTop: 15 },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    detailText: { flex: 1, color: colors.title, fontSize: 11, lineHeight: 16 },
    quote: {
      marginTop: 14,
      padding: 12,
      borderRadius: 14,
      backgroundColor: colors.surfaceSubtle,
      gap: 8,
    },
    quoteLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    quoteLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
    quoteValue: { color: colors.title, fontSize: 13, fontWeight: '900' },
    advanceValue: { color: colors.primary, fontSize: 14, fontWeight: '900' },
    quoteNote: { color: colors.title, fontSize: 11, lineHeight: 16, marginTop: 2 },
    expiry: { color: colors.muted, fontSize: 10, lineHeight: 15 },
    payButton: {
      minHeight: 46,
      marginTop: 13,
      paddingHorizontal: 14,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9,
      backgroundColor: colors.primary,
    },
    payButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
    disabled: { opacity: 0.6 },
    cancelButton: {
      alignItems: 'center',
      borderColor: colors.danger || '#DC2626',
      borderRadius: 12,
      borderWidth: 1,
      marginTop: 12,
      paddingVertical: 11,
    },
    cancelButtonText: {
      color: colors.danger || '#DC2626',
      fontSize: 12,
      fontWeight: '900',
    },
    cancellationBox: {
      backgroundColor: colors.surfaceSubtle,
      borderRadius: 12,
      marginTop: 12,
      padding: 12,
    },
    cancellationTitle: {color: colors.title, fontSize: 12, fontWeight: '900'},
    cancellationText: {color: colors.muted, fontSize: 11, marginTop: 5},
    paidLine: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12 },
    paidText: { color: colors.success || '#16834A', fontSize: 11, fontWeight: '800' },
  });
