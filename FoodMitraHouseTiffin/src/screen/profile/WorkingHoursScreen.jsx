// screens/partner/WorkingHoursScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  StatusBar,
  Switch,
  Alert,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';

const DAYS = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

const WorkingHoursScreen = ({ navigation }) => {
  const [hours, setHours] = useState({});
  const [mealTimings, setMealTimings] = useState({
    breakfast: { start: '', end: '' },
    lunch: { start: '', end: '' },
    dinner: { start: '', end: '' },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSchedule = async () => {
    setLoading(true);
    try {
      const response = await tiffinHouseApi.getMealTimings();
      const profile = response.data?.data || {};
      setHours(
        Object.fromEntries(
          DAYS.map(day => [
            day.key,
            profile.weeklyAvailability?.[day.key] ??
              day.key !== 'sunday',
          ]),
        ),
      );
      setMealTimings(current => ({
        ...current,
        ...(profile.mealTimings || {}),
      }));
    } catch (error) {
      Alert.alert('Schedule unavailable', error.message || 'Unable to load schedule');
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    loadSchedule();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await Promise.all([
        tiffinHouseApi.updateWeeklyAvailability(hours),
        tiffinHouseApi.updateMealTimings(mealTimings),
      ]);
      Alert.alert('Saved', 'Business schedule updated.');
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Unable to update schedule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <Text style={styles.headerTitle}>Working Hours</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={COLORS.primary} />
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Meal timings (24-hour time)</Text>
            {['breakfast', 'lunch', 'dinner'].map(meal => (
              <View key={meal} style={styles.mealTimingRow}>
                <Text style={styles.dayLabel}>
                  {meal.charAt(0).toUpperCase() + meal.slice(1)}
                </Text>
                <TextInput
                  accessibilityLabel={`${meal} start time`}
                  style={styles.timeInput}
                  value={mealTimings[meal]?.start || ''}
                  onChangeText={start =>
                    setMealTimings(previous => ({
                      ...previous,
                      [meal]: { ...previous[meal], start },
                    }))
                  }
                  placeholder="Start"
                  placeholderTextColor={COLORS.muted}
                />
                <Text style={styles.timeSeparator}>to</Text>
                <TextInput
                  accessibilityLabel={`${meal} end time`}
                  style={styles.timeInput}
                  value={mealTimings[meal]?.end || ''}
                  onChangeText={end =>
                    setMealTimings(previous => ({
                      ...previous,
                      [meal]: { ...previous[meal], end },
                    }))
                  }
                  placeholder="End"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
            ))}

            <Text style={[styles.cardTitle, { marginTop: 16 }]}>
              Weekly availability
            </Text>
            {DAYS.map(day => (
              <View key={day.key} style={styles.dayRow}>
                <Text style={styles.dayLabel}>{day.label}</Text>
                <Switch
                  trackColor={{ false: '#e5e7eb', true: COLORS.primary }}
                  thumbColor={hours[day.key] ? COLORS.white : '#f4f3f4'}
                  onValueChange={open =>
                    setHours(previous => ({ ...previous, [day.key]: open }))
                  }
                  value={Boolean(hours[day.key])}
                />
              </View>
            ))}

            <Pressable
              style={styles.saveBtn}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveText}>
                {saving ? 'Saving...' : 'Save Schedule'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: COLORS.title },
  container: { flex: 1, paddingHorizontal: 16 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
    marginBottom: 10,
  },
  workTypeRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  workTypeBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#f0ece8',
  },
  workTypeActive: { backgroundColor: COLORS.primary },
  workTypeText: { color: COLORS.text, fontWeight: '600' },
  workTypeTextActive: { color: COLORS.white },
  field: { marginBottom: 12 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  valueText: { fontSize: 14, color: COLORS.text },
  mealTimingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  timeInput: {
    width: 72,
    height: 40,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    color: COLORS.text,
    textAlign: 'center',
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f3f5',
  },
  dayLabel: { flex: 1, fontSize: 14, color: COLORS.text },
  dayToggle: { marginRight: 10 },
  timeSeparator: { fontSize: 13, color: COLORS.muted },
  saveBtn: {
    marginTop: 16,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
});

export default WorkingHoursScreen;
