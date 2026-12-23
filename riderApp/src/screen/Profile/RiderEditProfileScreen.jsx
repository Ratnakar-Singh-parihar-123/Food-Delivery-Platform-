import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  StatusBar,
  ActivityIndicator,
  Alert,
  ScrollView,
  Image,
  Modal,
  Platform,
  KeyboardAvoidingView,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import ImagePicker from 'react-native-image-crop-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getRiderProfile,
  updateRiderProfile,
  SERVER_ORIGIN,
  API_BASE as RIDER_API_BASE,
} from '../../api/riderApi';

const COLORS = {
  primary: '#0F172A',
  primarySoft: '#1E293B',
  accent: '#10B981',
  background: '#F4F6F9',
  cardBg: '#FFFFFF',
  title: '#0F172A',
  text: '#334155',
  muted: '#64748B',
  lightMuted: '#94A3B8',
  border: '#E2E8F0',
  inputBg: '#F8FAFC',
  disabledBg: '#F1F5F9',
};

const API_BASE = SERVER_ORIGIN;

const getImageUrl = path => {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${API_BASE}/${cleanPath}`;
};

export default function RiderEditProfileScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false); // ← Edit mode toggle
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pickerModalVisible, setPickerModalVisible] = useState(false);
  const [focusedField, setFocusedField] = useState(null);

  const [initialForm, setInitialForm] = useState(null);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    profileImage: null,
  });

  const firstNameRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    fetchProfile();
  }, []);

  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 350,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 18,
          stiffness: 160,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [loading, fadeAnim, slideAnim]);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await getRiderProfile();
      const rider = res.data.rider;
      const loadedData = {
        firstName: rider.firstName || '',
        lastName: rider.lastName || '',
        phone: rider.phone || '',
        email: rider.email || '',
        profileImage: getImageUrl(rider.profileImage),
      };
      setForm(loadedData);
      setInitialForm(loadedData);
    } catch (error) {
      Alert.alert('Error', 'Failed to load profile details');
    } finally {
      setLoading(false);
    }
  };

  const hasChanges =
    initialForm &&
    (form.firstName.trim() !== initialForm.firstName.trim() ||
      form.lastName.trim() !== initialForm.lastName.trim() ||
      form.profileImage !== initialForm.profileImage);

  // ─── Edit / Cancel Toggle ─────────────────────────────────
  const handleToggleEdit = () => {
    if (isEditing) {
      // Cancel press karne par purana data restore karo
      if (initialForm) setForm(initialForm);
      setIsEditing(false);
      setFocusedField(null);
    } else {
      setIsEditing(true);
      setTimeout(() => firstNameRef.current?.focus(), 120);
    }
  };

  // ─── Image Picker Logic ───────────────────────────────────
  const handleImagePick = source => {
    setPickerModalVisible(false);

    const pickerOptions = {
      width: 500,
      height: 500,
      cropping: true,
      cropperCircleOverlay: true,
      mediaType: 'photo',
      compressImageQuality: 0.85,
    };

    const pickerAction =
      source === 'camera'
        ? ImagePicker.openCamera(pickerOptions)
        : ImagePicker.openPicker(pickerOptions);

    pickerAction
      .then(async image => {
        await uploadProfileImage(image);
      })
      .catch(err => {
        if (err.code === 'E_PICKER_CANCELLED') return;
        Alert.alert('Error', 'Image pick failed: ' + err.message);
      });
  };

  const uploadProfileImage = async image => {
    const fileObject = {
      uri: image.path,
      type: image.mime || image.type || 'image/jpeg',
      name: 'profile_photo.jpg',
    };

    try {
      setUploadingImage(true);

      const formData = new FormData();
      formData.append('document', fileObject);
      formData.append('type', 'profile_photo');

      const token = await AsyncStorage.getItem('riderToken');
      const response = await fetch(`${RIDER_API_BASE}/rider/documents/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const responseText = await response.text();

      if (response.ok) {
        let json;
        try {
          json = JSON.parse(responseText);
        } catch (e) {
          json = {};
        }
        const fileUrl =
          json?.data?.document?.fileUrl ||
          json?.data?.fileUrl ||
          json?.fileUrl ||
          json?.data?.url ||
          json?.url;

        if (fileUrl) {
          const absoluteUrl = getImageUrl(fileUrl);
          setForm(prev => ({ ...prev, profileImage: absoluteUrl }));
          setInitialForm(prev => ({ ...prev, profileImage: absoluteUrl }));
          Alert.alert('Success', 'Profile photo updated!');
        } else {
          await fetchProfile();
        }
      } else {
        Alert.alert('Upload Failed', `Server error: ${responseText}`);
      }
    } catch (error) {
      console.error('Upload error:', error);
      Alert.alert('Upload Failed', 'Could not upload photo. Please try again.');
    } finally {
      setUploadingImage(false);
    }
  };

  // ─── Save Changes Logic ───────────────────────────────────
  const handleSave = async () => {
    if (!form.firstName.trim()) {
      Alert.alert('Validation Error', 'First name cannot be empty');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        profileImage: form.profileImage,
      };
      await updateRiderProfile(payload);
      setInitialForm(payload);
      setIsEditing(false);
      Alert.alert('Success', 'Your profile has been updated!');
    } catch (error) {
      Alert.alert('Error', 'Failed to update profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading your profile...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* ─── Top Header Navigation with Edit Button ───── */}
      <View style={styles.navBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.buttonPressed,
          ]}
        >
          <Ionicons name="arrow-back" size={21} color={COLORS.title} />
        </Pressable>

        <Text style={styles.navTitle}>
          {isEditing ? 'Edit Profile' : 'Personal Info'}
        </Text>

        <Pressable
          onPress={handleToggleEdit}
          style={({ pressed }) => [
            styles.editToggleBtn,
            isEditing && styles.cancelToggleBtn,
            pressed && styles.buttonPressed,
          ]}
        >
          {!isEditing && <Ionicons name="pencil" size={13} color="#FFFFFF" />}
          <Text
            style={[
              styles.editToggleText,
              isEditing && styles.cancelToggleText,
            ]}
          >
            {isEditing ? 'Cancel' : 'Edit'}
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
              gap: 16,
            }}
          >
            {/* ─── Avatar Header Card ──────────────────────── */}
            <View style={styles.avatarCard}>
              <View style={styles.avatarRing}>
                <View style={styles.avatarWrapper}>
                  {form.profileImage ? (
                    <Image
                      source={{ uri: form.profileImage }}
                      style={styles.avatar}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.avatarPlaceholder}>
                      <Ionicons
                        name="person"
                        size={48}
                        color={COLORS.lightMuted}
                      />
                    </View>
                  )}

                  {uploadingImage && (
                    <View style={styles.avatarOverlay}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    </View>
                  )}
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.cameraBadge,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => setPickerModalVisible(true)}
                  disabled={uploadingImage}
                >
                  <Ionicons name="camera" size={16} color="#FFFFFF" />
                </Pressable>
              </View>

              <Text style={styles.avatarNameText}>
                {form.firstName
                  ? `${form.firstName} ${form.lastName}`
                  : 'Rider Partner'}
              </Text>
              <Pressable onPress={() => setPickerModalVisible(true)}>
                <Text style={styles.changePhotoText}>Change Profile Photo</Text>
              </Pressable>
            </View>

            {/* ─── Basic Details Card ──────────────────────── */}
            <View style={styles.formCard}>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionHeaderTitleNoMargin}>
                  Basic Details
                </Text>
                {!isEditing && (
                  <Pressable
                    onPress={handleToggleEdit}
                    style={({ pressed }) => [
                      styles.inlineEditBtn,
                      pressed && styles.buttonPressed,
                    ]}
                  >
                    <Ionicons
                      name="create-outline"
                      size={14}
                      color={COLORS.primary}
                    />
                    <Text style={styles.inlineEditText}>Edit</Text>
                  </Pressable>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>First Name</Text>
                <View
                  style={[
                    styles.inputContainer,
                    !isEditing && styles.disabledContainer,
                    isEditing &&
                      focusedField === 'firstName' &&
                      styles.inputFocused,
                  ]}
                >
                  <Ionicons
                    name="person-outline"
                    size={19}
                    color={
                      isEditing && focusedField === 'firstName'
                        ? COLORS.primary
                        : COLORS.muted
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    ref={firstNameRef}
                    style={[styles.input, !isEditing && styles.readOnlyText]}
                    value={form.firstName}
                    onChangeText={t => setForm({ ...form, firstName: t })}
                    placeholder="Enter first name"
                    placeholderTextColor={COLORS.lightMuted}
                    editable={isEditing}
                    onFocus={() => setFocusedField('firstName')}
                    onBlur={() => setFocusedField(null)}
                  />
                </View>
              </View>

              <View style={[styles.inputGroup, { marginBottom: 0 }]}>
                <Text style={styles.label}>Last Name</Text>
                <View
                  style={[
                    styles.inputContainer,
                    !isEditing && styles.disabledContainer,
                    isEditing &&
                      focusedField === 'lastName' &&
                      styles.inputFocused,
                  ]}
                >
                  <Ionicons
                    name="person-outline"
                    size={19}
                    color={
                      isEditing && focusedField === 'lastName'
                        ? COLORS.primary
                        : COLORS.muted
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.input, !isEditing && styles.readOnlyText]}
                    value={form.lastName}
                    onChangeText={t => setForm({ ...form, lastName: t })}
                    placeholder="Enter last name"
                    placeholderTextColor={COLORS.lightMuted}
                    editable={isEditing}
                    onFocus={() => setFocusedField('lastName')}
                    onBlur={() => setFocusedField(null)}
                  />
                </View>
              </View>
            </View>

            {/* ─── Verified (Read-Only) Card ───────────────── */}
            <View style={styles.formCard}>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionHeaderTitleNoMargin}>
                  Verified Contact Info
                </Text>
                <View style={styles.lockedPill}>
                  <Ionicons
                    name="shield-checkmark"
                    size={12}
                    color={COLORS.accent}
                  />
                  <Text style={styles.lockedPillText}>Verified</Text>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Phone Number</Text>
                <View style={[styles.inputContainer, styles.disabledContainer]}>
                  <Ionicons
                    name="call-outline"
                    size={19}
                    color={COLORS.muted}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.input, styles.disabledText]}
                    value={form.phone}
                    editable={false}
                  />
                  <Ionicons
                    name="lock-closed"
                    size={15}
                    color={COLORS.lightMuted}
                  />
                </View>
              </View>

              <View style={[styles.inputGroup, { marginBottom: 0 }]}>
                <Text style={styles.label}>Email Address</Text>
                <View style={[styles.inputContainer, styles.disabledContainer]}>
                  <Ionicons
                    name="mail-outline"
                    size={19}
                    color={COLORS.muted}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.input, styles.disabledText]}
                    value={form.email}
                    editable={false}
                  />
                  <Ionicons
                    name="lock-closed"
                    size={15}
                    color={COLORS.lightMuted}
                  />
                </View>
              </View>
            </View>
          </Animated.View>
        </ScrollView>

        {/* ─── Sticky Footer Save CTA (Visible only in Edit Mode) ── */}
        {isEditing && (
          <View style={styles.footerBar}>
            <Pressable
              style={({ pressed }) => [
                styles.saveButton,
                (!hasChanges || saving) && styles.disabledButton,
                pressed && hasChanges && styles.buttonPressed,
              ]}
              onPress={handleSave}
              disabled={!hasChanges || saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={19} color="#FFFFFF" />
                  <Text style={styles.saveText}>Save Changes</Text>
                </>
              )}
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* ─── Image Picker Bottom Sheet Modal ────────────── */}
      <Modal
        visible={pickerModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerModalVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setPickerModalVisible(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Update Profile Photo</Text>
            <Text style={styles.modalSubTitle}>
              Choose a clear photo of your face for faster verification
            </Text>

            <View style={styles.modalButtonRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.modalOptionBtn,
                  pressed && styles.buttonPressed,
                ]}
                onPress={() => handleImagePick('camera')}
              >
                <View
                  style={[
                    styles.optionIconContainer,
                    { backgroundColor: '#EFF6FF' },
                  ]}
                >
                  <Ionicons name="camera" size={24} color="#2563EB" />
                </View>
                <Text style={styles.modalOptionText}>Camera</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.modalOptionBtn,
                  pressed && styles.buttonPressed,
                ]}
                onPress={() => handleImagePick('gallery')}
              >
                <View
                  style={[
                    styles.optionIconContainer,
                    { backgroundColor: '#ECFDF5' },
                  ]}
                >
                  <Ionicons name="images" size={24} color="#059669" />
                </View>
                <Text style={styles.modalOptionText}>Gallery</Text>
              </Pressable>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && styles.buttonPressed,
              ]}
              onPress={() => setPickerModalVisible(false)}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

