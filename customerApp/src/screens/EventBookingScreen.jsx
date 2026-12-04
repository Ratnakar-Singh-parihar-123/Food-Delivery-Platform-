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
import { createEventBooking, getEventBookingOptions } from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';

const eventLabels = {
  birthday_party: 'Birthday party',
  anniversary: 'Anniversary',
  family_function: 'Family function',
  corporate_event: 'Corporate event',
  private_gathering: 'Private gathering',
  other: 'Other',
};

const toDateKey = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDate = date =>
  date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

export default function EventBookingScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { vendorId, vendorName = 'Restaurant' } = route.params || {};
  const [options, setOptions] = useState(null);
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [eventType, setEventType] = useState('');
  const [customEventType, setCustomEventType] = useState('');
  const [packageId, setPackageId] = useState('');
  const [startTime, setStartTime] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(null);
  const [guestCount, setGuestCount] = useState(2);
  const [requestedFacilities, setRequestedFacilities] = useState([]);
  const [specialNotes, setSpecialNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const dateKey = toDateKey(date);
  const selectedPackage = options?.packages?.find(item => item.id === packageId);

  const loadOptions = useCallback(async () => {
    if (!vendorId) {
      setLoading(false);
      setError('Restaurant information is missing.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await getEventBookingOptions(vendorId);
      const data = response?.data;
      if (!data?.packages?.length) {
        setError('This venue has not published event packages yet.');
        return;
      }
      setOptions(data);
      setEventType(current =>
        data.supportedEventTypes.includes(current)
          ? current
          : data.supportedEventTypes[0],
      );
      setPackageId(current =>
        data.packages.some(item => item.id === current)
          ? current
          : data.packages[0].id,
      );
      setStartTime(current =>
        data.availableStartTimes.includes(current)
          ? current
          : data.availableStartTimes[0],
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Event booking is currently unavailable.',
      );
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    if (!selectedPackage) return;
    setDurationMinutes(current =>
      selectedPackage.durationMinutes.includes(current)
        ? current
        : selectedPackage.durationMinutes[0],
    );
    setGuestCount(current =>
      Math.min(
        Math.max(current, selectedPackage.minimumGuests),
        selectedPackage.maximumGuests,
      ),
    );
    setRequestedFacilities(current =>
      current.filter(facility =>
        [...(options?.facilities || []), ...(selectedPackage.facilities || [])]
          .includes(facility),
      ),
    );
  }, [options?.facilities, selectedPackage]);

  const toggleFacility = facility => {
    setRequestedFacilities(current =>
      current.includes(facility)
        ? current.filter(item => item !== facility)
        : [...current, facility],
    );
  };

  const submitRequest = async () => {
    if (!selectedPackage || !eventType || !startTime || !durationMinutes) {
      Alert.alert('Complete your request', 'Choose an event type and package details.');
      return;
    }
    if (eventType === 'other' && !customEventType.trim()) {
      Alert.alert('Describe your event', 'Please provide the event type.');
      return;
    }
    setSubmitting(true);
    try {
      const response = await createEventBooking({
        vendorId,
        packageId,
        eventType,
        customEventType: customEventType.trim(),
        dateKey,
        startTime,
        durationMinutes,
        guestCount,
        requestedFacilities,
        specialNotes: specialNotes.trim(),
      });
      const booking = response?.data?.booking;
      if (!booking?._id) throw new Error('The server did not confirm the event request.');
      Alert.alert(
        'Request sent',
        `${vendorName} will review your event details and send a quotation.`,
        [
          {
            text: 'View my events',
            onPress: () => navigation.navigate('MyEventBookings'),
          },
        ],
      );
    } catch (requestError) {
      Alert.alert(
        'Unable to send request',
        requestError.response?.data?.message ||
          requestError.message ||
          'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderChoice = (label, selected, onPress, key) => (
    <Pressable
      key={key || label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <AppText style={[styles.choiceText, selected && styles.choiceTextSelected]}>
        {label}
      </AppText>
    </Pressable>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText style={styles.muted}>Loading event packages…</AppText>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !options) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={21} color={colors.title} />
          </Pressable>
          <AppText style={styles.headerTitle}>Event booking</AppText>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.errorState}>
          <Ionicons name="calendar-outline" size={36} color={colors.primary} />
          <AppText style={styles.errorTitle}>Event booking unavailable</AppText>
          <AppText style={styles.muted}>{error}</AppText>
          <Pressable onPress={loadOptions} style={styles.primaryButton}>
            <AppText style={styles.primaryButtonText}>Try again</AppText>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const availableFacilities = [
    ...new Set([
      ...(options.facilities || []),
      ...(selectedPackage?.facilities || []),
    ]),
  ];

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
          <AppText style={styles.eyebrow}>CELEBRATE AT</AppText>
          <AppText numberOfLines={1} style={styles.headerTitle}>
            {vendorName}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('MyEventBookings')}
          style={styles.historyButton}
        >
          <Ionicons name="time-outline" size={19} color={colors.primary} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.intro}>
          <View style={styles.introIcon}>
            <Ionicons name="sparkles-outline" size={24} color={colors.primary} />
          </View>
          <AppText style={styles.title}>Make it a gathering to remember</AppText>
          <AppText style={styles.muted}>
            Share a few details. The venue will send a tailored quotation for
            your event.
          </AppText>
        </View>

        <AppText style={styles.sectionTitle}>What are you celebrating?</AppText>
        <View style={styles.choiceWrap}>
          {options.supportedEventTypes.map(type =>
            renderChoice(
              eventLabels[type] || type,
              eventType === type,
              () => setEventType(type),
              type,
            ),
          )}
        </View>
        {eventType === 'other' ? (
          <TextInput
            value={customEventType}
            onChangeText={setCustomEventType}
            placeholder="Describe the event"
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={80}
          />
        ) : null}

        <AppText style={styles.sectionTitle}>Choose a package</AppText>
        <View style={styles.packageList}>
          {options.packages.map(item => (
            <Pressable
              key={item.id}
              onPress={() => setPackageId(item.id)}
              style={[
                styles.packageItem,
                packageId === item.id && styles.packageItemSelected,
              ]}
            >
              <View style={styles.packageTitleRow}>
                <AppText style={styles.packageName}>{item.name}</AppText>
                <Ionicons
                  name={packageId === item.id ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={packageId === item.id ? colors.primary : colors.muted}
                />
              </View>
              {item.description ? (
                <AppText style={styles.packageDescription}>{item.description}</AppText>
              ) : null}
              <AppText style={styles.packagePrice}>
                From ₹{(item.basePricePaise / 100).toLocaleString('en-IN')}
                {item.pricePerGuestPaise > 0
                  ? ` · ₹${(item.pricePerGuestPaise / 100).toLocaleString('en-IN')} per guest`
                  : ''}
              </AppText>
            </Pressable>
          ))}
        </View>

        <AppText style={styles.sectionTitle}>Date and timing</AppText>
        <Pressable
          onPress={() => setShowDatePicker(true)}
          style={styles.dateButton}
        >
          <Ionicons name="calendar-outline" size={19} color={colors.primary} />
          <AppText style={styles.dateText}>{formatDate(date)}</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
        {showDatePicker ? (
          <DateTimePicker
            value={date}
            mode="date"
            minimumDate={new Date()}
            maximumDate={new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)}
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(event, selectedDate) => {
              setShowDatePicker(Platform.OS === 'ios');
              if (selectedDate) setDate(selectedDate);
            }}
          />
        ) : null}
        <View style={styles.choiceWrap}>
          {options.availableStartTimes.map(time =>
            renderChoice(
              time,
              startTime === time,
              () => setStartTime(time),
              `time-${time}`,
            ),
          )}
        </View>

        <AppText style={styles.sectionTitle}>Duration</AppText>
        <View style={styles.choiceWrap}>
          {(selectedPackage?.durationMinutes || []).map(minutes =>
            renderChoice(
              minutes % 60 === 0
                ? `${minutes / 60} hr${minutes === 60 ? '' : 's'}`
                : `${Math.floor(minutes / 60)}h ${minutes % 60}m`,
              durationMinutes === minutes,
              () => setDurationMinutes(minutes),
              `duration-${minutes}`,
            ),
          )}
        </View>

        <AppText style={styles.sectionTitle}>Guests</AppText>
        <View style={styles.guestRow}>
          <View>
            <AppText style={styles.guestTitle}>Guest count</AppText>
            <AppText style={styles.muted}>
              {selectedPackage?.minimumGuests}–{selectedPackage?.maximumGuests} guests
            </AppText>
          </View>
          <View style={styles.stepper}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease guest count"
              onPress={() =>
                setGuestCount(current =>
                  Math.max(selectedPackage.minimumGuests, current - 1),
                )
              }
              style={styles.stepperButton}
            >
              <Ionicons name="remove" size={18} color={colors.primary} />
            </Pressable>
            <AppText style={styles.guestCount}>{guestCount}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase guest count"
              onPress={() =>
                setGuestCount(current =>
                  Math.min(selectedPackage.maximumGuests, current + 1),
                )
              }
              style={styles.stepperButton}
            >
              <Ionicons name="add" size={18} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        {availableFacilities.length ? (
          <>
            <AppText style={styles.sectionTitle}>Facilities or decoration</AppText>
            <View style={styles.choiceWrap}>
              {availableFacilities.map(facility =>
                renderChoice(
                  facility,
                  requestedFacilities.includes(facility),
                  () => toggleFacility(facility),
                  `facility-${facility}`,
                ),
              )}
            </View>
          </>
        ) : null}

        <AppText style={styles.sectionTitle}>Special requirements</AppText>
        <TextInput
          value={specialNotes}
          onChangeText={setSpecialNotes}
          placeholder="Tell the venue about your plans, menu preferences or setup needs"
          placeholderTextColor={colors.muted}
          style={[styles.input, styles.notesInput]}
          multiline
          textAlignVertical="top"
          maxLength={1500}
        />
        <AppText style={styles.note}>
          This request does not charge you. You can review the vendor’s quotation
          before approving and paying the advance.
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={submitRequest}
          disabled={submitting}
          style={[styles.primaryButton, submitting && styles.disabledButton]}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <AppText style={styles.primaryButtonText}>Request a quotation</AppText>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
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
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      gap: 12,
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
    headerCopy: { flex: 1, minWidth: 0 },
    headerSpacer: { width: 42 },
    headerTitle: { color: colors.title, fontSize: 17, fontWeight: '800' },
    eyebrow: {
      color: colors.primary,
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 1.2,
    },
    historyButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
    },
    content: { padding: 20, paddingBottom: 38 },
    intro: { marginBottom: 22 },
    introIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
      marginBottom: 12,
    },
    title: { color: colors.title, fontSize: 24, lineHeight: 30, fontWeight: '900' },
    muted: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
    sectionTitle: {
      color: colors.title,
      fontSize: 15,
      fontWeight: '800',
      marginTop: 22,
      marginBottom: 10,
    },
    choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    choice: {
      minHeight: 40,
      paddingHorizontal: 13,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: colors.border,
    },
    choiceSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    choiceText: { color: colors.title, fontSize: 12, fontWeight: '700' },
    choiceTextSelected: { color: colors.primary, fontWeight: '900' },
    packageList: { gap: 10 },
    packageItem: {
      padding: 15,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    packageItemSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight,
    },
    packageTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    packageName: { flex: 1, color: colors.title, fontSize: 15, fontWeight: '800' },
    packageDescription: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
    packagePrice: { color: colors.primary, fontSize: 12, fontWeight: '800', marginTop: 8 },
    dateButton: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      borderRadius: 14,
      backgroundColor: colors.surfaceSubtle,
    },
    dateText: { flex: 1, color: colors.title, fontSize: 13, fontWeight: '700' },
    guestRow: {
      minHeight: 70,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 12,
      borderRadius: 15,
      backgroundColor: colors.surfaceSubtle,
    },
    guestTitle: { color: colors.title, fontSize: 13, fontWeight: '800' },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    stepperButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    guestCount: { minWidth: 22, textAlign: 'center', color: colors.title, fontSize: 16, fontWeight: '900' },
    input: {
      marginTop: 10,
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 13,
      paddingHorizontal: 13,
      color: colors.title,
      fontSize: 13,
      backgroundColor: colors.surface,
    },
    notesInput: { minHeight: 104, paddingTop: 12 },
    note: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 13 },
    primaryButton: {
      minHeight: 52,
      marginTop: 18,
      paddingHorizontal: 18,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: colors.primary,
    },
    primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
    disabledButton: { opacity: 0.6 },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
    errorState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
    },
    errorTitle: { color: colors.title, fontSize: 18, fontWeight: '900', marginTop: 12 },
  });
