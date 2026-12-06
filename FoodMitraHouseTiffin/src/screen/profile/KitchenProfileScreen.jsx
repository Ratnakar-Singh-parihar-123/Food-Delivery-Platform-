// screens/partner/KitchenProfileScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  StatusBar,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';

const KitchenProfileScreen = ({ navigation }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [location, setLocation] = useState(null);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const response = await tiffinHouseApi.getProfile();
      const data = response.data?.data || {};
      setProfile({
        ...data,
        email: data.email || '',
        kitchenName: data.businessName || '',
        ownerName: `${data.ownerFirstName || ''} ${
          data.ownerLastName || ''
        }`.trim(),
        addressLine:
          typeof data.address === 'string'
            ? data.address
            : data.address?.addressLine || '',
        houseNumber: data.address?.houseNumber || '',
        street: data.address?.street || '',
        area: data.address?.area || '',
        locality: data.address?.locality || '',
        fullAddress: data.address?.fullAddress || '',
        city: data.address?.city || '',
        state: data.address?.state || '',
        pincode: data.address?.pincode || '',
      });
      const coordinates = data.location?.coordinates;
      if (
        Array.isArray(coordinates) &&
        coordinates.length === 2 &&
        typeof coordinates[1] === 'number' &&
        Number.isFinite(coordinates[1]) &&
        typeof coordinates[0] === 'number' &&
        Number.isFinite(coordinates[0])
      ) {
        setLocation({
          lat: coordinates[1],
          lng: coordinates[0],
        });
      } else if (
        typeof data.latitude === 'number' &&
        Number.isFinite(data.latitude) &&
        typeof data.longitude === 'number' &&
        Number.isFinite(data.longitude)
      ) {
        setLocation({
          lat: data.latitude,
          lng: data.longitude,
        });
      } else {
        setLocation(null);
      }
    } catch (error) {
      Alert.alert(
        'Profile unavailable',
        error.message || 'Unable to load profile',
      );
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    loadProfile();
  }, []);

  const captureCurrentLocation = async () => {
    setLocationLoading(true);
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert(
            'Location permission denied',
            'You can still save a manual address.',
          );
          return;
        }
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
        'GPS unavailable',
        error.message || 'Check device location settings and try again.',
      );
    } finally {
      setLocationLoading(false);
    }
  };

  const handleSave = async () => {
    const [ownerFirstName, ...ownerLastName] = profile.ownerName
      .trim()
      .split(/\s+/);
    setSaving(true);
    try {
      const response = await tiffinHouseApi.updateProfile({
        businessName: profile.kitchenName.trim(),
        ownerFirstName,
        ownerLastName: ownerLastName.join(' '),
        email: profile.email?.trim() || undefined,
        description: profile.description || '',
      });
      let updatedHouse = response.data?.data || {};
      if (location) {
        const locationResponse = await tiffinHouseApi.updateLocation({
          lat: location.lat,
          lng: location.lng,
        });
        updatedHouse = locationResponse.data?.data || updatedHouse;
      }
      const addressResponse = await tiffinHouseApi.updateAddress({
        addressLine: profile.addressLine.trim(),
        houseNumber: profile.houseNumber || '',
        street: profile.street || '',
        area: profile.area || '',
        locality: profile.locality || '',
        fullAddress: profile.fullAddress || profile.addressLine.trim(),
        landmark: profile.address?.landmark || '',
        city: profile.city || '',
        state: profile.state || '',
        pincode: profile.pincode || '',
        country: 'India',
      });
      updatedHouse = addressResponse.data?.data || updatedHouse;
      setProfile(current => ({ ...current, ...updatedHouse }));
      Alert.alert('Saved', 'Business profile updated.');
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Unable to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <Text style={styles.headerTitle}>Kitchen Profile</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading || !profile ? (
        <ActivityIndicator color={COLORS.primary} style={styles.loader} />
      ) : (
        <ScrollView
          style={styles.container}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.avatarContainer}>
              {profile.profileImage ? (
                <Image
                  source={{ uri: profile.profileImage }}
                  style={styles.avatar}
                />
              ) : (
                <View style={[styles.avatar, styles.avatarPlaceholder]}>
                  <Ionicons
                    name="storefront-outline"
                    size={34}
                    color={COLORS.primary}
                  />
                </View>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Kitchen Name</Text>
              <TextInput
                style={styles.input}
                value={profile.kitchenName}
                onChangeText={text =>
                  setProfile({ ...profile, kitchenName: text })
                }
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Owner Name</Text>
              <TextInput
                style={styles.input}
                value={profile.ownerName}
                onChangeText={text =>
                  setProfile({ ...profile, ownerName: text })
                }
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={profile.email}
                onChangeText={text => setProfile({ ...profile, email: text })}
                keyboardType="email-address"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={profile.phone || ''}
                editable={false}
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.sectionLabel}>Kitchen Address</Text>
            </View>

            <View style={styles.row}>
              <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.label}>House / Building</Text>
                <TextInput
                  style={styles.input}
                  value={profile.houseNumber || ''}
                  onChangeText={text =>
                    setProfile({ ...profile, houseNumber: text })
                  }
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={styles.label}>Street</Text>
                <TextInput
                  style={styles.input}
                  value={profile.street || ''}
                  onChangeText={text =>
                    setProfile({ ...profile, street: text })
                  }
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.label}>Area</Text>
                <TextInput
                  style={styles.input}
                  value={profile.area || ''}
                  onChangeText={text => setProfile({ ...profile, area: text })}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={styles.label}>Locality</Text>
                <TextInput
                  style={styles.input}
                  value={profile.locality || ''}
                  onChangeText={text =>
                    setProfile({ ...profile, locality: text })
                  }
                />
              </View>
            </View>

            <View style={styles.locationCard}>
              <View style={styles.locationHeader}>
                <View>
                  <Text style={styles.sectionLabel}>Kitchen Pin</Text>
                  <Text style={styles.locationStatusText}>
                    {location
                      ? `${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}`
                      : 'No GPS pin saved'}
                  </Text>
                </View>
                <Pressable
                  onPress={captureCurrentLocation}
                  disabled={locationLoading}
                  style={styles.locationButton}
                >
                  {locationLoading ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <Ionicons name="locate" size={18} color={COLORS.primary} />
                  )}
                  <Text style={styles.locationButtonText}>
                    {locationLoading ? 'Locating' : 'Use current'}
                  </Text>
                </Pressable>
              </View>
              {location ? (
                <MapView
                  provider={PROVIDER_GOOGLE}
                  style={styles.mapPreview}
                  initialRegion={{
                    latitude: location.lat,
                    longitude: location.lng,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                  }}
                  onRegionChangeComplete={region =>
                    setLocation({
                      lat: region.latitude,
                      lng: region.longitude,
                    })
                  }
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
              ) : (
                <View style={styles.mapPlaceholder}>
                  <Ionicons
                    name="map-outline"
                    size={28}
                    color={COLORS.primary}
                  />
                  <Text style={styles.mapPlaceholderText}>
                    Capture or move the kitchen pin before saving.
                  </Text>
                </View>
              )}
              {location ? (
                <Text style={styles.locationHint}>
                  Drag the pin to correct the exact kitchen location.
                </Text>
              ) : null}
              <View
                style={[
                  styles.locationReview,
                  profile.locationStatus === 'verified' &&
                    styles.locationReviewVerified,
                  profile.locationStatus === 'needs_correction' &&
                    styles.locationReviewCorrection,
                ]}
              >
                <Text style={styles.locationReviewTitle}>
                  Location review:{' '}
                  {profile.locationStatus === 'verified'
                    ? 'Verified'
                    : profile.locationStatus === 'needs_correction'
                      ? 'Correction required'
                      : profile.locationStatus === 'submitted'
                        ? 'Awaiting FoodMitra verification'
                        : profile.locationStatus === 'pending'
                          ? 'Not submitted'
                          : 'Review status unavailable'}
                </Text>
                <Text style={styles.locationReviewText}>
                  {profile.locationStatus === 'verified'
                    ? 'Your kitchen pin and address are verified for discovery.'
                    : profile.locationStatus === 'needs_correction'
                      ? profile.locationCorrection?.reason ||
                        'FoodMitra requested a correction. Contact support for details.'
                      : profile.locationStatus === 'submitted'
                        ? 'Customers cannot discover your house until this location is verified.'
                        : profile.locationStatus === 'pending'
                          ? 'Save your kitchen pin and address to submit them for review.'
                          : 'Refresh your profile or contact FoodMitra support.'}
                </Text>
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Complete Address</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={profile.fullAddress || profile.addressLine}
                onChangeText={text =>
                  setProfile({
                    ...profile,
                    addressLine: text,
                    fullAddress: text,
                  })
                }
                multiline
                numberOfLines={3}
              />
            </View>

            <View style={styles.row}>
              <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.label}>City</Text>
                <TextInput
                  style={styles.input}
                  value={profile.city}
                  onChangeText={text => setProfile({ ...profile, city: text })}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={styles.label}>Pincode</Text>
                <TextInput
                  style={styles.input}
                  value={profile.pincode}
                  onChangeText={text =>
                    setProfile({ ...profile, pincode: text })
                  }
                  keyboardType="numeric"
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={profile.description}
                onChangeText={text =>
                  setProfile({ ...profile, description: text })
                }
                multiline
                numberOfLines={4}
                placeholder="Tell customers about your kitchen..."
              />
            </View>

            <Text style={styles.accountStatus}>
              KYC status: {profile.kyc?.status || 'pending'}
            </Text>

            <Pressable
              style={styles.saveBtn}
              onPress={handleSave}
              disabled={saving}
            >
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                style={styles.saveGradient}
              >
                <Text style={styles.saveText}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: COLORS.title },
  container: { flex: 1, paddingHorizontal: 16 },
  card: {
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
    marginBottom: 20,
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  avatarPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.soft,
  },
  accountStatus: {
    marginBottom: 8,
    color: COLORS.muted,
    fontSize: 13,
  },
  loader: { flex: 1, marginTop: 40 },
  editPhotoBtn: {
    position: 'absolute',
    bottom: 0,
    right: '35%',
    backgroundColor: COLORS.primary,
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.white,
  },
  field: { marginBottom: 14 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    backgroundColor: '#faf8f7',
  },
  textArea: { height: 80, textAlignVertical: 'top', paddingTop: 10 },
  row: { flexDirection: 'row' },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.title,
  },
  locationCard: {
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#fffaf6',
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  locationStatusText: {
    marginTop: 3,
    fontSize: 11,
    color: COLORS.muted,
  },
  locationButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: COLORS.white,
  },
  locationButtonText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  mapPreview: {
    height: 220,
  },
  mapPlaceholder: {
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPlaceholderText: {
    marginTop: 8,
    color: COLORS.muted,
    fontSize: 12,
  },
  locationHint: {
    padding: 10,
    fontSize: 11,
    color: COLORS.muted,
  },
  locationReview: {
    margin: 10,
    marginTop: 0,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#fff7ed',
  },
  locationReviewVerified: {
    backgroundColor: '#f0fdf4',
  },
  locationReviewCorrection: {
    backgroundColor: '#fef2f2',
  },
  locationReviewTitle: {
    color: COLORS.title,
    fontSize: 12,
    fontWeight: '700',
  },
  locationReviewText: {
    color: COLORS.text,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  saveBtn: { marginTop: 8, borderRadius: 12, overflow: 'hidden' },
  saveGradient: { paddingVertical: 14, alignItems: 'center' },
  saveText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
});

export default KitchenProfileScreen;