// ── STYLES ────────────────────────────────────────────────
const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    gap: 12,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.muted,
  },

  /* Nav Bar */
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.background,
  },
  navTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.title,
    letterSpacing: -0.2,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
  },
  cancelToggleBtn: {
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cancelToggleText: {
    color: COLORS.text,
  },

  /* Scroll Area */
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
  },

  /* Avatar Section */
  avatarCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 22,
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 12,
      },
      android: { elevation: 2 },
    }),
  },
  avatarRing: {
    position: 'relative',
    padding: 4,
    borderRadius: 62,
    borderWidth: 2,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  avatarWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    overflow: 'hidden',
    backgroundColor: COLORS.inputBg,
  },
  avatar: { width: '100%', height: '100%' },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  avatarOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: COLORS.cardBg,
    elevation: 4,
  },
  avatarNameText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.title,
    letterSpacing: -0.2,
  },
  changePhotoText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
    marginTop: 4,
  },

  /* Form Cards */
  formCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 10,
      },
      android: { elevation: 2 },
    }),
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionHeaderTitleNoMargin: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.title,
  },
  inlineEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  inlineEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  lockedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  lockedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  inputGroup: { marginBottom: 14 },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
    marginLeft: 2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: COLORS.inputBg,
  },
  inputFocused: {
    borderColor: COLORS.primary,
    backgroundColor: '#FFFFFF',
  },
  disabledContainer: {
    backgroundColor: COLORS.disabledBg,
    borderColor: COLORS.border,
  },
  inputIcon: { marginRight: 10 },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.title,
    paddingVertical: 0,
  },
  readOnlyText: { color: COLORS.title },
  disabledText: { color: COLORS.muted },

  /* Sticky Footer CTA */
  footerBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 8 : 16,
    backgroundColor: COLORS.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  saveButton: {
    height: 54,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  disabledButton: { opacity: 0.45 },
  buttonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },

  /* Modal Styles */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.cardBg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  modalHandle: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.title,
  },
  modalSubTitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 20,
    fontWeight: '500',
  },
  modalButtonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalOptionBtn: {
    flex: 1,
    backgroundColor: COLORS.inputBg,
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  optionIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOptionText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.title,
  },
  cancelBtn: {
    marginTop: 14,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.disabledBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.text,
  },
});
