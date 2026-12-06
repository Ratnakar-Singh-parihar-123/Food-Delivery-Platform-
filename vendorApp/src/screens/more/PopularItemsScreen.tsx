import React, {useCallback, useEffect, useState} from 'react';
import {Alert, FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {useAuth} from '../../auth/AuthContext';
import {vendorEngagementApi, vendorMenuApi} from '../../api/vendorApi';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import StateView from '../common/StateView';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

export default function PopularItemsScreen() {
  const {vendor} = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [popular, setPopular] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const vendorId = vendor?.id || vendor?._id;

  const load = useCallback(async () => {
    if (!vendorId) return;
    setError('');
    try {
      const [menuResult, popularResult] = await Promise.all([
        vendorMenuApi.list(vendorId),
        vendorEngagementApi.popular(),
      ]);
      setItems(menuResult?.items || menuResult?.menuItems || []);
      setPopular(popularResult?.popularFoods || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load popular items');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [vendorId]);
  useEffect(() => {load();}, [load]);

  const add = async (menuItemId: string) => {
    try {
      await vendorEngagementApi.addPopular(menuItemId);
      await load();
      Alert.alert('Submitted', 'This item is pending FoodMitra admin approval.');
    } catch (err: any) {
      Alert.alert('Unable to submit', err?.message || 'The server rejected this item');
    }
  };
  const remove = (entry: any) => Alert.alert('Remove popular item?', 'This removes your request from the popular-items list.', [
    {text: 'Cancel', style: 'cancel'},
    {text: 'Remove', style: 'destructive', onPress: async () => {
      try {
        await vendorEngagementApi.removePopular(entry._id);
        await load();
      } catch (err: any) {
        Alert.alert('Unable to remove', err?.message || 'The server rejected this request');
      }
    }},
  ]);

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonRow} />
        <Skeleton style={styles.skeletonRow} />
      </View>
    );
  }
  if (error && !items.length && !popular.length) return <StateView title="Popular items unavailable" message={error} onAction={load} />;
  const popularIds = new Set(popular.map(row => String(row.menuItem?._id || row.menuItem)));

  return (
    <View style={styles.page}>
      <ScreenHeader title="Popular items" subtitle="Requests are submitted for administrator approval before becoming public." icon="trending-up-outline" />
      <SectionHeading title="Your requests" style={styles.sectionHeading} />
      {popular.length ? popular.map(entry => {
        const item = entry.menuItem || {};
        const image = resolveOrderItemImage(item);
        return (
          <Surface key={entry._id} style={styles.row}>
            {image ? <Image source={{uri: image}} style={styles.image} resizeMode="cover" /> : <View style={[styles.image, styles.imageFallback]}><Icon name="restaurant-outline" size={18} color={colors.textTertiary} /></View>}
            <View style={{flex: 1}}>
              <Text style={styles.name}>{item.name || 'Menu item'}</Text>
              <Text style={styles.meta}>{entry.isActive ? 'Approved and active' : 'Pending admin approval'}</Text>
            </View>
            <TouchableOpacity style={styles.remove} onPress={() => remove(entry)} accessibilityRole="button" accessibilityLabel={`Remove ${item.name || 'popular item'}`}><Icon name="trash-outline" size={20} color={colors.danger} /></TouchableOpacity>
          </Surface>
        );
      }) : <Text style={styles.empty}>No popular item requests.</Text>}
      <SectionHeading title="Menu items available to submit" style={styles.sectionHeading} />
      <FlatList
        data={items.filter(item => !popularIds.has(String(item._id)))}
        keyExtractor={item => String(item._id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}
        renderItem={({item}) => (
          <Surface style={styles.row}>
            <View style={{flex: 1}}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>₹{Number(item.price || 0).toLocaleString('en-IN')} · {item.isAvailable ? 'Available' : 'Unavailable'}</Text>
            </View>
            <TouchableOpacity style={styles.add} onPress={() => add(item._id)} accessibilityRole="button"><Text style={styles.addText}>Submit</Text></TouchableOpacity>
          </Surface>
        )}
        ListEmptyComponent={<Text style={styles.empty}>All menu items already have a popular request.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '80%'},
  skeletonRow: {height: 72, marginBottom: spacing.sm, width: '100%'},
  sectionHeading: {marginTop: spacing.md},
  row: {alignItems: 'center', flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm, padding: spacing.sm},
  image: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, height: 44, width: 44},
  imageFallback: {alignItems: 'center', justifyContent: 'center'},
  name: {color: colors.text, fontWeight: '900'},
  meta: {color: colors.textSecondary, fontSize: 11, marginTop: spacing.xs},
  remove: {alignItems: 'center', justifyContent: 'center', minHeight: 42, minWidth: 42},
  add: {backgroundColor: colors.brandSoft, borderRadius: radii.sm, justifyContent: 'center', minHeight: 42, paddingHorizontal: spacing.md},
  addText: {color: colors.brand, fontSize: 12, fontWeight: '900'},
  empty: {backgroundColor: colors.surface, borderRadius: radii.md, color: colors.textSecondary, padding: spacing.md, textAlign: 'center'},
});
