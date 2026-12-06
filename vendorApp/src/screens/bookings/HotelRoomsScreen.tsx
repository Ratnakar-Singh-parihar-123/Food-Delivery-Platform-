import React, {useCallback, useEffect, useState} from 'react';
import {Alert, FlatList, Image, RefreshControl, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View} from 'react-native';
import {Asset} from 'react-native-image-picker';
import {vendorBookingApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import {ImagePickerSheet} from '../../components/ImagePickerSheet';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

const EMPTY = {roomNumber: '', roomType: '', capacity: '2', price: '', advance: '0', checkInTime: '14:00', checkOutTime: '11:00', isAvailable: true, allowPayAtVenue: true};

export default function HotelRoomsScreen() {
  const [rooms, setRooms] = useState<any[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [form, setForm] = useState<any>(EMPTY);
  const [selectedImages, setSelectedImages] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [imagePickerVisible, setImagePickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [result, settlementResult] = await Promise.all([
        vendorBookingApi.rooms(),
        vendorBookingApi.roomSettlements(),
      ]);
      setRooms(result?.rooms || []);
      setSettlements(settlementResult?.settlements || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load room inventory');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {load();}, [load]);

  const openForm = (room?: any) => {
    setEditing(room || null);
    setSelectedImages([]);
    setForm(room ? {
      roomNumber: room.roomNumber || '',
      roomType: room.roomType || '',
      capacity: String(room.capacity ?? 2),
      price: String((room.pricePerNightPaise || 0) / 100),
      advance: String((room.advanceBps || 0) / 100),
      checkInTime: room.checkInTime || '14:00',
      checkOutTime: room.checkOutTime || '11:00',
      isAvailable: room.isAvailable !== false,
      allowPayAtVenue: room.allowPayAtVenue !== false,
    } : EMPTY);
    setFormOpen(true);
  };

  const chooseImages = (assets: Asset[]) => {
    if (assets.some(asset =>
      !asset.uri ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(asset.type || '') ||
      (typeof asset.fileSize === 'number' && asset.fileSize > 8 * 1024 * 1024),
    )) {
      Alert.alert('Unsupported room image', 'Choose JPG, PNG, or WEBP images smaller than 8 MB each.');
      return;
    }
    setSelectedImages(assets);
  };

  const save = async () => {
    const price = Number(form.price);
    const capacity = Number(form.capacity);
    const advance = Number(form.advance);
    if (!form.roomNumber.trim() || !form.roomType.trim() || !Number.isInteger(capacity) || capacity < 1 || capacity > 20 || !Number.isSafeInteger(Math.round(price * 100)) || price < 0 || !Number.isInteger(advance) || advance < 0 || advance > 100) {
      Alert.alert('Check room details', 'Room number, room type, capacity (1–20), price, and advance percentage (0–100) are required.');
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.checkInTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.checkOutTime)) {
      Alert.alert('Check check-in times', 'Use 24-hour HH:mm values.');
      return;
    }
    const body = new FormData();
    body.append('roomNumber', form.roomNumber.trim());
    body.append('roomType', form.roomType.trim());
    body.append('capacity', String(capacity));
    body.append('pricePerNightPaise', String(Math.round(price * 100)));
    body.append('advanceBps', String(advance * 100));
    body.append('checkInTime', form.checkInTime);
    body.append('checkOutTime', form.checkOutTime);
    body.append('isAvailable', String(Boolean(form.isAvailable)));
    body.append('allowPayAtVenue', String(Boolean(form.allowPayAtVenue)));
    selectedImages.forEach((asset, index) => {
      const extension = asset.type === 'image/png' ? 'png' : asset.type === 'image/webp' ? 'webp' : 'jpg';
      body.append('images', {
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || `room-${index + 1}.${extension}`,
      } as any);
    });
    setSaving(true);
    try {
      if (editing) await vendorBookingApi.updateRoom(editing._id, body);
      else await vendorBookingApi.createRoom(body);
      setFormOpen(false);
      await load();
    } catch (err: any) {
      Alert.alert('Unable to save room', err?.message || 'The server rejected this room');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonRoom} />
        <Skeleton style={styles.skeletonRoom} />
      </View>
    );
  }
  if (error && !rooms.length) return <StateView title="Room inventory unavailable" message={error} onAction={load} />;

  return (
    <View style={styles.page}>
      <ScreenHeader
        title="Hotel rooms"
        subtitle="Manage inventory, photos and availability."
        icon="bed-outline"
        right={
          <TouchableOpacity style={styles.addButton} onPress={() => openForm()} accessibilityRole="button">
            <Text style={styles.addText}>Add room</Text>
          </TouchableOpacity>
        }
      />
      {formOpen && (
        <ScrollView style={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.formTitle}>{editing ? 'Edit room' : 'New room'}</Text>
          {!!editing?.images?.length && (
            <View style={styles.imageRow}>
              {editing.images.map((image: string, index: number) => (
                <Image key={`${image}-${index}`} source={{uri: resolveOrderItemImage({image}) || ''}} style={styles.roomImage} />
              ))}
            </View>
          )}
          {selectedImages.length > 0 && (
            <View style={styles.imageRow}>
              {selectedImages.map((asset, index) => <Image key={`new-${index}`} source={{uri: asset.uri}} style={styles.roomImage} />)}
            </View>
          )}
          <AppButton
            title={selectedImages.length ? `Replace images (${selectedImages.length} selected)` : editing?.images?.length ? 'Replace room images' : 'Add room images'}
            icon="camera-outline"
            variant="secondary"
            onPress={() => setImagePickerVisible(true)}
            style={styles.imageButton}
          />
          {(selectedImages.length > 0 || editing?.images?.length > 0) && (
            <Text style={styles.imageHint}>Selecting new images replaces the room's current image set. Leave unchanged to keep existing images.</Text>
          )}
          <AppInput label="Room number" value={form.roomNumber} onChangeText={value => setForm({...form, roomNumber: value})} containerStyle={styles.formField} />
          <AppInput label="Room type" value={form.roomType} onChangeText={value => setForm({...form, roomType: value})} placeholder="e.g. Deluxe" containerStyle={styles.formField} />
          <AppInput label="Guest capacity" value={form.capacity} onChangeText={value => setForm({...form, capacity: value})} keyboardType="number-pad" containerStyle={styles.formField} />
          <AppInput label="Price per night (₹)" value={form.price} onChangeText={value => setForm({...form, price: value})} keyboardType="decimal-pad" containerStyle={styles.formField} />
          <AppInput label="Online advance (%)" value={form.advance} onChangeText={value => setForm({...form, advance: value})} keyboardType="number-pad" containerStyle={styles.formField} />
          <AppInput label="Check-in time (HH:mm)" value={form.checkInTime} onChangeText={value => setForm({...form, checkInTime: value})} containerStyle={styles.formField} />
          <AppInput label="Check-out time (HH:mm)" value={form.checkOutTime} onChangeText={value => setForm({...form, checkOutTime: value})} containerStyle={styles.formField} />
          <View style={styles.switchRow}><Text style={styles.switchLabel}>Available to book</Text><Switch value={Boolean(form.isAvailable)} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setForm({...form, isAvailable: value})} /></View>
          <View style={styles.switchRow}><Text style={styles.switchLabel}>Allow payment at venue</Text><Switch value={Boolean(form.allowPayAtVenue)} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={value => setForm({...form, allowPayAtVenue: value})} /></View>
          <AppButton title="Save room" icon="checkmark" loading={saving} onPress={save} style={styles.save} />
          <TouchableOpacity style={styles.cancel} onPress={() => setFormOpen(false)}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
        </ScrollView>
      )}
      <FlatList
        data={rooms}
        keyExtractor={item => String(item._id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}
        renderItem={({item}) => (
          <TouchableOpacity style={styles.roomCard} onPress={() => openForm(item)} accessibilityRole="button">
            <View style={styles.roomHeader}>
              <View style={{flex: 1}}><Text style={styles.roomTitle}>{item.roomType} · Room {item.roomNumber}</Text><Text style={styles.meta}>Capacity {item.capacity} · ₹{(Number(item.pricePerNightPaise || 0) / 100).toLocaleString('en-IN')} / night</Text></View>
              <Text style={[styles.status, item.isAvailable ? styles.available : styles.unavailable]}>{item.isAvailable ? 'Available' : 'Unavailable'}</Text>
            </View>
            <Text style={styles.meta}>Check-in {item.checkInTime || '—'} · Check-out {item.checkOutTime || '—'} · Advance {Number(item.advanceBps || 0) / 100}%</Text>
            <Text style={styles.editHint}>Tap to edit</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No rooms configured for this hotel.</Text>}
      />
      <SectionHeading title="Online advance settlements" style={styles.settlementHeading} />
      {settlements.length ? settlements.map(settlement => (
        <Surface key={settlement._id} style={styles.roomCard}>
          <View style={styles.roomHeader}>
            <View style={{flex: 1}}>
              <Text style={styles.roomTitle}>{settlement.roomReservationId?.roomType || 'Room reservation'} · {settlement.roomReservationId?.checkInDate || 'Stay date unavailable'}</Text>
              <Text style={styles.meta}>Gross ₹{(Number(settlement.grossAmountPaise || 0) / 100).toLocaleString('en-IN')} · Commission ₹{(Number(settlement.commissionPaise || 0) / 100).toLocaleString('en-IN')}</Text>
              <Text style={styles.meta}>Remaining payable ₹{(Number(settlement.remainingSettlementPaise || 0) / 100).toLocaleString('en-IN')}</Text>
            </View>
            <Text style={[styles.status, settlement.status === 'completed' ? styles.available : styles.unavailable]}>{settlement.status}</Text>
          </View>
        </Surface>
      )) : <Text style={styles.empty}>No online room advances are ready for settlement.</Text>}
      <ImagePickerSheet
        visible={imagePickerVisible}
        title="Room photos"
        multiple
        maxSelection={12}
        onClose={() => setImagePickerVisible(false)}
        onSelected={chooseImages}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 56, marginBottom: spacing.md, width: '80%'},
  skeletonRoom: {height: 115, marginBottom: spacing.sm, width: '100%'},
  addButton: {backgroundColor: colors.brand, borderRadius: radii.md, justifyContent: 'center', minHeight: 42, paddingHorizontal: spacing.sm},
  addText: {color: colors.white, fontSize: 12, fontWeight: '900'},
  form: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, marginBottom: spacing.sm, maxHeight: '65%', padding: spacing.md},
  formTitle: {color: colors.text, fontSize: 17, fontWeight: '900', marginBottom: spacing.sm},
  imageRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm},
  roomImage: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, height: 70, width: 70},
  imageButton: {marginBottom: spacing.xs},
  imageHint: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginBottom: spacing.sm},
  formField: {marginBottom: spacing.sm},
  switchRow: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 48},
  switchLabel: {color: colors.text, flex: 1, fontSize: 13, fontWeight: '700', marginRight: spacing.sm},
  save: {marginTop: spacing.sm},
  cancel: {alignItems: 'center', padding: spacing.md},
  cancelText: {color: colors.textSecondary, fontWeight: '800'},
  roomCard: {marginBottom: spacing.sm},
  roomHeader: {alignItems: 'flex-start', flexDirection: 'row', marginBottom: spacing.xs},
  roomTitle: {color: colors.text, fontSize: 14, fontWeight: '900'},
  meta: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.xs},
  status: {borderRadius: radii.pill, fontSize: 10, fontWeight: '900', overflow: 'hidden', paddingHorizontal: spacing.sm, paddingVertical: 5, textTransform: 'capitalize'},
  available: {backgroundColor: colors.successSoft, color: colors.success},
  unavailable: {backgroundColor: colors.surfaceMuted, color: colors.textSecondary},
  editHint: {color: colors.brand, fontSize: 11, fontWeight: '800', marginTop: spacing.sm},
  empty: {color: colors.textSecondary, padding: spacing.lg, textAlign: 'center'},
  settlementHeading: {marginTop: spacing.md},
});
