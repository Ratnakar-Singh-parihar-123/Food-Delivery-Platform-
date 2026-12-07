import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  ScrollView,
  View,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar,
  Alert,
  Image,
  ActivityIndicator,
  Modal,
  TouchableWithoutFeedback,
  FlatList,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from '@react-native-vector-icons/material-icons';
import { launchImageLibrary } from 'react-native-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  getCustomerProfile,
  updateCustomerProfile,
  uploadCustomerImage,
  deleteCustomerImage,
  skipCustomerProfile,
  MAX_PROFILE_IMAGE_SIZE_BYTES,
  PROFILE_IMAGE_MIME_TYPES,
} from '../../api/customerApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { SOCKET_BASE } from '../../config/api';
import {
  getIndianNationalPhone,
  normalizeIndianPhone,
  normalizeIndianPhoneInput,
} from '../../utils/indianPhone';

// ── Server base for static files (images) ──
const STATIC_BASE = SOCKET_BASE || 'http://192.168.2.137:9000'; // no trailing slash

const CustomerProfile = ({ navigation }) => {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  // ── State ──
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [profileCompleted, setProfileCompleted] = useState(false);
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState(null);
  const [profileImage, setProfileImage] = useState(null);

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [originalData, setOriginalData] = useState({});

  // Modal visibility
  const [genderModalVisible, setGenderModalVisible] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  // ── Animations ──
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const checkProfile = async () => {
      try {
        const response = await getCustomerProfile();
        if (response.data.customer?.profileCompleted) {
          navigation.replace('MainTabs');
        }
      } catch (_) {}
    };
    checkProfile();
  }, [navigation]);

  useEffect(() => {
    if (profileCompleted) {
      navigation.replace('MainTabs');
    }
  }, [navigation, profileCompleted]);
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 750,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const genderOptions = [
    { label: 'Male', value: 'male' },
    { label: 'Female', value: 'female' },
    { label: 'Other', value: 'other' },
    { label: 'Clear', value: '' },
  ];

  // ── Fetch Profile ──
  const fetchProfile = async () => {
    try {
      setFetching(true);
      const response = await getCustomerProfile();
      const customer = response.data.customer;
      setFirstName(customer.firstName || '');
      setLastName(customer.lastName || '');
      setEmail(customer.email || '');
      setPhone(getIndianNationalPhone(customer.phone));
      setGender(customer.gender || '');
      setDateOfBirth(
        customer.dateOfBirth ? new Date(customer.dateOfBirth) : null,
      );
      // ✅ Set profileCompleted flag
      setProfileCompleted(customer.profileCompleted || false);

      // Build full image URL
      let imageUrl = null;
      if (customer.profileImage) {
        if (customer.profileImage.startsWith('http')) {
          imageUrl = customer.profileImage;
        } else {
          const path = customer.profileImage.startsWith('/')
            ? customer.profileImage
            : `/${customer.profileImage}`;
          imageUrl = `${STATIC_BASE}${path}`;
        }
      }
      setProfileImage(imageUrl);
      setOriginalData(customer);
    } catch (error) {
      Alert.alert('Error', 'Failed to load profile. Please try again.');
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, [fadeAnim, slideAnim]);

  // ── Navigate to MainTabs ──
  // ── Update Profile (no alert on success) ──
  const handleUpdate = async () => {
    if (!firstName.trim() || !lastName.trim()) {
      Alert.alert('Incomplete', 'First and last name are required.');
      return;
    }

    // ─── Email validation ──────────────────────────────────
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }

    // ─── Phone validation ──────────────────────────────────
    const normalizedPhone = normalizeIndianPhone(phone);
    if (!normalizedPhone) {
      Alert.alert(
        'Invalid Phone',
        'Please enter a valid Indian mobile number.',
      );
      return;
    }

    try {
      setLoading(true);
      const payload = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        phone: normalizedPhone,
        gender,
        dateOfBirth: dateOfBirth ? dateOfBirth.toISOString() : null,
      };
      await updateCustomerProfile(payload);
      navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
    } catch (error) {
      Alert.alert(
        'Update Failed',
        error.response?.data?.message || error.message,
      );
    } finally {
      setLoading(false);
    }
  };

  // ── Image Picker ──
  const pickImage = () => {
    launchImageLibrary(
      { mediaType: 'photo', includeBase64: false, quality: 0.7 },
      async response => {
        if (response.didCancel) return;
        if (response.errorCode) {
          Alert.alert('Error', response.errorMessage || 'Image picker error');
          return;
        }
        const asset = response.assets?.[0];
        if (!asset?.uri) {
          Alert.alert('Invalid image', 'Please select a valid photo.');
          return;
        }
        if (
          asset.type &&
          !PROFILE_IMAGE_MIME_TYPES.includes(asset.type.toLowerCase())
        ) {
          Alert.alert('Unsupported image', 'Choose a JPG, PNG, or WebP image.');
          return;
        }
        if (asset.fileSize > MAX_PROFILE_IMAGE_SIZE_BYTES) {
          Alert.alert('Image too large', 'Choose an image smaller than 5 MB.');
          return;
        }
        // Show local image optimistically
        setProfileImage(asset.uri);
        await uploadImage(asset);
      },
    );
  };

  // ── Upload Image ──
  const uploadImage = async asset => {
    try {
      setUploading(true);
      setUploadProgress(0);
      const formData = new FormData();
      formData.append('profileImage', {
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || 'profile.jpg',
      });
      const response = await uploadCustomerImage(formData, {
        onUploadProgress: event => {
          if (event.total > 0) {
            setUploadProgress(Math.min(event.loaded / event.total, 1));
          }
        },
      });
      let newImageUrl =
        response.data?.profileImage || response.data?.data?.profileImage;
      if (!newImageUrl) {
        throw new Error('The server did not return the uploaded image URL.');
      }
      if (!newImageUrl.startsWith('http')) {
        const path = newImageUrl.startsWith('/')
          ? newImageUrl
          : `/${newImageUrl}`;
        newImageUrl = `${STATIC_BASE}${path}`;
      }
      setProfileImage(newImageUrl);
      setUploadProgress(1);
    } catch (error) {
      Alert.alert(
        'Upload Failed',
        error.response?.data?.message || error.message,
      );
      // Revert to original
      const originalUrl = originalData.profileImage
        ? originalData.profileImage.startsWith('http')
          ? originalData.profileImage
          : `${STATIC_BASE}${originalData.profileImage}`
        : null;
      setProfileImage(originalUrl);
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  // ── Delete Image ──
  const handleDeleteImage = () => {
    Alert.alert(
      'Remove Photo',
      'Are you sure you want to remove your profile picture?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              setUploading(true);
              await deleteCustomerImage();
              setProfileImage(null);
              // No alert on success
            } catch (error) {
              Alert.alert(
                'Error',
                error.response?.data?.message || error.message,
              );
            } finally {
              setUploading(false);
            }
          },
        },
      ],
    );
  };

  // ── Gender Picker ──
  const selectGender = value => {
    setGender(value);
    setGenderModalVisible(false);
  };

  // ── Date Picker ──
  const onDateChange = (event, selectedDate) => {
    setDatePickerVisible(Platform.OS === 'ios');
    if (selectedDate) {
      setDateOfBirth(selectedDate);
    }
  };

  const showDatePicker = () => {
    setTempDate(dateOfBirth || new Date());
    setDatePickerVisible(true);
  };

  // ── Button press animation ──
  const animateButton = pressed => {
    Animated.spring(buttonScale, {
      toValue: pressed ? 0.96 : 1,
      useNativeDriver: true,
    }).start();
  };

  // ── Loading State ──
  if (fetching) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <AppText style={styles.loadingText}>Loading profile...</AppText>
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
      <LinearGradient
        colors={[COLORS.background, COLORS.primaryLight]}
        style={styles.gradientBg}
      >
        <Animated.View
          style={[
            styles.container,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
          >
            {/* Status Bar */}
            <View style={styles.statusBar}>
              <AppText style={styles.stepText}>Step 1 of 1</AppText>
              <View style={styles.dotsContainer}>
                <View style={[styles.dot, styles.dotActive]} />
                <View style={styles.dot} />
                <View style={styles.dot} />
                <View style={styles.dot} />
              </View>
            </View>

            {/* Avatar */}
            <View style={styles.profileSection}>
              <TouchableOpacity
                onPress={pickImage}
                onLongPress={profileImage ? handleDeleteImage : null}
                activeOpacity={0.8}
                disabled={uploading}
              >
                <View style={styles.avatarWrapper}>
                  {profileImage ? (
                    <Image
                      source={{ uri: profileImage }}
                      style={styles.avatarImage}
                      onError={() => setProfileImage(null)}
                    />
                  ) : (
                    <View style={styles.avatarPlaceholder}>
                      <Icon name="person" size={70} color={COLORS.subtle} />
                    </View>
                  )}
                  {uploading && (
                    <View style={styles.uploadingOverlay}>
                      <ActivityIndicator size="small" color={COLORS.onImage} />
                      <AppText style={styles.uploadProgressText}>
                        {Math.round(uploadProgress * 100)}%
                      </AppText>
                    </View>
                  )}
                  <View style={styles.cameraButton}>
                    <Icon
                      name="photo-camera"
                      size={20}
                      color={COLORS.onPrimary}
                    />
                  </View>
                </View>
              </TouchableOpacity>
              <AppText style={styles.avatarHint}>
                {profileImage ? 'Long press to remove' : 'Tap to add photo'}
              </AppText>
            </View>

            {/* Heading */}
            <View style={styles.headingSection}>
              <AppText style={styles.headingTitle}>
                Complete Your Profile
              </AppText>
              <AppText style={styles.headingSubtitle}>
                Let's personalize your account
              </AppText>
            </View>

            {/* Form */}
            <View style={styles.formSection}>
              <InputCard
                COLORS={COLORS}
                styles={styles}
                icon="person"
                placeholder="Enter your first name"
                value={firstName}
                onChangeText={setFirstName}
              />
              <InputCard
                COLORS={COLORS}
                styles={styles}
                icon="person-outline"
                placeholder="Enter your last name"
                value={lastName}
                onChangeText={setLastName}
              />
              <InputCard
                COLORS={COLORS}
                styles={styles}
                icon="phone"
                placeholder="Phone Number"
                value={phone}
                onChangeText={value =>
                  setPhone(normalizeIndianPhoneInput(value))
                }
                keyboardType="phone-pad"
              />
              <InputCard
                COLORS={COLORS}
                styles={styles}
                icon="email"
                placeholder="Enter your email address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
              />
              <InputCard
                COLORS={COLORS}
                styles={styles}
                icon="wc"
                placeholder="Gender"
                value={
                  gender ? gender.charAt(0).toUpperCase() + gender.slice(1) : ''
                }
                trailingIcon="expand-more"
                editable={false}
                onPress={() => setGenderModalVisible(true)}
              />
              <InputCard
                COLORS={COLORS}
                styles={styles}
                icon="calendar-today"
                placeholder="Date of Birth"
                value={dateOfBirth ? dateOfBirth.toLocaleDateString() : ''}
                trailingIcon="event"
                editable={false}
                onPress={showDatePicker}
              />
            </View>

            {/* Actions */}
            <View style={styles.actionSection}>
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={handleUpdate}
                  activeOpacity={0.8}
                  disabled={loading}
                  onPressIn={() => animateButton(true)}
                  onPressOut={() => animateButton(false)}
                >
                  <LinearGradient
                    colors={[COLORS.primary, COLORS.primaryDark]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.gradientButton}
                  >
                    {loading ? (
                      <ActivityIndicator
                        size="small"
                        color={COLORS.onPrimary}
                      />
                    ) : (
                      <>
                        <AppText style={styles.continueText}>Continue</AppText>
                        <View style={styles.iconCircle}>
                          <Icon
                            name="arrow-forward"
                            size={20}
                            color={COLORS.onPrimary}
                          />
                        </View>
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </Animated.View>

              <TouchableOpacity
                style={styles.skipButton}
                onPress={async () => {
                  try {
                    await skipCustomerProfile(); // API call

                    navigation.reset({
                      index: 0,
                      routes: [{ name: 'MainTabs' }],
                    });
                  } catch (error) {
                    Alert.alert(
                      'Error',
                      error.response?.data?.message || 'Something went wrong',
                    );
                  }
                }}
              >
                <AppText style={styles.skipText}>Skip for now</AppText>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      </LinearGradient>

      {/* ── Gender Picker Modal ── */}
      <Modal
        visible={genderModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setGenderModalVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setGenderModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalContent}>
                <View style={styles.modalHandle} />
                <AppText style={styles.modalTitle}>Select Gender</AppText>
                <FlatList
                  data={genderOptions}
                  keyExtractor={item => item.value}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.modalItem}
                      onPress={() => selectGender(item.value)}
                    >
                      <AppText style={styles.modalItemText}>
                        {item.label}
                      </AppText>
                      {gender === item.value && (
                        <Icon name="check" size={22} color={COLORS.primary} />
                      )}
                    </TouchableOpacity>
                  )}
                />
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* ── Date Picker ── */}
      {datePickerVisible && (
        <DateTimePicker
          value={tempDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onDateChange}
        />
      )}
    </SafeAreaView>
  );
};

