import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, View, Alert, Linking, FlatList } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Geolocation from '@react-native-community/geolocation';
import { PERMISSIONS, request, check, RESULTS } from 'react-native-permissions';

import ScreenHeader from '../../components/ScreenHeader';
import {
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
} from '../../api/addressApi';
import { getCustomerProfile } from '../../api/customerApi';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { fetchAddressFromCoords } from '../../services/locationService';
import { useAppUI } from '../../context/AppUIContext';
import {
  getIndianNationalPhone,
  normalizeIndianPhone,
  normalizeIndianPhoneInput,
} from '../../utils/indianPhone';

const EMPTY_FORM = {
  label: 'Home',
  fullName: '',
  phone: '',
  house: '',
  area: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  coordinates: null,
};

const ADDRESS_TYPES = [
  { id: 'Home', icon: 'home-outline' },
  { id: 'Office', icon: 'business-outline' },
  { id: 'Other', icon: 'location-outline' },
];

export default function AddressesScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const insets = useSafeAreaInsets();
  const selectMode = route.params?.selectMode || false;
  const {
    selectedAddress,
    setSelectedAddress,
  } = useAppUI();

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [selectedAddressId, setSelectedAddressId] = useState(
    selectedAddress?.id || selectedAddress?._id || null,
  );

  const [toast, setToast] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'success',
  });

  const modalTranslateY = useRef(new Animated.Value(-700)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const toastTranslateY = useRef(new Animated.Value(-120)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);

  const modalTitle = editingId ? 'Edit address' : 'Add new address';

  // ─── Toast helpers ───────────────────────────────────────
  const hideToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);

    Animated.parallel([
      Animated.timing(toastTranslateY, {
        toValue: -120,
        duration: 230,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setToast(current => ({ ...current, visible: false }));
    });
  }, [toastOpacity, toastTranslateY]);

  const showToast = useCallback(({ title, message, type = 'success' }) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);

    toastTranslateY.stopAnimation();
    toastOpacity.stopAnimation();
    toastTranslateY.setValue(-120);
    toastOpacity.setValue(0);

    setToast({ visible: true, title, message, type });

    requestAnimationFrame(() => {
      Animated.parallel([
        Animated.spring(toastTranslateY, {
          toValue: 0,
          damping: 13,
          stiffness: 170,
          mass: 0.8,
          useNativeDriver: true,
        }),
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    });

    toastTimer.current = setTimeout(() => {
      hideToast();
    }, 3000);
  }, [hideToast, toastOpacity, toastTranslateY]);

  // ─── Modal animations ────────────────────────────────────
  const openModalAnimation = useCallback(() => {
    modalTranslateY.setValue(-700);
    backdropOpacity.setValue(0);
    setModalVisible(true);

    requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.spring(modalTranslateY, {
          toValue: 0,
          damping: 13,
          stiffness: 155,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
    });
  }, [backdropOpacity, modalTranslateY]);

  const closeModal = callback => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(modalTranslateY, {
        toValue: -700,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setModalVisible(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      setErrors({});
      modalTranslateY.setValue(-700);
      backdropOpacity.setValue(0);
      if (typeof callback === 'function') setTimeout(callback, 80);
    });
  };

  // ─── Fetch customer profile ──────────────────────────────
  const fetchCustomerProfile = useCallback(async signal => {
    try {
      const response = await getCustomerProfile({ signal });
      if (signal?.aborted) return;
      const customer = response.data.customer;
      setCustomerProfile(customer);
      setForm(prev => ({
        ...prev,
        fullName: `${customer.firstName || ''} ${
          customer.lastName || ''
        }`.trim(),
        phone: getIndianNationalPhone(customer.phone) || '',
      }));
    } catch (error) {
      if (error?.code !== 'ERR_CANCELED') {
        console.warn('Failed to load customer profile:', error);
      }
    }
  }, []);

  // ─── Fetch addresses from API ────────────────────────────
  const fetchAddresses = useCallback(async signal => {
    try {
      setLoading(true);
      const response = await getAddresses({ signal });
      if (signal?.aborted) return;
      const transformed = (response.data || []).map(addr => {
        let coordinates = null;
        if (addr.location?.coordinates) {
          const [lng, lat] = addr.location.coordinates;
          coordinates = { latitude: lat, longitude: lng };
        }
        return {
          id: addr._id,
          label: (addr.label || 'Address').replace(/^./, char =>
            char.toUpperCase(),
          ),
          icon:
            addr.label === 'home'
              ? 'home-outline'
              : addr.label === 'work'
              ? 'business-outline'
              : 'location-outline',
          fullName: addr.name,
          phone: getIndianNationalPhone(addr.phone) || '',
          house: addr.addressLine,
          area: addr.landmark || '',
          landmark: '',
          city: addr.city,
          state: addr.state,
          pincode: addr.pincode,
          isDefault: addr.isDefault,
          coordinates,
        };
      });
      setAddresses(transformed);
      const selectedId = selectedAddress?.id || selectedAddress?._id;
      if (!selectedId) {
        const defaultAddress = transformed.find(address => address.isDefault);
        if (defaultAddress) setSelectedAddress(defaultAddress);
      } else {
        setSelectedAddressId(selectedId);
      }
    } catch (error) {
      if (error?.code !== 'ERR_CANCELED') {
        showToast({
          title: 'Error',
          message: error.response?.data?.message || 'Failed to load addresses',
          type: 'danger',
        });
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [selectedAddress?._id, selectedAddress?.id, setSelectedAddress, showToast]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCustomerProfile(controller.signal);
    fetchAddresses(controller.signal);
    return () => {
      controller.abort();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [fetchAddresses, fetchCustomerProfile]);

  // ─── Form helpers ────────────────────────────────────────
  const updateForm = (field, value) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!form.fullName.trim()) nextErrors.fullName = 'Full name required hai.';
    if (!/^[6-9]\d{9}$/.test(form.phone))
      nextErrors.phone = 'Valid 10-digit mobile number enter karein.';
    if (!form.house.trim())
      nextErrors.house = 'House, flat ya building required hai.';
    if (!form.area.trim()) nextErrors.area = 'Area ya locality required hai.';
    if (!form.city.trim()) nextErrors.city = 'City required hai.';
    if (!form.state.trim()) nextErrors.state = 'State required hai.';
    if (form.pincode.length !== 6)
      nextErrors.pincode = 'Valid 6-digit pincode enter karein.';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  // ─── Modal open/close ────────────────────────────────────
  const openAddModal = useCallback(locationDraft => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      fullName: `${customerProfile?.firstName || ''} ${
        customerProfile?.lastName || ''
      }`.trim(),
      phone: getIndianNationalPhone(customerProfile?.phone) || '',
      ...locationDraft,
    });
    setErrors({});
    openModalAnimation();
  }, [customerProfile, openModalAnimation]);

  useEffect(() => {
    const locationDraft = route.params?.locationDraft;
    if (!locationDraft) return;
    openAddModal(locationDraft);
    navigation.setParams({ locationDraft: null });
  }, [navigation, openAddModal, route.params?.locationDraft]);

  const openEditModal = address => {
    setEditingId(address.id);
    setForm({
      label: address.label,
      fullName: address.fullName,
      phone: getIndianNationalPhone(address.phone) || '',
      house: address.house,
      area: address.area,
      landmark: address.landmark,
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      coordinates: address.coordinates,
    });
    setErrors({});
    openModalAnimation();
  };

  // ─── Request permission ─────────────────────────────────
  const requestLocationPermission = async () => {
    try {
      const permission =
        Platform.OS === 'ios'
          ? PERMISSIONS.IOS.LOCATION_WHEN_IN_USE
          : PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION;

      const status = await check(permission);
      if (status === RESULTS.GRANTED) return true;
      if (status === RESULTS.DENIED) {
        const result = await request(permission);
        return result === RESULTS.GRANTED;
      }
      if (status === RESULTS.BLOCKED) {
        Alert.alert(
          'Location Permission',
          'Please enable location from settings.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open Settings',
              onPress: () => {
                try {
                  Linking.openSettings();
                } catch (e) {
                  console.error('Cannot open settings:', e);
                }
              },
            },
          ],
        );
        return false;
      }
      return false;
    } catch (error) {
      console.error('Permission error:', error);
      return false;
    }
  };

  // ─── Get current location with reverse geocoding ──────────
  const getCurrentLocation = async () => {
    try {
      const hasPermission = await requestLocationPermission();
      if (!hasPermission) {
        showToast({
          title: 'Permission denied',
          message: 'Location access required.',
          type: 'danger',
        });
        return;
      }

      if (!Geolocation) {
        showToast({
          title: 'Error',
          message: 'Location service unavailable.',
          type: 'danger',
        });
        return;
      }

      setIsFetchingLocation(true);

      Geolocation.getCurrentPosition(
        async position => {
          try {
            const { latitude, longitude } = position.coords;
            // Update coordinates
            setForm(prev => ({
              ...prev,
              coordinates: { latitude, longitude },
            }));

            // Reverse geocode
            const addressData = await fetchAddressFromCoords(
              latitude,
              longitude,
            );
            if (addressData) {
              setForm(prev => ({
                ...prev,
                city: addressData.city || prev.city,
                state: addressData.state || prev.state,
                pincode: addressData.pincode || prev.pincode,
                area: addressData.area || prev.area,
                landmark: addressData.landmark || prev.landmark,
                // house is intentionally NOT auto-filled (manual entry)
              }));
              showToast({
                title: 'Address filled',
                message: 'City, state, area and pincode auto‑filled.',
                type: 'success',
              });
            } else {
              showToast({
                title: 'Location captured',
                message: `Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(
                  4,
                )}\nPlease fill address manually.`,
                type: 'info',
              });
            }
          } catch (e) {
            console.error('Location processing error:', e);
            showToast({
              title: 'Error',
              message: 'Failed to process location.',
              type: 'danger',
            });
          } finally {
            setIsFetchingLocation(false);
          }
        },
        error => {
          console.warn('Geolocation error:', error);
          let msg = 'Unable to fetch location. ';
          if (error.code === 1) msg += 'Permission denied.';
          else if (error.code === 2) msg += 'GPS is off.';
          else if (error.code === 3) msg += 'Timeout.';
          else msg += error.message || 'Unknown error.';
          showToast({ title: 'Location error', message: msg, type: 'danger' });
          setIsFetchingLocation(false);
        },
        { enableHighAccuracy: true, timeout: 20000 },
      );
    } catch (e) {
      console.error('getCurrentLocation error:', e);
      setIsFetchingLocation(false);
      showToast({
        title: 'Error',
        message: 'Something went wrong.',
        type: 'danger',
      });
    }
  };

  // ─── Save address ────────────────────────────────────────
  const handleSaveAddress = async () => {
    if (!validateForm()) return;

    // Map label to backend enum
    const labelMap = {
      Home: 'home',
      Office: 'work',
      Other: 'other',
    };
    const backendLabel = labelMap[form.label] || 'home';

    const payload = {
      label: backendLabel,
      name: form.fullName.trim(),
      phone: normalizeIndianPhone(form.phone),
      addressLine: form.house.trim(),
      landmark: form.area.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
    };

    if (form.coordinates) {
      payload.location = {
        coordinates: [form.coordinates.longitude, form.coordinates.latitude],
      };
    }

    try {
      if (editingId) {
        await updateAddress(editingId, payload);
      } else {
        await addAddress(payload);
      }
      await fetchAddresses();
      closeModal(() => {
        showToast({
          title: editingId ? 'Address updated' : 'Address saved',
          message: 'Your address has been saved successfully.',
          type: 'success',
        });
      });
    } catch (error) {
      console.error('Save address error:', error);
      showToast({
        title: 'Error',
        message: error.response?.data?.message || 'Failed to save address',
        type: 'danger',
      });
    }
  };

  // ─── Set default address ─────────────────────────────────
  const setDefault = async addressId => {
    try {
      await setDefaultAddress(addressId);
      await fetchAddresses();
      const selected = addresses.find(address => address.id === addressId);
      if (selected) setSelectedAddress(selected);
      showToast({
        title: 'Default updated',
        message: 'Primary address changed successfully.',
        type: 'info',
      });
    } catch (error) {
      showToast({
        title: 'Error',
        message: error.response?.data?.message || 'Failed to update default',
        type: 'danger',
      });
    }
  };

  // ─── Remove address ──────────────────────────────────────
  const removeAddress = async addressId => {
    try {
      await deleteAddress(addressId);
      if (
        String(selectedAddress?._id || selectedAddress?.id) ===
        String(addressId)
      ) {
        setSelectedAddress(null);
      }
      await fetchAddresses();
      showToast({
        title: 'Address removed',
        message: 'Address deleted successfully.',
        type: 'danger',
      });
    } catch (error) {
      showToast({
        title: 'Error',
        message: error.response?.data?.message || 'Failed to delete address',
        type: 'danger',
      });
    }
  };

  // ─── SELECT ADDRESS (FIXED) ───────────────────────────────

  // ... inside your component

  // ... inside your component

  const handleSelectAddress = address => {
    if (!address) {
      showToast({
        title: 'Error',
        message: 'Please select a valid address.',
        type: 'info',
      });
      return;
    }

    setSelectedAddress(address);
    setSelectedAddressId(address.id);

    // Preserve existing navigation while synchronizing the central address.
    const parent = navigation.getParent();
    if (parent) {
      parent.navigate('Checkout', { selectedAddress: address });
    } else {
      navigation.navigate('Checkout', { selectedAddress: address });
    }
  };

  // ─── Toast theme ─────────────────────────────────────────
  const toastTheme = useMemo(() => {
    if (toast.type === 'danger') {
      return {
        icon: 'trash-outline',
        iconColor: COLORS.danger,
        iconBackground: COLORS.dangerSoft,
        borderColor: COLORS.dangerBorder,
      };
    }
    if (toast.type === 'info') {
      return {
        icon: 'information-circle-outline',
        iconColor: COLORS.info,
        iconBackground: COLORS.infoSoft,
        borderColor: COLORS.infoBorder,
      };
    }
    return {
      icon: 'checkmark-circle-outline',
      iconColor: COLORS.success,
      iconBackground: COLORS.successSoft,
      borderColor: COLORS.successBorder,
    };
  }, [COLORS, toast.type]);

  // ─── Render address item ─────────────────────────────────
  const renderAddressItem = ({ item: address }) => {
    const isSelected = selectedAddressId === address.id;
    const isDefault = address.isDefault;

    return (
      <Pressable
        onPress={() => {
          if (selectMode) {
            setSelectedAddressId(address.id);
            // Optionally auto-select without footer button:
            // handleSelectAddress(address);
          }
        }}
        style={({ pressed }) => [
          styles.addressCard,
          isDefault && styles.defaultAddressCard,
          isSelected && styles.selectedAddressCard,
          pressed && styles.pressed,
        ]}
      >
        {isDefault && <View style={styles.defaultTopLine} />}
        {isSelected && (
          <View style={styles.selectedOverlay}>
            <Ionicons
              name="checkmark-circle"
              size={28}
              color={COLORS.primary}
            />
          </View>
        )}
        <View style={styles.addressTop}>
          <View
            style={[styles.addressIcon, isDefault && styles.defaultAddressIcon]}
          >
            <Ionicons name={address.icon} size={21} color={COLORS.primary} />
          </View>
          <View style={styles.addressContent}>
            <View style={styles.addressTitleRow}>
              <AppText style={styles.addressTitle}>{address.label}</AppText>
              {isDefault && (
                <View style={styles.defaultBadge}>
                  <Ionicons
                    name="checkmark-circle"
                    size={12}
                    color={COLORS.success}
                  />
                  <AppText style={styles.defaultBadgeText}>Default</AppText>
                </View>
              )}
              {isSelected && selectMode && (
                <View style={styles.selectedBadge}>
                  <Ionicons name="checkmark" size={12} color={COLORS.onPrimary} />
                  <AppText style={styles.selectedBadgeText}>Selected</AppText>
                </View>
              )}
            </View>
            <AppText style={styles.personName}>
              {address.fullName} • {address.phone}
            </AppText>
            <AppText style={styles.addressText}>
              {address.house}, {address.area}, {address.city}, {address.state} -{' '}
              {address.pincode}
            </AppText>
            {address.coordinates && (
              <AppText style={styles.coordText}>
                📍 {address.coordinates.latitude.toFixed(4)},{' '}
                {address.coordinates.longitude.toFixed(4)}
              </AppText>
            )}
          </View>
        </View>

        {!selectMode && (
          <>
            <View style={styles.cardDivider} />
            <View style={styles.addressActions}>
              {!isDefault ? (
                <Pressable
                  onPress={() => setDefault(address.id)}
                  style={({ pressed }) => [
                    styles.actionButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={COLORS.primary}
                  />
                  <AppText style={styles.actionText}>Set default</AppText>
                </Pressable>
              ) : (
                <View style={styles.defaultActionPlaceholder}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={16}
                    color={COLORS.success}
                  />
                  <AppText style={styles.defaultActionText}>Primary address</AppText>
                </View>
              )}

              <View style={styles.actionRight}>
                <Pressable
                  onPress={() => openEditModal(address)}
                  style={({ pressed }) => [
                    styles.iconButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="create-outline"
                    size={18}
                    color={COLORS.title}
                  />
                </Pressable>
                <Pressable
                  onPress={() => removeAddress(address.id)}
                  style={({ pressed }) => [
                    styles.iconButton,
                    styles.deleteButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={COLORS.danger}
                  />
                </Pressable>
              </View>
            </View>
          </>
        )}
      </Pressable>
    );
  };

  // ─── Loading state ────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader
          navigation={navigation}
          title="Saved addresses"
          subtitle="Loading your addresses..."
        />
        <View
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
        >
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  // ─── Render ──────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title={selectMode ? 'Select address' : 'Saved addresses'}
        subtitle={
          selectMode
            ? 'Choose a delivery address'
            : `${addresses.length} delivery locations saved`
        }
        rightComponent={
          selectMode ? (
            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.cancelButton}
            >
              <AppText style={styles.cancelText}>Cancel</AppText>
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {!selectMode && (
          <View style={styles.heroCard}>
            <View style={styles.heroGlowOne} />
            <View style={styles.heroGlowTwo} />
            <View style={styles.heroIcon}>
              <Ionicons
                name="navigate-outline"
                size={24}
                color={COLORS.onPrimary}
              />
            </View>
            <View style={styles.heroContent}>
              <AppText style={styles.heroTitle}>Make Your Delivery Faster</AppText>
              <AppText style={styles.heroText}>
                Save an accurate address so your delivery partner can reach you
                faster.
              </AppText>
            </View>
            <View style={styles.addressCount}>
              <AppText style={styles.addressCountNumber}>{addresses.length}</AppText>
              <AppText style={styles.addressCountLabel}>SAVED</AppText>
            </View>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <View>
            <AppText style={styles.sectionTitle}>Your locations</AppText>
            <AppText style={styles.sectionSubtitle}>
              {selectMode
                ? 'Tap to select a delivery address'
                : 'Make Your Delivery Faster'}
            </AppText>
          </View>
          {addresses.length > 0 && !selectMode && (
            <View style={styles.secureBadge}>
              <Ionicons
                name="shield-checkmark"
                size={13}
                color={COLORS.success}
              />
              <AppText style={styles.secureBadgeText}>SECURE</AppText>
            </View>
          )}
        </View>

        {addresses.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="location-outline"
                size={38}
                color={COLORS.primary}
              />
            </View>
            <AppText style={styles.emptyTitle}>No saved address</AppText>
            <AppText style={styles.emptyText}>
              {selectMode
                ? 'Please add an address first.'
                : 'Apna pehla delivery address add karein.'}
            </AppText>
          </View>
        ) : (
          <FlatList
            data={addresses}
            renderItem={renderAddressItem}
            keyExtractor={item => item.id}
            showsVerticalScrollIndicator={false}
            scrollEnabled={false}
            contentContainerStyle={styles.addressList}
          />
        )}

        {!selectMode && (
          <Pressable
            onPress={openAddModal}
            style={({ pressed }) => [
              styles.addAddressButton,
              pressed && styles.addAddressButtonPressed,
            ]}
          >
            <View style={styles.addIcon}>
              <Ionicons name="add" size={22} color={COLORS.primary} />
            </View>
            <View style={styles.addButtonContent}>
              <AppText style={styles.addAddressText}>Add new address</AppText>
              <AppText style={styles.addAddressSubtitle}>
                Save a New Delivery Location
              </AppText>
            </View>
            <Ionicons name="arrow-forward" size={19} color={COLORS.onPrimary} />
          </Pressable>
        )}
      </ScrollView>

      {selectMode && addresses.length > 0 && (
        <View style={[styles.fixedFooter, { paddingBottom: insets.bottom }]}>
          <Pressable
            onPress={() => {
              const selected = addresses.find(a => a.id === selectedAddressId);
              handleSelectAddress(selected);
            }}
            style={({ pressed }) => [
              styles.selectButton,
              pressed && styles.selectButtonPressed,
              !selectedAddressId && styles.selectButtonDisabled,
            ]}
            disabled={!selectedAddressId}
          >
            <AppText style={styles.selectButtonText}>
              {selectedAddressId ? 'Select Address' : 'Choose an address'}
            </AppText>
          </Pressable>
        </View>
      )}

      {toast.visible && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.toastWrapper,
            {
              top: insets.top + 10,
              opacity: toastOpacity,
              transform: [{ translateY: toastTranslateY }],
            },
          ]}
        >
          <View style={[styles.toast, { borderColor: toastTheme.borderColor }]}>
            <View
              style={[
                styles.toastIcon,
                { backgroundColor: toastTheme.iconBackground },
              ]}
            >
              <Ionicons
                name={toastTheme.icon}
                size={22}
                color={toastTheme.iconColor}
              />
            </View>
            <View style={styles.toastContent}>
              <AppText style={styles.toastTitle}>{toast.title}</AppText>
              <AppText style={styles.toastMessage} numberOfLines={2}>
                {toast.message}
              </AppText>
            </View>
            <Pressable
              onPress={hideToast}
              hitSlop={10}
              style={({ pressed }) => [
                styles.toastCloseButton,
                pressed && styles.toastClosePressed,
              ]}
            >
              <Ionicons name="close" size={19} color={COLORS.text} />
            </Pressable>
          </View>
        </Animated.View>
      )}

      <Modal
        visible={modalVisible}
        transparent
        statusBarTranslucent
        animationType="none"
        onRequestClose={() => closeModal()}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Animated.View
            style={[styles.backdrop, { opacity: backdropOpacity }]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => closeModal()}
            />
          </Animated.View>

          <Animated.View
            style={[
              styles.modalCard,
              { transform: [{ translateY: modalTranslateY }] },
            ]}
          >
            <SafeAreaView style={styles.modalSafeArea} edges={['top']}>
              <View style={styles.modalHeader}>
                <View>
                  <AppText style={styles.modalEyebrow}>DELIVERY LOCATION</AppText>
                  <AppText style={styles.modalTitle}>{modalTitle}</AppText>
                </View>
                <Pressable
                  onPress={() => closeModal()}
                  style={styles.closeButton}
                >
                  <Ionicons name="close" size={21} color={COLORS.title} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.modalBody}
                contentContainerStyle={styles.modalContentWrapper}
                keyboardShouldPersistTaps="handled"
              >
                <AppText style={styles.sectionLabel}>Address type</AppText>
                <View style={styles.typeRow}>
                  {ADDRESS_TYPES.map(type => {
                    const selected = form.label === type.id;
                    return (
                      <Pressable
                        key={type.id}
                        onPress={() => updateForm('label', type.id)}
                        style={[
                          styles.typeButton,
                          selected && styles.typeButtonSelected,
                        ]}
                      >
                        <Ionicons
                          name={type.icon}
                          size={18}
                          color={selected ? COLORS.onPrimary : COLORS.primary}
                        />
                        <AppText
                          style={[
                            styles.typeText,
                            selected && styles.typeTextSelected,
                          ]}
                        >
                          {type.id}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <FormInput
                  icon="person-outline"
                  label="Full name"
                  placeholder="Receiver ka full name"
                  value={form.fullName}
                  error={errors.fullName}
                  autoCapitalize="words"
                  onChangeText={value => updateForm('fullName', value)}
                  editable={false}
                />

                <FormInput
                  icon="call-outline"
                  label="Mobile number"
                  placeholder="10-digit mobile number"
                  value={form.phone}
                  error={errors.phone}
                  keyboardType="number-pad"
                  maxLength={20}
                  onChangeText={value =>
                    updateForm('phone', normalizeIndianPhoneInput(value))
                  }
                  editable={!getIndianNationalPhone(form.phone)}
                />

                <FormInput
                  icon="home-outline"
                  label="House / flat / building"
                  placeholder="House no., flat ya building"
                  value={form.house}
                  error={errors.house}
                  onChangeText={value => updateForm('house', value)}
                />

                <FormInput
                  icon="map-outline"
                  label="Area / locality"
                  placeholder="Area, street ya locality"
                  value={form.area}
                  error={errors.area}
                  onChangeText={value => updateForm('area', value)}
                />

                <FormInput
                  icon="flag-outline"
                  label="Landmark (optional)"
                  placeholder="Nearby landmark"
                  value={form.landmark}
                  error={errors.landmark}
                  onChangeText={value => updateForm('landmark', value)}
                />

                <View style={styles.twoColumnRow}>
                  <View style={styles.halfField}>
                    <FormInput
                      icon="business-outline"
                      label="City"
                      placeholder="City"
                      value={form.city}
                      error={errors.city}
                      onChangeText={value => updateForm('city', value)}
                    />
                  </View>
                  <View style={styles.halfField}>
                    <FormInput
                      icon="map-outline"
                      label="State"
                      placeholder="State"
                      value={form.state}
                      error={errors.state}
                      onChangeText={value => updateForm('state', value)}
                    />
                  </View>
                </View>

                <FormInput
                  icon="pin-outline"
                  label="Pincode"
                  placeholder="6-digit pincode"
                  value={form.pincode}
                  error={errors.pincode}
                  keyboardType="number-pad"
                  maxLength={6}
                  onChangeText={value =>
                    updateForm('pincode', value.replace(/[^0-9]/g, ''))
                  }
                />

                <Pressable
                  onPress={getCurrentLocation}
                  disabled={isFetchingLocation}
                  style={({ pressed }) => [
                    styles.locationButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="location-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                  <AppText style={styles.locationButtonText}>
                    {isFetchingLocation
                      ? 'Getting location...'
                      : form.coordinates
                      ? `📍 ${form.coordinates.latitude.toFixed(
                          4,
                        )}, ${form.coordinates.longitude.toFixed(4)}`
                      : 'Use current location'}
                  </AppText>
                  {form.coordinates && (
                    <Pressable
                      onPress={() => updateForm('coordinates', null)}
                      hitSlop={10}
                    >
                      <Ionicons
                        name="close-circle"
                        size={18}
                        color={COLORS.subtle}
                      />
                    </Pressable>
                  )}
                </Pressable>

                <View style={styles.coordRow}>
                  <View style={styles.halfField}>
                    <AppText style={styles.fieldLabel}>Latitude (optional)</AppText>
                    <AppTextInput
                      style={styles.manualInput}
                      placeholder="e.g. 22.7196"
                      keyboardType="numeric"
                      value={form.coordinates?.latitude?.toString() || ''}
                      onChangeText={value => {
                        const lat = parseFloat(value);
                        if (!isNaN(lat)) {
                          updateForm('coordinates', {
                            ...form.coordinates,
                            latitude: lat,
                          });
                        }
                      }}
                    />
                  </View>
                  <View style={styles.halfField}>
                    <AppText style={styles.fieldLabel}>Longitude (optional)</AppText>
                    <AppTextInput
                      style={styles.manualInput}
                      placeholder="e.g. 75.8577"
                      keyboardType="numeric"
                      value={form.coordinates?.longitude?.toString() || ''}
                      onChangeText={value => {
                        const lng = parseFloat(value);
                        if (!isNaN(lng)) {
                          updateForm('coordinates', {
                            ...form.coordinates,
                            longitude: lng,
                          });
                        }
                      }}
                    />
                  </View>
                </View>

                <View style={{ height: 20 }} />
              </ScrollView>

              <View style={styles.modalFooter}>
                <Pressable
                  onPress={handleSaveAddress}
                  style={({ pressed }) => [
                    styles.saveButton,
                    pressed && styles.saveButtonPressed,
                  ]}
                >
                  <AppText style={styles.saveButtonText}>
                    {editingId ? 'Update address' : 'Save address'}
                  </AppText>
                  <View style={styles.saveIcon}>
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={COLORS.primary}
                    />
                  </View>
                </Pressable>
              </View>
            </SafeAreaView>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

// ─── FormInput component ──────────────────────────────────
function FormInput({
  icon,
  label,
  error,
  style,
  editable = true,
  ...inputProps
}) {
  const { colors } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  return (
    <View style={[styles.fieldWrapper, style]}>
      <AppText style={styles.fieldLabel}>{label}</AppText>
      <View
        style={[
          styles.inputContainer,
          error && styles.inputContainerError,
          !editable && styles.inputDisabled,
        ]}
      >
        <View style={styles.inputIcon}>
          <Ionicons
            name={icon}
            size={18}
            color={error ? COLORS.danger : COLORS.primary}
          />
        </View>
        <AppTextInput
          {...inputProps}
          style={[styles.input, !editable && styles.inputDisabledText]}
          placeholderTextColor={COLORS.subtle}
          selectionColor={COLORS.primary}
          editable={editable}
        />
      </View>
      {error && (
        <View style={styles.errorRow}>
          <Ionicons
            name="alert-circle-outline"
            size={14}
            color={COLORS.danger}
          />
          <AppText style={styles.errorText}>{error}</AppText>
        </View>
      )}
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────
const createStyles = COLORS => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 130 },

  heroCard: {
    minHeight: 112,
    padding: 16,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 25,
    backgroundColor: COLORS.primaryDark,
    shadowColor: COLORS.primaryShadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.17,
    shadowRadius: 18,
    elevation: 7,
  },
  heroGlowOne: {
    position: 'absolute',
    top: -65,
    right: -25,
    width: 155,
    height: 155,
    borderRadius: 78,
    backgroundColor: COLORS.primaryShadow,
  },
  heroGlowTwo: {
    position: 'absolute',
    left: -70,
    bottom: -90,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  heroIcon: {
    width: 50,
    height: 50,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
  },
  heroContent: { flex: 1, marginLeft: 12 },
  heroTitle: { color: COLORS.onPrimary, fontSize: 13, fontWeight: '900' },
  heroText: {
    marginTop: 5,
    color: COLORS.onImage,
    fontSize: 9,
    lineHeight: 14,
  },
  addressCount: {
    minWidth: 48,
    height: 48,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: COLORS.white,
  },
  addressCountNumber: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: '900',
  },
  addressCountLabel: {
    marginTop: 1,
    color: COLORS.muted,
    fontSize: 6.5,
    fontWeight: '900',
  },

  sectionHeader: {
    marginTop: 24,
    marginBottom: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { color: COLORS.title, fontSize: 17, fontWeight: '900' },
  sectionSubtitle: { marginTop: 4, color: COLORS.muted, fontSize: 9 },
  secureBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: COLORS.successSoft,
  },
  secureBadgeText: {
    marginLeft: 4,
    color: COLORS.success,
    fontSize: 7.5,
    fontWeight: '900',
  },

  addressList: { gap: 13, paddingBottom: 8 },
  addressCard: {
    position: 'relative',
    overflow: 'hidden',
    padding: 17,
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.white,
    shadowColor: COLORS.shadowColor,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  defaultAddressCard: { borderColor: COLORS.successBorder },
  selectedAddressCard: {
    borderColor: COLORS.primary,
    borderWidth: 2,
    backgroundColor: COLORS.primaryLight,
  },
  defaultTopLine: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: COLORS.success,
  },
  selectedOverlay: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 5,
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 2,
    shadowColor: COLORS.shadowColor,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  addressTop: { flexDirection: 'row' },
  addressIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.soft,
  },
  defaultAddressIcon: { backgroundColor: COLORS.successLight },
  addressContent: { flex: 1, marginLeft: 12 },
  addressTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  addressTitle: { color: COLORS.title, fontSize: 14, fontWeight: '900' },
  defaultBadge: {
    marginLeft: 9,
    paddingHorizontal: 7,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.successSoft,
  },
  defaultBadgeText: {
    marginLeft: 3,
    color: COLORS.success,
    fontSize: 7.5,
    fontWeight: '900',
  },
  selectedBadge: {
    marginLeft: 9,
    paddingHorizontal: 7,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  selectedBadgeText: {
    marginLeft: 3,
    color: COLORS.onPrimary,
    fontSize: 7.5,
    fontWeight: '900',
  },
  personName: {
    marginTop: 7,
    color: COLORS.text,
    fontSize: 9.5,
    fontWeight: '700',
  },
  addressText: {
    marginTop: 6,
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
  },

  cardDivider: { height: StyleSheet.hairlineWidth, marginVertical: 15, backgroundColor: COLORS.borderLight },
  addressActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    backgroundColor: COLORS.soft,
  },
  actionText: {
    marginLeft: 5,
    color: COLORS.primary,
    fontSize: 8.5,
    fontWeight: '900',
  },
  defaultActionPlaceholder: { flexDirection: 'row', alignItems: 'center' },
  defaultActionText: {
    marginLeft: 5,
    color: COLORS.success,
    fontSize: 8.5,
    fontWeight: '800',
  },
  actionRight: { flexDirection: 'row', gap: 8 },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  deleteButton: {
    borderColor: COLORS.dangerBorder,
    backgroundColor: COLORS.dangerLight,
  },

  addAddressButton: {
    minHeight: 66,
    marginTop: 18,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 15,
    elevation: 7,
  },
  addAddressButtonPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  addIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  addButtonContent: { flex: 1, marginLeft: 11 },
  addAddressText: { color: COLORS.onPrimary, fontSize: 13, fontWeight: '900' },
  addAddressSubtitle: {
    marginTop: 4,
    color: COLORS.onImage,
    fontSize: 8.5,
  },

  emptyState: {
    paddingVertical: 75,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 25,
    backgroundColor: COLORS.white,
  },
  emptyIcon: {
    width: 82,
    height: 82,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.soft,
  },
  emptyTitle: {
    marginTop: 18,
    color: COLORS.title,
    fontSize: 17,
    fontWeight: '900',
  },
  emptyText: { marginTop: 7, color: COLORS.muted, fontSize: 10 },

  pressed: { opacity: 0.76, transform: [{ scale: 0.97 }] },

  toastWrapper: {
    position: 'absolute',
    left: 15,
    right: 15,
    zIndex: 999,
    elevation: 30,
  },
  toast: {
    minHeight: 72,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    shadowColor: COLORS.shadowColor,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 15,
  },
  toastIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastContent: { flex: 1, marginLeft: 11 },
  toastTitle: { color: COLORS.title, fontSize: 11.5, fontWeight: '900' },
  toastMessage: {
    marginTop: 4,
    color: COLORS.muted,
    fontSize: 8.5,
    lineHeight: 13,
  },
  toastCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.elevatedSurface,
  },
  toastClosePressed: { opacity: 0.7, transform: [{ scale: 0.94 }] },

  modalRoot: { flex: 1, justifyContent: 'flex-start' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.scrim,
  },
  modalCard: {
    height: '92%',
    overflow: 'hidden',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    backgroundColor: COLORS.background,
    shadowColor: COLORS.shadowColor,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 20,
  },
  modalSafeArea: { flex: 1, backgroundColor: COLORS.background },
  modalBody: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 10,
  },
  modalContentWrapper: { paddingBottom: 40 },

  modalFooter: {
    flexShrink: 0,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 14 : 18,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
    elevation: 10,
  },

  modalHeader: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalEyebrow: {
    color: COLORS.primary,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },
  modalTitle: {
    marginTop: 4,
    color: COLORS.title,
    fontSize: 20,
    fontWeight: '900',
  },
  closeButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },

  sectionLabel: {
    marginBottom: 10,
    color: COLORS.title,
    fontSize: 11,
    fontWeight: '900',
  },
  typeRow: { marginBottom: 20, flexDirection: 'row', gap: 10 },
  typeButton: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.soft,
  },
  typeButtonSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  typeText: {
    marginLeft: 6,
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '900',
  },
  typeTextSelected: { color: COLORS.onPrimary },

  fieldWrapper: { marginBottom: 15 },
  fieldLabel: {
    marginBottom: 8,
    color: COLORS.text,
    fontSize: 9.5,
    fontWeight: '800',
  },
  inputContainer: {
    height: 57,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 17,
    borderWidth: 1.3,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  inputContainerError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerLight,
  },
  inputIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.soft,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    color: COLORS.title,
    fontSize: 11.5,
    fontWeight: '700',
  },
  errorRow: {
    marginTop: 6,
    marginLeft: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  errorText: {
    marginLeft: 5,
    color: COLORS.danger,
    fontSize: 8.5,
    fontWeight: '700',
  },

  twoColumnRow: { flexDirection: 'row', gap: 10 },
  halfField: { flex: 1 },

  saveButton: {
    height: 60,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 8,
  },
  saveButtonPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  saveButtonText: { color: COLORS.onPrimary, fontSize: 13, fontWeight: '900' },
  saveIcon: {
    position: 'absolute',
    right: 13,
    width: 36,
    height: 36,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },

  coordText: {
    marginTop: 4,
    color: COLORS.muted,
    fontSize: 8.5,
    fontFamily: 'monospace',
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.elevatedSurface,
    marginBottom: 10,
  },
  locationButtonText: {
    marginLeft: 8,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  coordRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  manualInput: {
    height: 57,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1.3,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    color: COLORS.title,
    fontSize: 11.5,
    fontWeight: '700',
  },

  inputDisabled: {
    backgroundColor: COLORS.elevatedSurface,
    borderColor: COLORS.border,
  },
  inputDisabledText: { color: COLORS.muted },

  // ─── Selection mode UI ──────────────────────────────────
  cancelButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cancelText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  fixedFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    elevation: 10,
    shadowColor: COLORS.shadowColor,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  selectButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  selectButtonPressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  selectButtonDisabled: { opacity: 0.5 },
  selectButtonText: {
    color: COLORS.onPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
});
