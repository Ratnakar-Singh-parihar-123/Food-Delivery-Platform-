import React, {useEffect, useState} from 'react';
import {Alert, Image, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {Asset} from 'react-native-image-picker';
import {vendorMenuApi} from '../../api/vendorApi';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import {ImagePickerSheet} from '../../components/ImagePickerSheet';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

type AddOnDraft = {
  _id?: string;
  name: string;
  price: string;
  required: boolean;
  maxQuantity: string;
  isAvailable: boolean;
};

export default function MenuEditScreen({route, navigation}: any) {
  const {vendorId, item} = route.params;
  const [name, setName] = useState(item?.name || '');
  const [description, setDescription] = useState(item?.description || '');
  const [price, setPrice] = useState(String(item?.price ?? ''));
  const [available, setAvailable] = useState(item?.isAvailable ?? true);
  const [image, setImage] = useState<Asset | null>(null);
  const [imagePickerVisible, setImagePickerVisible] = useState(false);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [categoryError, setCategoryError] = useState('');
  const [categoryId, setCategoryId] = useState(item?.categoryId?._id || item?.categoryId || item?.category?._id || item?.category || '');
  const [preparationTime, setPreparationTime] = useState(String(item?.preparationTime ?? ''));
  const [isVeg, setIsVeg] = useState<'true' | 'false' | ''>(
    typeof item?.isVeg === 'boolean' ? String(item.isVeg) as 'true' | 'false' : '',
  );
  const [addOns, setAddOns] = useState<AddOnDraft[]>(() => (item?.addOns || []).map((addOn: any) => ({
    _id: addOn._id,
    name: addOn.name || '',
    price: String(addOn.price ?? ''),
    required: Boolean(addOn.required),
    maxQuantity: String(addOn.maxQuantity ?? 1),
    isAvailable: addOn.isAvailable !== false,
  })));
  const [birthdayPackage, setBirthdayPackage] = useState({
    enabled: Boolean(item?.birthdayPackage?.enabled),
    allowCustomMessage: Boolean(item?.birthdayPackage?.allowCustomMessage),
    maxCustomMessageLength: String(item?.birthdayPackage?.maxCustomMessageLength ?? 120),
  });

  useEffect(() => {
    vendorMenuApi.categories()
      .then(result => setCategories(result?.categories || result || []))
      .catch((err: any) => setCategoryError(err?.message || 'Unable to load menu categories'));
  }, []);

  const selectImage = (assets: Asset[]) => {
    const selected = assets[0];
    if (!selected?.uri) {
      Alert.alert('Image unavailable', 'Choose another photo and try again.');
      return;
    }
    setImage(selected);
    setRemoveImage(false);
  };

  const save = async () => {
    const parsedPrice = Number(price);
    const parsedPreparationTime = Number(preparationTime);
    const parsedMessageLength = Number(birthdayPackage.maxCustomMessageLength);
    const normalizedAddOns = addOns.map(addOn => ({
      ...addOn,
      name: addOn.name.trim(),
      price: Number(addOn.price),
      maxQuantity: Number(addOn.maxQuantity),
    }));
    const addOnNames = normalizedAddOns.map(addOn => addOn.name.toLocaleLowerCase());
    if (!name.trim() || !categoryId || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      Alert.alert('Invalid item', 'Enter a name, category and valid non-negative price.');
      return;
    }
    if (preparationTime.trim() && (!Number.isInteger(parsedPreparationTime) || parsedPreparationTime < 1 || parsedPreparationTime > 1440)) {
      Alert.alert('Invalid preparation time', 'Enter a whole number of minutes from 1 to 1440.');
      return;
    }
    if (
      normalizedAddOns.length > 30 ||
      normalizedAddOns.some(addOn =>
        !addOn.name ||
        addOn.name.length > 60 ||
        !Number.isFinite(addOn.price) ||
        addOn.price < 0 ||
        !Number.isSafeInteger(Math.round(addOn.price * 100)) ||
        Math.abs(addOn.price * 100 - Math.round(addOn.price * 100)) > 1e-8 ||
        !Number.isInteger(addOn.maxQuantity) ||
        addOn.maxQuantity < 1 ||
        addOn.maxQuantity > 20,
      ) ||
      new Set(addOnNames).size !== addOnNames.length
    ) {
      Alert.alert('Check add-ons', 'Use unique names, prices with up to 2 decimals, and maximum quantities from 1 to 20.');
      return;
    }
    if (!Number.isInteger(parsedMessageLength) || parsedMessageLength < 1 || parsedMessageLength > 300) {
      Alert.alert('Invalid message length', 'Set the custom message limit from 1 to 300 characters.');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.append('name', name.trim());
      form.append('description', description.trim());
      form.append('price', String(parsedPrice));
      form.append('isAvailable', String(available));
      if (preparationTime.trim() || item?._id) {
        form.append('preparationTime', preparationTime.trim() ? String(parsedPreparationTime) : '');
      }
      form.append('isVeg', isVeg);
      if (categoryId) form.append('categoryId', String(categoryId));
      form.append('addOns', JSON.stringify(normalizedAddOns.map(addOn => ({
        ...addOn,
        price: Number(addOn.price),
        maxQuantity: Number(addOn.maxQuantity),
      }))));
      form.append('birthdayPackage', JSON.stringify({
        enabled: birthdayPackage.enabled,
        allowCustomMessage: birthdayPackage.enabled && birthdayPackage.allowCustomMessage,
        maxCustomMessageLength: parsedMessageLength,
      }));
      if (image?.uri) form.append('image', {uri: image.uri, type: image.type || 'image/jpeg', name: image.fileName || 'menu-item.jpg'} as any);
      if (removeImage) form.append('removeImage', 'true');
      if (item?._id) await vendorMenuApi.update(vendorId, item._id, form);
      else await vendorMenuApi.add(vendorId, form);
      navigation.goBack();
    } catch (err: any) {
      Alert.alert('Save failed', err?.message || 'The server rejected this menu item');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    Alert.alert('Delete menu item', 'This item will be deleted after server validation.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Delete', style: 'destructive', onPress: async () => {
        setDeleting(true);
        try {
          await vendorMenuApi.remove(vendorId, item._id);
          navigation.goBack();
        } catch (err: any) {
          Alert.alert('Delete failed', err?.message || 'Unable to delete item');
        } finally {
          setDeleting(false);
        }
      }},
    ]);
  };

  return (
    <ScrollView style={styles.page} keyboardShouldPersistTaps="handled">
      <ScreenHeader
        title={item ? 'Edit menu item' : 'Add menu item'}
        subtitle="Update item details, options and availability."
        icon="fast-food-outline"
        onBack={() => navigation.goBack()}
      />
      <AppInput label="Name" value={name} onChangeText={setName} containerStyle={styles.field} />
      <AppInput
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
        inputStyle={styles.textArea}
        containerStyle={styles.field}
      />
      <AppInput
        label="Price (₹)"
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
        containerStyle={styles.field}
      />
      <AppInput
        label="Preparation time (minutes, optional)"
        value={preparationTime}
        onChangeText={setPreparationTime}
        keyboardType="number-pad"
        containerStyle={styles.field}
      />
      <Text style={styles.label}>Category</Text>
      {!!categoryError && <Text style={styles.error}>{categoryError}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow}>
        {categories.map(category => {
          const id = category._id || category.id;
          return (
            <TouchableOpacity
              key={id}
              style={[styles.categoryChip, String(categoryId) === String(id) && styles.categoryChipActive]}
              onPress={() => setCategoryId(id)}>
              <Text style={[styles.categoryText, String(categoryId) === String(id) && styles.categoryTextActive]}>
                {category.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <Text style={styles.label}>Dietary classification</Text>
      <View style={styles.choiceRow}>
        {([
          {value: '', label: 'Not specified'},
          {value: 'true', label: 'Vegetarian'},
          {value: 'false', label: 'Non-vegetarian'},
        ] as const).map(option => (
          <TouchableOpacity key={option.label} style={[styles.choice, isVeg === option.value && styles.choiceSelected]} onPress={() => setIsVeg(option.value)}>
            <Text style={[styles.choiceText, isVeg === option.value && styles.choiceTextSelected]}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.switchRow}>
        <View>
          <Text style={styles.switchLabel}>Available</Text>
          <Text style={styles.switchHint}>Customers can order this item when enabled.</Text>
        </View>
        <Switch
          value={available}
          trackColor={{false: colors.line, true: colors.brand}}
          thumbColor={colors.white}
          onValueChange={setAvailable}
        />
      </View>
      {image?.uri ? (
        <Image source={{uri: image.uri}} style={styles.previewImage} resizeMode="cover" />
      ) : item?.image && !removeImage ? (
        <Image source={{uri: resolveOrderItemImage({image: item.image}) || ''}} style={styles.previewImage} resizeMode="cover" />
      ) : (
        <View style={[styles.previewImage, styles.imagePlaceholder]}>
          <Ionicons name="image-outline" size={28} color={colors.textTertiary} />
          <Text style={styles.noImageText}>No item photo</Text>
        </View>
      )}
      <AppButton
        title={image ? 'Choose a different image' : 'Choose item image'}
        icon="camera-outline"
        variant="secondary"
        onPress={() => setImagePickerVisible(true)}
        style={styles.imageButton}
      />
      {!!item?.image && !removeImage && <TouchableOpacity style={styles.removeImage} onPress={() => {setRemoveImage(true); setImage(null);}}><Text style={styles.removeImageText}>Remove current image</Text></TouchableOpacity>}
      {removeImage && <TouchableOpacity style={styles.imageButton} onPress={() => setRemoveImage(false)}><Text style={styles.imageText}>Keep current image</Text></TouchableOpacity>}
      <Surface style={styles.card}>
        <View style={styles.sectionHeader}>
          <SectionHeading title="Add-ons" subtitle="Optional customer choices for this item." />
          <TouchableOpacity disabled={addOns.length >= 30} onPress={() => setAddOns(current => [...current, {name: '', price: '', required: false, maxQuantity: '1', isAvailable: true}])}>
            <Text style={styles.addText}>+ Add</Text>
          </TouchableOpacity>
        </View>
        {!addOns.length && <Text style={styles.helper}>No add-ons configured.</Text>}
        {addOns.map((addOn, index) => (
          <View key={addOn._id || `addon-${index}`} style={styles.addOnCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.addOnTitle}>Add-on {index + 1}</Text>
              <TouchableOpacity onPress={() => setAddOns(current => current.filter((_, currentIndex) => currentIndex !== index))}>
                <Text style={styles.removeImageText}>Remove</Text>
              </TouchableOpacity>
            </View>
            <AppInput
              value={addOn.name}
              onChangeText={value => setAddOns(current => current.map((entry, currentIndex) => currentIndex === index ? {...entry, name: value} : entry))}
              placeholder="Add-on name"
              maxLength={60}
              containerStyle={styles.field}
            />
            <View style={styles.inlineFields}>
              <TextInput style={[styles.input, styles.flexInput]} value={addOn.price} onChangeText={value => setAddOns(current => current.map((entry, currentIndex) => currentIndex === index ? {...entry, price: value} : entry))} placeholder="Price (₹)" keyboardType="decimal-pad" />
              <TextInput style={[styles.input, styles.quantityInput]} value={addOn.maxQuantity} onChangeText={value => setAddOns(current => current.map((entry, currentIndex) => currentIndex === index ? {...entry, maxQuantity: value} : entry))} placeholder="Max qty" keyboardType="number-pad" />
            </View>
            <View style={styles.switchRow}><Text style={styles.switchLabel}>Required</Text><Switch value={addOn.required} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setAddOns(current => current.map((entry, currentIndex) => currentIndex === index ? {...entry, required: value} : entry))} /></View>
            <View style={styles.switchRow}><Text style={styles.switchLabel}>Available</Text><Switch value={addOn.isAvailable} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setAddOns(current => current.map((entry, currentIndex) => currentIndex === index ? {...entry, isAvailable: value} : entry))} /></View>
          </View>
        ))}
      </Surface>
      <Surface style={styles.card}>
        <SectionHeading title="Birthday package" subtitle="Apply this item to bakery birthday orders." />
        <View style={styles.switchRow}><Text style={styles.switchLabel}>Offer this item in birthday packages</Text><Switch value={birthdayPackage.enabled} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setBirthdayPackage(current => ({...current, enabled: value}))} /></View>
        {birthdayPackage.enabled && <>
          <View style={styles.switchRow}><Text style={styles.switchLabel}>Allow custom message</Text><Switch value={birthdayPackage.allowCustomMessage} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setBirthdayPackage(current => ({...current, allowCustomMessage: value}))} /></View>
          {birthdayPackage.allowCustomMessage && <>
            <AppInput
              label="Maximum message length"
              value={birthdayPackage.maxCustomMessageLength}
              onChangeText={value => setBirthdayPackage(current => ({...current, maxCustomMessageLength: value}))}
              keyboardType="number-pad"
              containerStyle={styles.field}
            />
          </>}
        </>}
      </Surface>
      <AppButton title="Save item" icon="checkmark" loading={saving} onPress={save} style={styles.save} />
      {!!item && <AppButton title="Delete item" icon="trash-outline" variant="danger" loading={deleting} onPress={remove} style={styles.delete} />}
      <View style={styles.bottomSpace} />
      <ImagePickerSheet
        visible={imagePickerVisible}
        title="Menu item photo"
        onClose={() => setImagePickerVisible(false)}
        onSelected={selectImage}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  field: {marginBottom: spacing.md},
  label: {color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: spacing.xs, marginTop: spacing.sm},
  input: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, color: colors.text, height: 50, paddingHorizontal: spacing.md},
  textArea: {height: 100, paddingTop: spacing.md, textAlignVertical: 'top'},
  categoryRow: {maxHeight: 44},
  categoryChip: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, height: 40, justifyContent: 'center', marginRight: spacing.xs, paddingHorizontal: spacing.md},
  categoryChipActive: {backgroundColor: colors.brand, borderColor: colors.brand},
  categoryText: {color: colors.textSecondary, fontWeight: '700'},
  categoryTextActive: {color: colors.white},
  switchRow: {alignItems: 'center', backgroundColor: colors.surfaceMuted, borderRadius: radii.md, flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm, minHeight: 56, paddingHorizontal: spacing.md, paddingVertical: spacing.xs},
  switchLabel: {color: colors.text, flex: 1, fontSize: 13, fontWeight: '800', marginRight: spacing.sm},
  switchHint: {color: colors.textSecondary, fontSize: 11, marginTop: 2},
  imageButton: {marginTop: spacing.sm},
  imageText: {color: colors.brand, fontWeight: '800'},
  error: {color: colors.danger, fontSize: 12, marginBottom: spacing.sm},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  choice: {borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  choiceSelected: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  choiceText: {color: colors.textSecondary, fontSize: 12, fontWeight: '700'},
  choiceTextSelected: {color: colors.brand},
  previewImage: {backgroundColor: colors.surfaceMuted, borderRadius: radii.lg, height: 140, marginTop: spacing.md, width: 140},
  imagePlaceholder: {alignItems: 'center', justifyContent: 'center'},
  noImageText: {color: colors.textTertiary, fontSize: 11, fontWeight: '600', marginTop: spacing.xs},
  removeImage: {alignSelf: 'flex-start', paddingVertical: spacing.sm},
  removeImageText: {color: colors.danger, fontSize: 12, fontWeight: '800'},
  card: {marginTop: spacing.md},
  sectionHeader: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm},
  addText: {color: colors.brand, fontWeight: '900'},
  helper: {color: colors.textSecondary, fontSize: 12},
  addOnCard: {backgroundColor: colors.surfaceMuted, borderRadius: radii.md, marginTop: spacing.sm, padding: spacing.sm},
  addOnTitle: {color: colors.text, fontWeight: '800'},
  inlineFields: {flexDirection: 'row', gap: spacing.sm},
  flexInput: {flex: 1},
  quantityInput: {width: 95},
  save: {marginTop: spacing.md},
  delete: {marginTop: spacing.sm},
  bottomSpace: {height: spacing.xxl},
});