// ── Reusable Input Card ──
const InputCard = ({
  COLORS,
  styles,
  icon,
  placeholder,
  value,
  onChangeText,
  trailingIcon,
  editable = true,
  keyboardType = 'default',
  onPress,
}) => {
  return (
    <TouchableOpacity
      activeOpacity={editable ? 1 : 0.7}
      onPress={onPress}
      disabled={editable}
    >
      <View style={styles.inputCard}>
        <Icon
          name={icon}
          size={24}
          color={COLORS.primary}
          style={styles.cardIcon}
        />
        <AppTextInput
          style={styles.textInput}
          placeholder={placeholder}
          placeholderTextColor={COLORS.subtle}
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          keyboardType={keyboardType}
          selectTextOnFocus={editable}
        />
        {trailingIcon && (
          <Icon name={trailingIcon} size={22} color={COLORS.muted} />
        )}
      </View>
    </TouchableOpacity>
  );
};

// ── Styles ──
const createStyles = COLORS =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    gradientBg: { flex: 1 },
    container: { flex: 1 },
    scrollContainer: {
      flexGrow: 1,
      paddingHorizontal: 22,
      paddingVertical: 26,
      justifyContent: 'space-between',
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: {
      marginTop: 12,
      fontSize: 16,
      color: COLORS.muted,
      fontWeight: '500',
    },
    statusBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 32,
    },
    stepText: {
      fontSize: 13,
      fontWeight: '600',
      letterSpacing: 0.5,
      color: COLORS.muted,
      textTransform: 'uppercase',
    },
    dotsContainer: { flexDirection: 'row' },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: COLORS.primary,
      opacity: 0.25,
      marginLeft: 6,
    },
    dotActive: { width: 28, borderRadius: 4, opacity: 1, marginLeft: 0 },
    profileSection: { alignItems: 'center', marginBottom: 30 },
    avatarWrapper: { width: 126, height: 126 },
    avatarPlaceholder: {
      width: 126,
      height: 126,
      borderRadius: 63,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 3,
      borderColor: COLORS.surface,
      justifyContent: 'center',
      alignItems: 'center',
      ...Platform.select({
        ios: {
          shadowColor: COLORS.primaryShadow,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.12,
          shadowRadius: 20,
        },
        android: { elevation: 6 },
      }),
    },
    avatarImage: {
      width: 126,
      height: 126,
      borderRadius: 63,
      borderWidth: 3,
      borderColor: COLORS.surface,
    },
    uploadingOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: COLORS.scrim,
      borderRadius: 60,
      justifyContent: 'center',
      alignItems: 'center',
    },
    uploadProgressText: {
      marginTop: 6,
      color: COLORS.onImage,
      fontSize: 12,
      fontWeight: '700',
    },
    cameraButton: {
      position: 'absolute',
      bottom: 2,
      right: 2,
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: COLORS.primary,
      borderWidth: 2,
      borderColor: COLORS.background,
      justifyContent: 'center',
      alignItems: 'center',
      ...Platform.select({
        ios: {
          shadowColor: COLORS.primaryShadow,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.25,
          shadowRadius: 10,
        },
        android: { elevation: 6 },
      }),
    },
    avatarHint: {
      marginTop: 8,
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '500',
    },
    headingSection: { alignItems: 'center', marginBottom: 28 },
    headingTitle: {
      fontSize: 30,
      fontWeight: '900',
      letterSpacing: -0.3,
      color: COLORS.title,
      marginBottom: 4,
    },
    headingSubtitle: {
      fontSize: 16,
      fontWeight: '400',
      color: COLORS.muted,
      letterSpacing: 0.2,
    },
    formSection: { flex: 1, marginBottom: 24 },
    inputCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: 19,
      paddingHorizontal: 16,
      height: 64,
      marginBottom: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COLORS.borderLight,
      ...Platform.select({
        ios: {
          shadowColor: COLORS.shadowColor,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
        },
        android: { elevation: 4 },
      }),
    },
    cardIcon: { marginRight: 14, opacity: 0.7 },
    textInput: {
      flex: 1,
      fontSize: 16,
      fontWeight: '500',
      color: COLORS.title,
      paddingVertical: 0,
      padding: 0,
    },
    actionSection: { paddingTop: 8 },
    primaryButton: {
      borderRadius: 16,
      overflow: 'hidden',
      marginBottom: 14,
      ...Platform.select({
        ios: {
          shadowColor: COLORS.primaryShadow,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.25,
          shadowRadius: 20,
        },
        android: { elevation: 8 },
      }),
    },
    gradientButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      height: 62,
      paddingHorizontal: 24,
    },
    continueText: {
      fontSize: 18,
      fontWeight: '700',
      color: COLORS.onPrimary,
      letterSpacing: 0.2,
    },
    iconCircle: {
      position: 'absolute',
      right: 18,
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: COLORS.overlaySurface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    skipButton: { alignItems: 'center', paddingVertical: 8 },
    skipText: {
      fontSize: 15,
      fontWeight: '500',
      color: COLORS.muted,
      textDecorationLine: 'underline',
    },
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: COLORS.scrim,
    },
    modalContent: {
      backgroundColor: COLORS.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: 32,
      maxHeight: '50%',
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
      fontWeight: '700',
      color: COLORS.title,
      marginBottom: 16,
    },
    modalItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },
    modalItemText: { fontSize: 16, color: COLORS.title, fontWeight: '500' },
  });

export default CustomerProfile;
