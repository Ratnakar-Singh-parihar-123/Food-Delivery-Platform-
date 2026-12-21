import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Image, PermissionsAndroid, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import Geolocation from 'react-native-geolocation-service';
import {Asset} from 'react-native-image-picker';
import {useAuth} from '../../auth/AuthContext';
import {vendorAuthApi, vendorStoreApi, vendorApi, vendorServiceAreaApi} from '../../api/vendorApi';
import {removeVendorPushToken} from '../../services/realtime';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import {ImagePickerSheet} from '../../components/ImagePickerSheet';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const BUSINESS_TYPES = ['restaurant', 'dhaba', 'bakery', 'cafe', 'hotel', 'tiffin_center', 'sweet_shop', 'fast_food', 'cloud_kitchen', 'other'];
const FOOD_TYPES = ['veg_non_veg', 'pure_veg', 'non_veg'];

function Field({label, value, onChangeText, ...props}: any) {
  return (
    <AppInput
      label={label}
      value={value}
      onChangeText={onChangeText}
      inputStyle={styles.input}
      containerStyle={styles.fieldWrap}
      placeholder={label}
      {...props}
    />
  );
}

function ActionButton({title, onPress, disabled = false, secondary = false}: any) {
  return (
    <AppButton
      title={title}
      onPress={onPress}
      disabled={disabled}
      variant={secondary ? 'secondary' : 'primary'}
      style={styles.button}
    />
  );
}

