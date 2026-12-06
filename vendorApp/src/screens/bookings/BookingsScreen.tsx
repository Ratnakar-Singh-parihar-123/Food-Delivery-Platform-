import React, {useCallback, useEffect, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {vendorBookingApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {useAuth} from '../../auth/AuthContext';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

export default function BookingsScreen({navigation}: any) {
  const {vendor} = useAuth();
  const [tables, setTables] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [schedule, setSchedule] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyBooking, setBusyBooking] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [tableResult, roomResult, reservationResult, scheduleResult] = await Promise.all([
        vendorBookingApi.tables(),
        vendorBookingApi.rooms(),
        vendorBookingApi.roomReservations(),
        vendorBookingApi.tableSchedule(),
      ]);
      setTables(tableResult?.bookings || tableResult || []);
      setRooms(roomResult?.rooms || roomResult || []);
      setReservations(reservationResult?.reservations || reservationResult || []);
      setSchedule(scheduleResult?.schedule || scheduleResult?.feature || scheduleResult || null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load bookings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const updateTable = (booking: any, status: string) => Alert.alert(
    `${status === 'confirmed' ? 'Confirm' : status === 'rejected' ? 'Reject' : 'Complete'} booking?`,
    `Update this table reservation to ${status.replaceAll('_', ' ')}?`,
    [
      {text: 'Cancel', style: 'cancel'},
      {text: status === 'rejected' ? 'Reject' : 'Confirm', style: status === 'rejected' ? 'destructive' : 'default', onPress: async () => {
        setBusyBooking(booking._id);
        try {
          await vendorBookingApi.updateTableStatus(booking._id, status);
          await load();
        } catch (err: any) {
          Alert.alert('Unable to update booking', err?.message || 'The server rejected this change');
        } finally {
          setBusyBooking('');
        }
      }},
    ],
  );

  const updateRoomReservation = (reservation: any, status: string) => Alert.alert(
    `${status === 'rejected' ? 'Reject' : 'Update'} room reservation?`,
    `Move this reservation to ${status.replaceAll('_', ' ')}? Room availability remains controlled by the server.`,
    [
      {text: 'Cancel', style: 'cancel'},
      {text: status === 'rejected' ? 'Reject' : 'Confirm', style: status === 'rejected' ? 'destructive' : 'default', onPress: async () => {
        setBusyBooking(reservation._id);
        try {
          await vendorBookingApi.updateRoomStatus(reservation._id, status);
          await load();
        } catch (err: any) {
          Alert.alert('Unable to update reservation', err?.message || 'The server rejected this change');
        } finally {
          setBusyBooking('');
        }
      }},
    ],
  );

  useEffect(() => {load();}, [load]);
  if (loading) {
    return (
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonSummary} />
        <Skeleton style={styles.skeletonRow} />
        <Skeleton style={styles.skeletonRow} />
      </ScrollView>
    );
  }
  if (error) return <StateView title="Bookings unavailable" message={error} onAction={load} />;

  return (
    <ScrollView style={styles.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}>
      <ScreenHeader title="Bookings" subtitle="Manage table and room reservations." icon="calendar-outline" />
      <View style={styles.summary}>
        <Surface style={styles.summaryCard}><Text style={styles.summaryValue}>{tables.length}</Text><Text style={styles.summaryLabel}>Table bookings</Text></Surface>
        <Surface style={styles.summaryCard}><Text style={styles.summaryValue}>{rooms.length}</Text><Text style={styles.summaryLabel}>Rooms</Text></Surface>
        <Surface style={styles.summaryCard}><Text style={styles.summaryValue}>{reservations.length}</Text><Text style={styles.summaryLabel}>Reservations</Text></Surface>
      </View>
      <SectionHeading title="Table bookings" style={styles.sectionHeading} />
      {['restaurant', 'cafe', 'dhaba'].includes(vendor?.businessType) && (
        <TouchableOpacity style={styles.manageRooms} onPress={() => navigation.navigate('TableSchedule')} accessibilityRole="button">
          <Text style={styles.manageRoomsText}>Manage reservation schedule</Text>
        </TouchableOpacity>
      )}
      {schedule && (
        <Surface style={styles.row}>
          <Text style={styles.name}>Table booking schedule · {schedule.enabled ? 'Enabled' : 'Unavailable'}</Text>
          {!!schedule.days?.length && <Text style={styles.meta}>{schedule.days.join(', ')}</Text>}
          {!!schedule.slots?.length && <Text style={styles.meta}>{schedule.slots.map((slot: any) => slot.label || `${slot.startTime}–${slot.endTime}`).join(' · ')}</Text>}
        </Surface>
      )}
      {tables.length ? tables.map((booking: any) => (
        <Surface key={booking._id} style={styles.row}>
          <Text style={styles.name}>{booking.customerSnapshot?.name || [booking.customer?.firstName, booking.customer?.lastName].filter(Boolean).join(' ') || 'Customer'} · {booking.numberOfGuests || booking.guests} guests</Text>
          <Text style={styles.meta}>{booking.status?.replaceAll('_', ' ')} · {booking.dateKey || (booking.bookingDateTime || booking.dateTime ? new Date(booking.bookingDateTime || booking.dateTime).toLocaleString() : 'Date unavailable')}</Text>
          {!!booking.slotLabel && <Text style={styles.meta}>{booking.slotLabel}{booking.startTime ? ` · ${booking.startTime}${booking.endTime ? `–${booking.endTime}` : ''}` : ''}{booking.tableType ? ` · ${booking.tableType}` : ''}</Text>}
          {!!booking.customerSnapshot?.phone && <Text style={styles.meta}>Phone · {booking.customerSnapshot.phone}</Text>}
          {!!booking.specialRequests && <Text style={styles.request}>Request · {booking.specialRequests}</Text>}
          {booking.status === 'pending' && <View style={styles.actions}>
            <TouchableOpacity style={styles.accept} disabled={Boolean(busyBooking)} onPress={() => updateTable(booking, 'confirmed')}><Text style={styles.actionText}>{busyBooking === booking._id ? 'Saving…' : 'Confirm'}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.reject} disabled={Boolean(busyBooking)} onPress={() => updateTable(booking, 'rejected')}><Text style={styles.rejectText}>Reject</Text></TouchableOpacity>
          </View>}
          {booking.status === 'confirmed' && <TouchableOpacity style={styles.complete} disabled={Boolean(busyBooking)} onPress={() => updateTable(booking, 'completed')}><Text style={styles.actionText}>{busyBooking === booking._id ? 'Saving…' : 'Mark completed'}</Text></TouchableOpacity>}
        </Surface>
      )) : <Text style={styles.empty}>No table bookings</Text>}
      <SectionHeading title="Room reservations" style={styles.sectionHeading} />
      {vendor?.businessType === 'hotel' && (
        <TouchableOpacity style={styles.manageRooms} onPress={() => navigation.navigate('HotelRooms')} accessibilityRole="button">
          <Text style={styles.manageRoomsText}>Manage hotel rooms</Text>
        </TouchableOpacity>
      )}
      {reservations.length ? reservations.map((reservation: any) => (
        <Surface key={reservation._id} style={styles.row}>
          <Text style={styles.name}>{reservation.roomType || 'Room'} · {reservation.numberOfRooms || 1} room(s) · {reservation.numberOfGuests || reservation.guests} guests</Text>
          <Text style={styles.meta}>{reservation.status?.replaceAll('_', ' ')} · {reservation.checkInDate?.slice(0, 10)} to {reservation.checkOutDate?.slice(0, 10)}</Text>
          {!!reservation.customerSnapshot?.name && <Text style={styles.meta}>Customer · {reservation.customerSnapshot.name}{reservation.customerSnapshot.phone ? ` · ${reservation.customerSnapshot.phone}` : ''}</Text>}
          {!!reservation.payment?.status && <Text style={styles.meta}>Payment · {reservation.payment.status}</Text>}
          {!!reservation.specialRequests && <Text style={styles.request}>Request · {reservation.specialRequests}</Text>}
          {reservation.status === 'pending' && <View style={styles.actions}>
            <TouchableOpacity style={styles.accept} disabled={Boolean(busyBooking)} onPress={() => updateRoomReservation(reservation, 'confirmed')}><Text style={styles.actionText}>{busyBooking === reservation._id ? 'Saving…' : 'Confirm'}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.reject} disabled={Boolean(busyBooking)} onPress={() => updateRoomReservation(reservation, 'rejected')}><Text style={styles.rejectText}>Reject</Text></TouchableOpacity>
          </View>}
          {reservation.status === 'confirmed' && <View style={styles.actions}>
            <TouchableOpacity style={styles.accept} disabled={Boolean(busyBooking)} onPress={() => updateRoomReservation(reservation, 'checked_in')}><Text style={styles.actionText}>{busyBooking === reservation._id ? 'Saving…' : 'Check in'}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.reject} disabled={Boolean(busyBooking)} onPress={() => updateRoomReservation(reservation, 'no_show')}><Text style={styles.rejectText}>No show</Text></TouchableOpacity>
          </View>}
          {reservation.status === 'checked_in' && <TouchableOpacity style={styles.complete} disabled={Boolean(busyBooking)} onPress={() => updateRoomReservation(reservation, 'completed')}><Text style={styles.actionText}>{busyBooking === reservation._id ? 'Saving…' : 'Complete stay'}</Text></TouchableOpacity>}
        </Surface>
      )) : <Text style={styles.empty}>No room reservations</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  content: {padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '70%'},
  skeletonSummary: {height: 90, marginBottom: spacing.md, width: '100%'},
  skeletonRow: {height: 140, marginBottom: spacing.sm, width: '100%'},
  summary: {flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm},
  summaryCard: {alignItems: 'center', flex: 1, paddingHorizontal: spacing.xs, paddingVertical: spacing.md},
  summaryValue: {color: colors.brand, fontSize: 20, fontWeight: '900'},
  summaryLabel: {color: colors.textSecondary, fontSize: 10, marginTop: spacing.xs, textAlign: 'center'},
  sectionHeading: {marginTop: spacing.lg},
  row: {marginBottom: spacing.sm, padding: spacing.md},
  name: {color: colors.text, fontSize: 13, fontWeight: '800'},
  meta: {color: colors.textSecondary, fontSize: 11, lineHeight: 17, marginTop: spacing.xs, textTransform: 'capitalize'},
  request: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginTop: spacing.sm, padding: spacing.sm},
  empty: {backgroundColor: colors.surface, borderRadius: radii.md, color: colors.textSecondary, padding: spacing.md, textAlign: 'center'},
  actions: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm},
  accept: {alignItems: 'center', backgroundColor: colors.success, borderRadius: radii.sm, justifyContent: 'center', minHeight: 44, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  complete: {alignSelf: 'flex-start', backgroundColor: colors.success, borderRadius: radii.sm, justifyContent: 'center', marginTop: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  reject: {alignItems: 'center', backgroundColor: colors.dangerSoft, borderRadius: radii.sm, justifyContent: 'center', minHeight: 44, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  actionText: {color: colors.white, fontSize: 12, fontWeight: '800'},
  rejectText: {color: colors.danger, fontSize: 12, fontWeight: '800'},
  manageRooms: {backgroundColor: colors.brandSoft, borderColor: colors.brandSoft, borderRadius: radii.md, borderWidth: 1, marginBottom: spacing.sm, minHeight: 46, justifyContent: 'center', padding: spacing.sm},
  manageRoomsText: {color: colors.brand, fontWeight: '900', textAlign: 'center'},
});

