import AppText from '../../components/common/AppText';
import React, { useMemo } from 'react';
import { View, StyleSheet, ScrollView, SafeAreaView, StatusBar, Pressable, TouchableOpacity } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppUI } from '../../context/AppUIContext';

export default function CheckoutScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const {
    selectedAddress,
    setSelectedAddress,
  } = useAppUI();

  useFocusEffect(
    React.useCallback(() => {
      if (route.params?.selectedAddress) {
        setSelectedAddress(route.params.selectedAddress);
        navigation.setParams({ selectedAddress: undefined });
      }
    }, [navigation, route.params?.selectedAddress, setSelectedAddress]),
  );

  // ─── Extract order data from route params (from Cart) ──
  const { amount = 0, deliveryFee = 0, platformFee = 0 } = route.params || {};
  const grandTotal = amount + deliveryFee + platformFee;

  const openAddressSelection = () => {
    navigation.navigate('Addresses', { selectMode: true });
  };

  const renderAddressSection = () => {
    if (!selectedAddress) {
      return (
        <TouchableOpacity
          style={styles.addressCard}
          onPress={openAddressSelection}
          activeOpacity={0.7}
        >
          <View style={styles.addressIcon}>
            <Ionicons
              name="location-outline"
              size={24}
              color={COLORS.primary}
            />
          </View>
          <View style={styles.addressContent}>
            <AppText style={styles.addressLabel}>Add delivery address</AppText>
            <AppText style={styles.addressHint}>
              Tap to add a new address or select a saved one
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        style={[styles.addressCard, styles.addressCardSelected]}
        onPress={openAddressSelection}
        activeOpacity={0.7}
      >
        <View style={styles.addressIcon}>
          <Ionicons name="home-outline" size={24} color={COLORS.success} />
        </View>
        <View style={styles.addressContent}>
          <AppText style={styles.addressLabel}>{selectedAddress.fullName}</AppText>
          <AppText style={styles.addressText} numberOfLines={2}>
            {selectedAddress.address}
          </AppText>
          <View style={styles.addressMeta}>
            <AppText style={styles.addressMetaText}>
              {selectedAddress.city}, {selectedAddress.state}
            </AppText>
          </View>
        </View>
        <View style={styles.addressActions}>
          <Ionicons name="checkmark-circle" size={20} color={COLORS.success} />
          <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <AppText style={styles.headerTitle}>Checkout</AppText>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {/* Address Section */}
        <View style={styles.sectionLabel}>
          <Ionicons name="location-outline" size={18} color={COLORS.primary} />
          <AppText style={styles.sectionTitle}>Delivery address</AppText>
        </View>
        {renderAddressSection()}

        {/* Order Summary */}
        <View style={styles.summaryCard}>
          <AppText style={styles.summaryTitle}>Order Summary</AppText>
          <View style={styles.summaryRow}>
            <AppText style={styles.summaryLabel}>Subtotal</AppText>
            <AppText style={styles.summaryValue}>₹{amount}</AppText>
          </View>
          <View style={styles.summaryRow}>
            <AppText style={styles.summaryLabel}>Delivery fee</AppText>
            <AppText style={styles.summaryValue}>₹{deliveryFee}</AppText>
          </View>
          <View style={styles.summaryRow}>
            <AppText style={styles.summaryLabel}>Platform fee</AppText>
            <AppText style={styles.summaryValue}>₹{platformFee}</AppText>
          </View>
          <View style={styles.divider} />
          <View style={styles.summaryRow}>
            <AppText style={styles.summaryTotal}>Total</AppText>
            <AppText style={styles.summaryTotalValue}>₹{grandTotal}</AppText>
          </View>
        </View>

        {/* Place Order Button */}
        <TouchableOpacity
          style={[
            styles.placeOrderButton,
            !selectedAddress && styles.placeOrderDisabled,
          ]}
          onPress={() => {
            if (selectedAddress) {
              // Proceed to payment or order confirmation
              navigation.navigate('PaymentMethod', {
                address: selectedAddress,
                amount,
                deliveryFee,
                platformFee,
              });
            }
          }}
          disabled={!selectedAddress}
          activeOpacity={0.7}
        >
          <AppText style={styles.placeOrderText}>
            {selectedAddress ? 'Place Order' : 'Add address to continue'}
          </AppText>
          <Ionicons
            name={selectedAddress ? 'arrow-forward' : 'location-outline'}
            size={20}
            color={COLORS.onPrimary}
          />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────

const createStyles = COLORS => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: COLORS.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderLight,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.title,
  },
  content: {
    padding: 18,
    paddingBottom: 40,
  },
  sectionLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
    marginLeft: 8,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderLight,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 20,
  },
  addressCardSelected: {
    borderColor: COLORS.success,
    backgroundColor: COLORS.successLight,
  },
  addressIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  addressContent: {
    flex: 1,
  },
  addressLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.title,
  },
  addressHint: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  addressText: {
    fontSize: 13,
    color: COLORS.text,
    marginTop: 2,
    lineHeight: 18,
  },
  addressMeta: {
    marginTop: 4,
  },
  addressMetaText: {
    fontSize: 11,
    color: COLORS.muted,
  },
  addressActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 23,
    padding: 19,
    marginBottom: 20,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.muted,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  summaryTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.title,
  },
  summaryTotalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.primary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 10,
  },
  placeOrderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 18,
    paddingVertical: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  placeOrderDisabled: {
    backgroundColor: COLORS.border,
    shadowOpacity: 0,
  },
  placeOrderText: {
    color: COLORS.onPrimary,
    fontSize: 16,
    fontWeight: '800',
    marginRight: 8,
  },
});
