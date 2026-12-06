import React, {useCallback, useEffect, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {vendorEventApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {AppButton} from '../../components/ui/AppButton';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const EVENT_TYPES = ['birthday_party', 'anniversary', 'family_function', 'corporate_event', 'private_gathering', 'other'];
const EMPTY_PACKAGE = {name: '', description: '', basePrice: '', pricePerGuest: '0', minimumGuests: '1', maximumGuests: '50', durationText: '120', facilityText: '', isActive: true};
const MAX_QUOTE_VALIDITY_HOURS = 72;

const splitList = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean);

export default function EventBookingsScreen() {
  const [config, setConfig] = useState<any>({guestCapacity: 50, supportedEventTypes: [], availableDays: [], packages: []});
  const [startTimes, setStartTimes] = useState('');
  const [blockedDates, setBlockedDates] = useState('');
  const [facilities, setFacilities] = useState('');
  const [bookings, setBookings] = useState<any[]>([]);
  const [quotes, setQuotes] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyBooking, setBusyBooking] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [configResult, bookingResult] = await Promise.all([vendorEventApi.config(), vendorEventApi.list()]);
      const next = configResult?.eventBooking || configResult || {};
      setConfig({
        ...next,
        guestCapacity: next.guestCapacity || 50,
        supportedEventTypes: next.supportedEventTypes || [],
        availableDays: next.availableDays || [],
        packages: (next.packages || []).map((item: any) => ({
          ...item,
          basePrice: String((item.basePricePaise || 0) / 100),
          pricePerGuest: String((item.pricePerGuestPaise || 0) / 100),
          minimumGuests: String(item.minimumGuests || 1),
          maximumGuests: String(item.maximumGuests || 50),
          durationText: (item.durationMinutes || []).join(', '),
          facilityText: (item.facilities || []).join(', '),
        })),
      });
      setStartTimes((next.availableStartTimes || []).join(', '));
      setBlockedDates((next.blockedDates || []).join(', '));
      setFacilities((next.facilities || []).join(', '));
      setBookings(bookingResult?.bookings || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load event bookings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {load();}, [load]);

  const toggleArray = (field: 'availableDays' | 'supportedEventTypes', value: string) => setConfig((current: any) => ({
    ...current,
    [field]: current[field].includes(value) ? current[field].filter((item: string) => item !== value) : [...current[field], value],
  }));
  const updatePackage = (index: number, patch: Record<string, unknown>) => setConfig((current: any) => ({
    ...current,
    packages: current.packages.map((item: any, itemIndex: number) => itemIndex === index ? {...item, ...patch} : item),
  }));

  const saveConfig = async () => {
    setSaving(true);
    try {
      const payload = {
        guestCapacity: Number(config.guestCapacity),
        supportedEventTypes: config.supportedEventTypes,
        availableDays: config.availableDays,
        availableStartTimes: splitList(startTimes),
        blockedDates: splitList(blockedDates),
        facilities: splitList(facilities),
        packages: config.packages.map((item: any) => ({
          ...(item._id ? {_id: item._id} : {}),
          name: item.name.trim(),
          description: item.description || '',
          basePricePaise: Math.round(Number(item.basePrice) * 100),
          pricePerGuestPaise: Math.round(Number(item.pricePerGuest || 0) * 100),
          minimumGuests: Number(item.minimumGuests),
          maximumGuests: Number(item.maximumGuests),
          durationMinutes: splitList(item.durationText).map(Number),
          facilities: splitList(item.facilityText),
          isActive: item.isActive !== false,
        })),
      };
      await vendorEventApi.saveConfig(payload);
      Alert.alert('Event settings saved', 'Availability and package prices were saved by the server.');
      await load();
    } catch (err: any) {
      Alert.alert('Unable to save event settings', err?.message || 'The server rejected this configuration');
    } finally {
      setSaving(false);
    }
  };

  const updateBooking = async (booking: any, action: 'quote' | 'reject' | 'complete') => {
    let payload: Record<string, unknown> = {action};
    if (action === 'quote') {
      const draft = quotes[booking._id] || {};
      const totalPaise = Math.round(Number(draft.total) * 100);
      const advancePaise = Math.round(Number(draft.advance) * 100);
      const validityHours = Number(draft.validityHours || 48);
      if (!Number.isSafeInteger(totalPaise) || totalPaise < 1 || !Number.isSafeInteger(advancePaise) || advancePaise < 1 || advancePaise > totalPaise) {
        Alert.alert('Check quotation', 'Enter a total greater than zero and an advance between one paise and the total.');
        return;
      }
      if (!Number.isInteger(validityHours) || validityHours < 1 || validityHours > MAX_QUOTE_VALIDITY_HOURS) {
        Alert.alert('Check quote expiry', `Enter a whole number from 1 to ${MAX_QUOTE_VALIDITY_HOURS} hours.`);
        return;
      }
      payload = {...payload, totalPaise, advancePaise, validityHours, note: draft.note || ''};
    }
    if (action === 'reject') {
      const accepted = await new Promise<boolean>(resolve => Alert.alert('Reject event request?', 'The server will release any active capacity hold.', [
        {text: 'Cancel', style: 'cancel', onPress: () => resolve(false)},
        {text: 'Reject', style: 'destructive', onPress: () => resolve(true)},
      ]));
      if (!accepted) return;
    }
    setBusyBooking(booking._id);
    try {
      await vendorEventApi.update(booking._id, payload);
      await load();
    } catch (err: any) {
      Alert.alert('Unable to update event', err?.message || 'The server rejected this action');
    } finally {
      setBusyBooking('');
    }
  };

  if (loading) {
    return (
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonCard} />
        <Skeleton style={styles.skeletonCard} />
      </ScrollView>
    );
  }
  if (error && !config) return <StateView title="Event bookings unavailable" message={error} onAction={load} />;

  return (
    <ScrollView style={styles.page} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}>
      <ScreenHeader title="Birthday & event packages" subtitle="Manage event availability, packages and requests." icon="gift-outline" />
      <Text style={styles.subtitle}>{config.enabled ? 'Enabled by FoodMitra' : 'Feature availability is managed by FoodMitra. You can configure packages while it is inactive.'}</Text>
      <Surface style={styles.card}>
        <Text style={styles.section}>Availability</Text>
        <Text style={styles.label}>Guest capacity</Text>
        <TextInput style={styles.input} value={String(config.guestCapacity)} onChangeText={value => setConfig({...config, guestCapacity: value})} keyboardType="number-pad" />
        <Text style={styles.label}>Available days</Text>
        <View style={styles.chips}>{DAYS.map(day => <TouchableOpacity key={day} style={[styles.chip, config.availableDays.includes(day) && styles.chipActive]} onPress={() => toggleArray('availableDays', day)}><Text style={[styles.chipText, config.availableDays.includes(day) && styles.chipTextActive]}>{day.slice(0, 3)}</Text></TouchableOpacity>)}</View>
        <Text style={styles.label}>Supported event types</Text>
        <View style={styles.chips}>{EVENT_TYPES.map(type => <TouchableOpacity key={type} style={[styles.chip, config.supportedEventTypes.includes(type) && styles.chipActive]} onPress={() => toggleArray('supportedEventTypes', type)}><Text style={[styles.chipText, config.supportedEventTypes.includes(type) && styles.chipTextActive]}>{type.replaceAll('_', ' ')}</Text></TouchableOpacity>)}</View>
        <Text style={styles.label}>Available start times (comma separated, 15-minute increments)</Text>
        <TextInput style={styles.input} value={startTimes} onChangeText={setStartTimes} placeholder="12:00, 13:00, 18:00" />
        <Text style={styles.label}>Blocked dates (YYYY-MM-DD, comma separated)</Text>
        <TextInput style={styles.input} value={blockedDates} onChangeText={setBlockedDates} placeholder="2026-12-25" />
        <Text style={styles.label}>Venue facilities (comma separated)</Text>
        <TextInput style={styles.input} value={facilities} onChangeText={setFacilities} placeholder="Parking, sound system" />
      </Surface>
      <Surface style={styles.card}>
        <View style={styles.sectionRow}>
          <Text style={styles.section}>Packages</Text>
          <TouchableOpacity onPress={() => setConfig({...config, packages: [...config.packages, {...EMPTY_PACKAGE}]})}><Text style={styles.add}>+ Add</Text></TouchableOpacity>
        </View>
        {config.packages.map((item: any, index: number) => (
          <View style={styles.package} key={item._id || `new-${index}`}>
            <Text style={styles.packageTitle}>Package {index + 1}</Text>
            <TextInput style={styles.input} value={item.name} onChangeText={value => updatePackage(index, {name: value})} placeholder="Package name" />
            <TextInput style={[styles.input, styles.multiline]} value={item.description} onChangeText={value => updatePackage(index, {description: value})} placeholder="Description" multiline />
            <View style={styles.twoCols}>
              <TextInput style={[styles.input, styles.col]} value={item.basePrice} onChangeText={value => updatePackage(index, {basePrice: value})} placeholder="Base price ₹" keyboardType="decimal-pad" />
              <TextInput style={[styles.input, styles.col]} value={item.pricePerGuest} onChangeText={value => updatePackage(index, {pricePerGuest: value})} placeholder="Per guest ₹" keyboardType="decimal-pad" />
            </View>
            <View style={styles.twoCols}>
              <TextInput style={[styles.input, styles.col]} value={item.minimumGuests} onChangeText={value => updatePackage(index, {minimumGuests: value})} placeholder="Min guests" keyboardType="number-pad" />
              <TextInput style={[styles.input, styles.col]} value={item.maximumGuests} onChangeText={value => updatePackage(index, {maximumGuests: value})} placeholder="Max guests" keyboardType="number-pad" />
            </View>
            <TextInput style={styles.input} value={item.durationText} onChangeText={value => updatePackage(index, {durationText: value})} placeholder="Duration minutes (e.g. 120, 180)" keyboardType="numbers-and-punctuation" />
            <TextInput style={styles.input} value={item.facilityText} onChangeText={value => updatePackage(index, {facilityText: value})} placeholder="Package facilities, comma separated" />
            <View style={styles.sectionRow}><Text style={styles.label}>Package active</Text><Switch value={item.isActive !== false} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => updatePackage(index, {isActive: value})} /><TouchableOpacity onPress={() => setConfig({...config, packages: config.packages.filter((_: any, currentIndex: number) => currentIndex !== index)})}><Text style={styles.remove}>Remove</Text></TouchableOpacity></View>
          </View>
        ))}
        <AppButton title="Save event settings" icon="checkmark" loading={saving} onPress={saveConfig} style={styles.save} />
      </Surface>
      <SectionHeading title="Event requests" style={styles.requestHeading} />
      {bookings.length ? bookings.map(booking => {
        const customer = booking.customerSnapshot || booking.customer || {};
        const customerName = customer.name || [customer.firstName, customer.lastName].filter(Boolean).join(' ');
        const eventName = booking.eventType === 'other'
          ? booking.customEventType || 'Other event'
          : booking.eventType?.replaceAll('_', ' ') || 'Event request';
        return (
          <Surface key={booking._id} style={styles.booking}>
            <View style={styles.sectionRow}>
              <Text style={styles.bookingTitle}>{eventName}{booking.packageSnapshot?.name ? ` · ${booking.packageSnapshot.name}` : ''}</Text>
              <Text style={styles.bookingStatus}>{booking.status}</Text>
            </View>
            <Text style={styles.bookingMeta}>{booking.dateKey || booking.eventDate || 'Date unavailable'} · {booking.startTime || 'Time unavailable'} · {booking.guestCount || booking.guests || 0} guests · {booking.durationMinutes || 0} min</Text>
            {!!customerName && <Text style={styles.bookingMeta}>Customer: {customerName}{customer.phone ? ` · ${customer.phone}` : ''}</Text>}
            {!!booking.specialNotes && <Text style={styles.bookingNotes}>{booking.specialNotes}</Text>}
            {!!booking.requestedFacilities?.length && <Text style={styles.bookingMeta}>Requested facilities: {booking.requestedFacilities.join(', ')}</Text>}
            {booking.payment?.status === 'paid' && <Text style={styles.payment}>Payment verified · Advance ₹{(Number(booking.payment.amountPaise || 0) / 100).toLocaleString('en-IN')}</Text>}
            {booking.status === 'pending' && (
              <View style={styles.quoteForm}>
                <TextInput style={styles.input} value={quotes[booking._id]?.total || ''} onChangeText={value => setQuotes(current => ({...current, [booking._id]: {...current[booking._id], total: value}}))} placeholder="Total quote (₹)" keyboardType="decimal-pad" />
                <TextInput style={styles.input} value={quotes[booking._id]?.advance || ''} onChangeText={value => setQuotes(current => ({...current, [booking._id]: {...current[booking._id], advance: value}}))} placeholder="Advance (₹)" keyboardType="decimal-pad" />
                <TextInput style={styles.input} value={quotes[booking._id]?.validityHours || '48'} onChangeText={value => setQuotes(current => ({...current, [booking._id]: {...current[booking._id], validityHours: value}}))} placeholder="Quote validity hours" keyboardType="number-pad" />
                <TextInput style={[styles.input, styles.multiline]} value={quotes[booking._id]?.note || ''} onChangeText={value => setQuotes(current => ({...current, [booking._id]: {...current[booking._id], note: value}}))} placeholder="Quote details" maxLength={1000} multiline />
                <View style={styles.actions}><TouchableOpacity style={styles.save} disabled={Boolean(busyBooking)} onPress={() => updateBooking(booking, 'quote')}><Text style={styles.saveText}>{busyBooking === booking._id ? 'Sending…' : 'Send quote'}</Text></TouchableOpacity><TouchableOpacity style={styles.rejectButton} disabled={Boolean(busyBooking)} onPress={() => updateBooking(booking, 'reject')}><Text style={styles.rejectText}>Reject</Text></TouchableOpacity></View>
              </View>
            )}
            {booking.status === 'quoted' && <TouchableOpacity style={styles.rejectButton} disabled={Boolean(busyBooking)} onPress={() => updateBooking(booking, 'reject')}><Text style={styles.rejectText}>Reject request</Text></TouchableOpacity>}
            {booking.status === 'confirmed' && <TouchableOpacity style={styles.save} disabled={Boolean(busyBooking)} onPress={() => updateBooking(booking, 'complete')}><Text style={styles.saveText}>Mark completed</Text></TouchableOpacity>}
          </Surface>
        );
      }) : <Text style={styles.empty}>No event requests.</Text>}
      <View style={{height: 30}} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  content: {padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '85%'},
  skeletonCard: {height: 200, marginBottom: spacing.md, width: '100%'},
  subtitle: {color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginBottom: spacing.sm},
  card: {marginBottom: spacing.sm, padding: spacing.md},
  section: {color: colors.text, fontSize: 15, fontWeight: '900', marginBottom: spacing.sm},
  label: {color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: spacing.xs, marginTop: spacing.sm},
  input: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.sm, borderWidth: 1, color: colors.text, marginBottom: spacing.sm, minHeight: 44, paddingHorizontal: spacing.sm},
  multiline: {height: 68, paddingTop: spacing.sm, textAlignVertical: 'top'},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs},
  chip: {borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs},
  chipActive: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  chipText: {color: colors.textSecondary, fontSize: 10, textTransform: 'capitalize'},
  chipTextActive: {color: colors.brand, fontWeight: '900'},
  sectionRow: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between'},
  add: {color: colors.brand, fontWeight: '900'},
  package: {borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, marginTop: spacing.sm, paddingTop: spacing.md},
  packageTitle: {color: colors.text, fontSize: 14, fontWeight: '900', marginBottom: spacing.sm},
  twoCols: {flexDirection: 'row', gap: spacing.sm},
  col: {flex: 1},
  remove: {color: colors.danger, fontSize: 12, fontWeight: '800'},
  save: {backgroundColor: colors.brand, borderRadius: radii.sm, justifyContent: 'center', marginTop: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md},
  saveText: {color: colors.white, fontWeight: '900'},
  requestHeading: {marginTop: spacing.md},
  booking: {marginBottom: spacing.sm, padding: spacing.md},
  bookingTitle: {color: colors.text, flex: 1, fontWeight: '900', textTransform: 'capitalize'},
  bookingStatus: {color: colors.brand, fontSize: 10, fontWeight: '900', textTransform: 'capitalize'},
  bookingMeta: {color: colors.textSecondary, fontSize: 11, lineHeight: 17, marginTop: spacing.xs},
  bookingNotes: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginTop: spacing.sm, padding: spacing.sm},
  payment: {color: colors.success, fontSize: 11, fontWeight: '800', marginTop: spacing.sm},
  quoteForm: {marginTop: spacing.sm},
  actions: {alignItems: 'center', flexDirection: 'row', gap: spacing.sm},
  rejectButton: {alignItems: 'center', backgroundColor: colors.dangerSoft, borderRadius: radii.sm, justifyContent: 'center', marginTop: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md},
  rejectText: {color: colors.danger, fontWeight: '900'},
  empty: {backgroundColor: colors.surface, borderRadius: radii.md, color: colors.textSecondary, padding: spacing.md, textAlign: 'center'},
});
