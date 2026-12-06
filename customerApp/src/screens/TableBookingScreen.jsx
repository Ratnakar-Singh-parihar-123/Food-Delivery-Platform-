import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppText from '../components/common/AppText';
import {
  createTableBooking,
  getTableBookingOptions,
} from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';

const DAY_MS = 24 * 60 * 60 * 1000;

const toDateKey = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDate = date =>
  date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

export default function TableBookingScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { vendorId, vendorName = 'Restaurant' } = route.params || {};
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [options, setOptions] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [guests, setGuests] = useState(2);
  const [tableType, setTableType] = useState('');
  const [selectedTableId, setSelectedTableId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const dateKey = toDateKey(date);

  const loadOptions = useCallback(async () => {
    if (!vendorId) {
      setLoading(false);
      setError('Restaurant information is missing.');
      return;
    }
    setLoading(true);
    setError('');
    setSelectedSlot(null);
    setTableType('');
    setSelectedTableId('');
    try {
      const response = await getTableBookingOptions(vendorId, dateKey);
      setOptions(response?.data || null);
      setGuests(current =>
        Math.min(current, response?.data?.maxGuests || 12),
      );
      if (!response?.data?.enabled) {
        setError('Table reservations are not available for this date.');
      }
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Unable to load reservation availability. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [dateKey, vendorId]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const selectedSlotData = options?.slots?.find(
    slot => slot.slotId === selectedSlot,
  );
  const availableTables = (selectedSlotData?.tables || []).filter(
    table => guests <= table.capacity && guests >= table.minimumGuests,
  );
  const selectedTable = availableTables.find(
    table => table.id === selectedTableId,
  );
  const maximumGuests = options?.maxGuests || 12;

  const handleSubmit = async () => {
    if (!selectedSlot) {
      Alert.alert('Choose a time', 'Select an available reservation time.');
      return;
    }
    if (options?.hasTableInventory && !selectedTable) {
      Alert.alert('Choose a table', 'Select a table that fits your party size.');
      return;
    }
    if (
      selectedSlotData?.tableTypes?.length &&
      !selectedSlotData.tableTypes.includes(tableType)
    ) {
      Alert.alert('Choose a table', 'Select one of the available table types.');
      return;
    }

    setSubmitting(true);
    try {
      await createTableBooking({
        vendorId,
        dateKey,
        slotId: selectedSlot,
        guests,
        ...(selectedTable
          ? { tableId: selectedTable.id, tableType: selectedTable.type }
          : { tableType }),
        specialRequests: specialRequests.trim(),
      });
      Alert.alert(
        'Reservation requested',
        'Your free table reservation request was sent to the restaurant.',
        [
          {
            text: 'View reservations',
            onPress: () => navigation.navigate('MyTableBookings'),
          },
        ],
      );
    } catch (requestError) {
      Alert.alert(
        'Unable to reserve',
        requestError.response?.data?.message ||
          'This time may no longer be available. Refresh availability and try again.',
      );
      loadOptions();
    } finally {
      setSubmitting(false);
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
          <AppText style={styles.eyebrow}>FOODMITRA TABLES</AppText>
          <AppText numberOfLines={1} style={styles.headerTitle}>
            Reserve a table
          </AppText>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <View style={styles.restaurantIcon}>
            <Ionicons name="restaurant-outline" size={24} color={colors.primary} />
          </View>
          <View style={styles.introCopy}>
            <AppText style={styles.restaurantName}>{vendorName}</AppText>
            <AppText style={styles.introSubtext}>
              Choose a date, time and party size
            </AppText>
          </View>
        </View>

        <AppText style={styles.sectionTitle}>Reservation date</AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowDatePicker(true)}
          style={styles.dateButton}
        >
          <View style={styles.fieldIcon}>
            <Ionicons name="calendar-outline" size={19} color={colors.primary} />
          </View>
          <AppText style={styles.dateValue}>{formatDate(date)}</AppText>
          <Ionicons name="chevron-down" size={17} color={colors.muted} />
        </Pressable>
        {showDatePicker ? (
          <DateTimePicker
            value={date}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            minimumDate={new Date()}
            maximumDate={new Date(Date.now() + (options?.maxDaysInAdvance || 30) * DAY_MS)}
            onChange={(event, chosenDate) => {
              if (Platform.OS !== 'ios') setShowDatePicker(false);
              if (event.type === 'dismissed') return;
              if (chosenDate) setDate(chosenDate);
            }}
            themeVariant={isDark ? 'dark' : 'light'}
          />
        ) : null}
        {Platform.OS === 'ios' && showDatePicker ? (
          <Pressable
            onPress={() => setShowDatePicker(false)}
            style={styles.pickerDone}
          >
            <AppText style={styles.pickerDoneText}>Done</AppText>
          </Pressable>
        ) : null}

        <View style={styles.sectionHeader}>
          <AppText style={styles.sectionTitle}>Available times</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh available times"
            onPress={loadOptions}
            hitSlop={10}
          >
            <Ionicons name="refresh-outline" size={19} color={colors.primary} />
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.inlineState}>
            <ActivityIndicator color={colors.primary} />
            <AppText style={styles.stateText}>Checking availability…</AppText>
          </View>
        ) : error ? (
          <View style={styles.errorState}>
            <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
            <AppText style={styles.errorText}>{error}</AppText>
          </View>
        ) : options?.slots?.length ? (
          <View style={styles.slotGrid}>
            {options.slots.map(slot => {
              const active = selectedSlot === slot.slotId;
              const unavailable = slot.available <= 0;
              return (
                <Pressable
                  key={slot.slotId}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: unavailable }}
                  disabled={unavailable}
                  onPress={() => {
                    setSelectedSlot(slot.slotId);
                    setTableType('');
                    setSelectedTableId('');
                  }}
                  style={[
                    styles.slotButton,
                    active && styles.slotButtonActive,
                    unavailable && styles.slotButtonUnavailable,
                  ]}
                >
                  <AppText
                    style={[styles.slotLabel, active && styles.slotLabelActive]}
                  >
                    {slot.label}
                  </AppText>
                  <AppText
                    style={[styles.slotTime, active && styles.slotLabelActive]}
                  >
                    {slot.startTime}–{slot.endTime}
                  </AppText>
                  <AppText
                    style={[
                      styles.slotAvailability,
                      active && styles.slotLabelActive,
                    ]}
                  >
                    {unavailable
                      ? 'Fully booked'
                      : `${slot.available} available`}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptySlots}>
            <Ionicons
              name="time-outline"
              size={22}
              color={colors.muted}
            />
            <AppText style={styles.stateText}>
              No reservation times are available for this date.
            </AppText>
          </View>
        )}

        <AppText style={[styles.sectionTitle, styles.guestHeading]}>
          Party size
        </AppText>
        <View style={styles.guestRow}>
          <View>
            <AppText style={styles.guestTitle}>Guests</AppText>
            <AppText style={styles.guestSubtext}>
              Up to {maximumGuests} people
            </AppText>
          </View>
          <View style={styles.stepper}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove one guest"
              disabled={guests <= 1}
              onPress={() => {
                setSelectedTableId('');
                setGuests(value => Math.max(1, value - 1));
              }}
              style={styles.stepButton}
            >
              <Ionicons name="remove" size={18} color={colors.primary} />
            </Pressable>
            <AppText style={styles.guestCount}>{guests}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add one guest"
              disabled={guests >= maximumGuests}
              onPress={() =>               setGuests(value => {
                setSelectedTableId('');
                return Math.min(maximumGuests, value + 1);
              })}
              style={styles.stepButton}
            >
              <Ionicons name="add" size={18} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        {options?.hasTableInventory ? (
          <>
            <AppText style={styles.sectionTitle}>Available tables</AppText>
            <View style={styles.slotGrid}>
              {availableTables.map(table => {
                const active = selectedTableId === table.id;
                return (
                  <Pressable
                    key={table.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setSelectedTableId(table.id);
                      setTableType(table.type);
                    }}
                    style={[styles.slotButton, active && styles.slotButtonActive]}
                  >
                    <AppText style={[styles.slotLabel, active && styles.slotLabelActive]}>
                      {table.identifier} · {table.type}
                    </AppText>
                    <AppText style={[styles.slotTime, active && styles.slotLabelActive]}>
                      Up to {table.capacity} guests
                    </AppText>
                    {table.minimumSpendPaise > 0 ? (
                      <AppText style={[styles.slotAvailability, active && styles.slotLabelActive]}>
                        Minimum spend {`₹${(table.minimumSpendPaise / 100).toFixed(2)}`}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            {availableTables.length === 0 ? (
              <AppText style={styles.stateText}>No available table fits this party size.</AppText>
            ) : null}
          </>
        ) : selectedSlotData?.tableTypes?.length ? (
          <>
            <AppText style={styles.sectionTitle}>Table preference</AppText>
            <View style={styles.typeRow}>
              {selectedSlotData.tableTypes.map(type => {
                const active = tableType === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => setTableType(type)}
                    style={[styles.typeChip, active && styles.typeChipActive]}
                  >
                    <AppText style={[styles.typeText, active && styles.typeTextActive]}>
                      {type}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <AppText style={styles.sectionTitle}>Special requests</AppText>
        <TextInput
          value={specialRequests}
          onChangeText={value => setSpecialRequests(value.slice(0, 500))}
          placeholder="Anything the restaurant should know? (optional)"
          placeholderTextColor={colors.muted}
          maxLength={500}
          multiline
          textAlignVertical="top"
          style={styles.requestInput}
        />
        <AppText style={styles.characterCount}>
          {specialRequests.length}/500
        </AppText>

        <View style={styles.feeRow}>
          <View style={styles.feeIcon}>
            <Ionicons name="checkmark-circle" size={19} color={colors.success} />
          </View>
          <View style={styles.feeCopy}>
            <AppText style={styles.feeTitle}>Reservation fee</AppText>
            <AppText style={styles.feeSubtext}>
              No payment required for this reservation
            </AppText>
          </View>
          <AppText style={styles.feeAmount}>Free</AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={
            submitting ||
            loading ||
            !options?.enabled ||
            !selectedSlot ||
            (options?.hasTableInventory && !selectedTable)
          }
          onPress={handleSubmit}
          style={({ pressed }) => [
            styles.submitButton,
            pressed && styles.submitPressed,
            (submitting ||
              loading ||
              !options?.enabled ||
              !selectedSlot ||
              (options?.hasTableInventory && !selectedTable)) &&
              styles.submitDisabled,
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <AppText style={styles.submitText}>Request reservation</AppText>
              <Ionicons name="arrow-forward" size={18} color={colors.onPrimary} />
            </>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    header: {
      minHeight: 62,
      paddingHorizontal: 18,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    backButton: {
      width: 42,
      height: 42,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    headerCopy: { flex: 1, marginLeft: 12 },
    headerSpacer: { width: 42 },
    eyebrow: {
      fontSize: 9,
      color: colors.primary,
      letterSpacing: 1.2,
      fontWeight: '900',
    },
    headerTitle: { marginTop: 2, color: colors.title, fontSize: 17, fontWeight: '900' },
    content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 36 },
    intro: { flexDirection: 'row', alignItems: 'center', marginBottom: 26 },
    restaurantIcon: {
      width: 52,
      height: 52,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    introCopy: { flex: 1, marginLeft: 13 },
    restaurantName: { color: colors.title, fontSize: 17, fontWeight: '900' },
    introSubtext: { marginTop: 3, color: colors.muted, fontSize: 12 },
    sectionTitle: {
      color: colors.title,
      fontSize: 14,
      fontWeight: '900',
      marginBottom: 11,
    },
    dateButton: {
      minHeight: 62,
      paddingHorizontal: 12,
      borderRadius: 18,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      marginBottom: 22,
    },
    fieldIcon: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    dateValue: { flex: 1, marginHorizontal: 11, color: colors.title, fontSize: 13, fontWeight: '800' },
    pickerDone: { alignSelf: 'flex-end', paddingVertical: 10, paddingHorizontal: 12 },
    pickerDoneText: { color: colors.primary, fontWeight: '800' },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 11,
    },
    slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
    slotButton: {
      width: '48%',
      minHeight: 98,
      padding: 12,
      borderRadius: 17,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    slotButtonActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    slotButtonUnavailable: { opacity: 0.48 },
    slotLabel: { color: colors.title, fontSize: 13, fontWeight: '900' },
    slotTime: { marginTop: 5, color: colors.text, fontSize: 11, fontWeight: '700' },
    slotAvailability: { marginTop: 7, color: colors.muted, fontSize: 10, fontWeight: '700' },
    slotLabelActive: { color: colors.primary },
    inlineState: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 10 },
    stateText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
    errorState: {
      minHeight: 64,
      padding: 13,
      gap: 9,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 15,
      backgroundColor: colors.dangerLight || colors.surface,
    },
    errorText: { flex: 1, color: colors.danger, fontSize: 12, lineHeight: 18 },
    emptySlots: {
      minHeight: 72,
      padding: 14,
      gap: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 16,
      backgroundColor: colors.surface,
    },
    guestHeading: { marginTop: 24 },
    guestRow: {
      minHeight: 76,
      marginBottom: 22,
      paddingHorizontal: 14,
      borderRadius: 17,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
    },
    guestTitle: { color: colors.title, fontSize: 13, fontWeight: '900' },
    guestSubtext: { marginTop: 4, color: colors.muted, fontSize: 11 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    stepButton: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
    },
    guestCount: { minWidth: 18, textAlign: 'center', color: colors.title, fontWeight: '900' },
    typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 22 },
    typeChip: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    typeChipActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
    typeText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    typeTextActive: { color: colors.primary, fontWeight: '900' },
    requestInput: {
      minHeight: 92,
      padding: 13,
      borderRadius: 16,
      color: colors.title,
      backgroundColor: colors.surface,
      fontSize: 13,
    },
    characterCount: { alignSelf: 'flex-end', marginTop: 5, color: colors.muted, fontSize: 10 },
    feeRow: {
      minHeight: 72,
      marginTop: 20,
      marginBottom: 18,
      paddingHorizontal: 13,
      borderRadius: 17,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
    },
    feeIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
    feeCopy: { flex: 1, marginLeft: 6 },
    feeTitle: { color: colors.title, fontSize: 12, fontWeight: '900' },
    feeSubtext: { marginTop: 3, color: colors.muted, fontSize: 10 },
    feeAmount: { color: colors.success, fontSize: 13, fontWeight: '900' },
    submitButton: {
      minHeight: 54,
      paddingHorizontal: 18,
      borderRadius: 17,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.primary,
    },
    submitPressed: { opacity: 0.85 },
    submitDisabled: { opacity: 0.48 },
    submitText: { color: colors.onPrimary, fontSize: 14, fontWeight: '900' },
  });
