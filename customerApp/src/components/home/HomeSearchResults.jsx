import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppText from '../common/AppText';
import DietaryBadge from '../DietaryBadge';
import QuantityStepper from '../QuantityStepper';
import EmptyState from '../EmptyState';
import {
  buildImageUrl,
  getFoodItemImageUri,
} from '../../utils/foodImageHelper';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { getCartItemIdentity } from '../../context/AppUIContext';
import { deduplicateSearchCategories } from '../../utils/searchUtils';
import { useVegFilter } from '../../context/VegFilterContext';

function SearchFoodImage({ item, styles }) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUri = getFoodItemImageUri(item);
  useEffect(() => setImageFailed(false), [imageUri]);

  if (!imageUri || imageFailed) {
    return (
      <View style={[styles.searchFoodThumb, styles.searchFoodThumbFallback]}>
        <Ionicons name="fast-food-outline" size={20} color="#FF6B00" />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: imageUri }}
      style={styles.searchFoodThumb}
      resizeMode="cover"
      onError={() => setImageFailed(true)}
    />
  );
}

function SearchVendorImage({ vendor, colors, styles }) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUri =
    vendor.profileImage && !imageFailed
      ? buildImageUrl(vendor.profileImage)
      : null;

  if (!imageUri) {
    return (
      <View
        style={[styles.searchVendorAvatar, styles.searchVendorAvatarFallback]}
      >
        <Ionicons name="restaurant-outline" size={20} color={colors.primary} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: imageUri }}
      style={styles.searchVendorAvatar}
      resizeMode="cover"
      onError={() => setImageFailed(true)}
    />
  );
}

