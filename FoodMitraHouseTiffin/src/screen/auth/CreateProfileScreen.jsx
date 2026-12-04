// screens/CreateProfileScreen.js
import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
  StatusBar,
  Animated,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import Geolocation from '@react-native-community/geolocation';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { storeUserData, setApproved } from '../../utils/storage';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';

const CreateProfileScreen = ({ navigation }) => {
  const [form, setForm] = useState({
    kitchenName: '',
    ownerName: '',
    address: '',
    city: '',
    pincode: '',
    phone: '',
  });
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(slideUp, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideUp]);

  const captureKitchenLocation = async () => {
    setLocationLoading(true);
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Kitchen location',
            message:
              'Your kitchen location is used to show your Tiffin House to nearby customers.',
            buttonPositive: 'Allow',
            buttonNegative: 'Cancel',
          },
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert(
            'Location required',
            'Allow location access to register your kitchen for nearby delivery.',
          );
          return;
        }
      } else {
        Geolocation.requestAuthorization('whenInUse');
      }

      const position = await new Promise((resolve, reject) => {
        Geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 60000,
        });
      });
      setLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      });
    } catch (error) {
      Alert.alert(
        'Unable to get location',
        error.message || 'Check location services and try again.',
      );
    } finally {
      setLocationLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.kitchenName || !form.ownerName || !form.address) {
      Alert.alert('Error', 'Please fill all required fields');
      return;
    }
    if (!location) {
      Alert.alert(
        'Kitchen location required',
        'Use your kitchen location so nearby customers can find your Tiffin House.',
      );
      return;
    }
    setLoading(true);
    try {
      const payload = {
        businessName: form.kitchenName,
        ownerFirstName: form.ownerName.split(' ')[0] || form.ownerName,
        ownerLastName: form.ownerName.split(' ').slice(1).join(' ') || '',
        address: {
          addressLine: form.address.trim(),
          city: form.city.trim(),
          pincode: form.pincode.trim(),
        },
        location,
        phone: form.phone,
      };

      const response = await tiffinHouseApi.createProfile(payload);
      const savedUser = {
        ...response.data?.data,
        hasProfile: true,
        businessName: form.kitchenName,
        ownerName: form.ownerName,
      };

      await storeUserData(savedUser);
      await setApproved(false);
      navigation.replace('PendingApproval');
    } catch (error) {
      Alert.alert('Error', error.message || 'Failed to create profile');
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = () => {
    Alert.alert(
      'Profile photo unavailable',
      'Photo upload is not connected yet. You can complete your business profile without it.',
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <Text style={styles.headerTitle}>Create Profile</Text>
        <View style={{ width: 40 }} />
      </View>

      <Animated.ScrollView
        style={[
          styles.container,
          { opacity: fadeAnim, transform: [{ translateY: slideUp }] },
        ]}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Image Upload */}
        <View style={styles.avatarSection}>
          <Pressable onPress={handleImageUpload} style={styles.avatarWrapper}>
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="camera-outline" size={32} color={COLORS.white} />
              <Text style={styles.avatarText}>Add Photo</Text>
            </View>
            <View style={styles.editIcon}>
              <Ionicons name="pencil" size={14} color={COLORS.white} />
            </View>
          </Pressable>
          <Text style={styles.avatarHint}>
            Profile photo upload is not available
          </Text>
        </View>

        {/* Form */}
        <View style={styles.formCard}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Kitchen / Tiffin Name *</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="storefront-outline"
                size={20}
                color={COLORS.primary}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="e.g. Tiffin House"
                placeholderTextColor="#9ca3af"
                value={form.kitchenName}
                onChangeText={text => setForm({ ...form, kitchenName: text })}
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Owner Name *</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="person-outline"
                size={20}
                color={COLORS.primary}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Full name"
                placeholderTextColor="#9ca3af"
                value={form.ownerName}
                onChangeText={text => setForm({ ...form, ownerName: text })}
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Address *</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="location-outline"
                size={20}
                color={COLORS.primary}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Street, area, landmark"
                placeholderTextColor="#9ca3af"
                value={form.address}
                onChangeText={text => setForm({ ...form, address: text })}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
              <Text style={styles.label}>City</Text>
              <View style={styles.inputWrapper}>
                <Ionicons
                  name="business-outline"
                  size={20}
                  color={COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="City"
                  placeholderTextColor="#9ca3af"
                  value={form.city}
                  onChangeText={text => setForm({ ...form, city: text })}
                />
              </View>
            </View>
            <View style={[styles.inputGroup, { flex: 1 }]}>
              <Text style={styles.label}>Pincode</Text>
              <View style={styles.inputWrapper}>
                <Ionicons
                  name="mail-outline"
                  size={20}
                  color={COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Pincode"
                  placeholderTextColor="#9ca3af"
                  keyboardType="numeric"
                  value={form.pincode}
                  onChangeText={text => setForm({ ...form, pincode: text })}
                />
              </View>
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Kitchen location *</Text>
            <Pressable
              onPress={captureKitchenLocation}
              disabled={locationLoading}
              style={({ pressed }) => [
                styles.locationButton,
                pressed && styles.buttonPressed,
                location && styles.locationButtonSelected,
              ]}
            >
              {locationLoading ? (
                <ActivityIndicator color={COLORS.primary} />
              ) : (
                <Ionicons
                  name={location ? 'checkmark-circle' : 'locate-outline'}
                  size={20}
                  color={COLORS.primary}
                />
              )}
              <Text style={styles.locationButtonText}>
                {locationLoading
                  ? 'Getting kitchen location…'
                  : location
                  ? 'Kitchen location set'
                  : 'Use current kitchen location'}
              </Text>
            </Pressable>
            <Text style={styles.locationHint}>
              Used to show your kitchen within customers’ delivery radius.
            </Text>
            {location ? (
              <MapView
                provider={PROVIDER_GOOGLE}
                style={styles.locationMap}
                initialRegion={{
                  latitude: location.lat,
                  longitude: location.lng,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                }}
              >
                <Marker
                  draggable
                  coordinate={{
                    latitude: location.lat,
                    longitude: location.lng,
                  }}
                  onDragEnd={event =>
                    setLocation({
                      lat: event.nativeEvent.coordinate.latitude,
                      lng: event.nativeEvent.coordinate.longitude,
                    })
                  }
                />
              </MapView>
            ) : null}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Phone (optional)</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="call-outline"
                size={20}
                color={COLORS.primary}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Phone number"
                placeholderTextColor="#9ca3af"
                keyboardType="phone-pad"
                value={form.phone}
                onChangeText={text => setForm({ ...form, phone: text })}
              />
            </View>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
            ]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.buttonGradient}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Text style={styles.buttonText}>Submit & Continue</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={20}
                    color={COLORS.white}
                  />
                </>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      </Animated.ScrollView>
    </SafeAreaView>
  );
};

