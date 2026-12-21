// screens/PersonalInformationScreen.js
import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { launchImageLibrary } from 'react-native-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  getCustomerProfile,
  updateCustomerProfile,
  uploadCustomerImage,
  MAX_PROFILE_IMAGE_SIZE_BYTES,
  PROFILE_IMAGE_MIME_TYPES,
} from '../../api/customerApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useFeedback } from '../../context/FeedbackContext';
import { SkeletonBox } from '../../components/common/SkeletonBox';
import { SOCKET_BASE } from '../../config/api';
import {
  getIndianNationalPhone,
  normalizeIndianPhoneInput,
} from '../../utils/indianPhone';

const STATIC_BASE = SOCKET_BASE || 'http://192.168.2.137:9000';

const buildImageUrl = path => {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${STATIC_BASE}${clean}`;
};

// ─── DATE HELPER ─────────────────────────────────────────────
const formatDate = dateString => {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (!isNaN(date)) {
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const parts = dateString.split(' ');
  if (parts.length === 3 && !isNaN(parts[0]) && parts[2].length === 4) {
    return dateString;
  }
  return '';
};

const parseDateForPicker = displayDate => {
  const date = new Date();
  if (!displayDate) return date;
  const parsed = new Date(displayDate);
  if (!isNaN(parsed)) return parsed;
  const parts = displayDate.split(' ');
  if (parts.length === 3) {
    const months = {
      January: 0,
      February: 1,
      March: 2,
      April: 3,
      May: 4,
      June: 5,
      July: 6,
      August: 7,
      September: 8,
      October: 9,
      November: 10,
      December: 11,
    };
    const month = months[parts[1]];
    if (month !== undefined) {
      return new Date(parseInt(parts[2], 10), month, parseInt(parts[0], 10));
    }
  }
  return date;
};

const cleanPhone = phone => getIndianNationalPhone(phone) || '';

// ─── MAIN COMPONENT ──────────────────────────────────────────
export default function PersonalInformationScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { showToast: showGlobalToast, showError } = useFeedback();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    birthday: '',
    gender: '',
    image: null,
  });
  const [errors, setErrors] = useState({});
  const [isSelectingImage, setIsSelectingImage] = useState(false);
  const [selectedImageAsset, setSelectedImageAsset] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadProgress, setImageUploadProgress] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  const showToast = ({ title, message, type = 'success' }) => {
    showGlobalToast({
      type: type === 'danger' ? 'error' : type,
      title,
      message,
    });
  };

  // ─── FETCH PROFILE ──────────────────────────────────────────
  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      const response = await getCustomerProfile();
      const customer = response.data.customer;
      const fullName = `${customer.firstName || ''} ${
        customer.lastName || ''
      }`.trim();

      setForm({
        name: fullName,
        email: customer.email || '',
        phone: cleanPhone(customer.phone || ''),
        birthday: formatDate(customer.dateOfBirth),
        gender: customer.gender || '',
        image: buildImageUrl(customer.profileImage),
      });
    } catch (error) {
      console.error('Failed to load customer profile:', error);
      setForm({
        name: '',
        email: '',
        phone: '',
        birthday: '',
        gender: '',
        image: null,
      });
      showError(
        'Profile unavailable',
        'Unable to load your profile. Check your connection and retry.',
      );
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const updateField = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    setErrors(prev => ({ ...prev, [field]: '' }));
  };

  // ─── IMAGE PICKER ────────────────────────────────────────────
  const chooseImage = async () => {
    if (!isEditing) {
      showToast({
        title: 'Edit mode on karein',
        message: 'Photo change karne ke liye pehle Edit par tap karein.',
        type: 'info',
      });
      return;
    }
    if (isSelectingImage) return;
    try {
      setIsSelectingImage(true);
      const result = await launchImageLibrary({
        mediaType: 'photo',
        quality: 0.7,
        maxWidth: 1280,
        maxHeight: 1280,
        selectionLimit: 1,
      });
      if (result.didCancel) return;
      if (result.errorCode) {
        showToast({
          title: 'Image select nahi hui',
          message: result.errorMessage || 'Please try again.',
          type: 'danger',
        });
        return;
      }
      const asset = result.assets?.[0];
      if (!asset?.uri) {
        showToast({
          title: 'Invalid image',
          message: 'Image load nahi hui.',
          type: 'danger',
        });
        return;
      }
      if (
        asset.type &&
        !PROFILE_IMAGE_MIME_TYPES.includes(asset.type.toLowerCase())
      ) {
        showToast({
          title: 'Unsupported image',
          message: 'Choose a JPG, PNG, or WebP image.',
          type: 'danger',
        });
        return;
      }
      if (asset.fileSize > MAX_PROFILE_IMAGE_SIZE_BYTES) {
        showToast({
          title: 'Image too large',
          message: 'Choose an image smaller than 5 MB.',
          type: 'danger',
        });
        return;
      }
      setSelectedImageAsset(asset);
      updateField('image', asset.uri);
      showToast({
        title: 'Photo selected',
        message: 'Save changes to update your profile photo.',
        type: 'success',
      });
    } catch {
      showToast({
        title: 'Error',
        message: 'Gallery open nahi ho saki.',
        type: 'danger',
      });
    } finally {
      setIsSelectingImage(false);
    }
  };

  // ─── DATE PICKER ─────────────────────────────────────────────
  const showDatePickerModal = () => {
    if (!isEditing) return;
    setTempDate(parseDateForPicker(form.birthday));
    setShowDatePicker(true);
  };

  const onDateChange = (_event, selectedDate) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      const formatted = selectedDate.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      updateField('birthday', formatted);
    }
  };

  // ─── VALIDATION ──────────────────────────────────────────────
  const validate = () => {
    const fieldErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!form.name.trim()) fieldErrors.name = 'Full name required.';
    else if (form.name.trim().length < 3)
      fieldErrors.name = 'At least 3 characters.';
    if (!form.email.trim()) fieldErrors.email = 'Email required.';
    else if (!emailRegex.test(form.email.trim()))
      fieldErrors.email = 'Valid email required.';
    if (!form.phone.trim()) fieldErrors.phone = 'Phone required.';
    else if (!/^[6-9]\d{9}$/.test(form.phone.trim()))
      fieldErrors.phone = '10-digit mobile number.';
    if (!form.birthday.trim()) fieldErrors.birthday = 'Birthday required.';
    if (!form.gender.trim()) fieldErrors.gender = 'Gender required.';
    setErrors(fieldErrors);
    return Object.keys(fieldErrors).length === 0;
  };

  // ─── SAVE ────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!validate()) {
      showToast({
        title: 'Please check fields',
        message: 'Highlighted fields need correction.',
        type: 'danger',
      });
      return;
    }
    try {
      setSaving(true);
      const nameParts = form.name.trim().split(/\s+/);
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || '';

      let dateOfBirth = null;
      if (form.birthday) {
        const parts = form.birthday.split(' ');
        if (parts.length === 3) {
          const months = {
            January: 0,
            February: 1,
            March: 2,
            April: 3,
            May: 4,
            June: 5,
            July: 6,
            August: 7,
            September: 8,
            October: 9,
            November: 10,
            December: 11,
          };
          const month = months[parts[1]];
          if (month !== undefined) {
            dateOfBirth = new Date(
              parseInt(parts[2], 10),
              month,
              parseInt(parts[0], 10),
            ).toISOString();
          }
        } else {
          const d = new Date(form.birthday);
          if (!isNaN(d)) dateOfBirth = d.toISOString();
        }
      }

      await updateCustomerProfile({
        firstName,
        lastName,
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        gender: form.gender.trim(),
        dateOfBirth,
      });

      if (selectedImageAsset) {
        const formData = new FormData();
        formData.append('profileImage', {
          uri: selectedImageAsset.uri,
          type: selectedImageAsset.type || 'image/jpeg',
          name: selectedImageAsset.fileName || 'profile.jpg',
        });
        setUploadingImage(true);
        setImageUploadProgress(0);
        const uploadRes = await uploadCustomerImage(formData, {
          onUploadProgress: event => {
            if (event.total > 0) {
              setImageUploadProgress(Math.min(event.loaded / event.total, 1));
            }
          },
        });
        const profileImage =
          uploadRes.data?.profileImage || uploadRes.data?.data?.profileImage;
        if (!profileImage) {
          throw new Error('The server did not return the uploaded image URL.');
        }
        setForm(prev => ({ ...prev, image: buildImageUrl(profileImage) }));
        setSelectedImageAsset(null);
        setImageUploadProgress(1);
      }

      showToast({
        title: 'Profile updated',
        message: 'Changes saved successfully.',
        type: 'success',
      });
      setIsEditing(false);
    } catch (error) {
      showToast({
        title: 'Update failed',
        message: error.response?.data?.message || error.message,
        type: 'danger',
      });
    } finally {
      setUploadingImage(false);
      setSaving(false);
    }
  };

  const toggleEdit = () => {
    setIsEditing(prev => !prev);
    if (isEditing) {
      setErrors({});
      setSelectedImageAsset(null);
    }
  };

  const initials = (form.name || 'C')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p.charAt(0).toUpperCase())
    .join('');

  // ─── LOADING ──────────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={{ padding: 20, gap: 16 }}>
          <SkeletonBox height={96} radius={22} />
          <SkeletonBox height={64} radius={16} />
          <SkeletonBox height={64} radius={16} />
          <SkeletonBox height={64} radius={16} />
          <SkeletonBox height={64} radius={16} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      {/* ─── Clean Top Bar ───────────────────────────────────── */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="chevron-back" size={22} color={COLORS.title} />
        </Pressable>

        <AppText style={styles.headerTitle}>Personal Info</AppText>

        <Pressable
          onPress={toggleEdit}
          style={({ pressed }) => [
            styles.editBtn,
            isEditing && styles.editBtnActive,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name={isEditing ? 'close' : 'create-outline'}
            size={16}
            color={isEditing ? COLORS.title : COLORS.primary}
          />
          <AppText
            style={[styles.editBtnText, isEditing && { color: COLORS.title }]}
          >
            {isEditing ? 'Cancel' : 'Edit'}
          </AppText>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {/* ─── Side-by-Side Profile Photo Card ──────────────── */}
          <View style={styles.profileCard}>
            <Pressable
              onPress={chooseImage}
              disabled={!isEditing || isSelectingImage || saving}
              style={styles.avatarContainer}
            >
              {form.image ? (
                <Image source={{ uri: form.image }} style={styles.avatar} />
              ) : (
                <View style={styles.initialsAvatar}>
                  <AppText style={styles.initialsText}>{initials}</AppText>
                </View>
              )}

              {isEditing && (
                <View style={styles.cameraBadge}>
                  {isSelectingImage ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Ionicons name="camera" size={14} color="#FFFFFF" />
                  )}
                </View>
              )}
            </Pressable>

            <View style={styles.profileTextCol}>
              <AppText style={styles.heroName} numberOfLines={1}>
                {form.name || 'Your Name'}
              </AppText>
              <AppText style={styles.heroSub} numberOfLines={1}>
                {form.email || form.phone || 'Add your contact details'}
              </AppText>

              <View
                style={[styles.modePill, isEditing && styles.modePillActive]}
              >
                <View
                  style={[
                    styles.modeDot,
                    {
                      backgroundColor: isEditing
                        ? COLORS.primary
                        : COLORS.muted,
                    },
                  ]}
                />
                <AppText
                  style={[
                    styles.modePillText,
                    isEditing && { color: COLORS.primary },
                  ]}
                >
                  {uploadingImage
                    ? `Uploading ${Math.round(imageUploadProgress * 100)}%`
                    : isEditing
                    ? 'Editing enabled • Tap photo'
                    : 'View only'}
                </AppText>
              </View>
            </View>
          </View>

          {/* ─── Form Card ────────────────────────────────────── */}
          <View style={styles.sectionHeader}>
            <AppText style={styles.sectionLabel}>BASIC DETAILS</AppText>
            <View style={styles.privateBadge}>
              <Ionicons
                name="shield-checkmark"
                size={12}
                color={COLORS.success}
              />
              <AppText style={styles.privateBadgeText}>Private</AppText>
            </View>
          </View>

          <View style={styles.card}>
            <InputField
              icon="person-outline"
              label="Full Name"
              value={form.name}
              error={errors.name}
              editable={isEditing}
              onChangeText={v => updateField('name', v)}
              autoCapitalize="words"
              styles={styles}
              COLORS={COLORS}
            />

            <InputField
              icon="mail-outline"
              label="Email Address"
              value={form.email}
              error={errors.email}
              editable={isEditing}
              onChangeText={v => updateField('email', v)}
              keyboardType="email-address"
              autoCapitalize="none"
              styles={styles}
              COLORS={COLORS}
            />

            <InputField
              icon="call-outline"
              label="Mobile Number"
              value={form.phone}
              error={errors.phone}
              editable={isEditing}
              onChangeText={v =>
                updateField('phone', normalizeIndianPhoneInput(v))
              }
              keyboardType="number-pad"
              maxLength={10}
              styles={styles}
              COLORS={COLORS}
            />

            <InputField
              icon="calendar-outline"
              label="Birthday"
              value={form.birthday}
              error={errors.birthday}
              editable={isEditing}
              onPress={showDatePickerModal}
              isDate
              styles={styles}
              COLORS={COLORS}
            />

            <InputField
              icon="people-outline"
              label="Gender"
              value={form.gender}
              error={errors.gender}
              editable={isEditing}
              onChangeText={v => updateField('gender', v)}
              autoCapitalize="words"
              noBorderBottom
              styles={styles}
              COLORS={COLORS}
            />
          </View>

          {/* ─── Privacy Note ─────────────────────────────────── */}
          <View style={styles.privacyBox}>
            <Ionicons
              name="lock-closed-outline"
              size={16}
              color={COLORS.success}
            />
            <AppText style={styles.privacyText}>
              Your details are encrypted and never shared publicly.
            </AppText>
          </View>

          {/* ─── Save Button (Visible only in Edit mode) ──────── */}
          {isEditing && (
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={({ pressed }) => [
                styles.saveButton,
                pressed && styles.pressed,
                saving && { opacity: 0.7 },
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                  <AppText style={styles.saveTitle}>Save Changes</AppText>
                </>
              )}
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Date Picker */}
      {showDatePicker && (
        <DateTimePicker
          value={tempDate}
          mode="date"
          maximumDate={new Date()}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onDateChange}
        />
      )}
    </SafeAreaView>
  );
}

// ─── REUSABLE INPUT FIELD ────────────────────────────────────
function InputField({
  icon,
  label,
  value,
  error,
  editable,
  onChangeText,
  onPress,
  isDate,
  noBorderBottom,
  styles,
  COLORS,
  ...rest
}) {
  const Container = isDate ? TouchableOpacity : View;
  return (
    <Container
      activeOpacity={isDate && editable ? 0.7 : 1}
      onPress={isDate && editable ? onPress : undefined}
      style={[styles.inputWrapper, !noBorderBottom && styles.inputBorder]}
    >
      <View style={[styles.inputIcon, error && styles.inputIconError]}>
        <Ionicons
          name={icon}
          size={18}
          color={error ? COLORS.danger : COLORS.title}
        />
      </View>

      <View style={styles.inputContent}>
        <AppText style={styles.inputLabel}>{label}</AppText>
        {isDate ? (
          <AppText
            style={[
              styles.inputValue,
              !value && { color: COLORS.subtle },
              !editable && styles.inputDisabled,
              error && styles.inputValueError,
            ]}
          >
            {value || 'Select birthday'}
          </AppText>
        ) : (
          <AppTextInput
            style={[
              styles.inputValue,
              error && styles.inputValueError,
              !editable && styles.inputDisabled,
            ]}
            value={value}
            onChangeText={onChangeText}
            editable={editable}
            placeholder={`Enter ${label.toLowerCase()}`}
            placeholderTextColor={COLORS.subtle}
            {...rest}
          />
        )}
        {error ? (
          <View style={styles.errorRow}>
            <Ionicons name="alert-circle" size={13} color={COLORS.danger} />
            <AppText style={styles.errorText}>{error}</AppText>
          </View>
        ) : null}
      </View>

      {isDate && editable ? (
        <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
      ) : null}
    </Container>
  );
}

// ─── STYLES ──────────────────────────────────────────────────
const createStyles = (COLORS, isDark) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },

    // ─── Header ───
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 14,
      backgroundColor: COLORS.background,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.white,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: COLORS.title,
      letterSpacing: -0.3,
    },
    editBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 14,
      backgroundColor: COLORS.soft,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    editBtnActive: {
      backgroundColor: COLORS.white,
    },
    editBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.primary,
    },

    keyboardView: { flex: 1 },
    content: { paddingHorizontal: 18, paddingBottom: 60 },

    // ─── Side-by-Side Profile Card ───
    profileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      marginTop: 4,
      borderRadius: 22,
      backgroundColor: COLORS.white,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 10,
      elevation: 2,
      gap: 14,
    },
    avatarContainer: {
      position: 'relative',
      width: 72,
      height: 72,
    },
    avatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      borderWidth: 2,
      borderColor: COLORS.borderLight,
    },
    initialsAvatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.soft,
      borderWidth: 2,
      borderColor: COLORS.borderLight,
    },
    initialsText: {
      fontSize: 24,
      fontWeight: '900',
      color: COLORS.primary,
    },
    cameraBadge: {
      position: 'absolute',
      bottom: 0,
      right: -2,
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: COLORS.primary,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: COLORS.white,
    },
    profileTextCol: {
      flex: 1,
      justifyContent: 'center',
    },
    heroName: {
      fontSize: 18,
      fontWeight: '800',
      color: COLORS.title,
      letterSpacing: -0.2,
    },
    heroSub: {
      marginTop: 2,
      fontSize: 12,
      fontWeight: '500',
      color: COLORS.muted,
    },
    modePill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      marginTop: 8,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
      backgroundColor: COLORS.background,
    },
    modePillActive: {
      backgroundColor: COLORS.soft,
    },
    modeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    modePillText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.muted,
    },

    // ─── Section Header ───
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 24,
      marginBottom: 10,
      paddingHorizontal: 4,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.muted,
      letterSpacing: 0.6,
    },
    privateBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      backgroundColor: COLORS.successSoft,
    },
    privateBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: COLORS.success,
    },

    // ─── Form Card ───
    card: {
      backgroundColor: COLORS.white,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      overflow: 'hidden',
    },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    inputBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderLight,
    },
    inputIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.background,
    },
    inputIconError: {
      backgroundColor: COLORS.dangerSoft,
    },
    inputContent: {
      flex: 1,
      marginLeft: 12,
    },
    inputLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.muted,
    },
    inputValue: {
      fontSize: 14,
      fontWeight: '600',
      color: COLORS.title,
      paddingVertical: 3,
      paddingHorizontal: 0,
    },
    inputValueError: { color: COLORS.danger },
    inputDisabled: { color: COLORS.title, opacity: 0.78 },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 2,
      gap: 4,
    },
    errorText: {
      fontSize: 11,
      color: COLORS.danger,
      fontWeight: '600',
    },

    // ─── Privacy Box ───
    privacyBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: COLORS.successSoft,
      marginTop: 16,
    },
    privacyText: {
      flex: 1,
      fontSize: 12,
      color: COLORS.success,
      fontWeight: '500',
    },

    // ─── Save Button ───
    saveButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 54,
      borderRadius: 16,
      backgroundColor: COLORS.primary,
      marginTop: 22,
      shadowColor: COLORS.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.2,
      shadowRadius: 10,
      elevation: 4,
    },
    saveTitle: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
    pressed: {
      opacity: 0.78,
      transform: [{ scale: 0.98 }],
    },
  });
