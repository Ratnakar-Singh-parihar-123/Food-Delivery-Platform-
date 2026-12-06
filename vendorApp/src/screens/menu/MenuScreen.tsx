import React, {useCallback, useEffect, useState} from 'react';
import {Image, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {useAuth} from '../../auth/AuthContext';
import {vendorMenuApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {filterVendorMenuItems, getMenuCategoryReference} from '../../utils/menuPresentation';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import {AppInput} from '../../components/ui/AppInput';
import {IconButton, ScreenHeader} from '../../components/ui/ScreenHeader';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

function MenuItemPhoto({uri}: {uri: string | null}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.itemImage, styles.imageFallback]}>
        <Icon name="restaurant-outline" size={21} color={colors.textTertiary} />
      </View>
    );
  }
  return (
    <Image
      source={{uri}}
      style={styles.itemImage}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

export default function MenuScreen({navigation}: any) {
  const {vendor} = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState<'all' | 'available' | 'unavailable'>('all');
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const vendorId = vendor?.id || vendor?._id;
  const load = useCallback(async () => {
    if (!vendorId) {
      setError('Vendor profile is unavailable');
      setLoading(false);
      return;
    }
    setError('');
    try {
      const result = await vendorMenuApi.list(vendorId);
      setItems(result?.items || result?.menuItems || (Array.isArray(result) ? result : []));
    } catch (err: any) {
      setError(err?.message || 'Unable to load menu');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [vendorId]);

  useEffect(() => {load();}, [load]);
  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonSearch} />
        <Skeleton style={styles.skeletonItem} />
        <Skeleton style={styles.skeletonItem} />
      </View>
    );
  }
  if (error) return <StateView title="Menu unavailable" message={error} onAction={load} />;

  const visible = filterVendorMenuItems(items, {search, availability, categoryId});
  const categoryOptions = Array.from(new Map(
    items
      .map(getMenuCategoryReference)
      .filter((category): category is {id: string; name: string} => Boolean(category))
      .map(category => [category.id, category]),
  ).values());

  return (
    <View style={styles.page}>
      <ScreenHeader
        title="Menu"
        subtitle="Manage items, availability and categories"
        icon="fast-food-outline"
        right={
          <IconButton
            icon="add"
            color={colors.brand}
            label="Add menu item"
            onPress={() => navigation.navigate('MenuEdit', {vendorId})}
          />
        }
      />
      <AppInput
        icon="search-outline"
        value={search}
        onChangeText={setSearch}
        placeholder="Search menu items"
        containerStyle={styles.search}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {([
          {value: 'all', label: 'All items'},
          {value: 'available', label: 'Available'},
          {value: 'unavailable', label: 'Unavailable'},
        ] as const).map(option => (
          <TouchableOpacity key={option.value} style={[styles.filterChip, availability === option.value && styles.filterChipActive]} onPress={() => setAvailability(option.value)}>
            <Text style={[styles.filterText, availability === option.value && styles.filterTextActive]}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {categoryOptions.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {[{id: '', name: 'All categories'}, ...categoryOptions].map(category => (
            <TouchableOpacity key={category.id || 'all'} style={[styles.filterChip, categoryId === category.id && styles.filterChipActive]} onPress={() => setCategoryId(category.id)}>
              <Text style={[styles.filterText, categoryId === category.id && styles.filterTextActive]}>{category.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <TouchableOpacity style={styles.categoriesButton} onPress={() => navigation.navigate('CategoryManagement')} accessibilityRole="button">
        <Icon name="albums-outline" size={18} color={colors.textSecondary} />
        <Text style={styles.categoriesText}>Manage categories</Text>
        <Icon name="chevron-forward" size={18} color={colors.textTertiary} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.importButton} onPress={() => navigation.navigate('MenuImport')} accessibilityRole="button">
        <Icon name="document-text-outline" size={18} color={colors.brand} />
        <Text style={styles.importText}>Smart Menu Import</Text>
      </TouchableOpacity>
      <FlatList
        data={visible}
        keyExtractor={item => item._id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}
        renderItem={({item}) => (
          <TouchableOpacity style={styles.row} onPress={() => navigation.navigate('MenuEdit', {vendorId, item})} accessibilityRole="button">
            <MenuItemPhoto uri={resolveOrderItemImage(item)} />
            <View style={styles.itemBody}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.description} numberOfLines={2}>{item.description || 'No description'}</Text>
              <Text style={styles.price}>₹{Number(item.price || 0).toLocaleString('en-IN')}</Text>
            </View>
            <View style={[styles.availability, item.isAvailable ? styles.available : styles.unavailable]}>
              <Text style={[styles.availabilityText, item.isAvailable ? styles.availableText : styles.unavailableText]}>
                {item.isAvailable ? 'Available' : 'Unavailable'}
              </Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No menu items found</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 55, marginBottom: spacing.md, width: '75%'},
  skeletonSearch: {height: 50, marginBottom: spacing.md, width: '100%'},
  skeletonItem: {height: 96, marginBottom: spacing.sm, width: '100%'},
  search: {marginBottom: spacing.sm, marginTop: spacing.sm},
  filters: {gap: spacing.xs, paddingBottom: spacing.sm},
  filterChip: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  filterChipActive: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  filterText: {color: colors.textSecondary, fontSize: 11, fontWeight: '700'},
  filterTextActive: {color: colors.brand, fontWeight: '900'},
  categoriesButton: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm, minHeight: 46, paddingHorizontal: spacing.md},
  categoriesText: {color: colors.text, flex: 1, fontWeight: '800'},
  importButton: {alignItems: 'center', backgroundColor: colors.brandSoft, borderColor: colors.brandSoft, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', marginBottom: spacing.sm, minHeight: 48},
  importText: {color: colors.brand, fontWeight: '800', marginLeft: spacing.xs},
  row: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm, padding: spacing.sm},
  itemImage: {backgroundColor: colors.surfaceMuted, borderRadius: radii.md, height: 70, width: 70},
  imageFallback: {alignItems: 'center', justifyContent: 'center'},
  itemBody: {flex: 1, minWidth: 0},
  name: {color: colors.text, fontSize: 14, fontWeight: '900'},
  description: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: 3},
  price: {color: colors.brand, fontSize: 13, fontWeight: '900', marginTop: spacing.xs},
  availability: {borderRadius: radii.pill, marginLeft: spacing.xxs, paddingHorizontal: spacing.xs, paddingVertical: 5},
  available: {backgroundColor: colors.successSoft},
  unavailable: {backgroundColor: colors.surfaceMuted},
  availabilityText: {fontSize: 9, fontWeight: '800'},
  availableText: {color: colors.success},
  unavailableText: {color: colors.textSecondary},
  empty: {color: colors.textSecondary, marginTop: spacing.xl, textAlign: 'center'},
});
