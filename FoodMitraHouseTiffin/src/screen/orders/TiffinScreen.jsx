import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';

const EMPTY_FORM = {
  name: '',
  description: '',
  price: '',
  duration: '',
  mealsPerDay: '1',
  includes: '',
};

const TiffinScreen = () => {
  const [plans, setPlans] = useState([]);
  const [activeTab, setActiveTab] = useState('active');
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingPlan, setEditingPlan] = useState(null);
  const [formVisible, setFormVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPlans = useCallback(async () => {
    try {
      const response = await tiffinHouseApi.getSubscriptionPlans();
      setPlans(response.data?.data || []);
    } catch (error) {
      Alert.alert('Plans unavailable', error.message || 'Unable to load plans');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const visiblePlans = plans.filter(plan =>
    activeTab === 'active' ? plan.isActive : !plan.isActive,
  );

  const openNewPlan = () => {
    setEditingPlan(null);
    setForm(EMPTY_FORM);
    setFormVisible(true);
  };

  const openEditPlan = plan => {
    setEditingPlan(plan);
    setForm({
      name: plan.name || '',
      description: plan.description || '',
      price: String(plan.price ?? ''),
      duration: String(plan.duration ?? ''),
      mealsPerDay: String(plan.mealsPerDay ?? 1),
      includes: (plan.includes || []).join(', '),
    });
    setFormVisible(true);
  };

  const savePlan = async () => {
    const price = Number(form.price);
    const duration = Number(form.duration);
    const mealsPerDay = Number(form.mealsPerDay);
    if (!form.name.trim() || !Number.isFinite(price) || price <= 0 ||
      !Number.isInteger(duration) || duration <= 0 ||
      !Number.isInteger(mealsPerDay) || mealsPerDay <= 0) {
      Alert.alert('Check plan details', 'Enter a name, positive price, duration and meals per day.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      price,
      duration,
      mealsPerDay,
      includes: form.includes.split(',').map(item => item.trim()).filter(Boolean),
    };
    setSaving(true);
    try {
      if (editingPlan) {
        await tiffinHouseApi.updateSubscriptionPlan(editingPlan._id, payload);
      } else {
        await tiffinHouseApi.createSubscriptionPlan(payload);
      }
      setFormVisible(false);
      await loadPlans();
    } catch (error) {
      Alert.alert('Plan could not be saved', error.message || 'Please try again');
    } finally {
      setSaving(false);
    }
  };

  const deactivatePlan = async plan => {
    try {
      await tiffinHouseApi.deleteSubscriptionPlan(plan._id);
      await loadPlans();
    } catch (error) {
      Alert.alert('Plan could not be deactivated', error.message || 'Please try again');
    }
  };

  const renderPlan = ({ item }) => (
    <View style={styles.planCard}>
      <View style={styles.planHeader}>
        <View style={styles.planIcon}>
          <Ionicons name="restaurant-outline" size={20} color={COLORS.primary} />
        </View>
        <View style={styles.planHeading}>
          <Text style={styles.planName}>{item.name}</Text>
          <Text style={styles.planDuration}>{item.duration} days · {item.mealsPerDay} meals/day</Text>
        </View>
        <Text style={styles.planPrice}>₹{Number(item.price).toFixed(2)}</Text>
      </View>
      {!!item.description && <Text style={styles.description}>{item.description}</Text>}
      {!!item.includes?.length && (
        <Text style={styles.includes}>Includes: {item.includes.join(', ')}</Text>
      )}
      <View style={styles.cardActions}>
        <Pressable style={styles.editButton} onPress={() => openEditPlan(item)}>
          <Ionicons name="create-outline" size={16} color={COLORS.primary} />
          <Text style={styles.editText}>Edit</Text>
        </Pressable>
        {item.isActive && (
          <Pressable style={styles.deactivateButton} onPress={() => deactivatePlan(item)}>
            <Ionicons name="pause-circle-outline" size={16} color="#b45309" />
            <Text style={styles.deactivateText}>Deactivate</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  const renderField = (key, placeholder, options = {}) => (
    <TextInput
      key={key}
      style={[styles.input, options.multiline && styles.multiline]}
      placeholder={placeholder}
      placeholderTextColor={COLORS.muted}
      value={form[key]}
      onChangeText={value => setForm(current => ({ ...current, [key]: value }))}
      keyboardType={options.keyboardType}
      multiline={options.multiline}
      editable={!saving}
    />
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Meal Plans</Text>
          <Pressable style={styles.addButton} onPress={openNewPlan}>
            <Ionicons name="add" size={20} color={COLORS.white} />
            <Text style={styles.addButtonText}>Add plan</Text>
          </Pressable>
        </View>

        <Text style={styles.notice}>
          These are plans offered by your kitchen. Customer subscriptions, billing and pause/resume actions are not supported by the current backend.
        </Text>

        {formVisible && (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingPlan ? 'Edit plan' : 'New plan'}</Text>
            {renderField('name', 'Plan name')}
            {renderField('description', 'Description', { multiline: true })}
            <View style={styles.fieldRow}>
              {renderField('price', 'Price (₹)', { keyboardType: 'decimal-pad' })}
              {renderField('duration', 'Duration (days)', { keyboardType: 'number-pad' })}
            </View>
            <View style={styles.fieldRow}>
              {renderField('mealsPerDay', 'Meals per day', { keyboardType: 'number-pad' })}
              {renderField('includes', 'Includes (comma separated)')}
            </View>
            <View style={styles.formActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setFormVisible(false)}
                disabled={saving}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveButton} onPress={savePlan} disabled={saving}>
                {saving ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.saveText}>Save plan</Text>}
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.tabs}>
          {['active', 'inactive'].map(tab => (
            <Pressable
              key={tab}
              style={[styles.tab, activeTab === tab && styles.activeTab]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
                {tab === 'active' ? 'Active' : 'Inactive'} ({plans.filter(plan => Boolean(plan.isActive) === (tab === 'active')).length})
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.loader} />
        ) : (
          <FlatList
            data={visiblePlans}
            keyExtractor={item => item._id}
            renderItem={renderPlan}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No {activeTab} meal plans.</Text>
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  loadPlans();
                }}
                colors={[COLORS.primary]}
                tintColor={COLORS.primary}
              />
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  headerTitle: { fontSize: 24, fontWeight: '900', color: COLORS.title },
  addButton: { backgroundColor: COLORS.primary, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 4 },
  addButtonText: { color: COLORS.white, fontWeight: '700', fontSize: 12 },
  notice: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginBottom: 12 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: '#f0ece8' },
  activeTab: { backgroundColor: COLORS.primary },
  tabText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  activeTabText: { color: COLORS.white },
  listContent: { paddingBottom: 80 },
  planCard: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 10 },
  planHeader: { flexDirection: 'row', alignItems: 'center' },
  planIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff2e9', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  planHeading: { flex: 1 },
  planName: { color: COLORS.title, fontSize: 15, fontWeight: '800' },
  planDuration: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  planPrice: { color: COLORS.primary, fontSize: 15, fontWeight: '800' },
  description: { color: COLORS.text, fontSize: 12, marginTop: 10 },
  includes: { color: COLORS.muted, fontSize: 11, marginTop: 5 },
  cardActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
  editButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: '#fff2e9' },
  editText: { color: COLORS.primary, fontSize: 11, fontWeight: '700' },
  deactivateButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: '#fff7ed' },
  deactivateText: { color: '#b45309', fontSize: 11, fontWeight: '700' },
  formCard: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  formTitle: { color: COLORS.title, fontWeight: '800', fontSize: 16, marginBottom: 8 },
  fieldRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, color: COLORS.title, fontSize: 12, marginTop: 8 },
  multiline: { minHeight: 64, textAlignVertical: 'top' },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
  cancelButton: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelText: { color: COLORS.muted, fontWeight: '700', fontSize: 12 },
  saveButton: { minWidth: 90, alignItems: 'center', backgroundColor: COLORS.primary, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  saveText: { color: COLORS.white, fontWeight: '700', fontSize: 12 },
  loader: { flex: 1, marginTop: 40 },
  emptyText: { color: COLORS.muted, textAlign: 'center', marginTop: 36 },
});

export default TiffinScreen;