// ─── STYLES ──────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: COLORS.title },

  // ─── AVATAR ──────────────────────────────────────────────
  avatarSection: {
    alignItems: 'center',
    marginVertical: 16,
  },
  avatarWrapper: {
    position: 'relative',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: COLORS.primary,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 48,
    backgroundColor: '#f0ece8',
  },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 48,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  editIcon: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  avatarHint: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 6,
  },

  // ─── FORM ────────────────────────────────────────────────
  formCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  inputGroup: { marginBottom: 14 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: '#faf8f7',
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    height: 46,
    fontSize: 14,
    color: COLORS.title,
    paddingVertical: 0,
  },
  textArea: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
  },
  locationButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: '#faf8f7',
  },
  locationButtonSelected: {
    borderColor: COLORS.primary,
    backgroundColor: '#fff7f2',
  },
  locationButtonText: {
    color: COLORS.title,
    fontSize: 14,
    fontWeight: '600',
  },
  locationHint: {
    marginTop: 6,
    color: COLORS.muted,
    fontSize: 12,
  },
  locationMap: {
    height: 220,
    marginTop: 10,
    borderRadius: 14,
    overflow: 'hidden',
  },

  // ─── BUTTON ──────────────────────────────────────────────
  button: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 8,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonPressed: {
    transform: [{ scale: 0.97 }],
  },
  buttonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  buttonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});

export default CreateProfileScreen;