export default function HomeSearchResults({
  addToCart,
  cartItems,
  colors,
  decreaseCartItem,
  onClearSearch,
  onCategoryPress,
  onVendorPress,
  removeFromCart,
  results,
  searchError,
  searchLoading,
  styles,
}) {
  const { applyVegFilter, vegFilterEnabled } = useVegFilter();

  if (searchLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText style={[styles.loadingText, { color: colors.muted }]}>
          Searching food & kitchens...
        </AppText>
      </View>
    );
  }

  if (searchError) {
    return (
      <View style={styles.searchEmptyContainer}>
        <Ionicons name="search-outline" size={54} color={colors.muted} />
        <AppText style={[styles.searchEmptyTitle, { color: colors.title }]}>
          {searchError}
        </AppText>
        <AppText style={[styles.searchEmptySub, { color: colors.muted }]}>
          Try searching for biryani, pizza, rolls, or sweets.
        </AppText>
      </View>
    );
  }

  const vendors = results?.vendors || [];
  const items = applyVegFilter(results?.items || []);
  const categories = deduplicateSearchCategories(results?.categories);

  return (
    <View style={styles.searchResultsWrapper}>
      {categories.length > 0 && (
        <View style={styles.searchSection}>
          <AppText style={[styles.searchSectionTitle, { color: colors.title }]}>
            Matching Categories
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {categories.map(category => (
              <Pressable
                key={category._id || category.id || category.name}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.searchCategoryPill,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.borderLight,
                  },
                  pressed && styles.cardPressed,
                ]}
                onPress={() => onCategoryPress(category)}
              >
                <AppText
                  style={[styles.searchCategoryText, { color: colors.title }]}
                >
                  {category.name}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {categories.length > 0 && items.length === 0 && vendors.length === 0 ? (
        <EmptyState
          icon="restaurant-outline"
          title={
            vegFilterEnabled
              ? 'No dishes marked vegetarian'
              : 'No dishes or kitchens yet'
          }
          subtitle={
            vegFilterEnabled
              ? 'Try another search or turn off the veg filter to see unclassified and other dishes.'
              : 'We found matching categories, but there are no current listings. Browse a category or try another search.'
          }
          actionLabel="Clear search"
          onAction={onClearSearch}
        />
      ) : null}

      {categories.length === 0 && items.length === 0 && vendors.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title={
            vegFilterEnabled
              ? 'No dishes marked vegetarian'
              : 'No matching food found'
          }
          subtitle={
            vegFilterEnabled
              ? 'Try another search or turn off the veg filter to see unclassified and other dishes.'
              : 'Try another dish, cuisine or kitchen name.'
          }
          actionLabel="Clear search"
          onAction={onClearSearch}
        />
      ) : null}

      {items.length > 0 && (
        <View style={styles.searchSection}>
          <AppText style={[styles.searchSectionTitle, { color: colors.title }]}>
            Dishes ({items.length})
          </AppText>
          {items.map(item => {
            const itemId = item._id || item.id;
            const vendorName =
              item.vendor?.businessName || item.vendorName || '';
            const identity = getCartItemIdentity({
              id: itemId,
              vendorId: item.vendorId || item.vendor?._id,
              vendorType: item.vendorType || 'vendor',
            });
            const quantity =
              cartItems.find(
                cartItem => getCartItemIdentity(cartItem) === identity,
              )?.quantity || 0;
            const isVeg = getFoodIsVegetarian(item);
            return (
              <View key={itemId} style={styles.searchItemRow}>
                <SearchFoodImage item={item} styles={styles} />
                <View style={styles.searchItemLeft}>
                  <View style={styles.searchItemNameRow}>
                    {isVeg !== null && <DietaryBadge isVeg={isVeg} size={13} />}
                    <AppText
                      numberOfLines={1}
                      style={[styles.searchItemName, { color: colors.title }]}
                    >
                      {item.name}
                    </AppText>
                  </View>
                  <AppText
                    style={[styles.searchItemPrice, { color: colors.primary }]}
                  >
                    {Number.isFinite(Number(item.price))
                      ? `₹${Number(item.price)}`
                      : 'Price unavailable'}
                  </AppText>
                  {vendorName ? (
                    <AppText
                      numberOfLines={1}
                      style={[styles.searchVendorSub, { color: colors.muted }]}
                    >
                      {vendorName}
                    </AppText>
                  ) : null}
                </View>
                <QuantityStepper
                  quantity={quantity}
                  onAdd={() =>
                    addToCart({
                      ...item,
                      id: itemId,
                      vendorId: item.vendorId || item.vendor?._id,
                    })
                  }
                  onDecrease={() => {
                    const cartItem = {
                      ...item,
                      id: itemId,
                      vendorId: item.vendorId || item.vendor?._id,
                    };
                    if (quantity <= 1) removeFromCart(cartItem);
                    else decreaseCartItem(cartItem);
                  }}
                  primaryColor="#FF6B00"
                  size="sm"
                />
              </View>
            );
          })}
        </View>
      )}

      {vendors.length > 0 && (
        <View style={styles.searchSection}>
          <AppText style={[styles.searchSectionTitle, { color: colors.title }]}>
            Restaurants ({vendors.length})
          </AppText>
          {vendors.map(vendor => (
            <Pressable
              key={vendor._id || vendor.id}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.searchVendorRow,
                pressed && styles.cardPressed,
              ]}
              onPress={() => onVendorPress(vendor)}
            >
              <SearchVendorImage
                vendor={vendor}
                colors={colors}
                styles={styles}
              />
              <View style={styles.searchVendorInfo}>
                <AppText
                  style={[styles.searchVendorTitle, { color: colors.title }]}
                >
                  {vendor.businessName}
                </AppText>
                <AppText
                  style={[styles.searchVendorSub, { color: colors.muted }]}
                >
                  {vendor.businessType || 'Kitchen'}
                  {Number.isFinite(vendor.averagePreparationTime) &&
                  vendor.averagePreparationTime > 0
                    ? ` • ${vendor.averagePreparationTime} min prep`
                    : ''}
                </AppText>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.subtle}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
