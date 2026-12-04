import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppText from '../components/common/AppText';
import ScreenHeader from '../components/ScreenHeader';
import {
  cancelTableBooking,
  getMyTableBookings,
} from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';

const STATUS_COLORS = {
  pending: 'warning',
  confirmed: 'success',
  rejected: 'danger',
  cancelled: 'muted',
  completed: 'success',
};

const formatDate = dateKey => {
  const date = new Date(`${dateKey}T12:00:00`);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : dateKey;
};

export default function MyTableBookingsScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const loadBookings = useCallback(async (nextPage = 1, append = false) => {
    if (append) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const response = await getMyTableBookings({ page: nextPage, limit: 20 });
      const payload = response?.data;
      const items = payload?.bookings || [];
      setBookings(previous => append ? [...previous, ...items] : items);
      setPage(nextPage);
      setHasMore(nextPage < (payload?.pagination?.pages || 1));
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Unable to load your reservations.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadBookings();
    }, [loadBookings]),
  );

  const confirmCancellation = booking => {
    Alert.alert(
      'Cancel reservation?',
      'The restaurant will be notified that you no longer need this table.',
      [
        { text: 'Keep reservation', style: 'cancel' },
        {
          text: 'Cancel reservation',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelTableBooking(booking._id);
              await loadBookings();
            } catch (requestError) {
              Alert.alert(
                'Could not cancel',
                requestError.response?.data?.message ||
                  'Please refresh and try again.',
              );
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title="Table reservations"
        subtitle="Your restaurant bookings"
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator size="large" color={colors.primary} />
            <AppText style={styles.stateText}>Loading reservations…</AppText>
          </View>
        ) : error ? (
          <View style={styles.state}>
            <Ionicons name="alert-circle-outline" size={30} color={colors.danger} />
            <AppText style={styles.errorText}>{error}</AppText>
            <Pressable onPress={() => loadBookings()} style={styles.retryButton}>
              <AppText style={styles.retryText}>Try again</AppText>
            </Pressable>
          </View>
        ) : bookings.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="restaurant-outline"
                size={30}
                color={colors.primary}
              />
            </View>
            <AppText style={styles.emptyTitle}>No reservations yet</AppText>
            <AppText style={styles.emptySubtitle}>
              When you reserve a table at a participating restaurant, it will
              appear here.
            </AppText>
            <Pressable
              onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
              style={styles.browseButton}
            >
              <AppText style={styles.browseText}>Explore restaurants</AppText>
            </Pressable>
          </View>
        ) : (
          <>
            {bookings.map(booking => {
              const statusColor = colors[STATUS_COLORS[booking.status]] || colors.muted;
              const restaurantName =
                booking.vendor?.businessName || 'Restaurant';
              const canCancel = ['pending', 'confirmed'].includes(booking.status);
              return (
                <View key={booking._id} style={styles.booking}>
                  <View style={styles.cardHeader}>
                    <View style={styles.restaurantIcon}>
                      <Ionicons
                        name="restaurant-outline"
                        size={20}
                        color={colors.primary}
                      />
                    </View>
                    <View style={styles.restaurantCopy}>
                      <AppText numberOfLines={1} style={styles.restaurantName}>
                        {restaurantName}
                      </AppText>
                      <AppText style={styles.bookingDate}>
                        {formatDate(booking.dateKey)}
                      </AppText>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: `${statusColor}1A` },
                      ]}
                    >
                      <AppText style={[styles.statusText, { color: statusColor }]}>
                        {booking.status}
                      </AppText>
                    </View>
                  </View>

                  <View style={styles.details}>
                    <Detail
                      icon="time-outline"
                      label="Time"
                      value={`${booking.slotLabel} · ${booking.startTime}–${booking.endTime}`}
                      colors={colors}
                      styles={styles}
                    />
                    <Detail
                      icon="people-outline"
                      label="Guests"
                      value={String(booking.guests)}
                      colors={colors}
                      styles={styles}
                    />
                    {booking.tableType ? (
                      <Detail
                        icon="grid-outline"
                        label="Table"
                        value={booking.tableType}
                        colors={colors}
                        styles={styles}
                      />
                    ) : null}
                  </View>

                  <View style={styles.footer}>
                    <AppText style={styles.feeText}>Reservation · Free</AppText>
                    {canCancel ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => confirmCancellation(booking)}
                        style={styles.cancelButton}
                      >
                        <AppText style={styles.cancelText}>Cancel</AppText>
                      </Pressable>
                    ) : null}
                  </View>
                  {booking.decisionNote ? (
                    <AppText style={styles.note}>
                      Restaurant note: {booking.decisionNote}
                    </AppText>
                  ) : null}
                </View>
              );
            })}
            {hasMore ? (
              <Pressable
                disabled={refreshing}
                onPress={() => loadBookings(page + 1, true)}
                style={styles.loadMore}
              >
                {refreshing ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <AppText style={styles.loadMoreText}>Load more</AppText>
                )}
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Detail({ icon, label, value, colors, styles }) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={16} color={colors.muted} />
      <AppText style={styles.detailLabel}>{label}</AppText>
      <AppText numberOfLines={1} style={styles.detailValue}>
        {value}
      </AppText>
    </View>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 36 },
    state: {
      minHeight: 280,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    stateText: { color: colors.muted, fontSize: 13 },
    errorText: { color: colors.danger, textAlign: 'center', fontSize: 13 },
    retryButton: {
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 13,
      backgroundColor: colors.primaryLight,
    },
    retryText: { color: colors.primary, fontWeight: '800' },
    emptyState: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 58 },
    emptyIcon: {
      width: 74,
      height: 74,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 25,
      backgroundColor: colors.primaryLight,
    },
    emptyTitle: { marginTop: 18, color: colors.title, fontSize: 18, fontWeight: '900' },
    emptySubtitle: {
      maxWidth: 300,
      marginTop: 8,
      color: colors.muted,
      textAlign: 'center',
      lineHeight: 19,
      fontSize: 13,
    },
    browseButton: {
      marginTop: 22,
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: colors.primary,
    },
    browseText: { color: colors.onPrimary, fontSize: 13, fontWeight: '900' },
    booking: {
      marginBottom: 13,
      padding: 15,
      borderRadius: 21,
      backgroundColor: colors.surface,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center' },
    restaurantIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    restaurantCopy: { flex: 1, marginLeft: 10 },
    restaurantName: { color: colors.title, fontSize: 14, fontWeight: '900' },
    bookingDate: { marginTop: 3, color: colors.muted, fontSize: 11 },
    statusBadge: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 12 },
    statusText: { fontSize: 10, fontWeight: '900', textTransform: 'capitalize' },
    details: {
      marginTop: 14,
      paddingVertical: 11,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      gap: 10,
    },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    detailLabel: { width: 46, color: colors.muted, fontSize: 11 },
    detailValue: { flex: 1, color: colors.title, fontSize: 11, fontWeight: '700' },
    footer: {
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    feeText: { color: colors.success, fontSize: 11, fontWeight: '800' },
    cancelButton: { paddingHorizontal: 12, paddingVertical: 7 },
    cancelText: { color: colors.danger, fontSize: 12, fontWeight: '800' },
    note: {
      marginTop: 5,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 16,
    },
    loadMore: { minHeight: 46, alignItems: 'center', justifyContent: 'center' },
    loadMoreText: { color: colors.primary, fontSize: 13, fontWeight: '900' },
  });
