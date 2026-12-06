import React, {useEffect, useState} from 'react';
import {Alert, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {Asset} from 'react-native-image-picker';
import {useAuth} from '../../auth/AuthContext';
import {vendorStoreApi} from '../../api/vendorApi';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import StateView from '../common/StateView';
import {ImagePickerSheet} from '../../components/ImagePickerSheet';
import {AppButton} from '../../components/ui/AppButton';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

const CATEGORIES = ['cover', 'exterior', 'interior', 'dining', 'food', 'additional'];

type GalleryDraft = {
  key: string;
  _id?: string;
  url?: string;
  legacy?: boolean;
  file?: any;
  category: string;
  altText: string;
  isCover: boolean;
  moderationStatus: string;
  moderationReason: string;
};

const toDrafts = (vendor: any): GalleryDraft[] => {
  const gallery = Array.isArray(vendor?.gallery) ? vendor.gallery : [];
  const entries = gallery.length
    ? gallery
    : vendor?.coverImage
      ? [{url: vendor.coverImage, category: 'cover', isCover: true, legacy: true}]
      : [];
  return entries.map((image: any, index: number) => ({
    key: String(image._id || `legacy-${index}`),
    ...(image._id ? {_id: String(image._id)} : {}),
    ...(image.url ? {url: image.url} : {}),
    legacy: Boolean(image.legacy || !image._id),
    category: image.category || (index === 0 ? 'cover' : 'additional'),
    altText: image.altText || '',
    isCover: Boolean(image.isCover) || (!image._id && index === 0),
    moderationStatus: image.moderationStatus || 'approved',
    moderationReason: image.moderationReason || '',
  }));
};

export default function VendorGalleryScreen({navigation}: any) {
  const {vendor, refreshProfile} = useAuth();
  const [images, setImages] = useState<GalleryDraft[]>(() => toDrafts(vendor));
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [imagePickerTarget, setImagePickerTarget] = useState<
    {mode: 'add'} | {mode: 'replace'; key: string} | null
  >(null);

  useEffect(() => setImages(toDrafts(vendor)), [vendor]);

  const addImages = () => {
    const remaining = Math.min(12, 20 - images.length);
    if (remaining <= 0) {
      Alert.alert('Gallery is full', 'The restaurant gallery can contain up to 20 photos.');
      return;
    }
    setImagePickerTarget({mode: 'add'});
  };

  const selectImages = (assets: Asset[]) => {
    if (assets.some(asset =>
      !asset.uri ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(asset.type || '') ||
      (typeof asset.fileSize === 'number' && asset.fileSize > 8 * 1024 * 1024),
    )) {
      Alert.alert('Unsupported photo', 'Choose JPG, PNG, or WEBP images smaller than 8 MB each.');
      return;
    }
    if (imagePickerTarget?.mode === 'replace') {
      const file = assets[0];
      setImages(current => current.map(image => {
        if (image.key !== imagePickerTarget.key) return image;
        const rest = {...image};
        delete rest._id;
        delete rest.url;
        return {...rest, file, legacy: false, moderationStatus: 'pending', moderationReason: ''};
      }));
      return;
    }
    const remaining = Math.min(12, 20 - images.length);
    if (assets.length > remaining) {
      Alert.alert('Gallery limit reached', `You can add up to ${remaining} more photo${remaining === 1 ? '' : 's'}.`);
      return;
    }
      setImages(current => [
        ...current,
        ...assets.map((file, index) => ({
          key: `new-${Date.now()}-${index}`,
          file,
          category: 'additional',
          altText: '',
          isCover: current.length === 0 && index === 0,
          moderationStatus: 'pending',
          moderationReason: '',
        })),
      ]);
  };

  const setCover = (key: string) => setImages(current =>
    current.map(image => ({...image, isCover: image.key === key})),
  );

  const removeImage = (key: string) => setImages(current => {
    const remaining = current.filter(image => image.key !== key);
    if (remaining.length && !remaining.some(image => image.isCover)) {
      remaining[0] = {...remaining[0], isCover: true};
    }
    return remaining;
  });

  const moveImage = (index: number, offset: -1 | 1) => setImages(current => {
    const target = index + offset;
    if (target < 0 || target >= current.length) return current;
    const reordered = [...current];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    return reordered;
  });

  const save = async () => {
    if (!images.length) {
      Alert.alert('Add a restaurant photo', 'The gallery must contain at least one photo.');
      return;
    }
    if (images.filter(image => image.isCover).length !== 1) {
      Alert.alert('Choose one cover photo', 'Select exactly one primary cover photo.');
      return;
    }
    setSaving(true);
    setUploadProgress(0);
    setError('');
    try {
      const form = new FormData();
      const uploads = images.filter(image => image.file);
      uploads.forEach((image, index) => {
        const file = image.file;
        const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        form.append('images', {
          uri: file.uri,
          type: file.type || 'image/jpeg',
          name: file.fileName || `store-gallery-${index + 1}.${extension}`,
        } as any);
      });
      const uploadIndexes = new Map(uploads.map((image, index) => [image.key, index]));
      form.append('gallery', JSON.stringify(images.map(image => ({
        ...(image._id ? {_id: image._id} : {}),
        ...(image.legacy ? {legacy: true, url: image.url} : {}),
        ...(image.file ? {uploadIndex: uploadIndexes.get(image.key)} : {}),
        category: image.category,
        altText: image.altText.trim(),
        isCover: image.isCover,
      }))));
      await vendorStoreApi.updateGallery(form, setUploadProgress);
      await refreshProfile();
      Alert.alert('Gallery saved', 'Your restaurant photos were submitted for review.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save restaurant photos.');
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  if (!vendor) return <StateView title="Store profile unavailable" />;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader
        title="Restaurant gallery"
        subtitle="Add exterior, dining, interior and food photos. Choose the cover shown to customers."
        icon="images-outline"
        onBack={() => navigation.goBack()}
      />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <AppButton
        title={`Add photos (${images.length}/20)`}
        icon="add"
        variant="secondary"
        disabled={saving || images.length >= 20}
        onPress={addImages}
        style={styles.addButton}
      />
      {images.map((image, index) => {
        const uri = image.file?.uri || resolveOrderItemImage({image: image.url});
        return (
          <Surface key={image.key} style={styles.card}>
            {uri ? <Image source={{uri}} style={styles.photo} resizeMode="cover" /> : <View style={[styles.photo, styles.placeholder]}><Text style={styles.placeholderText}>Photo unavailable</Text></View>}
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{image.isCover ? 'Primary cover' : `Photo ${index + 1}`}</Text>
              <Text style={styles.status}>{image.file ? 'Not uploaded' : image.moderationStatus}</Text>
            </View>
            {!!image.moderationReason && !image.file && <Text style={styles.moderationReason}>Review note: {image.moderationReason}</Text>}
            <View style={styles.chips}>
              {CATEGORIES.map(category => (
                <TouchableOpacity key={category} style={[styles.chip, image.category === category && styles.chipActive]} onPress={() => setImages(current => current.map(entry => entry.key === image.key ? {...entry, category} : entry))}>
                  <Text style={[styles.chipText, image.category === category && styles.chipTextActive]}>{category}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} value={image.altText} onChangeText={value => setImages(current => current.map(entry => entry.key === image.key ? {...entry, altText: value} : entry))} placeholder="Photo description (optional)" maxLength={120} />
            <View style={styles.actions}>
              <TouchableOpacity style={styles.action} disabled={image.isCover} onPress={() => setCover(image.key)}><Text style={styles.actionText}>{image.isCover ? 'Cover selected' : 'Make cover'}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.action} disabled={saving} onPress={() => setImagePickerTarget({mode: 'replace', key: image.key})}><Text style={styles.actionText}>Replace photo</Text></TouchableOpacity>
              <TouchableOpacity style={styles.action} disabled={index === 0} onPress={() => moveImage(index, -1)}><Text style={styles.actionText}>Move up</Text></TouchableOpacity>
              <TouchableOpacity style={styles.action} disabled={index === images.length - 1} onPress={() => moveImage(index, 1)}><Text style={styles.actionText}>Move down</Text></TouchableOpacity>
              <TouchableOpacity style={styles.remove} onPress={() => removeImage(image.key)}><Text style={styles.removeText}>Remove</Text></TouchableOpacity>
            </View>
          </Surface>
        );
      })}
      {!images.length && <Text style={styles.empty}>No restaurant photos have been added.</Text>}
      <AppButton
        title={saving ? `Uploading ${uploadProgress}%…` : 'Save gallery'}
        icon="cloud-upload-outline"
        loading={saving}
        onPress={save}
        style={styles.saveButton}
      />
      <ImagePickerSheet
        visible={Boolean(imagePickerTarget)}
        title={imagePickerTarget?.mode === 'replace' ? 'Replace gallery photo' : 'Add gallery photos'}
        multiple={imagePickerTarget?.mode === 'add'}
        maxSelection={Math.min(12, Math.max(1, 20 - images.length))}
        onClose={() => setImagePickerTarget(null)}
        onSelected={selectImages}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1},
  content: {padding: spacing.md, paddingBottom: spacing.xxl},
  error: {backgroundColor: colors.dangerSoft, borderRadius: radii.sm, color: colors.danger, marginBottom: spacing.sm, padding: spacing.sm},
  addButton: {marginBottom: spacing.sm},
  card: {marginBottom: spacing.sm},
  photo: {backgroundColor: colors.surfaceMuted, borderRadius: radii.md, height: 210, width: '100%'},
  placeholder: {alignItems: 'center', justifyContent: 'center'},
  placeholderText: {color: colors.textSecondary},
  cardHeader: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm},
  cardTitle: {color: colors.text, fontWeight: '900'},
  status: {color: colors.textSecondary, fontSize: 11, textTransform: 'capitalize'},
  moderationReason: {backgroundColor: colors.dangerSoft, borderRadius: radii.sm, color: colors.danger, fontSize: 11, lineHeight: 16, marginTop: spacing.xs, padding: spacing.sm},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginVertical: spacing.sm},
  chip: {backgroundColor: colors.surfaceMuted, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs},
  chipActive: {backgroundColor: colors.brandSoft},
  chipText: {color: colors.textSecondary, fontSize: 10, textTransform: 'capitalize'},
  chipTextActive: {color: colors.brand, fontWeight: '900'},
  input: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.sm, borderWidth: 1, color: colors.text, minHeight: 46, paddingHorizontal: spacing.sm},
  actions: {alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm},
  action: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs},
  actionText: {color: colors.text, fontSize: 11, fontWeight: '800'},
  remove: {paddingHorizontal: spacing.sm, paddingVertical: spacing.sm},
  removeText: {color: colors.danger, fontSize: 11, fontWeight: '800'},
  empty: {backgroundColor: colors.surface, borderRadius: radii.md, color: colors.textSecondary, padding: spacing.xl, textAlign: 'center'},
  saveButton: {marginTop: spacing.sm},
});
