import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppText from '../common/AppText';
import DietaryBadge from '../DietaryBadge';

export function HomeLocationModal({
  addresses,
  colors,
  isFetchingLocation,
  loadingAddresses,
  currentLocationLabel,
  selectedAddressId,
  onClose,
  onManageAddresses,
  onSearchLocation,
  onSelectAddress,
  onUseCurrentLocation,
  locationError,
  styles,
  visible,
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.locationModalRoot}>
        <Pressable style={styles.locationModalBackdrop} onPress={onClose} />
        <View style={styles.locationModalCard}>
          <View style={styles.modalHandle} />
          <View style={styles.locationModalHeader}>
            <View>
              <AppText style={styles.locationModalTitle}>
                Browsing location
              </AppText>
              <AppText style={styles.locationModalSubtitle}>
                Choose an area to discover nearby kitchens
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close location picker"
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => pressed && styles.cardPressed}
            >
              <Ionicons name="close" size={22} color={colors.title} />
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={isFetchingLocation}
            onPress={onUseCurrentLocation}
            style={({ pressed }) => [
              styles.currentLocationButton,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.locationIconCircle}>
              {isFetchingLocation ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Ionicons name="locate" size={20} color={colors.primary} />
              )}
            </View>
            <View style={styles.locationOptionCopy}>
              <AppText style={styles.locationOptionTitle}>
                Use current location
              </AppText>
              <AppText style={styles.locationOptionSubtitle}>
                {currentLocationLabel &&
                currentLocationLabel !== 'Choose delivery location'
                  ? currentLocationLabel
                  : 'Find nearby kitchens using GPS'}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
          </Pressable>

          {!!locationError && (
            <AppText style={styles.locationErrorText}>{locationError}</AppText>
          )}

          <AppText style={styles.savedAddressHeading}>Saved addresses</AppText>
          {loadingAddresses ? (
            <ActivityIndicator
              style={styles.addressLoading}
              color={colors.primary}
            />
          ) : addresses.length ? (
            <ScrollView
              style={styles.savedAddressList}
              keyboardShouldPersistTaps="handled"
            >
              {addresses.map(address => (
                <Pressable
                  key={address._id || address.id}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected:
                      String(address._id || address.id) ===
                      String(selectedAddressId),
                  }}
                  onPress={() => onSelectAddress(address)}
                  style={({ pressed }) => [
                    styles.savedAddressOption,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <Ionicons
                    name="home-outline"
                    size={19}
                    color={colors.primary}
                  />
                  <View style={styles.locationOptionCopy}>
                    <AppText style={styles.locationOptionTitle}>
                      {address.label || 'Saved address'}
                    </AppText>
                    <AppText
                      numberOfLines={2}
                      style={styles.locationOptionSubtitle}
                    >
                      {[
                        address.addressLine || address.house || address.address,
                        address.area,
                        address.city,
                        address.state,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'Address details unavailable'}
                    </AppText>
                  </View>
                  {String(address._id || address.id) ===
                  String(selectedAddressId) ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={colors.success}
                    />
                  ) : (
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={colors.subtle}
                    />
                  )}
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <AppText style={styles.noSavedAddressText}>
              No saved addresses yet. Add one to use it as your delivery
              location.
            </AppText>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={onSearchLocation}
            style={({ pressed }) => [
              styles.manageAddressButton,
              pressed && styles.cardPressed,
            ]}
          >
            <Ionicons name="search-outline" size={18} color={colors.primary} />
            <AppText style={styles.manageAddressText}>
              Select a delivery address
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={onManageAddresses}
            style={({ pressed }) => [
              styles.manageAddressButton,
              pressed && styles.cardPressed,
            ]}
          >
            <AppText style={styles.manageAddressText}>Manage addresses</AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function HomeDietaryFilterModal({
  backdropOpacity,
  colors,
  foodType,
  onApply,
  onChangeFoodType,
  onClose,
  styles,
  translateY,
  visible,
}) {
  const options = [
    {
      id: 'all',
      title: 'All Dishes',
      subtitle: 'Show vegetarian & non-veg dishes',
      icon: 'restaurant-outline',
    },
    {
      id: 'nonveg',
      title: 'Non-Vegetarian',
      subtitle: 'Chicken, mutton, fish & egg',
      isNonVeg: true,
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.modalRoot}>
        <Animated.View
          style={[styles.modalBackdrop, { opacity: backdropOpacity }]}
        >
          <Pressable style={styles.modalBackdropTouch} onPress={onClose} />
        </Animated.View>
        <Animated.View
          style={[styles.modalSheet, { transform: [{ translateY }] }]}
        >
          <View style={styles.modalHandle} />
          <View style={styles.modalHeaderRow}>
            <AppText style={styles.modalTitle}>Dietary Preferences</AppText>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => pressed && styles.cardPressed}
            >
              <Ionicons name="close" size={22} color={colors.title} />
            </Pressable>
          </View>
          <View style={styles.modalOptions}>
            {options.map(option => {
              const selected = foodType === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => onChangeFoodType(option.id)}
                  style={({ pressed }) => [
                    styles.modalOptionCard,
                    selected && styles.modalOptionCardSelected,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <View style={styles.modalOptionIconWrap}>
                    {option.isVeg ? (
                      <DietaryBadge isVeg size={18} />
                    ) : option.isNonVeg ? (
                      <DietaryBadge isVeg={false} size={18} />
                    ) : (
                      <Ionicons
                        name={option.icon}
                        size={20}
                        color={colors.primary}
                      />
                    )}
                  </View>
                  <View style={styles.modalOptionTextWrap}>
                    <AppText
                      style={[
                        styles.modalOptionTitle,
                        selected && { color: colors.primary },
                      ]}
                    >
                      {option.title}
                    </AppText>
                    <AppText style={styles.modalOptionSub}>
                      {option.subtitle}
                    </AppText>
                  </View>
                  <View
                    style={[
                      styles.radioCircle,
                      selected && { borderColor: colors.primary },
                    ]}
                  >
                    {selected && (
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
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onApply}
            style={({ pressed }) => [
              styles.applyBtn,
              { backgroundColor: '#FF6B00' },
              pressed && styles.cardPressed,
            ]}
          >
            <AppText style={styles.applyBtnText}>Apply Filter</AppText>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}
