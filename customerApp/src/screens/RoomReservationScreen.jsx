import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import Ionicons from '@react-native-vector-icons/ionicons';
import RazorpayCheckout from 'react-native-razorpay';
import Config from 'react-native-config';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppText from '../components/common/AppText';
import {
  cancelRoomReservation,
  createRoomReservation,
  createRoomReservationPaymentOrder,
  getMyRoomReservations,
  getRoomAvailability,
  verifyRoomReservationPayment,
} from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';

const dateKey = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const money = paise =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

export default function RoomReservationScreen({ route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { vendorId, vendorName = 'Hotel' } = route.params || {};
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const [checkInDate, setCheckInDate] = useState(dateKey(today));
  const [checkOutDate, setCheckOutDate] = useState(dateKey(tomorrow));
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [showCheckOut, setShowCheckOut] = useState(false);
  const [guests, setGuests] = useState('2');
  const [numberOfRooms, setNumberOfRooms] = useState('1');
  const [roomType, setRoomType] = useState('');
  const [paymentOption, setPaymentOption] = useState('venue');
  const [availability, setAvailability] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeId, setActiveId] = useState('');
  const [error, setError] = useState('');

  const loadReservations = useCallback(async () => {
    try {
      const response = await getMyRoomReservations({ limit: 30 });
      setReservations(response?.data?.reservations || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Unable to load your room reservations.',
      );
    }
  }, []);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  const selectedType = availability.find(item => item.roomType === roomType);
  const clearAvailability = () => {
    setAvailability([]);
    setRoomType('');
  };
  const checkAvailability = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getRoomAvailability(vendorId, {
        checkInDate,
        checkOutDate,
        guests: Number(guests),
        numberOfRooms: Number(numberOfRooms),
      });
      const options = response?.data?.rooms || [];
      setAvailability(options);
      setRoomType(current =>
        options.some(item => item.roomType === current)
          ? current
          : options[0]?.roomType || '',
      );
      if (options.length) {
        const selected = options.find(item => item.roomType === roomType) || options[0];
        setPaymentOption(
          selected.allowPayAtVenue ? 'venue' : selected.advanceAvailable ? 'advance' : 'venue',
        );
      }
      if (!options.length) setError('No rooms are available for the selected dates.');
    } catch (requestError) {
      setAvailability([]);
      setError(
        requestError.response?.data?.message ||
          'Room availability could not be checked.',
      );
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await loadReservations();
    setRefreshing(false);
  };

  const payAdvance = async reservation => {
    const orderResponse = await createRoomReservationPaymentOrder(reservation._id);
    const gatewayOrder = orderResponse?.data;
    if (
      !orderResponse?.success ||
      !gatewayOrder?.razorpayOrderId ||
      !Number.isSafeInteger(Number(gatewayOrder.amount)) ||
      Number(gatewayOrder.amount) <= 0 ||
      gatewayOrder.currency !== 'INR'
    ) {
      throw new Error('The server returned incomplete advance payment details.');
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
      description: `Room advance · ${vendorName}`,
      theme: { color: colors.primary },
    });
    await verifyRoomReservationPayment(reservation._id, {
      razorpayOrderId: callback.razorpay_order_id,
      razorpayPaymentId: callback.razorpay_payment_id,
      razorpaySignature: callback.razorpay_signature,
    });
  };

  const submitReservation = async () => {
    if (!selectedType) return;
    setSubmitting(true);
    setError('');
    try {
      const idempotencyKey = `room-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const response = await createRoomReservation(
        {
          vendorId,
          checkInDate,
          checkOutDate,
          guests: Number(guests),
          roomType,
          numberOfRooms: Number(numberOfRooms),
          paymentOption,
        },
        idempotencyKey,
      );
      const reservation = response?.data?.reservation;
      if (!reservation?._id) throw new Error('The server did not return a reservation reference.');
      if (paymentOption === 'advance') await payAdvance(reservation);
      Alert.alert(
        'Reservation request sent',
        paymentOption === 'advance'
          ? 'Your advance was submitted for verification. The hotel will confirm the reservation.'
          : 'The hotel will review and confirm your reservation.',
      );
      setAvailability([]);
      await refresh();
    } catch (requestError) {
      const cancelled =
        requestError?.code === 2 ||
        /cancelled|closed/i.test(requestError?.description || '');
      if (!cancelled) {
        setError(
          requestError.response?.data?.message ||
            requestError.message ||
            'Could not submit the reservation.',
        );
      }
      await loadReservations();
    } finally {
      setSubmitting(false);
    }
  };

  const cancelReservation = reservation => {
    Alert.alert(
      'Cancel reservation?',
      'A full advance refund is available only when cancellation is at least 48 hours before check-in.',
      [
        { text: 'Keep reservation', style: 'cancel' },
        {
          text: 'Cancel reservation',
          style: 'destructive',
          onPress: async () => {
            setActiveId(String(reservation._id));
            try {
              await cancelRoomReservation(reservation._id);
              await loadReservations();
            } catch (requestError) {
              Alert.alert(
                'Cancellation failed',
                requestError.response?.data?.message || 'Try again later.',
              );
            } finally {
              setActiveId('');
            }
          },
        },
      ],
    );
  };

  const renderDateField = (label, value, open) => (
    <Pressable onPress={open} style={styles.dateField}>
      <AppText style={styles.fieldLabel}>{label}</AppText>
      <AppText style={styles.fieldValue}>{value}</AppText>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <AppText style={styles.kicker}>ROOM RESERVATION</AppText>
          <AppText style={styles.title}>{vendorName}</AppText>
          <AppText style={styles.subtitle}>Choose dates and confirm directly with the hotel.</AppText>
        </View>

        <View style={styles.card}>
          <AppText style={styles.sectionTitle}>Search rooms</AppText>
          <View style={styles.row}>
            {renderDateField('Check-in', checkInDate, () => setShowCheckIn(true))}
            {renderDateField('Check-out', checkOutDate, () => setShowCheckOut(true))}
          </View>
          {showCheckIn && (
            <DateTimePicker
              value={new Date(`${checkInDate}T12:00:00`)}
              minimumDate={today}
              mode="date"
              onChange={(event, value) => {
                setShowCheckIn(false);
                if (value) {
                  setCheckInDate(dateKey(value));
                  clearAvailability();
                }
              }}
            />
          )}
          {showCheckOut && (
            <DateTimePicker
              value={new Date(`${checkOutDate}T12:00:00`)}
              minimumDate={new Date(`${checkInDate}T12:00:00`)}
              mode="date"
              onChange={(event, value) => {
                setShowCheckOut(false);
                if (value) {
                  setCheckOutDate(dateKey(value));
                  clearAvailability();
                }
              }}
            />
          )}
          <View style={styles.row}>
            <View style={styles.inputWrap}>
              <AppText style={styles.fieldLabel}>Guests</AppText>
              <TextInput value={guests} onChangeText={value => { setGuests(value); clearAvailability(); }} keyboardType="number-pad" style={styles.input} />
            </View>
            <View style={styles.inputWrap}>
              <AppText style={styles.fieldLabel}>Rooms</AppText>
              <TextInput value={numberOfRooms} onChangeText={value => { setNumberOfRooms(value); clearAvailability(); }} keyboardType="number-pad" style={styles.input} />
            </View>
          </View>
          <Pressable onPress={checkAvailability} disabled={loading} style={styles.primaryButton}>
            {loading ? <ActivityIndicator color="#fff" /> : <Ionicons name="search-outline" size={18} color="#fff" />}
            <AppText style={styles.primaryButtonText}>Check availability</AppText>
          </Pressable>
        </View>

        {error ? <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText> : null}

        {availability.length > 0 && (
          <View style={styles.card}>
            <AppText style={styles.sectionTitle}>Available room types</AppText>
            {availability.map(item => (
              <Pressable
                key={item.roomType}
                onPress={() => {
                  setRoomType(item.roomType);
                  setPaymentOption(item.allowPayAtVenue ? 'venue' : 'advance');
                }}
                style={[styles.option, roomType === item.roomType && styles.optionSelected]}
              >
                <View style={styles.optionMain}>
                  <AppText style={styles.roomType}>{item.roomType}</AppText>
                  <AppText style={styles.optionNote}>{item.availableRoomCount} available · from {money(item.minimumPricePerNightPaise)}/night</AppText>
                </View>
                {roomType === item.roomType ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
              </Pressable>
            ))}
            {selectedType && (
              <>
                <AppText style={styles.fieldLabel}>Payment preference</AppText>
                <View style={styles.row}>
                  {selectedType.allowPayAtVenue && (
                    <Pressable onPress={() => setPaymentOption('venue')} style={[styles.paymentOption, paymentOption === 'venue' && styles.optionSelected]}>
                      <AppText style={styles.paymentLabel}>Pay at hotel</AppText>
                    </Pressable>
                  )}
                  {selectedType.advanceAvailable && (
                    <Pressable onPress={() => setPaymentOption('advance')} style={[styles.paymentOption, paymentOption === 'advance' && styles.optionSelected]}>
                      <AppText style={styles.paymentLabel}>Online advance</AppText>
                    </Pressable>
                  )}
                </View>
                <Pressable onPress={submitReservation} disabled={submitting} style={styles.primaryButton}>
                  {submitting ? <ActivityIndicator color="#fff" /> : <Ionicons name="calendar-outline" size={18} color="#fff" />}
                  <AppText style={styles.primaryButtonText}>{submitting ? 'Submitting…' : 'Request reservation'}</AppText>
                </Pressable>
                <AppText style={styles.policy}>Full advance refund for cancellations 48 hours or more before check-in. Refunds are completed only after provider confirmation.</AppText>
              </>
            )}
          </View>
        )}

        <View style={styles.historyHeader}>
          <AppText style={styles.sectionTitle}>My reservations</AppText>
          <Pressable onPress={refresh} disabled={refreshing}>
            {refreshing ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="refresh-outline" size={21} color={colors.primary} />}
          </Pressable>
        </View>
        {reservations.filter(item => String(item.vendorId?._id || item.vendorId) === String(vendorId)).map(item => (
          <View key={item._id} style={styles.historyCard}>
            <View style={styles.historyTop}>
              <AppText style={styles.roomType}>{item.roomType} × {item.numberOfRooms}</AppText>
              <AppText style={styles.status}>{String(item.status).replaceAll('_', ' ')}</AppText>
            </View>
            <AppText style={styles.optionNote}>{item.checkInDate} → {item.checkOutDate} · {item.guestCount} guests</AppText>
            <AppText style={styles.optionNote}>Total {money(item.grossAmountPaise)} · advance {money(item.advanceAmountPaise)}</AppText>
            {['pending', 'confirmed', 'awaiting_payment'].includes(item.status) && (
              <Pressable disabled={activeId === String(item._id)} onPress={() => cancelReservation(item)} style={styles.cancelButton}>
                <AppText style={styles.cancelText}>{activeId === String(item._id) ? 'Cancelling…' : 'Cancel reservation'}</AppText>
              </Pressable>
            )}
          </View>
        ))}
        {!reservations.some(item => String(item.vendorId?._id || item.vendorId) === String(vendorId)) && (
          <AppText style={styles.empty}>No room reservations for this hotel yet.</AppText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    content: { padding: 18, paddingBottom: 36, gap: 14 },
    header: { paddingVertical: 8 },
    kicker: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
    title: { color: colors.text, fontSize: 27, fontWeight: '800', marginTop: 5 },
    subtitle: { color: colors.muted, fontSize: 14, marginTop: 5 },
    card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 13 },
    sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
    row: { flexDirection: 'row', gap: 10 },
    dateField: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 11 },
    fieldLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
    fieldValue: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 5 },
    inputWrap: { flex: 1 },
    input: { color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 5 },
    primaryButton: { backgroundColor: colors.primary, borderRadius: 13, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
    primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
    error: { color: '#b42318', backgroundColor: '#fef3f2', padding: 12, borderRadius: 10 },
    option: { borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    optionSelected: { borderColor: colors.primary, backgroundColor: `${colors.primary}12` },
    optionMain: { flex: 1 },
    roomType: { color: colors.text, fontSize: 15, fontWeight: '800' },
    optionNote: { color: colors.muted, fontSize: 13, marginTop: 4 },
    paymentOption: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12 },
    paymentLabel: { color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center' },
    policy: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
    historyCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, gap: 4 },
    historyTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    status: { color: colors.primary, fontSize: 12, fontWeight: '800', textTransform: 'capitalize' },
    cancelButton: { alignSelf: 'flex-start', marginTop: 8, paddingVertical: 7 },
    cancelText: { color: '#b42318', fontSize: 13, fontWeight: '700' },
    empty: { color: colors.muted, paddingVertical: 14, textAlign: 'center' },
  });
