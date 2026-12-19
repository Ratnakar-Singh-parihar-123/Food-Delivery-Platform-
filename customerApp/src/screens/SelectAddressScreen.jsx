import AppText from '../components/common/AppText';
import React, { useMemo, useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Pressable } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';

import ScreenHeader from '../components/ScreenHeader';
import { SkeletonBox } from '../components/common/SkeletonBox';
import { useAppUI } from '../context/AppUIContext';
import { getAddresses } from '../api/customerApi';
import { useAppTheme } from '../theme/ThemeContext';

const normalizeCoordinate = (axis, values) => {
  const [minimum, maximum] = axis === 'latitude' ? [-90, 90] : [-180, 180];
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const coordinate = Number(value);
    if (
      Number.isFinite(coordinate) &&
      coordinate >= minimum &&
      coordinate <= maximum
    ) {
      return coordinate;
    }
  }
  return null;
};

export default function SelectAddressScreen() {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const { item, directOrder, vendorType, selectMode } = route.params || {};
  const { cartItems, cartTotal, selectedAddress, setSelectedAddress } = useAppUI();

  const [addresses, setAddresses] = useState([]);
  const [draftAddress, setDraftAddress] = useState(selectedAddress);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const orderItems = directOrder ? [item] : cartItems;
  const totalAmount = directOrder
    ? item?.totalPrice || item?.price * (item?.quantity || 1) || 0
    : cartTotal;

  useEffect(() => {
    fetchAddresses();
    // fetchAddresses reads only local API helpers and context is not needed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAddresses = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getAddresses();

      let list = [];
      if (res.data?.addresses) list = res.data.addresses;
      else if (res.addresses) list = res.addresses;
      else if (Array.isArray(res.data)) list = res.data;
      else if (Array.isArray(res)) list = res;
      else {
        for (const key of ['addresses', 'data', 'items', 'results']) {
          if (res[key] && Array.isArray(res[key])) {
            list = res[key];
            break;
          }
        }
      }

      const normalized = list.map(addr => ({
        _id: addr._id || addr.id,
        fullName: addr.name || addr.fullName || addr.customerName || '',
        addressLine: addr.addressLine || addr.address || addr.line1 || '',
        city: addr.city || '',
        state: addr.state || '',
        pincode: addr.pincode || addr.postalCode || '',
        phone: addr.phone || addr.phoneNumber || '',
        latitude: normalizeCoordinate('latitude', [
          addr.latitude,
          addr.lat,
          addr.location?.coordinates?.[1],
        ]),
        longitude: normalizeCoordinate('longitude', [
          addr.longitude,
          addr.lng,
          addr.location?.coordinates?.[0],
        ]),
        isDefault: addr.isDefault || false,
        label: addr.label || 'Home',
      }));

      setAddresses(normalized);
      if (normalized.length > 0) {
        const defaultAddr = normalized.find(a => a.isDefault) || normalized[0];
        setDraftAddress(current =>
          normalized.find(a => a._id === (current?._id || selectedAddress?._id)) ||
          selectedAddress ||
          defaultAddr,
        );
      }
    } catch (err) {
      console.error('Fetch addresses error:', err);
      setError('Could not load saved addresses.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAddress = address => {
    setDraftAddress(address);
    setSelectedAddress(address);
    if (selectMode) {
      const returnTarget = route.params?.returnTo || 'Cart';
      navigation.navigate(returnTarget, { selectedAddress: address });
    }
  };

  const handleAddNewAddress = () => {
    navigation.navigate('Addresses', { selectMode: false });
  };

  const handleProceed = () => {
    if (!draftAddress) {
      Alert.alert('Address Required', 'Please select a delivery address');
      return;
    }

    if (selectMode) {
      const returnTarget = route.params?.returnTo || 'Cart';
      navigation.navigate(returnTarget, { selectedAddress: draftAddress });
      return;
    }

    navigation.navigate('OrderSummary', {
      items: orderItems,
      deliveryAddress: draftAddress,
      directOrder,
      vendorId: directOrder ? item?.vendorId : cartItems[0]?.vendorId,
      vendorType:
        (directOrder ? item?.vendorType : cartItems[0]?.vendorType) ||
        vendorType ||
        'vendor',
    });
  };

  const getAddressIcon = label => {
    const l = (label || '').toLowerCase();
    if (l === 'work' || l === 'office') return 'briefcase-outline';
    if (l === 'home') return 'home-outline';
    return 'location-outline';
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader navigation={navigation} title="Select Address" />
        <View style={{ padding: 16, gap: 12 }}>
          {[0, 1, 2].map(item => (
            <SkeletonBox key={item} height={96} radius={16} />
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        navigation={navigation}
        title="Select Address"
        subtitle="Where should we deliver?"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Order items summary strip */}
        {orderItems.length > 0 && !selectMode && (
          <View style={styles.orderStrip}>
            <View style={styles.stripLeft}>
              <AppText style={styles.stripCount}>
                {orderItems.length} {orderItems.length === 1 ? 'item' : 'items'}
              </AppText>
              <AppText numberOfLines={1} style={styles.stripNames}>
                {orderItems.map(it => it.name).join(', ')}
              </AppText>
            </View>
            <AppText style={styles.stripTotal}>₹{totalAmount.toFixed(0)}</AppText>
          </View>
        )}

        {/* Addresses list */}
        <View style={styles.sectionHeaderRow}>
          <AppText style={styles.sectionHeaderTitle}>Saved Addresses</AppText>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <AppText style={styles.errorText}>{error}</AppText>
            <TouchableOpacity onPress={fetchAddresses} style={styles.retryBtn}>
              <AppText style={styles.retryText}>Retry</AppText>
            </TouchableOpacity>
          </View>
        ) : addresses.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="location-outline" size={38} color={colors.muted} />
            <AppText style={styles.emptyTitle}>No saved addresses</AppText>
            <AppText style={styles.emptySub}>
              Add an address to deliver your order quickly.
            </AppText>
          </View>
        ) : (
          addresses.map(addr => {
            const isSelected = draftAddress?._id === addr._id;
            return (
              <Pressable
                key={addr._id}
                onPress={() => handleSelectAddress(addr)}
                style={[
                  styles.addressCard,
                  isSelected && styles.addressCardSelected,
                ]}
              >
                <View
                  style={[
                    styles.iconCircle,
                    isSelected && { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Ionicons
                    name={getAddressIcon(addr.label)}
                    size={20}
                    color={isSelected ? colors.primary : colors.muted}
                  />
                </View>

                <View style={styles.addressInfo}>
                  <View style={styles.labelRow}>
                    <AppText style={styles.addressLabel}>
                      {addr.label || 'Delivery Address'}
                    </AppText>
                    {addr.isDefault && (
                      <View style={styles.defaultBadge}>
                        <AppText style={styles.defaultText}>DEFAULT</AppText>
                      </View>
                    )}
                  </View>

                  <AppText style={styles.fullName}>{addr.fullName}</AppText>
                  <AppText numberOfLines={2} style={styles.addressText}>
                    {addr.addressLine}, {addr.city}, {addr.state} - {addr.pincode}
                  </AppText>
                  {addr.phone ? (
                    <AppText style={styles.phoneText}>📞 {addr.phone}</AppText>
                  ) : null}
                </View>

                <View
                  style={[
                    styles.radioCircle,
                    isSelected && { borderColor: colors.primary },
                  ]}
                >
                  {isSelected && (
                    <View
                      style={[
                        styles.radioInner,
                        { backgroundColor: colors.primary },
                      ]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })
        )}

        {/* Add new address button */}
        <Pressable
          accessibilityRole="button"
          onPress={handleAddNewAddress}
          style={styles.addAddressCard}
        >
          <Ionicons name="add-circle" size={24} color={colors.primary} />
          <AppText style={styles.addAddressText}>Add New Delivery Address</AppText>
        </Pressable>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Floating Bottom Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[
            styles.proceedButton,
            !draftAddress && styles.proceedButtonDisabled,
          ]}
          onPress={handleProceed}
          disabled={!draftAddress}
        >
          <AppText style={styles.proceedButtonText}>
            {selectMode
              ? 'Deliver to this Address'
              : `Proceed to Order Summary • ₹${totalAmount.toFixed(0)}`}
          </AppText>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      paddingHorizontal: 16,
      paddingTop: 8,
    },
    centerContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadingText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.muted,
      marginTop: 12,
    },
    orderStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 19,
      padding: 16,
      borderWidth: 0,
      marginBottom: 16,
    },
    stripLeft: {
      flex: 1,
      marginRight: 10,
    },
    stripCount: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
      letterSpacing: 0.4,
    },
    stripNames: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.title,
      marginTop: 2,
    },
    stripTotal: {
      fontSize: 16,
      fontWeight: '900',
      color: colors.title,
    },
    sectionHeaderRow: {
      marginBottom: 10,
    },
    sectionHeaderTitle: {
      fontSize: 17,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.2,
    },
    addressCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 21,
      borderWidth: 1,
      borderColor: colors.borderLight,
      padding: 16,
      marginBottom: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.18 : 0.045,
      shadowRadius: 9,
      elevation: 2,
    },
    addressCardSelected: {
      borderColor: colors.primary,
      backgroundColor: isDark ? colors.elevatedSurface : '#FFF9F4',
    },
    iconCircle: {
      width: 46,
      height: 46,
      borderRadius: 16,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addressInfo: {
      flex: 1,
      marginLeft: 12,
      marginRight: 10,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    addressLabel: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.title,
    },
    defaultBadge: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 4,
    },
    defaultText: {
      fontSize: 9,
      fontWeight: '900',
      color: colors.primary,
    },
    fullName: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
      marginTop: 2,
    },
    addressText: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
      lineHeight: 16,
    },
    phoneText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 4,
    },
    radioCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioInner: {
      width: 11,
      height: 11,
      borderRadius: 5.5,
    },
    addAddressCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1.5,
      borderColor: colors.primaryBorder,
      borderStyle: 'dashed',
      padding: 14,
      gap: 8,
      marginTop: 4,
    },
    addAddressText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.primary,
    },
    emptyCard: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 24,
      borderWidth: 1,
      borderColor: colors.borderLight,
      marginBottom: 12,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.title,
      marginTop: 8,
    },
    emptySub: {
      fontSize: 12,
      color: colors.muted,
      marginTop: 4,
      textAlign: 'center',
    },
    errorBox: {
      padding: 14,
      borderRadius: 12,
      backgroundColor: colors.dangerLight,
      alignItems: 'center',
      marginBottom: 12,
    },
    errorText: {
      fontSize: 13,
      color: colors.danger,
      fontWeight: '600',
    },
    retryBtn: {
      marginTop: 6,
      paddingHorizontal: 12,
      paddingVertical: 4,
      backgroundColor: colors.danger,
      borderRadius: 6,
    },
    retryText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '700',
    },
    footer: {
      paddingHorizontal: 16,
      paddingBottom: 16,
      paddingTop: 8,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
    },
    proceedButton: {
      height: 52,
      backgroundColor: colors.primary,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 5,
    },
    proceedButtonDisabled: {
      opacity: 0.5,
    },
    proceedButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
  });
