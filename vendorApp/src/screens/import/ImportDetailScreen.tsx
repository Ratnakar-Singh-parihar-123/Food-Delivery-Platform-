import React, {useCallback, useEffect, useState} from 'react';
import {Alert, FlatList, Image, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {Asset} from 'react-native-image-picker';
import {vendorCatalogApi, vendorImportApi} from '../../api/vendorApi';
import {ImagePickerSheet} from '../../components/ImagePickerSheet';
import StateView from '../common/StateView';
import {AppButton} from '../../components/ui/AppButton';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import {colors, radii, spacing} from '../../theme/tokens';

type ItemDraft = {
  name: string;
  description: string;
  price: string;
  categoryId: string;
  categoryKind: 'vendor' | 'global' | '';
  selected: boolean;
  isVeg: boolean | null;
  preparationTime: string;
  variants: Array<{name: string; price: string}>;
  addOns: Array<{name: string; price: string}>;
};

const draftFor = (item: any): ItemDraft => ({
  name: item.name || '',
  description: item.description || '',
  price: item.price === null || item.price === undefined ? '' : String(item.price),
  categoryId: String(item.categoryId || ''),
  categoryKind: item.categoryKind || '',
  selected: Boolean(item.selected),
  isVeg: typeof item.isVeg === 'boolean' ? item.isVeg : null,
  preparationTime: item.preparationTime === null || item.preparationTime === undefined ? '' : String(item.preparationTime),
  variants: (item.variants || []).map((entry: any) => ({name: entry.name || '', price: String(entry.price ?? '')})),
  addOns: (item.addOns || []).map((entry: any) => ({name: entry.name || '', price: String(entry.price ?? '')})),
});

function ItemImagePreview({uri}: {uri: string | null}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.itemImage, styles.imagePlaceholder]}>
        <Text style={styles.imagePlaceholderText}>Add item image</Text>
      </View>
    );
  }
  return <Image source={{uri}} style={styles.itemImage} resizeMode="cover" onError={() => setFailed(true)} />;
}

