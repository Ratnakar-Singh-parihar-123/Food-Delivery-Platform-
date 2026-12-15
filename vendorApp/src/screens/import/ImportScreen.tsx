import React, {useCallback, useEffect, useState} from 'react';
import {Alert, FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {launchCamera} from 'react-native-image-picker';
import {pick, types} from '@react-native-documents/picker';
import {vendorImportApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {createMenuImportFormData} from '../../utils/menuImportUpload';
import {AppButton} from '../../components/ui/AppButton';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, spacing} from '../../theme/tokens';

export default function ImportScreen({navigation}: any) {
  const [imports, setImports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [manualEntryVisible, setManualEntryVisible] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualDescription, setManualDescription] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await vendorImportApi.history();
      setImports(result?.imports || result || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load imports');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {load();}, [load]);

  const upload = async (camera = false) => {
    try {
      let assets: any[];
      if (!camera) {
        assets = await pick({
          type: [types.pdf, types.images],
          allowMultiSelection: true,
        });
        if (!assets.length) return;
      } else {
        const result = await launchCamera({mediaType: 'photo', quality: 0.8});
        if (result.didCancel || !result.assets?.[0]) return;
        assets = result.assets;
      }
      const form = createMenuImportFormData(assets);
      setUploading(true);
      await vendorImportApi.upload(form);
      await load();
    } catch (err: any) {
      if (String(err?.code || '').includes('CANCEL')) return;
      Alert.alert('Upload failed', err?.message || 'The server rejected this document');
    } finally {
      setUploading(false);
    }
  };

  const createManualDraft = async () => {
    const name = manualName.trim();
    const description = manualDescription.trim();
    const price = manualPrice.trim();
    if (!name) {
      Alert.alert('Name required', 'Enter the item name to save a draft.');
      return;
    }
    if (price && (!Number.isFinite(Number(price)) || Number(price) < 0)) {
      Alert.alert('Invalid price', 'Enter a non-negative price or leave it empty.');
      return;
    }

    setSavingManual(true);
    try {
      const result = await vendorImportApi.createManualDraft({
        name,
        description,
        price: price ? Number(price) : null,
      });
      const job = result?.import || result;
      setManualEntryVisible(false);
      setManualName('');
      setManualDescription('');
      setManualPrice('');
      await load();
      if (job?._id) {
        navigation.navigate('MenuImportDetail', {importId: job._id});
      }
    } catch (err: any) {
      Alert.alert('Unable to save draft', err?.message || 'The server rejected this item');
    } finally {
      setSavingManual(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonActions} />
        <Skeleton style={styles.skeletonRow} />
        <Skeleton style={styles.skeletonRow} />
      </View>
    );
  }
  if (error && imports.length === 0) return <StateView title="Import unavailable" message={error} onAction={load} />;

  return (
    <View style={styles.page}>
      <ScreenHeader
        title="Smart Menu Import"
        subtitle="Turn menu documents into editable items."
        icon="scan-outline"
        onBack={() => navigation.goBack()}
      />
      <Surface style={styles.uploadPanel}>
        <Text style={styles.uploadTitle}>Start an import</Text>
        <Text style={styles.uploadHint}>Choose a PDF or images, or capture a clear photo of your menu.</Text>
        <View style={styles.actions}>
          <AppButton
            title={uploading ? 'Uploading…' : 'Choose files'}
            icon="document-attach-outline"
            loading={uploading}
            disabled={uploading}
            onPress={() => upload(false)}
            style={styles.uploadButton}
          />
          <AppButton
            title="Take photo"
            icon="camera-outline"
            variant="secondary"
            disabled={uploading}
            onPress={() => upload(true)}
            style={styles.uploadButton}
          />
        </View>
        <AppButton
          title={manualEntryVisible ? 'Close manual entry' : 'Enter an item manually'}
          icon={manualEntryVisible ? 'close-outline' : 'create-outline'}
          variant="secondary"
          disabled={uploading || savingManual}
          onPress={() => setManualEntryVisible(value => !value)}
          style={styles.manualToggle}
        />
      </Surface>
      {manualEntryVisible && (
        <Surface style={styles.manualPanel}>
          <Text style={styles.uploadTitle}>Save an editable draft</Text>
          <Text style={styles.uploadHint}>Only the item name is required. Add the available details now or later.</Text>
          <TextInput
            value={manualName}
            onChangeText={setManualName}
            placeholder="Item name"
            maxLength={120}
            style={styles.manualInput}
          />
          <TextInput
            value={manualDescription}
            onChangeText={setManualDescription}
            placeholder="Description (optional)"
            maxLength={500}
            multiline
            style={[styles.manualInput, styles.manualDescription]}
          />
          <TextInput
            value={manualPrice}
            onChangeText={setManualPrice}
            placeholder="Price (optional)"
            keyboardType="decimal-pad"
            style={styles.manualInput}
          />
          <AppButton
            title="Save draft and continue editing"
            icon="save-outline"
            loading={savingManual}
            disabled={uploading}
            onPress={createManualDraft}
            style={styles.manualSave}
          />
        </Surface>
      )}
      <FlatList
        contentContainerStyle={styles.listContent}
        data={imports}
        keyExtractor={item => item._id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} tintColor={colors.brand} />}
        renderItem={({item}) => (
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => navigation.navigate('MenuImportDetail', {importId: item._id})}
            accessibilityRole="button">
            <Surface style={styles.row}>
              <View style={styles.rowCopy}>
                <Text style={styles.status}>{item.status?.replaceAll('_', ' ') || 'processing'}</Text>
                <Text style={styles.meta}>{item.items?.length || 0} extracted items · {Number(item.progress || 0)}%</Text>
                {!!item.processingMessage && <Text style={styles.meta}>{item.processingMessage}</Text>}
                {!!item.errorMessage && <Text style={styles.error}>{item.errorMessage}</Text>}
              </View>
              <Text style={styles.commitText}>{item.status === 'failed' ? 'Retry' : 'Review'} ›</Text>
            </Surface>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>No imports yet</Text>
            <Text style={styles.empty}>Your uploaded menus and processing status will appear here.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '80%'},
  skeletonActions: {height: 136, marginBottom: spacing.md, width: '100%'},
  skeletonRow: {height: 94, marginBottom: spacing.sm, width: '100%'},
  uploadPanel: {marginBottom: spacing.md},
  uploadTitle: {color: colors.text, fontSize: 16, fontWeight: '800'},
  uploadHint: {color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginTop: spacing.xs},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md},
  uploadButton: {flexGrow: 1, flexBasis: 140},
  manualToggle: {marginTop: spacing.sm},
  manualPanel: {marginBottom: spacing.md},
  manualInput: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 12, borderWidth: 1, color: colors.text, marginTop: spacing.sm, minHeight: 46, paddingHorizontal: spacing.md},
  manualDescription: {minHeight: 72, paddingTop: spacing.sm, textAlignVertical: 'top'},
  manualSave: {marginTop: spacing.sm},
  listContent: {flexGrow: 1, paddingBottom: spacing.xl},
  row: {alignItems: 'center', flexDirection: 'row', marginBottom: spacing.sm},
  rowCopy: {flex: 1, minWidth: 0},
  status: {color: colors.text, fontSize: 14, fontWeight: '800', textTransform: 'capitalize'},
  meta: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.xs},
  commitText: {color: colors.brand, fontSize: 12, fontWeight: '800', marginLeft: spacing.sm},
  error: {color: colors.danger, fontSize: 12, lineHeight: 17, marginTop: spacing.xs},
  emptyWrap: {alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.xxl},
  emptyTitle: {color: colors.text, fontSize: 15, fontWeight: '800'},
  empty: {color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginTop: spacing.xs, textAlign: 'center'},
});
