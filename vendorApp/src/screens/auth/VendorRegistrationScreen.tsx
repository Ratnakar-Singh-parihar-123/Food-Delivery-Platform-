import React, {useMemo, useState} from 'react';
import {
  KeyboardAvoidingView,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Geolocation from 'react-native-geolocation-service';
import {PermissionsAndroid} from 'react-native';
import {pick, types} from '@react-native-documents/picker';
import {Asset} from 'react-native-image-picker';
import {vendorAuthApi, vendorStoreApi} from '../../api/vendorApi';
import {ImagePickerSheet} from '../../components/ImagePickerSheet';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const BUSINESS_TYPES = [
  ['restaurant', 'Restaurant'],
  ['dhaba', 'Dhaba'],
  ['bakery', 'Bakery'],
  ['cafe', 'Cafe'],
  ['hotel', 'Hotel'],
  ['tiffin_center', 'Tiffin Centre'],
  ['sweet_shop', 'Sweet Shop'],
  ['fast_food', 'Fast Food'],
  ['cloud_kitchen', 'Cloud Kitchen'],
  ['other', 'Other'],
];
const FOOD_TYPES = [
  ['veg_non_veg', 'Veg & non-veg'],
  ['pure_veg', 'Pure vegetarian'],
  ['non_veg', 'Non-vegetarian'],
];
const DOCUMENT_FIELDS = [
  ['fssaiCertificate', 'FSSAI certificate'],
  ['ownerIdProof', 'Owner ID proof'],
  ['panCard', 'PAN card'],
  ['businessFrontPhoto', 'Business front photo'],
];

type Timing = {day: string; openTime: string; closeTime: string; isClosed: boolean};
type RegistrationForm = {
  businessName: string;
  businessType: string;
  foodType: string;
  fssaiNumber: string;
  ownerFirstName: string;
  ownerLastName: string;
  phone: string;
  email: string;
  panNumber: string;
  addressLine: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  latitude: string;
  longitude: string;
  timings: Timing[];
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  bankName: string;
  upiId: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
};

const initialForm: RegistrationForm = {
  businessName: '',
  businessType: '',
  foodType: '',
  fssaiNumber: '',
  ownerFirstName: '',
  ownerLastName: '',
  phone: '',
  email: '',
  panNumber: '',
  addressLine: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  latitude: '',
  longitude: '',
  timings: DAYS.map(day => ({day, openTime: '09:00', closeTime: '22:00', isClosed: false})),
  accountHolderName: '',
  accountNumber: '',
  ifscCode: '',
  bankName: '',
  upiId: '',
  password: '',
  confirmPassword: '',
  acceptTerms: false,
};

function Field({label, value, onChangeText, ...props}: any) {
  return (
    <AppInput
      label={label}
      value={value}
      onChangeText={onChangeText}
      inputStyle={styles.input}
      containerStyle={styles.field}
      placeholder={label}
      {...props}
    />
  );
}

export default function VendorRegistrationScreen({navigation}: any) {
  const [form, setForm] = useState(initialForm);
  const [files, setFiles] = useState<Record<string, any>>({});
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [imagePickerVisible, setImagePickerVisible] = useState(false);
  const stepTitles = useMemo(() => ['Business', 'Owner', 'Address', 'Timings', 'Bank', 'Account & documents'], []);

  const update = (key: keyof RegistrationForm, value: any) =>
    setForm(current => ({...current, [key]: value}));

  const validateStep = () => {
    if (step === 0 && (!form.businessName.trim() || !form.businessType || !form.foodType || !form.fssaiNumber.trim())) {
      return 'Enter the business name, type, food type, and FSSAI number.';
    }
    if (step === 1 && (!form.ownerFirstName.trim() || !form.phone.trim() || !form.email.trim() || !form.panNumber.trim())) {
      return 'Enter the owner name, phone, email, and PAN number.';
    }
    if (step === 2 && (!form.addressLine.trim() || !form.city.trim() || !form.state.trim() || !form.pincode.trim())) {
      return 'Enter the street address, city, state, and postal code.';
    }
    if (step === 3 && form.timings.some(item =>
      !item.isClosed &&
      (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.openTime) ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.closeTime)),
    )) {
      return 'Use 24-hour HH:mm times for each open day.';
    }
    if (step === 4 && (!form.accountHolderName.trim() || !form.accountNumber.trim() || !form.ifscCode.trim())) {
      return 'Enter the account holder, account number, and IFSC code.';
    }
    if (step === 5) {
      if (form.password.length < 8) return 'Password must be at least 8 characters.';
      if (form.password !== form.confirmPassword) return 'Passwords do not match.';
      if (!form.acceptTerms) return 'Accept the FoodMitra partner terms and privacy policy to continue.';
    }
    return '';
  };

  const chooseDocument = async (field: string) => {
    if (field === 'businessFrontPhoto') {
      setImagePickerVisible(true);
      return;
    }
    try {
      const selected = await pick({
        type: [types.images, types.pdf],
      });
      const file = selected[0];
      if (!file) return;
      if (typeof file.size === 'number' && file.size > 8 * 1024 * 1024) {
        setError('Registration documents must be 8 MB or smaller.');
        return;
      }
      if (field === 'businessFrontPhoto' && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type || '')) {
        setError('The business front photo must be JPG, PNG, or WEBP.');
        return;
      }
      setFiles(current => ({...current, [field]: file}));
      setError('');
    } catch (pickError: any) {
      if (!String(pickError?.code || '').includes('CANCEL')) {
        setError(pickError?.message || 'Unable to select this document.');
      }
    }
  };

  const selectBusinessPhoto = (assets: Asset[]) => {
    const asset = assets[0];
    if (!asset?.uri) {
      setError('The selected photo is not available. Choose another image.');
      return;
    }
    if (typeof asset.fileSize === 'number' && asset.fileSize > 8 * 1024 * 1024) {
      setError('Registration documents must be 8 MB or smaller.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(asset.type || '')) {
      setError('The business front photo must be JPG, PNG, or WEBP.');
      return;
    }
    const extension = asset.fileName?.split('.').pop() || 'jpg';
    setFiles(current => ({
      ...current,
      businessFrontPhoto: {
        uri: asset.uri,
        type: asset.type,
        name: asset.fileName || `businessFrontPhoto.${extension}`,
        size: asset.fileSize,
      },
    }));
    setError('');
  };

  const detectLocation = async () => {
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, {
          title: 'Use business location',
          message: 'FoodMitra Vendor uses your location to set the business address.',
          buttonPositive: 'Allow',
          buttonNegative: 'Cancel',
        });
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          setError('Location permission is required to detect the address.');
          return;
        }
      } else if (await Geolocation.requestAuthorization('whenInUse') !== 'granted') {
        setError('Location permission is required to detect the address.');
        return;
      }
    } catch (permissionError: any) {
      setError(permissionError?.message || 'Unable to request location permission.');
      return;
    }

    setBusy(true);
    Geolocation.getCurrentPosition(async position => {
      const latitude = String(position.coords.latitude);
      const longitude = String(position.coords.longitude);
      try {
        const result = await vendorStoreApi.reverseGeocode(Number(latitude), Number(longitude));
        const address = result?.address || result || {};
        setForm(current => ({
          ...current,
          latitude,
          longitude,
          addressLine: address.addressLine || current.addressLine,
          landmark: address.landmark || current.landmark,
          city: address.city || current.city,
          state: address.state || current.state,
          pincode: address.pincode || current.pincode,
        }));
        setError('');
      } catch (locationError: any) {
        setForm(current => ({...current, latitude, longitude}));
        setError(locationError?.message || 'GPS was detected, but the address could not be resolved.');
      } finally {
        setBusy(false);
      }
    }, locationError => {
      setBusy(false);
      setError(locationError.message || 'Unable to detect the business location.');
    }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 10000});
  };

  const submit = async () => {
    const validation = validateStep();
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = new FormData();
      const values: Record<string, string> = {
        businessName: form.businessName.trim(),
        businessType: form.businessType,
        foodType: form.foodType,
        fssaiNumber: form.fssaiNumber.trim(),
        ownerFirstName: form.ownerFirstName.trim(),
        ownerLastName: form.ownerLastName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        panNumber: form.panNumber.trim().toUpperCase(),
        addressLine: form.addressLine.trim(),
        landmark: form.landmark.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        latitude: form.latitude,
        longitude: form.longitude,
        timings: JSON.stringify(form.timings),
        accountHolderName: form.accountHolderName.trim(),
        accountNumber: form.accountNumber.trim(),
        ifscCode: form.ifscCode.trim().toUpperCase(),
        bankName: form.bankName.trim(),
        upiId: form.upiId.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      };
      Object.entries(values).forEach(([key, value]) => {
        if (value !== '') payload.append(key, value);
      });
      Object.entries(files).forEach(([field, file]) => {
        const extension = file.name?.split('.').pop() || 'jpg';
        const mimeType = file.type || (extension.toLowerCase() === 'pdf' ? 'application/pdf' : 'image/jpeg');
        payload.append(field, {
          uri: file.uri,
          type: mimeType,
          name: file.name || `${field}.${extension}`,
        } as any);
      });
      const result = await vendorAuthApi.register(payload);
      navigation.navigate('RegistrationVerification', {
        email: result?.email || form.email.trim().toLowerCase(),
      });
    } catch (submitError: any) {
      setError(submitError?.message || 'Unable to submit your registration.');
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    const validation = validateStep();
    if (validation) {
      setError(validation);
      return;
    }
    setError('');
    setStep(current => Math.min(current + 1, stepTitles.length - 1));
  };

  const renderChoices = (values: string[][], selected: string, onSelect: (value: string) => void) => (
    <View style={styles.choices}>
      {values.map(([value, label]) => (
        <TouchableOpacity
          key={value}
          style={[styles.choice, selected === value && styles.choiceActive]}
          onPress={() => onSelect(value)}
          accessibilityRole="button"
          accessibilityState={{selected: selected === value}}>
          <Text style={[styles.choiceText, selected === value && styles.choiceTextActive]}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
        <ScreenHeader
          title="Register your business"
          subtitle={`Step ${step + 1} of ${stepTitles.length} · ${stepTitles[step]}`}
          icon="storefront-outline"
          onBack={() => navigation.goBack()}
          style={styles.header}
        />
        <View style={styles.progressTrack}><View style={[styles.progress, {width: `${((step + 1) / stepTitles.length) * 100}%`}]} /></View>
        {!!error && (
          <View style={styles.errorBox}>
            <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
          </View>
        )}

        <Surface style={styles.card}>
          {step === 0 && (
            <>
              <Field label="Business name *" value={form.businessName} onChangeText={(value: string) => update('businessName', value)} maxLength={120} />
              <Text style={styles.label}>Business type *</Text>
              {renderChoices(BUSINESS_TYPES, form.businessType, value => update('businessType', value))}
              <Text style={styles.label}>Food type *</Text>
              {renderChoices(FOOD_TYPES, form.foodType, value => update('foodType', value))}
              <Field label="FSSAI number *" value={form.fssaiNumber} onChangeText={(value: string) => update('fssaiNumber', value)} autoCapitalize="characters" maxLength={30} />
            </>
          )}
          {step === 1 && (
            <>
              <Field label="Owner first name *" value={form.ownerFirstName} onChangeText={(value: string) => update('ownerFirstName', value)} />
              <Field label="Owner last name" value={form.ownerLastName} onChangeText={(value: string) => update('ownerLastName', value)} />
              <Field label="Phone number *" value={form.phone} onChangeText={(value: string) => update('phone', value)} keyboardType="phone-pad" />
              <Field label="Email *" value={form.email} onChangeText={(value: string) => update('email', value)} keyboardType="email-address" autoCapitalize="none" />
              <Field label="PAN number *" value={form.panNumber} onChangeText={(value: string) => update('panNumber', value.toUpperCase())} autoCapitalize="characters" maxLength={10} />
            </>
          )}
          {step === 2 && (
            <>
              <Field label="Address line *" value={form.addressLine} onChangeText={(value: string) => update('addressLine', value)} />
              <Field label="Landmark" value={form.landmark} onChangeText={(value: string) => update('landmark', value)} />
              <Field label="City *" value={form.city} onChangeText={(value: string) => update('city', value)} />
              <Field label="State *" value={form.state} onChangeText={(value: string) => update('state', value)} />
              <Field label="Postal code *" value={form.pincode} onChangeText={(value: string) => update('pincode', value)} keyboardType="number-pad" maxLength={10} />
              <TouchableOpacity style={styles.secondaryButton} disabled={busy} onPress={detectLocation}>
                <Text style={styles.secondaryText}>{busy ? 'Detecting location…' : 'Use current GPS location'}</Text>
              </TouchableOpacity>
              {!!form.latitude && <Text style={styles.coordinate}>GPS: {form.latitude}, {form.longitude}</Text>}
            </>
          )}
          {step === 3 && form.timings.map((timing, index) => (
            <View style={styles.timingRow} key={timing.day}>
              <View style={styles.dayRow}>
                <Text style={styles.day}>{timing.day}</Text>
                <Switch
                  value={!timing.isClosed}
                  trackColor={{false: colors.line, true: colors.brand}}
                  thumbColor={colors.white}
                  onValueChange={open => setForm(current => ({
                    ...current,
                    timings: current.timings.map((entry, currentIndex) =>
                      currentIndex === index ? {...entry, isClosed: !open} : entry,
                    ),
                  }))}
                  accessibilityLabel={`${timing.day} open`}
                />
              </View>
              {!timing.isClosed && (
                <View style={styles.timeRow}>
                  <TextInput
                    style={[styles.input, styles.timeInput]}
                    value={timing.openTime}
                    onChangeText={value => setForm(current => ({
                      ...current,
                      timings: current.timings.map((entry, currentIndex) =>
                        currentIndex === index ? {...entry, openTime: value} : entry,
                      ),
                    }))}
                    accessibilityLabel={`${timing.day} opening time`}
                    placeholder="09:00"
                  />
                  <Text style={styles.timeDash}>to</Text>
                  <TextInput
                    style={[styles.input, styles.timeInput]}
                    value={timing.closeTime}
                    onChangeText={value => setForm(current => ({
                      ...current,
                      timings: current.timings.map((entry, currentIndex) =>
                        currentIndex === index ? {...entry, closeTime: value} : entry,
                      ),
                    }))}
                    accessibilityLabel={`${timing.day} closing time`}
                    placeholder="22:00"
                  />
                </View>
              )}
            </View>
          ))}
          {step === 4 && (
            <>
              <Field label="Account holder name *" value={form.accountHolderName} onChangeText={(value: string) => update('accountHolderName', value)} />
              <Field label="Account number *" value={form.accountNumber} onChangeText={(value: string) => update('accountNumber', value)} keyboardType="number-pad" secureTextEntry />
              <Field label="IFSC code *" value={form.ifscCode} onChangeText={(value: string) => update('ifscCode', value.toUpperCase())} autoCapitalize="characters" />
              <Field label="Bank name" value={form.bankName} onChangeText={(value: string) => update('bankName', value)} />
              <Field label="UPI ID (optional)" value={form.upiId} onChangeText={(value: string) => update('upiId', value)} autoCapitalize="none" />
            </>
          )}
          {step === 5 && (
            <>
              <Field label="Password *" value={form.password} onChangeText={(value: string) => update('password', value)} secureTextEntry />
              <Field label="Confirm password *" value={form.confirmPassword} onChangeText={(value: string) => update('confirmPassword', value)} secureTextEntry />
              <Text style={styles.documentHeading}>Optional verification documents</Text>
              <Text style={styles.documentHint}>JPG, PNG, WEBP, or PDF · maximum 8 MB each. Documents are submitted for FoodMitra verification.</Text>
              {DOCUMENT_FIELDS.map(([field, label]) => (
                <TouchableOpacity
                  key={field}
                  style={styles.documentButton}
                  onPress={() => chooseDocument(field)}
                  accessibilityRole="button">
                  {field === 'businessFrontPhoto' && files[field]?.uri ? (
                    <Image source={{uri: files[field].uri}} style={styles.documentPreview} />
                  ) : (
                    <View style={styles.documentIcon}>
                      <Ionicons
                        name={field === 'businessFrontPhoto' ? 'image-outline' : 'document-text-outline'}
                        size={20}
                        color={colors.brand}
                      />
                    </View>
                  )}
                  <View style={styles.documentCopy}>
                    <Text style={styles.documentLabel}>{label}</Text>
                    <Text style={styles.documentValue}>{files[field]?.name || (field === 'businessFrontPhoto' ? 'Choose or take a photo' : 'Choose file')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                </TouchableOpacity>
              ))}
              <View style={styles.termsRow}>
                <Switch
                  value={form.acceptTerms}
                  trackColor={{false: colors.line, true: colors.brand}}
                  thumbColor={colors.white}
                  onValueChange={value => update('acceptTerms', value)}
                />
                <Text style={styles.termsText}>I agree to the FoodMitra partner terms and privacy policy.</Text>
              </View>
            </>
          )}
        </Surface>
        <View style={styles.actions}>
          {step > 0 && (
            <AppButton
              title="Back"
              icon="arrow-back"
              variant="quiet"
              disabled={busy}
              onPress={() => {setError(''); setStep(current => current - 1);}}
              style={styles.actionButton}
            />
          )}
          {step < stepTitles.length - 1 ? (
            <AppButton
              title="Continue"
              icon="arrow-forward"
              onPress={next}
              style={styles.actionButton}
            />
          ) : (
            <AppButton
              title="Submit registration"
              icon="checkmark"
              loading={busy}
              onPress={submit}
              style={styles.actionButton}
            />
          )}
        </View>
        <Text style={styles.footer}>Registration remains pending until FoodMitra completes its review. Unapproved accounts cannot access vendor operations.</Text>
        </View>
      </ScrollView>
      <ImagePickerSheet
        visible={imagePickerVisible}
        title="Business front photo"
        onClose={() => setImagePickerVisible(false)}
        onSelected={selectBusinessPhoto}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1},
  content: {alignItems: 'center', padding: spacing.lg, paddingBottom: spacing.xxl},
  inner: {maxWidth: 680, width: '100%'},
  header: {marginBottom: spacing.sm},
  progressTrack: {backgroundColor: colors.surfaceMuted, borderRadius: radii.pill, height: 6, marginBottom: spacing.md, overflow: 'hidden'},
  progress: {backgroundColor: colors.brand, height: 6},
  errorBox: {backgroundColor: colors.dangerSoft, borderRadius: radii.sm, marginBottom: spacing.sm, padding: spacing.sm},
  error: {color: colors.danger, lineHeight: 18},
  card: {padding: spacing.md},
  field: {marginBottom: spacing.md},
  label: {color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: spacing.xs, marginTop: spacing.xs},
  input: {minHeight: 46},
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md, marginTop: spacing.xxs},
  choice: {borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  choiceActive: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  choiceText: {color: colors.textSecondary, fontSize: 12, fontWeight: '700'},
  choiceTextActive: {color: colors.brand, fontWeight: '900'},
  secondaryButton: {alignItems: 'center', backgroundColor: colors.brandSoft, borderColor: colors.brandSoft, borderRadius: radii.md, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: spacing.md},
  secondaryText: {color: colors.brand, fontWeight: '900'},
  coordinate: {color: colors.textSecondary, fontSize: 11, marginTop: spacing.xs},
  timingRow: {borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm},
  dayRow: {alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between'},
  day: {color: colors.text, fontWeight: '800', textTransform: 'capitalize'},
  timeRow: {alignItems: 'center', flexDirection: 'row', gap: spacing.sm},
  timeInput: {flex: 1, minHeight: 40, textAlign: 'center'},
  timeDash: {color: colors.textSecondary},
  documentHeading: {color: colors.text, fontWeight: '900', marginTop: spacing.sm},
  documentHint: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginBottom: spacing.sm, marginTop: spacing.xs},
  documentButton: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs, minHeight: 64, padding: spacing.sm},
  documentIcon: {alignItems: 'center', backgroundColor: colors.brandSoft, borderRadius: radii.sm, height: 40, justifyContent: 'center', width: 40},
  documentPreview: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, height: 46, width: 46},
  documentCopy: {flex: 1, minWidth: 0},
  documentLabel: {color: colors.text, fontSize: 12, fontWeight: '800'},
  documentValue: {color: colors.brand, fontSize: 11, marginTop: spacing.xxs},
  termsRow: {alignItems: 'center', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm},
  termsText: {color: colors.textSecondary, flex: 1, fontSize: 12, lineHeight: 17},
  actions: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md},
  actionButton: {flex: 1},
  footer: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.md, textAlign: 'center'},
});