export default function ImportDetailScreen({route, navigation}: any) {
  const {importId} = route.params;
  const [job, setJob] = useState<any>(null);
  const [drafts, setDrafts] = useState<Record<string, ItemDraft>>({});
  const [categories, setCategories] = useState<any[]>([]);
  const [globalCategories, setGlobalCategories] = useState<any[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [bulkCategory, setBulkCategory] = useState<{id: string; kind: 'vendor' | 'global'} | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [imagePickerItemId, setImagePickerItemId] = useState<string | null>(null);
  const [imageUploadProgress, setImageUploadProgress] = useState(0);

  const load = useCallback(async () => {
    setError('');
    try {
      const [detail, vendorResult, globalResult] = await Promise.all([
        vendorImportApi.detail(importId),
        vendorCatalogApi.categories(),
        vendorCatalogApi.globalCategories(),
      ]);
      const importedJob = detail?.import || detail;
      setJob(importedJob);
      setDrafts(Object.fromEntries((importedJob?.items || []).map((item: any) => [item._id, draftFor(item)])));
      const vendorCats = vendorResult?.categories || vendorResult || [];
      const globalCats = globalResult?.categories || globalResult || [];
      setCategories(Array.isArray(vendorCats) ? vendorCats.filter((item: any) => item.isActive !== false) : []);
      setGlobalCategories(Array.isArray(globalCats) ? globalCats.filter((item: any) => item.isActive !== false && item.status !== 'Inactive') : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load extracted items');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [importId]);
  useEffect(() => {load();}, [load]);

  const updateDraft = (id: string, patch: Partial<ItemDraft>) =>
    setDrafts(current => ({...current, [id]: {...current[id], ...patch}}));

  const updateEntry = (
    id: string,
    field: 'variants' | 'addOns',
    index: number,
    patch: Partial<{name: string; price: string}>,
  ) => setDrafts(current => ({
    ...current,
    [id]: {
      ...current[id],
      [field]: current[id][field].map((entry, entryIndex) =>
        entryIndex === index ? {...entry, ...patch} : entry,
      ),
    },
  }));

  const saveItem = async (item: any, approve = false) => {
    const draft = drafts[item._id];
    if (!draft?.name.trim()) {
      Alert.alert('Name required', 'Enter a name before saving this extracted item.');
      return;
    }
    if (approve && !(Number(draft.price) > 0)) {
      Alert.alert('Price required', 'Enter a price greater than zero before approving.');
      return;
    }
    if (approve && (!draft.categoryId || !draft.categoryKind)) {
      Alert.alert('Category required', 'Select a FoodMitra category before approving this item.');
      return;
    }
    if (
      draft.preparationTime &&
      (!Number.isInteger(Number(draft.preparationTime)) ||
        Number(draft.preparationTime) < 1 ||
        Number(draft.preparationTime) > 1440)
    ) {
      Alert.alert('Invalid making time', 'Enter a whole number from 1 to 1440 minutes or leave it empty.');
      return;
    }
    const invalidEntries = [...draft.variants, ...draft.addOns].some(entry =>
      !entry.name.trim() ||
      entry.name.length > 60 ||
      !Number.isFinite(Number(entry.price)) ||
      Number(entry.price) < 0,
    );
    if (draft.variants.length > 20 || draft.addOns.length > 20 || invalidEntries) {
      Alert.alert('Check variants and add-ons', 'Each entry needs a name, a non-negative price, and no more than 20 entries per list.');
      return;
    }
    setBusy(item._id);
    try {
      const payload: Record<string, unknown> = {
        name: draft.name.trim(),
        description: draft.description,
        price: draft.price === '' ? null : Number(draft.price),
        ...(draft.categoryId ? {categoryId: draft.categoryId, categoryKind: draft.categoryKind} : {}),
        selected: draft.selected || approve,
        isVeg: draft.isVeg,
        preparationTime: draft.preparationTime === '' ? null : Number(draft.preparationTime),
        variants: draft.variants.map(entry => ({name: entry.name.trim(), price: Number(entry.price)})),
        addOns: draft.addOns.map(entry => ({name: entry.name.trim(), price: Number(entry.price)})),
      };
      if (approve) payload.approved = true;
      await vendorImportApi.updateItem(importId, item._id, payload);
      await load();
    } catch (err: any) {
      Alert.alert('Unable to save extracted item', err?.message || 'The server rejected this item');
      await load();
    } finally {
      setBusy('');
    }
  };

  const uploadItemImage = async (itemId: string, asset: Asset) => {
    if (!asset.uri) {
      Alert.alert('Image unavailable', 'Choose another photo and try again.');
      return;
    }
    const providedExtension = (asset.fileName || '').match(/\.[^.]+$/)?.[0].toLowerCase() || '';
    const mimeByExtension: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };
    const extensionByMime: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    const type = asset.type || mimeByExtension[providedExtension] || '';
    const extension = providedExtension || extensionByMime[type] || '';
    const fileName = providedExtension ? asset.fileName || `menu-item${extension}` : `menu-item${extension}`;
    if (!extension || !mimeByExtension[extension] || type !== mimeByExtension[extension]) {
      Alert.alert('Unsupported image', 'Choose a JPG, PNG, or WEBP image with a matching file type.');
      return;
    }
    if (typeof asset.fileSize === 'number' && asset.fileSize > 5 * 1024 * 1024) {
      Alert.alert('Image too large', 'Choose an image smaller than 5 MB.');
      return;
    }

    const form = new FormData();
    form.append('image', {uri: asset.uri, type, name: fileName} as any);
    setBusy(`image-${itemId}`);
    setImageUploadProgress(0);
    try {
      await vendorImportApi.uploadItemImage(importId, itemId, form, setImageUploadProgress);
      await load();
    } catch (err: any) {
      Alert.alert('Image upload failed', err?.message || 'The server rejected this image');
    } finally {
      setBusy('');
      setImageUploadProgress(0);
      setImagePickerItemId(null);
    }
  };

  const removeItemImage = async (item: any) => {
    setBusy(`image-${item._id}`);
    try {
      await vendorImportApi.updateItem(importId, item._id, {removeImage: true});
      await load();
    } catch (err: any) {
      Alert.alert('Unable to remove image', err?.message || 'The server rejected this change');
    } finally {
      setBusy('');
    }
  };

  const toggleSelected = async (item: any, selected: boolean) => {
    updateDraft(item._id, {selected});
    setBusy(item._id);
    try {
      await vendorImportApi.updateItem(importId, item._id, {selected});
      await load();
    } catch (err: any) {
      Alert.alert('Unable to update selection', err?.message || 'The server rejected this change');
      await load();
    } finally {
      setBusy('');
    }
  };

  const bulkUpdate = async (payload: Record<string, unknown>) => {
    const itemIds = (job?.items || [])
      .filter((item: any) => item.selected && !item.imported)
      .map((item: any) => String(item._id));
    if (!itemIds.length) {
      Alert.alert('Select extracted items', 'Choose at least one unimported item first.');
      return;
    }
    setBusy('bulk');
    try {
      await vendorImportApi.bulkUpdate(importId, {itemIds, ...payload});
      await load();
    } catch (err: any) {
      Alert.alert('Bulk update failed', err?.message || 'The server rejected this update.');
    } finally {
      setBusy('');
    }
  };

  const setAllSelected = (selected: boolean) => {
    const itemIds = (job?.items || []).filter((item: any) => !item.imported).map((item: any) => String(item._id));
    if (!itemIds.length) return;
    setBusy('bulk');
    vendorImportApi.bulkUpdate(importId, {itemIds, selected})
      .then(load)
      .catch((err: any) => Alert.alert('Selection update failed', err?.message || 'The server rejected this update.'))
      .finally(() => setBusy(''));
  };

  const removeItem = (item: any) => Alert.alert('Remove extracted item?', `Remove "${item.name}" from this import?`, [
    {text: 'Cancel', style: 'cancel'},
    {text: 'Remove', style: 'destructive', onPress: async () => {
      setBusy(item._id);
      try {
        await vendorImportApi.deleteItem(importId, item._id);
        await load();
      } catch (err: any) {
        Alert.alert('Unable to remove item', err?.message || 'The server rejected this request');
      } finally {
        setBusy('');
      }
    }},
  ]);

  const createCategory = async () => {
    if (categoryName.trim().length < 2) {
      Alert.alert('Category name too short', 'Enter at least 2 characters.');
      return;
    }
    setBusy('category');
    try {
      await vendorImportApi.createCategory({name: categoryName.trim()});
      setCategoryName('');
      await load();
    } catch (err: any) {
      Alert.alert('Unable to add category', err?.message || 'The server rejected this category');
    } finally {
      setBusy('');
    }
  };

  const retry = async () => {
    setBusy('retry');
    try {
      await vendorImportApi.retry(importId);
      await load();
    } catch (err: any) {
      Alert.alert('Retry failed', err?.message || 'The server rejected this retry');
    } finally {
      setBusy('');
    }
  };

  const commit = () => {
    const itemIds = (job?.items || [])
      .filter((item: any) => item.selected && item.approved && !item.imported)
      .map((item: any) => item._id);
    if (!itemIds.length) {
      Alert.alert('No approved items selected', 'Select and approve at least one extracted item before importing.');
      return;
    }
    Alert.alert('Import approved items?', `${itemIds.length} item(s) will be added as unavailable menu drafts. Enable each item separately from Menu management.`, [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Import', onPress: async () => {
        setBusy('commit');
        try {
          await vendorImportApi.commit(importId, itemIds);
          await load();
          Alert.alert('Import submitted', 'The approved items were added as unavailable menu drafts.');
        } catch (err: any) {
          Alert.alert('Import failed', err?.message || 'The server rejected this import');
          await load();
        } finally {
          setBusy('');
        }
      }},
    ]);
  };

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonCard} />
        <Skeleton style={styles.skeletonCard} />
      </View>
    );
  }
  if (error && !job) return <StateView title="Import details unavailable" message={error} onAction={load} />;

  const isEditable = ['review_ready', 'partially_imported', 'imported'].includes(job?.status);
  const itemCount = job?.items?.length || 0;
  const results = {
    detected: Number(job?.results?.detected ?? itemCount + Number(job?.skippedCount || 0)),
    saved: Number(job?.results?.saved ?? (job?.items || []).filter((item: any) => item.imported).length),
    drafts: Number(job?.results?.drafts ?? (job?.items || []).filter((item: any) =>
      !item.imported && (!(Number(item.price) > 0) || !item.categoryId),
    ).length),
    skipped: Number(job?.results?.skipped ?? job?.skippedCount ?? 0),
  };
  const approvedSelectedCount = (job?.items || []).filter((item: any) => item.selected && item.approved && !item.imported).length;
  const selectedCount = (job?.items || []).filter((item: any) => item.selected && !item.imported).length;
  const availableCategories = [
    ...categories.map(category => ({...category, kind: 'vendor' as const})),
    ...globalCategories.map(category => ({...category, kind: 'global' as const})),
  ];

  return (
    <View style={styles.page}>
      <ScreenHeader
        title="Extracted menu review"
        subtitle="Review, edit and approve imported items."
        icon="create-outline"
        onBack={() => navigation.goBack()}
      />
      <Surface style={styles.summary}>
        <Text style={styles.status}>{String(job?.status || 'unknown').replaceAll('_', ' ')}</Text>
        <Text style={styles.meta}>{results.detected} detected · {results.saved} saved · {results.drafts} drafts · {results.skipped} skipped</Text>
        <Text style={styles.meta}>{Number(job?.progress || 0)}% complete</Text>
        {!!job?.processingMessage && <Text style={styles.meta}>{job.processingMessage}</Text>}
        {!!job?.errorMessage && <Text style={styles.error}>{job.errorMessage}</Text>}
        {(job?.skippedReasons || []).map((reason: string, index: number) => (
          <Text key={`skip-${index}`} style={styles.error}>{reason}</Text>
        ))}
        {job?.status === 'failed' && <AppButton title="Retry processing" icon="refresh-outline" loading={busy === 'retry'} onPress={retry} style={styles.retry} />}
      </Surface>
      {isEditable && (
        <View style={styles.newCategory}>
          <TextInput value={categoryName} onChangeText={setCategoryName} style={styles.categoryInput} placeholder="New vendor category" maxLength={60} />
          <TouchableOpacity style={styles.categoryAdd} disabled={busy === 'category'} onPress={createCategory}><Text style={styles.categoryAddText}>{busy === 'category' ? '…' : 'Add'}</Text></TouchableOpacity>
        </View>
      )}
      {isEditable && (
        <Surface style={styles.bulkCard}>
          <Text style={styles.bulkTitle}>{selectedCount} item{selectedCount === 1 ? '' : 's'} selected</Text>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.bulkAction} disabled={Boolean(busy)} onPress={() => setAllSelected(true)}><Text style={styles.bulkActionText}>Select all</Text></TouchableOpacity>
            <TouchableOpacity style={styles.bulkAction} disabled={Boolean(busy)} onPress={() => setAllSelected(false)}><Text style={styles.bulkActionText}>Clear selection</Text></TouchableOpacity>
            <TouchableOpacity style={styles.bulkApprove} disabled={Boolean(busy) || !selectedCount} onPress={() => bulkUpdate({approved: true})}><Text style={styles.actionText}>Approve selected</Text></TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryList}>
            {availableCategories.map(category => {
              const selected = bulkCategory?.id === String(category._id) && bulkCategory.kind === category.kind;
              return <TouchableOpacity key={`bulk-${category.kind}-${category._id}`} style={[styles.categoryChip, selected && styles.categoryChipSelected]} onPress={() => setBulkCategory({id: String(category._id), kind: category.kind})}><Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{category.name}</Text></TouchableOpacity>;
            })}
          </ScrollView>
          {selectedCount > 0 && !bulkCategory && (
            <Text style={styles.missingField}>Choose a category to assign before importing the selected items.</Text>
          )}
          <TouchableOpacity
            style={[styles.bulkAction, (!bulkCategory || !selectedCount || busy) && styles.disabled]}
            disabled={!bulkCategory || !selectedCount || Boolean(busy)}
            onPress={() => bulkCategory && bulkUpdate({categoryId: bulkCategory.id, categoryKind: bulkCategory.kind})}>
            <Text style={styles.bulkActionText}>Apply category to selected</Text>
          </TouchableOpacity>
        </Surface>
      )}
      <FlatList
        contentContainerStyle={styles.listContent}
        data={job?.items || []}
        keyExtractor={item => String(item._id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} tintColor={colors.brand} />}
        renderItem={({item}) => {
          const draft = drafts[item._id] || draftFor(item);
          const itemCategories = [
            ...categories.map(category => ({...category, kind: 'vendor' as const})),
            ...globalCategories.map(category => ({...category, kind: 'global' as const})),
          ];
          const duplicate = item.reviewStatus === 'possible_duplicate' || item.duplicateInDocument || item.duplicateMenuItemId;
          return (
            <Surface style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <View style={styles.itemHeaderCopy}>
                  <Text style={styles.itemTitle}>{item.name || 'Unnamed extracted item'}</Text>
                  <Text style={styles.meta}>{item.reviewStatus?.replaceAll('_', ' ') || 'review required'}{item.imported ? ' · imported' : ''}</Text>
                </View>
                <Switch value={Boolean(draft.selected)} disabled={Boolean(busy) || item.imported} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => toggleSelected(item, value)} accessibilityLabel={`Select ${item.name} for import`} />
              </View>
              {!!duplicate && <View style={styles.warning}><Text style={styles.warningText}>Possible duplicate: {item.importError || 'Check this item against your existing menu before approving.'}</Text></View>}
              {!!item.importError && !duplicate && <Text style={styles.error}>{item.importError}</Text>}
              {isEditable && !item.imported && (
                <>
                  <TextInput style={styles.input} value={draft.name} onChangeText={value => updateDraft(item._id, {name: value})} placeholder="Item name" maxLength={120} />
                  <TextInput style={[styles.input, styles.description]} value={draft.description} onChangeText={value => updateDraft(item._id, {description: value})} placeholder="Description" multiline maxLength={500} />
                  <TextInput style={styles.input} value={draft.price} onChangeText={value => updateDraft(item._id, {price: value})} placeholder="Price (₹)" keyboardType="decimal-pad" />
                  <TextInput style={styles.input} value={draft.preparationTime} onChangeText={value => updateDraft(item._id, {preparationTime: value})} placeholder="Add making time (minutes)" keyboardType="number-pad" />
                  {!draft.preparationTime && <Text style={styles.missingField}>Making time not provided · optional</Text>}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryList}>
                    {itemCategories.map(category => {
                      const selected = draft.categoryId === String(category._id) && draft.categoryKind === category.kind;
                      return <TouchableOpacity key={`${category.kind}-${category._id}`} style={[styles.categoryChip, selected && styles.categoryChipSelected]} onPress={() => updateDraft(item._id, {categoryId: String(category._id), categoryKind: category.kind})}><Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{category.name}</Text></TouchableOpacity>;
                    })}
                  </ScrollView>
                  <View style={styles.imageRow}>
                    <ItemImagePreview uri={resolveOrderItemImage({image: item.image})} />
                    <View style={styles.imageActions}>
                      <Text style={styles.entryTitle}>Item image</Text>
                      <AppButton
                        title={busy === `image-${item._id}` ? 'Uploading…' : item.image ? 'Replace image' : 'Add image'}
                        icon="image-outline"
                        variant="secondary"
                        disabled={Boolean(busy)}
                        onPress={() => setImagePickerItemId(item._id)}
                        style={styles.imageButton}
                      />
                      {!!item.image && (
                        <TouchableOpacity disabled={Boolean(busy)} onPress={() => removeItemImage(item)}>
                          <Text style={styles.entryRemoveImage}>Remove image</Text>
                        </TouchableOpacity>
                      )}
                      {busy === `image-${item._id}` && (
                        <Text style={styles.meta}>
                          {imageUploadProgress > 0 ? `Uploading ${Math.round(imageUploadProgress * 100)}%` : 'Uploading image…'}
                        </Text>
                      )}
                    </View>
                  </View>
                  <View style={styles.dietaryRow}>
                    <Text style={styles.meta}>Dietary type</Text>
                    <View style={styles.dietaryChoices}>
                      {([
                        {value: null, label: 'Not set'},
                        {value: true, label: 'Veg'},
                        {value: false, label: 'Non-veg'},
                      ] as const).map(option => (
                        <TouchableOpacity
                          key={option.label}
                          style={[styles.dietaryChoice, draft.isVeg === option.value && styles.dietaryChoiceActive]}
                          onPress={() => updateDraft(item._id, {isVeg: option.value})}>
                          <Text style={[styles.dietaryChoiceText, draft.isVeg === option.value && styles.dietaryChoiceTextActive]}>{option.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={styles.entrySection}>
                    <View style={styles.entryHeader}>
                      <Text style={styles.entryTitle}>Variants</Text>
                      <TouchableOpacity disabled={draft.variants.length >= 20} onPress={() => updateDraft(item._id, {variants: [...draft.variants, {name: '', price: ''}]})}><Text style={styles.entryAdd}>+ Add</Text></TouchableOpacity>
                    </View>
                    {draft.variants.map((entry, index) => (
                      <View key={`variant-${index}`} style={styles.entryRow}>
                        <TextInput style={[styles.input, styles.entryName]} value={entry.name} onChangeText={value => updateEntry(item._id, 'variants', index, {name: value})} placeholder="Variant name" maxLength={60} />
                        <TextInput style={[styles.input, styles.entryPrice]} value={entry.price} onChangeText={value => updateEntry(item._id, 'variants', index, {price: value})} placeholder="₹" keyboardType="decimal-pad" />
                        <TouchableOpacity onPress={() => updateDraft(item._id, {variants: draft.variants.filter((_, entryIndex) => entryIndex !== index)})}><Text style={styles.entryRemove}>×</Text></TouchableOpacity>
                      </View>
                    ))}
                  </View>
                  <View style={styles.entrySection}>
                    <View style={styles.entryHeader}>
                      <Text style={styles.entryTitle}>Add-ons</Text>
                      <TouchableOpacity disabled={draft.addOns.length >= 20} onPress={() => updateDraft(item._id, {addOns: [...draft.addOns, {name: '', price: ''}]})}><Text style={styles.entryAdd}>+ Add</Text></TouchableOpacity>
                    </View>
                    {draft.addOns.map((entry, index) => (
                      <View key={`addon-${index}`} style={styles.entryRow}>
                        <TextInput style={[styles.input, styles.entryName]} value={entry.name} onChangeText={value => updateEntry(item._id, 'addOns', index, {name: value})} placeholder="Add-on name" maxLength={60} />
                        <TextInput style={[styles.input, styles.entryPrice]} value={entry.price} onChangeText={value => updateEntry(item._id, 'addOns', index, {price: value})} placeholder="₹" keyboardType="decimal-pad" />
                        <TouchableOpacity onPress={() => updateDraft(item._id, {addOns: draft.addOns.filter((_, entryIndex) => entryIndex !== index)})}><Text style={styles.entryRemove}>×</Text></TouchableOpacity>
                      </View>
                    ))}
                  </View>
                  <View style={styles.actions}>
                    <TouchableOpacity style={styles.save} disabled={Boolean(busy)} onPress={() => saveItem(item, false)}><Text style={styles.actionText}>{busy === item._id ? 'Saving…' : 'Save edits'}</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.approve} disabled={Boolean(busy)} onPress={() => saveItem(item, true)}><Text style={styles.actionText}>Save & approve</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.delete} disabled={Boolean(busy)} onPress={() => removeItem(item)}><Text style={styles.deleteText}>Remove</Text></TouchableOpacity>
                  </View>
                </>
              )}
            </Surface>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>This import has no extracted menu items.</Text>}
      />
      {isEditable && (
        <AppButton
          title={busy === 'commit' ? 'Importing…' : `Import ${approvedSelectedCount} approved item${approvedSelectedCount === 1 ? '' : 's'}`}
          icon="cloud-upload-outline"
          loading={busy === 'commit'}
          disabled={!approvedSelectedCount || Boolean(busy)}
          onPress={commit}
          style={styles.commit}
        />
      )}
      <ImagePickerSheet
        visible={Boolean(imagePickerItemId)}
        title="Menu item image"
        onClose={() => setImagePickerItemId(null)}
        onSelected={assets => {
          if (imagePickerItemId && assets[0]) {
            uploadItemImage(imagePickerItemId, assets[0]);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '80%'},
  skeletonCard: {height: 180, marginBottom: spacing.sm, width: '100%'},
  summary: {marginBottom: spacing.sm},
  bulkCard: {borderColor: colors.brandSoft, marginBottom: spacing.sm, padding: spacing.sm},
  bulkTitle: {color: colors.text, fontSize: 13, fontWeight: '900'},
  bulkAction: {backgroundColor: colors.canvas, borderRadius: radii.sm, justifyContent: 'center', minHeight: 40, paddingHorizontal: spacing.sm},
  bulkActionText: {color: colors.text, fontSize: 11, fontWeight: '800', textAlign: 'center'},
  bulkApprove: {alignItems: 'center', backgroundColor: colors.success, borderRadius: radii.sm, justifyContent: 'center', minHeight: 40, paddingHorizontal: spacing.sm},
  status: {color: colors.text, fontSize: 14, fontWeight: '900', textTransform: 'capitalize'},
  meta: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.xs},
  error: {color: colors.danger, fontSize: 12, lineHeight: 17, marginTop: spacing.xs},
  warning: {backgroundColor: colors.warningSoft, borderColor: colors.warning, borderRadius: radii.sm, borderWidth: 1, marginVertical: spacing.sm, padding: spacing.sm},
  warningText: {color: colors.warning, fontSize: 12, fontWeight: '700', lineHeight: 17},
  retry: {alignSelf: 'flex-start', marginTop: spacing.sm},
  newCategory: {alignItems: 'center', flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm},
  categoryInput: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, color: colors.text, flex: 1, minHeight: 46, paddingHorizontal: spacing.md},
  categoryAdd: {alignItems: 'center', backgroundColor: colors.brand, borderRadius: radii.md, justifyContent: 'center', minHeight: 46, minWidth: 64, paddingHorizontal: spacing.md},
  categoryAddText: {color: colors.white, fontWeight: '800'},
  itemCard: {marginBottom: spacing.sm},
  itemHeader: {alignItems: 'center', flexDirection: 'row'},
  itemHeaderCopy: {flex: 1},
  itemTitle: {color: colors.text, fontSize: 15, fontWeight: '900'},
  input: {backgroundColor: colors.surfaceMuted, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, color: colors.text, marginTop: spacing.sm, minHeight: 46, paddingHorizontal: spacing.md},
  description: {minHeight: 72, paddingTop: spacing.sm, textAlignVertical: 'top'},
  categoryList: {maxHeight: 46, marginTop: spacing.sm},
  categoryChip: {alignItems: 'center', borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, justifyContent: 'center', marginRight: spacing.xs, minHeight: 38, paddingHorizontal: spacing.md},
  categoryChipSelected: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  categoryText: {color: colors.textSecondary, fontSize: 11},
  categoryTextSelected: {color: colors.brand, fontWeight: '900'},
  dietaryRow: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs, minHeight: 46},
  dietaryChoices: {flexDirection: 'row', gap: spacing.xxs},
  dietaryChoice: {backgroundColor: colors.canvas, borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs},
  dietaryChoiceActive: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  dietaryChoiceText: {color: colors.textSecondary, fontSize: 10, fontWeight: '700'},
  dietaryChoiceTextActive: {color: colors.brand, fontWeight: '900'},
  imageRow: {alignItems: 'center', flexDirection: 'row', gap: spacing.md, marginTop: spacing.md},
  imageActions: {flex: 1, minWidth: 0},
  itemImage: {backgroundColor: colors.surfaceMuted, borderRadius: radii.md, height: 88, width: 100},
  imagePlaceholder: {alignItems: 'center', justifyContent: 'center', padding: spacing.xs},
  imagePlaceholderText: {color: colors.textTertiary, fontSize: 10, textAlign: 'center'},
  imageButton: {alignSelf: 'flex-start', marginTop: spacing.xs},
  entryRemoveImage: {color: colors.danger, fontSize: 11, fontWeight: '800', marginTop: spacing.xs},
  missingField: {color: colors.textTertiary, fontSize: 10, marginTop: spacing.xxs},
  entrySection: {backgroundColor: colors.canvas, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, marginTop: spacing.sm, padding: spacing.sm},
  entryHeader: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 36},
  entryTitle: {color: colors.text, fontSize: 12, fontWeight: '900'},
  entryAdd: {color: colors.brand, fontSize: 12, fontWeight: '900', padding: spacing.xs},
  entryRow: {alignItems: 'center', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs},
  entryName: {flex: 1, marginTop: 0},
  entryPrice: {width: 76, marginTop: 0, paddingHorizontal: spacing.sm},
  entryRemove: {color: colors.danger, fontSize: 24, fontWeight: '900', paddingHorizontal: spacing.sm},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm},
  save: {backgroundColor: colors.textSecondary, borderRadius: radii.sm, justifyContent: 'center', minHeight: 40, paddingHorizontal: spacing.md},
  approve: {backgroundColor: colors.success, borderRadius: radii.sm, justifyContent: 'center', minHeight: 40, paddingHorizontal: spacing.md},
  actionText: {color: colors.white, fontSize: 11, fontWeight: '900'},
  delete: {backgroundColor: colors.dangerSoft, borderRadius: radii.sm, justifyContent: 'center', minHeight: 40, paddingHorizontal: spacing.md},
  deleteText: {color: colors.danger, fontSize: 11, fontWeight: '900'},
  listContent: {flexGrow: 1, paddingBottom: spacing.sm},
  commit: {marginBottom: spacing.xs, marginTop: spacing.xs},
  disabled: {opacity: 0.5},
  empty: {color: colors.textSecondary, padding: spacing.xl, textAlign: 'center'},
});
