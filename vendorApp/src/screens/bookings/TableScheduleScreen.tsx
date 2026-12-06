import React, {useCallback, useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {vendorBookingApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {AppButton} from '../../components/ui/AppButton';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export default function TableScheduleScreen({navigation}: any) {
  const [schedule, setSchedule] = useState<any>(null);
  const [blockedDates, setBlockedDates] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await vendorBookingApi.tableSchedule();
      const data = result?.schedule || result;
      setSchedule({
        ...data,
        days: data?.days || [],
        slots: (data?.slots || []).map((slot: any) => ({...slot, capacity: String(slot.capacity)})),
        tables: (data?.tables || []).map((table: any) => ({
          ...table,
          capacity: String(table.capacity ?? 2),
          bookingDurationMinutes: String(table.bookingDurationMinutes ?? 120),
          minimumGuests: String(table.minimumGuests ?? 1),
          minimumSpendRupees: String((Number(table.minimumSpendPaise || 0) / 100).toFixed(2)),
        })),
        maxGuests: String(data?.maxGuests || 12),
        maxDaysInAdvance: String(data?.maxDaysInAdvance || 30),
      });
      setBlockedDates((data?.blockedDates || []).join(', '));
    } catch (err: any) {
      setError(err?.message || 'Unable to load table schedule');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {load();}, [load]);

  const toggleDay = (day: string) => setSchedule((current: any) => ({
    ...current,
    days: current.days.includes(day) ? current.days.filter((item: string) => item !== day) : [...current.days, day],
  }));
  const updateSlot = (index: number, patch: Record<string, unknown>) => setSchedule((current: any) => ({
    ...current,
    slots: current.slots.map((slot: any, currentIndex: number) => currentIndex === index ? {...slot, ...patch} : slot),
  }));
  const save = async () => {
    setSaving(true);
    try {
      await vendorBookingApi.updateTableSchedule({
        days: schedule.days,
        slots: schedule.slots.map((slot: any) => ({...slot, capacity: Number(slot.capacity)})),
        blockedDates: blockedDates.split(',').map(item => item.trim()).filter(Boolean),
        maxGuests: Number(schedule.maxGuests),
        maxDaysInAdvance: Number(schedule.maxDaysInAdvance),
        tables: schedule.tables.map((table: any) => ({
          ...table,
          capacity: Number(table.capacity),
          bookingDurationMinutes: Number(table.bookingDurationMinutes),
          minimumGuests: Number(table.minimumGuests),
          minimumSpendPaise: Math.round(Number(table.minimumSpendRupees || 0) * 100),
        })),
      });
      Alert.alert('Schedule saved', 'The server validated your booking schedule.');
      await load();
    } catch (err: any) {
      Alert.alert('Unable to save schedule', err?.message || 'The server rejected this schedule');
    } finally {
      setSaving(false);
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
  if (error && !schedule) return <StateView title="Schedule unavailable" message={error} onAction={load} />;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader
        title="Table booking schedule"
        subtitle="Set availability and reservation requirements."
        icon="calendar-outline"
        onBack={() => navigation.goBack()}
      />
      <Text style={styles.note}>{schedule?.enabled ? 'Reservations are currently enabled.' : 'The schedule is saved, but FoodMitra controls feature activation and expiry.'}</Text>
      <Surface style={styles.card}>
        <Text style={styles.section}>Available days</Text>
        <View style={styles.chips}>{DAYS.map(day => <TouchableOpacity key={day} style={[styles.chip, schedule.days.includes(day) && styles.chipActive]} onPress={() => toggleDay(day)}><Text style={[styles.chipText, schedule.days.includes(day) && styles.chipTextActive]}>{day.slice(0, 3)}</Text></TouchableOpacity>)}</View>
        <View style={styles.twoCols}>
          <View style={styles.col}><Text style={styles.label}>Maximum guests</Text><TextInput style={styles.input} value={schedule.maxGuests} onChangeText={value => setSchedule({...schedule, maxGuests: value})} keyboardType="number-pad" /></View>
          <View style={styles.col}><Text style={styles.label}>Days in advance</Text><TextInput style={styles.input} value={schedule.maxDaysInAdvance} onChangeText={value => setSchedule({...schedule, maxDaysInAdvance: value})} keyboardType="number-pad" /></View>
        </View>
        <Text style={styles.label}>Blocked dates (YYYY-MM-DD, comma separated)</Text>
        <TextInput style={styles.input} value={blockedDates} onChangeText={setBlockedDates} placeholder="2026-12-25" />
      </Surface>
      <Surface style={styles.card}>
        <View style={styles.sectionHeader}><Text style={styles.section}>Reservation slots</Text><TouchableOpacity disabled={schedule.slots.length >= 20} onPress={() => setSchedule({...schedule, slots: [...schedule.slots, {label: '', startTime: '', endTime: '', capacity: '10', tableTypes: []}]})}><Text style={styles.add}>+ Add slot</Text></TouchableOpacity></View>
        {schedule.slots.map((slot: any, index: number) => (
          <View key={slot._id || `slot-${index}`} style={styles.slot}>
            <TextInput style={styles.input} value={slot.label} onChangeText={value => updateSlot(index, {label: value})} placeholder="Slot label" />
            <View style={styles.twoCols}>
              <TextInput style={[styles.input, styles.col]} value={slot.startTime} onChangeText={value => updateSlot(index, {startTime: value})} placeholder="Start HH:mm" />
              <TextInput style={[styles.input, styles.col]} value={slot.endTime} onChangeText={value => updateSlot(index, {endTime: value})} placeholder="End HH:mm" />
              <TextInput style={[styles.input, styles.capacity]} value={slot.capacity} onChangeText={value => updateSlot(index, {capacity: value})} placeholder="Seats" keyboardType="number-pad" />
            </View>
            <TextInput style={styles.input} value={(slot.tableTypes || []).join(', ')} onChangeText={value => updateSlot(index, {tableTypes: value.split(',').map((item: string) => item.trim()).filter(Boolean)})} placeholder="Table types, comma separated" />
            <TouchableOpacity onPress={() => setSchedule({...schedule, slots: schedule.slots.filter((_: any, currentIndex: number) => currentIndex !== index)})}><Text style={styles.remove}>Remove slot</Text></TouchableOpacity>
          </View>
        ))}
      </Surface>
      <Surface style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.section}>Table inventory ({schedule.tables.length})</Text>
          <TouchableOpacity disabled={schedule.tables.length >= 200} onPress={() => setSchedule({...schedule, tables: [...schedule.tables, {
            identifier: '',
            type: '',
            capacity: '2',
            bookingDurationMinutes: '120',
            minimumGuests: '1',
            minimumSpendRupees: '0',
            section: '',
            isAvailable: true,
          }]})}>
            <Text style={styles.add}>+ Add table</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.note}>Configure each table's capacity and booking requirements. The server validates unique identifiers and limits inventory to 200 tables.</Text>
        {schedule.tables.map((table: any, index: number) => (
          <View key={table._id || `table-${index}`} style={styles.slot}>
            <Text style={styles.label}>Table {index + 1}</Text>
            <View style={styles.twoCols}>
              <TextInput style={[styles.input, styles.col]} value={table.identifier} onChangeText={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, identifier: value} : entry)}))} placeholder="Identifier (e.g. T1)" maxLength={30} />
              <TextInput style={[styles.input, styles.col]} value={table.type} onChangeText={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, type: value} : entry)}))} placeholder="Type" maxLength={40} />
            </View>
            <View style={styles.twoCols}>
              <TextInput style={[styles.input, styles.col]} value={table.capacity} onChangeText={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, capacity: value} : entry)}))} placeholder="Seats" keyboardType="number-pad" />
              <TextInput style={[styles.input, styles.col]} value={table.bookingDurationMinutes} onChangeText={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, bookingDurationMinutes: value} : entry)}))} placeholder="Duration (minutes)" keyboardType="number-pad" />
            </View>
            <View style={styles.twoCols}>
              <TextInput style={[styles.input, styles.col]} value={table.minimumGuests} onChangeText={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, minimumGuests: value} : entry)}))} placeholder="Minimum guests" keyboardType="number-pad" />
              <TextInput style={[styles.input, styles.col]} value={table.minimumSpendRupees} onChangeText={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, minimumSpendRupees: value} : entry)}))} placeholder="Minimum spend (₹)" keyboardType="decimal-pad" />
            </View>
            <TextInput style={styles.input} value={table.section || ''} onChangeText={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, section: value} : entry)}))} placeholder="Section (optional)" maxLength={60} />
            <View style={styles.switchRow}><Text style={styles.switchLabel}>Available for reservations</Text><Switch value={table.isAvailable !== false} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setSchedule((current: any) => ({...current, tables: current.tables.map((entry: any, currentIndex: number) => currentIndex === index ? {...entry, isAvailable: value} : entry)}))} /></View>
            <TouchableOpacity onPress={() => setSchedule({...schedule, tables: schedule.tables.filter((_: any, currentIndex: number) => currentIndex !== index)})}><Text style={styles.remove}>Remove table</Text></TouchableOpacity>
          </View>
        ))}
        {!schedule.tables.length && <Text style={styles.note}>No individual tables configured; slot capacity will be used.</Text>}
      </Surface>
      <AppButton title="Save schedule" icon="checkmark" loading={saving} onPress={save} style={styles.save} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1},
  content: {padding: spacing.md, paddingBottom: spacing.xxl},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '80%'},
  skeletonCard: {height: 180, marginBottom: spacing.md, width: '100%'},
  note: {color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginVertical: spacing.sm},
  card: {marginTop: spacing.sm},
  section: {color: colors.text, fontSize: 15, fontWeight: '900', marginBottom: spacing.sm},
  label: {color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: spacing.xs},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md},
  chip: {borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm},
  chipActive: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  chipText: {color: colors.textSecondary, fontSize: 11, textTransform: 'capitalize'},
  chipTextActive: {color: colors.brand, fontWeight: '900'},
  input: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.sm, borderWidth: 1, color: colors.text, marginBottom: spacing.sm, minHeight: 44, paddingHorizontal: spacing.sm},
  twoCols: {flexDirection: 'row', gap: spacing.sm},
  col: {flex: 1},
  capacity: {width: 80},
  sectionHeader: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between'},
  add: {color: colors.brand, fontWeight: '900'},
  slot: {borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, marginTop: spacing.sm, paddingTop: spacing.md},
  switchRow: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 44},
  switchLabel: {color: colors.text, fontWeight: '700', flex: 1, marginRight: spacing.sm},
  remove: {color: colors.danger, fontSize: 12, fontWeight: '800', paddingVertical: spacing.sm},
  save: {marginTop: spacing.md},
});