export default function ProfileScreen({navigation}: any) {
  const {vendor, refreshProfile, logout, replaceToken} = useAuth();
  const [online, setOnline] = useState(Boolean(vendor?.isOnline));
  const [saving, setSaving] = useState('');
  const [coordinates, setCoordinates] = useState<{latitude: number; longitude: number} | null>(null);
  const [ownerFirstName, setOwnerFirstName] = useState(vendor?.ownerFirstName || '');
  const [ownerLastName, setOwnerLastName] = useState(vendor?.ownerLastName || '');
  const [phone, setPhone] = useState(vendor?.phone || '');
  const [businessName, setBusinessName] = useState(vendor?.businessName || '');
  const [businessType, setBusinessType] = useState(vendor?.businessType || 'restaurant');
  const [foodType, setFoodType] = useState(vendor?.foodType || 'veg_non_veg');
  const [gstNumber, setGstNumber] = useState(vendor?.gstNumber || '');
  const [panNumber, setPanNumber] = useState(vendor?.panNumber || '');
  const [description, setDescription] = useState(vendor?.description || '');
  const [minimumOrderAmount, setMinimumOrderAmount] = useState(String(vendor?.minimumOrderAmount ?? ''));
  const [averagePreparationTime, setAveragePreparationTime] = useState(String(vendor?.averagePreparationTime ?? ''));
  const [address, setAddress] = useState(vendor?.address || {});
  const [timings, setTimings] = useState<any[]>([]);
  const [showBankForm, setShowBankForm] = useState(false);
  const [bank, setBank] = useState({accountHolderName: '', accountNumber: '', ifscCode: '', bankName: '', branchName: '', upiId: ''});
  const [password, setPassword] = useState({currentPassword: '', newPassword: '', confirmPassword: ''});
  const [imageUploading, setImageUploading] = useState(false);
  const [imagePickerVisible, setImagePickerVisible] = useState(false);
  const [profileImageDraft, setProfileImageDraft] = useState<Asset | null>(null);
  const [serviceAreaRequests, setServiceAreaRequests] = useState<any[]>([]);
  const [activeServiceAreas, setActiveServiceAreas] = useState<any[]>([]);
  const [serviceAreaLoading, setServiceAreaLoading] = useState(false);
  const [serviceAreaError, setServiceAreaError] = useState('');
  const [serviceAreaForm, setServiceAreaForm] = useState({
    name: '',
    radiusMetres: '5000',
    pinCodes: '',
    localities: '',
  });

  useEffect(() => {
    setOnline(Boolean(vendor?.isOnline));
    setOwnerFirstName(vendor?.ownerFirstName || '');
    setOwnerLastName(vendor?.ownerLastName || '');
    setPhone(vendor?.phone || '');
    setBusinessName(vendor?.businessName || '');
    setBusinessType(vendor?.businessType || 'restaurant');
    setFoodType(vendor?.foodType || 'veg_non_veg');
    setGstNumber(vendor?.gstNumber || '');
    setPanNumber(vendor?.panNumber || '');
    setDescription(vendor?.description || '');
    setMinimumOrderAmount(String(vendor?.minimumOrderAmount ?? ''));
    setAveragePreparationTime(String(vendor?.averagePreparationTime ?? ''));
    setAddress(vendor?.address || {});
    const storedCoordinates = vendor?.address?.location?.coordinates;
    setCoordinates(Array.isArray(storedCoordinates) && storedCoordinates.length === 2
      ? {longitude: Number(storedCoordinates[0]), latitude: Number(storedCoordinates[1])}
      : null);
    const storedTimings = Array.isArray(vendor?.timings) ? vendor.timings : [];
    setTimings(DAYS.map(day => ({
      day,
      openTime: storedTimings.find((item: any) => item.day === day)?.openTime || '09:00',
      closeTime: storedTimings.find((item: any) => item.day === day)?.closeTime || '22:00',
      isClosed: Boolean(storedTimings.find((item: any) => item.day === day)?.isClosed),
    })));
  }, [vendor]);

  const loadServiceAreaRequests = useCallback(async () => {
    setServiceAreaLoading(true);
    setServiceAreaError('');
    try {
      const result = await vendorServiceAreaApi.list();
      setServiceAreaRequests(result?.requests || []);
      setActiveServiceAreas(result?.activeServiceAreas || []);
    } catch (error: any) {
      setServiceAreaError(error?.message || 'Unable to load service-area requests.');
    } finally {
      setServiceAreaLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServiceAreaRequests();
  }, [loadServiceAreaRequests]);

  const submitServiceAreaRequest = async () => {
    const radiusMetres = Number(serviceAreaForm.radiusMetres);
    if (!serviceAreaForm.name.trim()) {
      Alert.alert('Service area name required', 'Enter a name for this coverage area.');
      return;
    }
    if (!Number.isSafeInteger(radiusMetres) || radiusMetres < 100 || radiusMetres > 50000) {
      Alert.alert('Invalid radius', 'Radius must be between 100 metres and 50 kilometres.');
      return;
    }
    if (!coordinates) {
      Alert.alert('Business location required', 'Save your business coordinates before submitting a request.');
      return;
    }
    try {
      await vendorServiceAreaApi.submit({
        name: serviceAreaForm.name.trim(),
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        radiusMetres,
        pinCodes: serviceAreaForm.pinCodes
          .split(',')
          .map((value: string) => value.trim())
          .filter(Boolean),
        localities: serviceAreaForm.localities
          .split(',')
          .map((value: string) => value.trim())
          .filter(Boolean),
      });
      setServiceAreaForm({name: '', radiusMetres: '5000', pinCodes: '', localities: ''});
      Alert.alert('Request submitted', 'Your service-area request is pending Admin review.');
      await loadServiceAreaRequests();
    } catch (error: any) {
      Alert.alert('Unable to submit', error?.message || 'The server rejected this request.');
    }
  };

  const runSave = async (key: string, operation: () => Promise<unknown>) => {
    setSaving(key);
    try {
      await operation();
      await refreshProfile();
      Alert.alert('Saved', 'Your changes were saved.');
    } catch (err: any) {
      Alert.alert('Unable to save', err?.message || 'The server rejected this change');
    } finally {
      setSaving('');
    }
  };

  const toggleOnline = async (value: boolean) => {
    const previous = online;
    setOnline(value);
    try {
      await vendorApi.patch('/vendors/online/status', {isOnline: value});
      await refreshProfile();
    } catch (err: any) {
      setOnline(previous);
      Alert.alert('Unable to update store', err?.message || 'The server rejected this change');
    }
  };

  const saveTimings = () => {
    const valid = timings.every(item =>
      item.isClosed ||
      (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.openTime) &&
        /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.closeTime)),
    );
    if (!valid) {
      Alert.alert('Check opening hours', 'Use 24-hour HH:mm values for each open day.');
      return;
    }
    runSave('timings', () => vendorStoreApi.updateTimings(timings));
  };

  const detectLocation = async () => {
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, {
          title: 'Use store location',
          message: 'FoodMitra Vendor uses your location to update the store address.',
          buttonPositive: 'Allow',
          buttonNegative: 'Cancel',
        });
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('Location permission needed', 'Allow location access to detect your store address.');
          return;
        }
      } else {
        const permission = await Geolocation.requestAuthorization('whenInUse');
        if (permission !== 'granted') {
          Alert.alert('Location permission needed', 'Allow location access to detect your store address.');
          return;
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please check location permissions in Settings.';
      Alert.alert('Unable to request location permission', message);
      return;
    }

    setSaving('location');
    Geolocation.getCurrentPosition(async position => {
      const nextCoordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      try {
        const resolvedAddress = await vendorStoreApi.reverseGeocode(
          nextCoordinates.latitude,
          nextCoordinates.longitude,
        );
        setCoordinates(nextCoordinates);
        setAddress((current: any) => ({...current, ...(resolvedAddress?.address || resolvedAddress || {})}));
        await refreshProfile();
        Alert.alert('Location updated', 'The detected coordinates were saved to your store profile.');
      } catch (err: any) {
        Alert.alert('Unable to resolve location', err?.message || 'The server could not update the store location.');
      } finally {
        setSaving('');
      }
    }, error => {
      setSaving('');
      Alert.alert('Unable to detect location', error.message || 'Check location services and try again.');
    }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 10000});
  };

  const selectProfileImage = (assets: Asset[]) => {
    const asset = assets[0];
    if (!asset?.uri) {
      Alert.alert('Image unavailable', 'Choose another photo and try again.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(asset.type || '') ||
      (typeof asset.fileSize === 'number' && asset.fileSize > 5 * 1024 * 1024)) {
      Alert.alert('Unsupported profile image', 'Choose a JPG, PNG, or WEBP image smaller than 5 MB.');
      return;
    }
    setProfileImageDraft(asset);
  };

  const uploadProfileImage = async () => {
    if (!profileImageDraft?.uri) return;
    const asset = profileImageDraft;
    const form = new FormData();
    const extension = asset.type === 'image/png' ? 'png' : asset.type === 'image/webp' ? 'webp' : 'jpg';
    form.append('profileImage', {
      uri: asset.uri,
      type: asset.type || 'image/jpeg',
      name: asset.fileName || `vendor-profile.${extension}`,
    } as any);
    setImageUploading(true);
    try {
      await vendorStoreApi.updateProfileImage(form);
      await refreshProfile();
      setProfileImageDraft(null);
      Alert.alert('Profile image updated', 'Your store logo was saved.');
    } catch (err: any) {
      Alert.alert('Unable to upload image', err?.message || 'The server rejected this image.');
    } finally {
      setImageUploading(false);
    }
  };

  const saveBank = () => {
    Alert.alert(
      'Submit settlement account?',
      'Submitting updated bank details sends them for verification and resets the current linked-account verification state.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Submit for verification', onPress: () => runSave('bank', () => vendorStoreApi.updateBank(bank))},
      ],
    );
  };

  const changePassword = () => {
    if (password.newPassword !== password.confirmPassword) {
      Alert.alert('Passwords do not match', 'Re-enter the same new password in both fields.');
      return;
    }
    if (password.newPassword.length < 8) {
      Alert.alert('Password too short', 'Use at least 8 characters.');
      return;
    }
    setSaving('password');
    vendorStoreApi.updatePassword({
      currentPassword: password.currentPassword,
      newPassword: password.newPassword,
      confirmPassword: password.confirmPassword,
    }).then(async (result: any) => {
      if (result?.token) await replaceToken(result.token);
      await refreshProfile();
      setPassword({currentPassword: '', newPassword: '', confirmPassword: ''});
      Alert.alert('Password updated', 'Your password was changed and the other vendor sessions were revoked.');
    }).catch((err: any) => {
      Alert.alert('Unable to change password', err?.message || 'The server rejected this change');
    }).finally(() => setSaving(''));
  };

  const revokeOtherSessions = () => Alert.alert(
    'Sign out other devices?',
    'This revokes your other vendor sessions but keeps this app signed in.',
    [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Revoke other sessions', style: 'destructive', onPress: async () => {
        setSaving('sessions');
        try {
          const result = await vendorAuthApi.revokeOtherSessions();
          Alert.alert('Sessions revoked', `${result?.revokedCount || 0} other session(s) were revoked.`);
        } catch (err: any) {
          Alert.alert('Unable to revoke sessions', err?.message || 'The server rejected this request');
        } finally {
          setSaving('');
        }
      }},
    ],
  );

  const revokeAllSessions = () => Alert.alert(
    'Sign out all devices?',
    'This revokes every vendor session, including this app. You will need to sign in again.',
    [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Revoke all sessions', style: 'destructive', onPress: async () => {
        setSaving('sessions');
        try {
          const result = await vendorAuthApi.revokeAllSessions();
          Alert.alert('All sessions revoked', `${result?.revokedCount || 0} session(s) were revoked. Sign in again to continue.`);
          await logout();
        } catch (err: any) {
          Alert.alert('Unable to revoke sessions', err?.message || 'The server rejected this request');
        } finally {
          setSaving('');
        }
      }},
    ],
  );

  const signOut = async () => {
    setSaving('logout');
    try {
      await removeVendorPushToken();
    } catch (err: any) {
      Alert.alert('Push token could not be removed', err?.message || 'The server may continue sending notifications to this device.');
    }
    try {
      await vendorAuthApi.logout();
    } catch (err: any) {
      Alert.alert('Remote logout could not be confirmed', err?.message || 'The local session will still be cleared.');
    } finally {
      await logout();
      setSaving('');
    }
  };

  const updateTiming = (day: string, patch: Record<string, unknown>) => {
    setTimings(current => current.map(item => item.day === day ? {...item, ...patch} : item));
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader
        title="Store profile"
        subtitle="Business details, store settings and account security."
        icon="person-circle-outline"
        onBack={() => navigation.goBack()}
      />
      <Surface style={styles.header}>
        {profileImageDraft?.uri ? (
          <Image source={{uri: profileImageDraft.uri}} style={styles.avatarImage} />
        ) : vendor?.profileImage ? (
          <Image source={{uri: resolveOrderItemImage({image: vendor.profileImage}) || ''}} style={styles.avatarImage} />
        ) : (
          <View style={styles.avatar}><Icon name="storefront-outline" size={30} color={colors.white} /></View>
        )}
        <Text style={styles.name}>{vendor?.businessName || 'FoodMitra Vendor'}</Text>
        <Text style={styles.email}>{vendor?.email}</Text>
        <AppButton
          title={profileImageDraft ? 'Choose another photo' : 'Choose store logo'}
          icon="camera-outline"
          variant="secondary"
          disabled={imageUploading}
          onPress={() => setImagePickerVisible(true)}
          style={styles.imageAction}
        />
        {profileImageDraft ? (
          <View style={styles.imageDraftActions}>
            <AppButton
              title="Save store logo"
              icon="cloud-upload-outline"
              loading={imageUploading}
              onPress={uploadProfileImage}
              style={styles.imageDraftButton}
            />
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setProfileImageDraft(null)}
              style={styles.discardImage}>
              <Text style={styles.discardImageText}>Discard</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <TouchableOpacity
          style={styles.galleryAction}
          onPress={() => navigation.navigate('VendorGallery')}
          accessibilityRole="button">
          <Text style={styles.imageActionText}>Manage restaurant gallery</Text>
        </TouchableOpacity>
        {Number(vendor?.totalRatings) > 0 ? (
          <View style={styles.rating}>
            <Icon name="star" size={15} color={colors.warning} />
            <Text style={styles.ratingText}>
              {Number(vendor?.rating || 0).toFixed(1)} · {vendor.totalRatings} ratings
            </Text>
          </View>
        ) : null}
      </Surface>
      <Surface style={styles.card}>
        <View style={styles.switchRow}>
          <View style={{flex: 1}}><Text style={styles.rowTitle}>Store availability</Text><Text style={styles.rowMeta}>{online ? 'Accepting orders' : 'Currently offline'}</Text></View>
          <Switch value={online} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={toggleOnline} accessibilityLabel="Store availability" />
        </View>
        <View style={styles.divider} />
        <Text style={styles.rowTitle}>Approval status</Text>
        <Text style={styles.rowMeta}>{vendor?.approvalStatus || 'Unknown'}</Text>
      </Surface>

      <SectionHeading title="Owner and business" />
      <Surface style={styles.card}>
        <Field label="Owner first name" value={ownerFirstName} onChangeText={setOwnerFirstName} />
        <Field label="Owner last name" value={ownerLastName} onChangeText={setOwnerLastName} />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <ActionButton title={saving === 'profile' ? 'Saving…' : 'Save owner profile'} disabled={Boolean(saving)} onPress={() => runSave('profile', () => vendorStoreApi.updateProfile({ownerFirstName, ownerLastName, phone}))} />
        <View style={styles.divider} />
        <Field label="Business name" value={businessName} onChangeText={setBusinessName} />
        <Text style={styles.label}>Business type</Text>
        <View style={styles.choiceRow}>
          {BUSINESS_TYPES.map(value => (
            <TouchableOpacity key={value} style={[styles.choice, businessType === value && styles.choiceActive]} onPress={() => setBusinessType(value)}>
              <Text style={[styles.choiceText, businessType === value && styles.choiceTextActive]}>{value.replaceAll('_', ' ')}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.label}>Food type</Text>
        <View style={styles.choiceRow}>
          {FOOD_TYPES.map(value => (
            <TouchableOpacity key={value} style={[styles.choice, foodType === value && styles.choiceActive]} onPress={() => setFoodType(value)}>
              <Text style={[styles.choiceText, foodType === value && styles.choiceTextActive]}>{value.replaceAll('_', ' ')}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Field label="Business description" value={description} onChangeText={setDescription} multiline />
        <Field label="GST number" value={gstNumber} onChangeText={setGstNumber} autoCapitalize="characters" />
        <Field label="PAN number" value={panNumber} onChangeText={(value: string) => setPanNumber(value.toUpperCase())} autoCapitalize="characters" maxLength={10} />
        <Field label="Minimum order amount (₹)" value={minimumOrderAmount} onChangeText={setMinimumOrderAmount} keyboardType="decimal-pad" />
        <Field label="Average preparation time (minutes)" value={averagePreparationTime} onChangeText={setAveragePreparationTime} keyboardType="number-pad" />
        <ActionButton title={saving === 'business' ? 'Saving…' : 'Save business details'} disabled={Boolean(saving)} onPress={() => runSave('business', () => vendorStoreApi.updateBusiness({
          businessName,
          businessType,
          foodType,
          description,
          gstNumber,
          panNumber,
          minimumOrderAmount: Number(minimumOrderAmount || 0),
          averagePreparationTime: Number(averagePreparationTime || 0),
        }))} />
      </Surface>

      <SectionHeading title="Store address" />
      <Surface style={styles.card}>
        <Field label="Address" value={address.addressLine || ''} onChangeText={(value: string) => setAddress({...address, addressLine: value})} />
        <Field label="Landmark" value={address.landmark || ''} onChangeText={(value: string) => setAddress({...address, landmark: value})} />
        <Field label="Locality" value={address.locality || ''} onChangeText={(value: string) => setAddress({...address, locality: value})} />
        <Field label="City" value={address.city || ''} onChangeText={(value: string) => setAddress({...address, city: value})} />
        <Field label="State" value={address.state || ''} onChangeText={(value: string) => setAddress({...address, state: value})} />
        <Field label="Postal code" value={address.pincode || address.postalCode || ''} onChangeText={(value: string) => setAddress({...address, pincode: value})} keyboardType="number-pad" />
        <Text style={styles.location}>Coordinates: {coordinates ? `${coordinates.latitude}, ${coordinates.longitude}` : 'Not set'}</Text>
        <ActionButton title={saving === 'location' ? 'Detecting location…' : 'Use current GPS location'} secondary disabled={Boolean(saving)} onPress={detectLocation} />
        <ActionButton title={saving === 'address' ? 'Saving…' : 'Save address'} disabled={Boolean(saving)} onPress={() => runSave('address', () => vendorStoreApi.updateAddress({
          addressLine: address.addressLine || '',
          landmark: address.landmark || '',
          locality: address.locality || '',
          city: address.city || '',
          state: address.state || '',
          pincode: address.pincode || address.postalCode || '',
          ...(coordinates ? {latitude: coordinates.latitude, longitude: coordinates.longitude} : {}),
        }))} />
      </Surface>

      <SectionHeading title="Service areas" />
      <Surface style={styles.card}>
        <Text style={styles.note}>Coverage radius determines address eligibility, not the actual road distance or delivery fee. Approved coverage is centered on your saved business location; Admin restrictions always take priority.</Text>
        <Text style={styles.rowTitle}>Current approved coverage</Text>
        {activeServiceAreas.length ? activeServiceAreas.map((area: any) => (
          <View key={area._id} style={styles.requestRow}>
            <View style={{flex: 1}}>
              <Text style={styles.rowTitle}>{area.name}</Text>
              <Text style={styles.rowMeta}>
                Maximum coverage: {(Number(area.radius || 0) / 1000).toFixed(1)} km
              </Text>
            </View>
          </View>
        )) : (
          <Text style={styles.emptyText}>No approved vendor-specific coverage. An active Admin service area may still apply.</Text>
        )}
        <Field label="Area name" value={serviceAreaForm.name} onChangeText={(value: string) => setServiceAreaForm({...serviceAreaForm, name: value})} />
        <Field label="Radius metres" value={serviceAreaForm.radiusMetres} onChangeText={(value: string) => setServiceAreaForm({...serviceAreaForm, radiusMetres: value.replace(/\D/g, '')})} keyboardType="number-pad" />
        <Field label="PIN codes (comma separated)" value={serviceAreaForm.pinCodes} onChangeText={(value: string) => setServiceAreaForm({...serviceAreaForm, pinCodes: value})} keyboardType="number-pad" />
        <Field label="Localities (comma separated)" value={serviceAreaForm.localities} onChangeText={(value: string) => setServiceAreaForm({...serviceAreaForm, localities: value})} />
        <ActionButton title="Submit for Admin review" onPress={submitServiceAreaRequest} />
        {serviceAreaLoading ? (
          <ActivityIndicator style={{marginTop: spacing.md}} color={colors.brand} />
        ) : serviceAreaError ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>{serviceAreaError}</Text>
            <TouchableOpacity onPress={loadServiceAreaRequests}><Text style={styles.linkText}>Retry</Text></TouchableOpacity>
          </View>
        ) : serviceAreaRequests.length ? (
          <View style={styles.requestList}>
            {serviceAreaRequests.map((request: any) => (
              <View key={request._id} style={styles.requestRow}>
                <View style={{flex: 1}}>
                  <Text style={styles.rowTitle}>{request.name}</Text>
                  <Text style={styles.rowMeta}>{(Number(request.radiusMetres || 0) / 1000).toFixed(1)} km · {request.status}</Text>
                  {request.status === 'rejected' && !!request.rejectionReason ? (
                    <Text style={[styles.rowMeta, {color: colors.danger}]}>Reason: {request.rejectionReason}</Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyText}>No service-area requests submitted yet.</Text>
        )}
      </Surface>

      <SectionHeading title="Opening hours" />
      <Surface style={styles.card}>
        {timings.map(item => (
          <View key={item.day} style={styles.timingRow}>
            <View style={styles.dayLine}>
              <Text style={styles.day}>{item.day.slice(0, 3).toUpperCase()}</Text>
              <Switch value={!item.isClosed} trackColor={{false: colors.line, true: colors.brand}} thumbColor={colors.white} onValueChange={open => updateTiming(item.day, {isClosed: !open})} accessibilityLabel={`${item.day} open`} />
            </View>
            {item.isClosed ? <Text style={styles.closed}>Closed</Text> : (
              <View style={styles.timeFields}>
                <TextInput style={styles.timeInput} value={item.openTime} onChangeText={value => updateTiming(item.day, {openTime: value})} accessibilityLabel={`${item.day} opening time`} />
                <Text style={styles.timeDash}>–</Text>
                <TextInput style={styles.timeInput} value={item.closeTime} onChangeText={value => updateTiming(item.day, {closeTime: value})} accessibilityLabel={`${item.day} closing time`} />
              </View>
            )}
          </View>
        ))}
        <ActionButton title={saving === 'timings' ? 'Saving…' : 'Save opening hours'} disabled={Boolean(saving)} onPress={saveTimings} />
      </Surface>

      <SectionHeading title="Settlement account" />
      <Surface style={styles.card}>
        <Text style={styles.rowTitle}>{vendor?.bankDetails?.bankName || 'Bank account'}</Text>
        <Text style={styles.rowMeta}>Account ending {vendor?.bankDetails?.accountNumber || '—'} · {vendor?.bankDetails?.verificationStatus || 'not submitted'}</Text>
        <Text style={styles.note}>Saving new bank details triggers server-side verification and can temporarily disable linked settlements.</Text>
        <ActionButton title={showBankForm ? 'Hide account form' : 'Update settlement account'} secondary onPress={() => setShowBankForm(!showBankForm)} />
        {showBankForm && (
          <View style={{marginTop: 12}}>
            <Field label="Account holder name" value={bank.accountHolderName} onChangeText={(value: string) => setBank({...bank, accountHolderName: value})} />
            <Field label="Account number" value={bank.accountNumber} onChangeText={(value: string) => setBank({...bank, accountNumber: value})} keyboardType="number-pad" secureTextEntry />
            <Field label="IFSC code" value={bank.ifscCode} onChangeText={(value: string) => setBank({...bank, ifscCode: value.toUpperCase()})} autoCapitalize="characters" />
            <Field label="Bank name" value={bank.bankName} onChangeText={(value: string) => setBank({...bank, bankName: value})} />
            <Field label="Branch name" value={bank.branchName} onChangeText={(value: string) => setBank({...bank, branchName: value})} />
            <Field label="UPI ID (optional)" value={bank.upiId} onChangeText={(value: string) => setBank({...bank, upiId: value})} autoCapitalize="none" />
            <ActionButton title={saving === 'bank' ? 'Submitting…' : 'Submit for verification'} disabled={Boolean(saving) || !bank.accountHolderName || !bank.accountNumber || !bank.ifscCode} onPress={saveBank} />
          </View>
        )}
      </Surface>

      <SectionHeading title="Security" />
      <Surface style={styles.card}>
        <ActionButton title={saving === 'sessions' ? 'Revoking…' : 'Sign out other devices'} disabled={Boolean(saving)} secondary onPress={revokeOtherSessions} />
        <ActionButton title={saving === 'sessions' ? 'Revoking…' : 'Sign out all devices'} disabled={Boolean(saving)} secondary onPress={revokeAllSessions} />
        <View style={styles.divider} />
        <Field label="Current password" value={password.currentPassword} onChangeText={(value: string) => setPassword({...password, currentPassword: value})} secureTextEntry />
        <Field label="New password" value={password.newPassword} onChangeText={(value: string) => setPassword({...password, newPassword: value})} secureTextEntry />
        <Field label="Confirm new password" value={password.confirmPassword} onChangeText={(value: string) => setPassword({...password, confirmPassword: value})} secureTextEntry />
        <ActionButton title={saving === 'password' ? 'Updating…' : 'Change password'} disabled={Boolean(saving) || !password.currentPassword || !password.newPassword} onPress={changePassword} />
      </Surface>
      <ActionButton title={saving === 'logout' ? 'Signing out…' : 'Log out'} disabled={Boolean(saving)} onPress={signOut} />
      {saving ? <ActivityIndicator style={styles.activity} color={colors.brand} /> : null}
      <ImagePickerSheet
        visible={imagePickerVisible}
        title="Store logo"
        onClose={() => setImagePickerVisible(false)}
        onSelected={selectProfileImage}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1},
  content: {alignSelf: 'center', maxWidth: 760, padding: spacing.md, paddingBottom: spacing.xxl, width: '100%'},
  header: {alignItems: 'center', marginBottom: spacing.sm},
  avatar: {alignItems: 'center', backgroundColor: colors.brand, borderRadius: radii.xl, height: 76, justifyContent: 'center', width: 76},
  avatarImage: {backgroundColor: colors.surfaceMuted, borderRadius: radii.xl, height: 76, width: 76},
  imageAction: {alignSelf: 'stretch', marginTop: spacing.sm},
  galleryAction: {alignItems: 'center', alignSelf: 'stretch', backgroundColor: colors.surfaceMuted, borderRadius: radii.md, justifyContent: 'center', marginTop: spacing.xs, minHeight: 44},
  imageActionText: {color: colors.brand, fontSize: 12, fontWeight: '800'},
  name: {color: colors.text, fontSize: 20, fontWeight: '900', marginTop: spacing.sm, textAlign: 'center'},
  email: {color: colors.textSecondary, marginTop: spacing.xxs},
  rating: {alignItems: 'center', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm},
  ratingText: {color: colors.textSecondary, fontSize: 12, fontWeight: '700'},
  imageDraftActions: {alignSelf: 'stretch', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs},
  imageDraftButton: {flex: 1},
  discardImage: {alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm},
  discardImageText: {color: colors.danger, fontSize: 12, fontWeight: '800'},
  card: {marginBottom: spacing.sm},
  switchRow: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between'},
  rowTitle: {color: colors.text, fontWeight: '900'},
  rowMeta: {color: colors.textSecondary, marginTop: 4, textTransform: 'capitalize'},
  divider: {backgroundColor: colors.line, height: StyleSheet.hairlineWidth, marginVertical: spacing.md},
  fieldWrap: {marginBottom: spacing.sm},
  label: {color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: spacing.xs, marginTop: spacing.xs},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm},
  choice: {borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs},
  choiceActive: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  choiceText: {color: colors.textSecondary, fontSize: 11, textTransform: 'capitalize'},
  choiceTextActive: {color: colors.brand, fontWeight: '900'},
  input: {minHeight: 44, paddingVertical: spacing.sm},
  button: {marginTop: spacing.xs},
  location: {color: colors.textSecondary, fontSize: 12, marginBottom: spacing.sm},
  note: {color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginBottom: spacing.xs, marginTop: spacing.sm},
  timingRow: {alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm},
  dayLine: {alignItems: 'center', flexDirection: 'row', gap: spacing.xs, width: 110},
  day: {color: colors.text, fontWeight: '900', width: 35},
  timeFields: {alignItems: 'center', flexDirection: 'row', gap: spacing.xs},
  timeInput: {backgroundColor: colors.surfaceMuted, borderColor: colors.line, borderRadius: radii.sm, borderWidth: 1, color: colors.text, minHeight: 40, textAlign: 'center', width: 68},
  timeDash: {color: colors.textSecondary},
  closed: {color: colors.textTertiary, fontWeight: '700', paddingRight: spacing.lg},
  activity: {marginTop: spacing.sm},
  requestList: {borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, marginTop: spacing.sm},
  requestRow: {borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm},
  errorBox: {backgroundColor: colors.dangerSoft, borderRadius: radii.sm, marginTop: spacing.sm, padding: spacing.sm},
  error: {color: colors.danger, fontSize: 12},
  linkText: {color: colors.brand, fontSize: 12, fontWeight: '900', marginTop: 6},
  emptyText: {color: colors.textSecondary, fontSize: 12, marginTop: spacing.sm, textAlign: 'center'},
});
