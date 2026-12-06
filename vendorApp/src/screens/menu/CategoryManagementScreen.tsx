import React, {useCallback, useEffect, useState} from 'react';
import {Alert, FlatList, RefreshControl, StyleSheet, Switch, Text, TouchableOpacity, View} from 'react-native';
import {vendorCatalogApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {AppButton} from '../../components/ui/AppButton';
import {IconButton, ScreenHeader} from '../../components/ui/ScreenHeader';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

export default function CategoryManagementScreen({navigation}: any) {
  const [categories, setCategories] = useState<any[]>([]);
  const [globalCategories, setGlobalCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [assignedResult, globalResult] = await Promise.all([
        vendorCatalogApi.categories(),
        vendorCatalogApi.globalCategories(),
      ]);
      const assigned = assignedResult?.categories || assignedResult || [];
      const globals = globalResult?.categories || globalResult || [];
      setCategories(Array.isArray(assigned) ? assigned : []);
      setGlobalCategories(Array.isArray(globals) ? globals : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load categories');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {load();}, [load]);

  const mutate = async (id: string, operation: () => Promise<unknown>) => {
    setBusy(id);
    try {
      await operation();
      await load();
    } catch (err: any) {
      Alert.alert('Category update failed', err?.message || 'The server rejected this change');
    } finally {
      setBusy('');
    }
  };

  const add = (category: any) => mutate(
    `add-${category._id}`,
    () => vendorCatalogApi.addCategory({globalCategoryId: category._id}),
  );
  const moveCategory = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    if (target < 0 || target >= categories.length) return;
    const reordered = [...categories];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    mutate('reorder', () => vendorCatalogApi.reorderCategories(reordered.map(item => String(item._id))));
  };
  const remove = (category: any) => Alert.alert(
    'Remove category?',
    category.itemCount
      ? 'This category still has menu items. The server may reject removal until those items are reassigned.'
      : `Remove ${category.name} from your menu?`,
    [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Remove', style: 'destructive', onPress: () => mutate(
        category._id,
        () => vendorCatalogApi.deleteCategory(category._id),
      )},
    ],
  );

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonRow} />
        <Skeleton style={styles.skeletonRow} />
      </View>
    );
  }
  if (error && categories.length === 0) return <StateView title="Categories unavailable" message={error} onAction={load} />;

  const assignedGlobalIds = new Set(categories.map(item => String(item.globalCategoryId?._id || item.globalCategoryId || '')));
  const available = globalCategories.filter(item => !assignedGlobalIds.has(String(item._id)));

  return (
    <View style={styles.page}>
      <ScreenHeader
        title="Menu categories"
        subtitle="Manage your store’s menu structure and availability."
        icon="albums-outline"
        onBack={() => navigation.goBack()}
      />
      <FlatList
        data={categories}
        keyExtractor={item => String(item._id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}
        ListHeaderComponent={<Text style={styles.section}>Your categories</Text>}
        renderItem={({item, index}) => (
          <View style={styles.row}>
          <View style={styles.categoryCopy}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{item.itemCount || 0} menu items</Text>
            </View>
            <Switch
              value={Boolean(item.isActive)}
              disabled={busy === item._id}
              trackColor={{false: colors.line, true: colors.brand}}
              thumbColor={colors.white}
              onValueChange={value => mutate(item._id, () => vendorCatalogApi.updateCategoryStatus(item._id, value))}
              accessibilityLabel={`Set ${item.name} ${item.isActive ? 'inactive' : 'active'}`}
            />
            <View style={styles.orderControls}>
              <IconButton
                icon="chevron-up"
                label={`Move ${item.name} up`}
                disabled={Boolean(busy) || index === 0}
                onPress={() => moveCategory(index, -1)}
                style={styles.reorderButton}
              />
              <IconButton
                icon="chevron-down"
                label={`Move ${item.name} down`}
                disabled={Boolean(busy) || index === categories.length - 1}
                onPress={() => moveCategory(index, 1)}
                style={styles.reorderButton}
              />
            </View>
            <TouchableOpacity disabled={busy === item._id} style={styles.remove} onPress={() => remove(item)} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`}>
              <Text style={styles.removeText}>Remove</Text>
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No categories assigned yet.</Text>}
        ListFooterComponent={(
          <View>
            <Text style={styles.section}>Available categories</Text>
            {available.length ? available.map(item => (
              <View style={styles.row} key={item._id}>
                <View style={styles.categoryCopy}>
                  <Text style={styles.name}>{item.name}</Text>
                  {!!item.type && <Text style={styles.meta}>{item.type}</Text>}
                </View>
                <AppButton
                  title={busy === `add-${item._id}` ? 'Adding…' : 'Add'}
                  icon="add"
                  loading={busy === `add-${item._id}`}
                  onPress={() => add(item)}
                  style={styles.addButton}
                />
              </View>
            )) : <Text style={styles.empty}>No additional FoodMitra categories are available.</Text>}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 56, marginBottom: spacing.lg, width: '75%'},
  skeletonRow: {height: 74, marginBottom: spacing.sm, width: '100%'},
  section: {color: colors.text, fontSize: 15, fontWeight: '900', marginBottom: spacing.sm, marginTop: spacing.lg},
  row: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm, padding: spacing.sm},
  categoryCopy: {flex: 1, minWidth: 0},
  name: {color: colors.text, fontWeight: '800'},
  meta: {color: colors.textSecondary, fontSize: 11, marginTop: 3},
  addButton: {minHeight: 40, paddingHorizontal: spacing.sm},
  remove: {paddingHorizontal: spacing.xs, paddingVertical: spacing.sm},
  removeText: {color: colors.danger, fontSize: 11, fontWeight: '800'},
  orderControls: {alignItems: 'center', flexDirection: 'row', gap: spacing.xxs},
  reorderButton: {height: 36, width: 36},
  empty: {color: colors.textSecondary, padding: spacing.md, textAlign: 'center'},
});
