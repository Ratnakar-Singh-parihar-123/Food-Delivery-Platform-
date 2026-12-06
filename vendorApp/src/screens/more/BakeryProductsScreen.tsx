import React, {useCallback, useEffect, useState} from 'react';
import {Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View} from 'react-native';
import {vendorBakeryApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

const CATEGORIES = ['bread', 'cake', 'pastry', 'cookie', 'custom', 'other'];
const EMPTY_FORM = {name: '', description: '', price: '', weight: '', category: 'cake', customOrder: false};

export default function BakeryProductsScreen() {
  const [products, setProducts] = useState<any[]>([]);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [editing, setEditing] = useState<any>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await vendorBakeryApi.list();
      setProducts(result?.products || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load bakery products');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {load();}, [load]);

  const openForm = (product?: any) => {
    setEditing(product || null);
    setForm(product ? {
      name: product.name || '',
      description: product.description || '',
      price: String(product.price ?? ''),
      weight: product.weight || '',
      category: product.category || 'cake',
      customOrder: Boolean(product.customOrder),
    } : EMPTY_FORM);
    setFormOpen(true);
  };

  const save = async () => {
    if (!form.name.trim() || !Number.isFinite(Number(form.price)) || Number(form.price) < 0) {
      Alert.alert('Check product details', 'A name and a valid non-negative price are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {...form, name: form.name.trim(), price: Number(form.price)};
      if (editing) await vendorBakeryApi.update(editing._id, payload);
      else await vendorBakeryApi.create(payload);
      setFormOpen(false);
      await load();
    } catch (err: any) {
      Alert.alert('Unable to save product', err?.message || 'The server rejected this product');
    } finally {
      setSaving(false);
    }
  };

  const remove = (product: any) => Alert.alert('Delete product?', `${product.name} will be removed after server validation.`, [
    {text: 'Cancel', style: 'cancel'},
    {text: 'Delete', style: 'destructive', onPress: async () => {
      try {
        await vendorBakeryApi.remove(product._id);
        await load();
      } catch (err: any) {
        Alert.alert('Unable to delete product', err?.message || 'The server rejected this request');
      }
    }},
  ]);

  const toggleAvailability = async (product: any, isAvailable: boolean) => {
    try {
      await vendorBakeryApi.update(product._id, {isAvailable});
      await load();
    } catch (err: any) {
      Alert.alert('Unable to update availability', err?.message || 'The server rejected this change');
    }
  };

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonRow} />
        <Skeleton style={styles.skeletonRow} />
      </View>
    );
  }
  if (error && !products.length) return <StateView title="Bakery products unavailable" message={error} onAction={load} />;

  return (
    <View style={styles.page}>
      <ScreenHeader
        title="Bakery products"
        subtitle="Manage products and customer availability."
        icon="gift-outline"
        right={
          <TouchableOpacity style={styles.addButton} onPress={() => openForm()} accessibilityRole="button">
            <Text style={styles.addText}>Add</Text>
          </TouchableOpacity>
        }
      />
      {formOpen && (
        <ScrollView style={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.formTitle}>{editing ? 'Edit product' : 'New product'}</Text>
          <AppInput label="Product name" value={form.name} onChangeText={value => setForm({...form, name: value})} containerStyle={styles.formField} />
          <AppInput label="Description" inputStyle={styles.multiline} value={form.description} onChangeText={value => setForm({...form, description: value})} multiline containerStyle={styles.formField} />
          <AppInput label="Price (₹)" value={form.price} onChangeText={value => setForm({...form, price: value})} keyboardType="decimal-pad" containerStyle={styles.formField} />
          <AppInput label="Weight / size" value={form.weight} onChangeText={value => setForm({...form, weight: value})} containerStyle={styles.formField} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categories}>
            {CATEGORIES.map(category => <TouchableOpacity key={category} style={[styles.category, form.category === category && styles.categorySelected]} onPress={() => setForm({...form, category})}><Text style={[styles.categoryText, form.category === category && styles.categoryTextSelected]}>{category}</Text></TouchableOpacity>)}
          </ScrollView>
          <View style={styles.switchRow}><Text style={styles.label}>Accept custom orders</Text><Switch value={form.customOrder} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setForm({...form, customOrder: value})} /></View>
          <AppButton title="Save product" icon="checkmark" loading={saving} onPress={save} style={styles.save} />
          <TouchableOpacity style={styles.cancel} onPress={() => setFormOpen(false)}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
        </ScrollView>
      )}
      <FlatList
        data={products}
        keyExtractor={item => String(item._id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}
        renderItem={({item}) => (
          <Surface style={styles.row}>
            <View style={styles.productCopy}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{item.category} · ₹{Number(item.price || 0).toLocaleString('en-IN')}{item.weight ? ` · ${item.weight}` : ''}</Text>
              {!!item.description && <Text style={styles.description} numberOfLines={2}>{item.description}</Text>}
              <View style={styles.switchRow}><Text style={styles.meta}>{item.isAvailable ? 'Available' : 'Unavailable'}</Text><Switch value={Boolean(item.isAvailable)} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => toggleAvailability(item, value)} /></View>
            </View>
            <View style={styles.itemActions}>
              <TouchableOpacity onPress={() => openForm(item)} style={styles.edit}><Text style={styles.editText}>Edit</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => remove(item)} style={styles.delete}><Text style={styles.deleteText}>Delete</Text></TouchableOpacity>
            </View>
          </Surface>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No bakery products have been added.</Text>}
      />
      <Text style={styles.notice}>Image and dedicated birthday add-on/package management are not available through the current bakery-product API.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '80%'},
  skeletonRow: {height: 110, marginBottom: spacing.sm, width: '100%'},
  addButton: {backgroundColor: colors.brand, borderRadius: radii.md, justifyContent: 'center', minHeight: 42, paddingHorizontal: spacing.md},
  addText: {color: colors.white, fontWeight: '900'},
  form: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, marginBottom: spacing.sm, maxHeight: '58%', padding: spacing.md},
  formTitle: {color: colors.text, fontSize: 17, fontWeight: '900', marginBottom: spacing.sm},
  formField: {marginBottom: spacing.sm},
  multiline: {height: 72, paddingTop: spacing.sm, textAlignVertical: 'top'},
  categories: {maxHeight: 42, marginBottom: spacing.sm},
  category: {borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, marginRight: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  categorySelected: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  categoryText: {color: colors.textSecondary, fontSize: 11, textTransform: 'capitalize'},
  categoryTextSelected: {color: colors.brand, fontWeight: '900'},
  switchRow: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 44},
  label: {color: colors.text, flex: 1, fontWeight: '700'},
  save: {marginTop: spacing.xs},
  cancel: {alignItems: 'center', padding: spacing.md},
  cancelText: {color: colors.textSecondary, fontWeight: '800'},
  row: {flexDirection: 'row', marginBottom: spacing.sm, padding: spacing.md},
  productCopy: {flex: 1, minWidth: 0},
  name: {color: colors.text, fontSize: 14, fontWeight: '900'},
  meta: {color: colors.textSecondary, fontSize: 11, marginTop: spacing.xs},
  description: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.xs},
  itemActions: {justifyContent: 'center', gap: spacing.xs, marginLeft: spacing.sm},
  edit: {alignItems: 'center', backgroundColor: colors.brandSoft, borderRadius: radii.sm, justifyContent: 'center', minHeight: 40, paddingHorizontal: spacing.sm},
  editText: {color: colors.brand, fontSize: 11, fontWeight: '900'},
  delete: {alignItems: 'center', backgroundColor: colors.dangerSoft, borderRadius: radii.sm, justifyContent: 'center', minHeight: 40, paddingHorizontal: spacing.sm},
  deleteText: {color: colors.danger, fontSize: 11, fontWeight: '900'},
  empty: {color: colors.textSecondary, padding: spacing.xl, textAlign: 'center'},
  notice: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.sm},
});
