import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppText from '../../components/common/AppText';
import AppButton from '../../components/common/AppButton';
import ConfirmationSheet from '../../components/common/ConfirmationSheet';
import HeartButton from '../../components/common/HeartButton';
import DietaryBadge from '../../components/DietaryBadge';
import EmptyState from '../../components/EmptyState';
import ScreenHeader from '../../components/ScreenHeader';
import {
  getCartItemIdentity,
  getFavouriteItemIdentity,
  useAppUI,
} from '../../context/AppUIContext';
import { useFeedback } from '../../context/FeedbackContext';
import { useAppTheme } from '../../theme/ThemeContext';
import { RADII, SPACING } from '../../theme/theme';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { getVendorDetailParams } from '../../utils/vendorNavigation';
import {
  buildImageUrl,
  getFoodItemImageUri,
} from '../../utils/foodImageHelper';

function FavouriteThumb({ uri, colors }) {
  const [failed, setFailed] = useState(false);

  if (!uri || failed) {
    return (
      <View
        style={[
          styles.thumbFallback,
          { backgroundColor: colors.elevatedSurface },
        ]}
      >
        <Ionicons name="restaurant-outline" size={24} color={colors.primary} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={styles.thumbImage}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

function FavouriteSeparator() {
  return <View style={styles.separator} />;
}

export default function FavouritesScreen({ navigation }) {
  const { colors, shadows, isDark } = useAppTheme();
  const { showInfo, showWarning, showError } = useFeedback();
  const {
    addToCart,
    cartItems,
    cartCount,
    decreaseCartItem,
    removeFromCart,
    favourites,
    isFavouritesLoading,
    favouritesError,
    refreshFavourites,
    clearFavourites,
    toggleFavourite,
  } = useAppUI();

  const [activeFilter, setActiveFilter] = useState('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearPending, setClearPending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFavourites();
    } finally {
      setRefreshing(false);
    }
  };

  const dishCount = useMemo(
    () => favourites.filter(item => item.favoriteType !== 'restaurant').length,
    [favourites],
  );
  const spotCount = useMemo(
    () => favourites.filter(item => item.favoriteType === 'restaurant').length,
    [favourites],
  );

  const filteredFavourites = useMemo(() => {
    if (activeFilter === 'dishes') {
      return favourites.filter(item => item.favoriteType !== 'restaurant');
    }
    if (activeFilter === 'spots') {
      return favourites.filter(item => item.favoriteType === 'restaurant');
    }
    return favourites;
  }, [activeFilter, favourites]);

  const findCartItem = item => {
    const identity = getCartItemIdentity(item);
    const exactMatch = cartItems.find(
      candidate => getCartItemIdentity(candidate) === identity,
    );
    if (exactMatch || item.vendorId || item.vendor || item.tiffinHouse) {
      return exactMatch;
    }
    const legacyMatches = cartItems.filter(
      candidate =>
        String(candidate.id || candidate._id) === String(item.id || item._id),
    );
    return legacyMatches.length === 1 ? legacyMatches[0] : undefined;
  };

  const getQuantity = item => Number(findCartItem(item)?.quantity || 0);

  const handleAdd = item => {
    if (item.isDeleted || item.isAvailable === false) {
      showWarning(
        'Item unavailable',
        'This saved item is no longer available to add to your cart.',
      );
      return;
    }
    const matchingCartItem = findCartItem(item);
    addToCart({
      ...item,
      id: item.id || item._id,
      vendorId: item.vendorId || matchingCartItem?.vendorId,
      vendorType: item.vendorType || matchingCartItem?.vendorType,
      vendorName: item.vendorName || matchingCartItem?.vendorName,
    });
  };

  const handleDecrease = item => {
    const matchingCartItem = findCartItem(item);
    const currentQuantity = Number(matchingCartItem?.quantity || 0);
    if (currentQuantity <= 1) {
      removeFromCart(matchingCartItem || item);
      return;
    }
    decreaseCartItem(matchingCartItem || item);
  };

  const handleClearFavourites = async () => {
    setClearPending(true);
    try {
      const result = await clearFavourites();
      if (result.success) {
        setConfirmClearOpen(false);
      } else if (result.removedCount > 0) {
        showInfo(
          'Some favourites were removed',
          'The remaining items could not be removed. Please try again.',
        );
      }
    } catch {
      showError(
        'Could not clear favourites',
        'Please try removing the remaining items again.',
      );
    } finally {
      setClearPending(false);
    }
  };

  const openDetail = item => {
    const isRestaurant = item.favoriteType === 'restaurant';
    const itemId = item.id || item._id;
    const vendorId =
      (isRestaurant ? itemId : item.vendorId) ||
      (typeof item.vendor === 'object'
        ? item.vendor?._id || item.vendor?.id
        : item.vendor) ||
      (typeof item.tiffinHouse === 'object'
        ? item.tiffinHouse?._id || item.tiffinHouse?.id
        : item.tiffinHouse);
    const vendorType =
      item.vendorType ||
      item.vendor?.vendorType ||
      (item.tiffinHouse ? 'tiffinHouse' : 'vendor');

    if (isRestaurant) {
      const params = getVendorDetailParams(itemId, vendorType);
      if (!params) {
        showError(
          'Restaurant unavailable',
          'This saved restaurant does not contain a valid ID.',
        );
        return;
      }
      navigation.navigate('VendorDetail', params);
      return;
    }

    navigation.navigate('ItemDetail', {
      item: { ...item, id: itemId },
      vendorId,
      vendorType,
    });
  };

  const renderItem = ({ item }) => {
    const isRestaurant = item.favoriteType === 'restaurant';
    const quantity = isRestaurant ? 0 : getQuantity(item);
    const imageUrl = isRestaurant
      ? buildImageUrl(item.image || item.profileImage)
      : getFoodItemImageUri(item);
    const isVeg = isRestaurant ? null : getFoodIsVegetarian(item);

    const subtitle = isRestaurant
      ? item.cuisine || item.businessType || 'Food spot'
      : (typeof item.restaurant === 'string'
          ? item.restaurant
          : item.restaurant?.businessName) ||
        item.vendorName ||
        item.vendor?.businessName ||
        item.tiffinHouse?.businessName ||
        'Kitchen';

    const price = Number(item.price);
    const originalPrice = Number(item.originalPrice);
    const hasDiscount =
      Number.isFinite(originalPrice) &&
      Number.isFinite(price) &&
      originalPrice > price;

    return (
      <Pressable
        onPress={() => openDetail(item)}
        accessibilityRole="button"
        accessibilityLabel={`View ${item.name}`}
        style={({ pressed }) => [
          styles.card,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderLight,
          },
          pressed && styles.cardPressed,
        ]}
      >
        <View style={styles.thumbWrap}>
          <FavouriteThumb uri={imageUrl} colors={colors} />
          {isVeg !== null ? (
            <View style={styles.vegWrap}>
              <DietaryBadge isVeg={isVeg} size={13} />
            </View>
          ) : null}
        </View>

        <View style={styles.cardBody}>
          <View style={styles.topRow}>
            <View style={styles.titleBlock}>
              <AppText
                numberOfLines={1}
                style={[styles.itemName, { color: colors.title }]}
              >
                {item.name || 'Saved item'}
              </AppText>
              <AppText
                numberOfLines={1}
                style={[styles.itemSubtitle, { color: colors.muted }]}
              >
                {subtitle}
              </AppText>
              {item.isDeleted || item.isAvailable === false ? (
                <AppText
                  style={[styles.unavailableLabel, { color: colors.danger }]}
                >
                  Unavailable
                </AppText>
              ) : null}
            </View>

            <HeartButton
              isFav
              variant="surface"
              size={17}
              buttonSize={32}
              onPress={() => toggleFavourite(item)}
              accessibilityLabel={`Remove ${item.name || 'item'} from favourites`}
            />
          </View>

          {(item.rating || item.deliveryTime || item.time) && (
            <View style={styles.metaRow}>
              {item.rating ? (
                <View
                  style={[
                    styles.metaPill,
                    { backgroundColor: colors.successLight },
                  ]}
                >
                  <Ionicons name="star" size={11} color={colors.success} />
                  <AppText
                    style={[styles.metaPillText, { color: colors.success }]}
                  >
                    {Number(item.rating).toFixed(1)}
                  </AppText>
                </View>
              ) : null}
              {item.deliveryTime || item.time ? (
                <View style={styles.timeRow}>
                  <Ionicons
                    name="time-outline"
                    size={12}
                    color={colors.muted}
                  />
                  <AppText style={[styles.timeText, { color: colors.muted }]}>
                    {item.deliveryTime || item.time}
                  </AppText>
                </View>
              ) : null}
            </View>
          )}

          <View style={styles.bottomRow}>
            <View style={styles.priceRow}>
              {isRestaurant ? (
                <AppText style={[styles.spotTag, { color: colors.primary }]}>
                  View Menu
                </AppText>
              ) : Number.isFinite(price) ? (
                <>
                  <AppText style={[styles.priceText, { color: colors.title }]}>
                    ₹{price.toFixed(0)}
                  </AppText>
                  {hasDiscount ? (
                    <AppText
                      style={[styles.originalPrice, { color: colors.subtle }]}
                    >
                      ₹{originalPrice.toFixed(0)}
                    </AppText>
                  ) : null}
                </>
              ) : (
                <AppText style={[styles.priceText, { color: colors.muted }]}>
                  —
                </AppText>
              )}
            </View>

            {isRestaurant ? (
              <AppButton
                title="Visit"
                size="sm"
                variant="secondary"
                rightIcon="arrow-forward"
                onPress={() => openDetail(item)}
              />
            ) : quantity === 0 ? (
              <Pressable
                onPress={() => handleAdd(item)}
                accessibilityRole="button"
                accessibilityLabel={`Add ${item.name} to cart`}
                style={({ pressed }) => [
                  styles.addBtn,
                  { backgroundColor: colors.primary },
                  pressed && styles.pressed,
                ]}
              >
                <AppText style={styles.addBtnText}>ADD</AppText>
              </Pressable>
            ) : (
              <View
                style={[
                  styles.qtyControl,
                  {
                    borderColor: colors.primary,
                    backgroundColor: colors.primaryLight,
                  },
                ]}
              >
                <Pressable
                  onPress={() => handleDecrease(item)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${item.name} quantity`}
                  style={styles.qtyBtn}
                >
                  <Ionicons name="remove" size={15} color={colors.primary} />
                </Pressable>
                <AppText style={[styles.qtyText, { color: colors.primary }]}>
                  {quantity}
                </AppText>
                <Pressable
                  onPress={() => handleAdd(item)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${item.name} quantity`}
                  style={styles.qtyBtn}
                >
                  <Ionicons name="add" size={15} color={colors.primary} />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Pressable>
    );
  };

  const renderHeader = () => (
    <View style={styles.listHeader}>
      {favouritesError ? (
        <View
          style={[
            styles.refreshError,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <AppText style={[styles.refreshErrorText, { color: colors.text }]}>
            {favouritesError}
          </AppText>
          <Pressable
            onPress={handleRefresh}
            accessibilityRole="button"
            accessibilityLabel="Retry loading favourites"
          >
            <AppText style={[styles.retryText, { color: colors.primary }]}>
              Retry
            </AppText>
          </Pressable>
        </View>
      ) : null}

      <View
        style={[
          styles.summaryBanner,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderLight,
          },
          shadows.sm,
        ]}
      >
        <View
          style={[
            styles.summaryIconWrap,
            { backgroundColor: colors.primaryLight },
          ]}
        >
          <Ionicons name="heart" size={22} color={colors.primary} />
        </View>

        <View style={styles.summaryTextWrap}>
          <AppText style={[styles.summaryTitle, { color: colors.title }]}>
            {favourites.length} Saved{' '}
            {favourites.length === 1 ? 'Favourite' : 'Favourites'}
          </AppText>
          <AppText style={[styles.summarySub, { color: colors.muted }]}>
            Quickly reorder dishes or jump back to your favourite kitchens
          </AppText>
        </View>

        {cartCount > 0 ? (
          <Pressable
            onPress={() => navigation.navigate('Cart')}
            accessibilityRole="button"
            accessibilityLabel={`Open cart with ${cartCount} items`}
            style={({ pressed }) => [
              styles.cartPill,
              { backgroundColor: colors.primary },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="bag-handle" size={15} color="#FFFFFF" />
            <AppText style={styles.cartPillText}>{cartCount}</AppText>
          </Pressable>
        ) : null}
      </View>

      {favourites.length > 0 && (dishCount > 0 && spotCount > 0) ? (
        <View style={styles.filterRow}>
          {[
            { key: 'all', label: `All (${favourites.length})` },
            { key: 'dishes', label: `Dishes (${dishCount})` },
            { key: 'spots', label: `Food Spots (${spotCount})` },
          ].map(tab => {
            const active = activeFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveFilter(tab.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? colors.primary
                      : colors.elevatedSurface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <AppText
                  style={[
                    styles.filterChipText,
                    { color: active ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {tab.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  const renderEmptyState = () => {
    if (isFavouritesLoading && favourites.length === 0) {
      return (
        <View style={styles.emptyWrap}>
          <ActivityIndicator color={colors.primary} />
          <AppText style={[styles.loadingText, { color: colors.muted }]}>
            Loading favourites...
          </AppText>
        </View>
      );
    }

    if (favouritesError) {
      return (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="alert-circle-outline"
            title="Unable to load favourites"
            subtitle={favouritesError}
            buttonText="Try Again"
            onButtonPress={handleRefresh}
          />
        </View>
      );
    }

    if (favourites.length === 0) {
      return (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="heart-outline"
            title="No favourites saved yet"
            subtitle="Tap the heart icon on any dish or restaurant to save it here for quick ordering."
            buttonText="Explore Food"
            onButtonPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
          />
        </View>
      );
    }

    return (
      <View style={styles.emptyWrap}>
        <EmptyState
          icon="heart-outline"
          title="No favourites in this filter"
          subtitle="Choose another filter to see your saved items."
          buttonText="Show All"
          onButtonPress={() => setActiveFilter('all')}
        />
      </View>
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="Favourites"
        subtitle="Your saved dishes and food spots"
        rightIcon={favourites.length ? 'trash-outline' : undefined}
        onRightPress={() => setConfirmClearOpen(true)}
      />

      <FlatList
        data={filteredFavourites}
        keyExtractor={(item, index) =>
          getFavouriteItemIdentity(item) || String(item.id || item._id || index)
        }
        renderItem={renderItem}
        ListHeaderComponent={favourites.length ? renderHeader : null}
        ListEmptyComponent={renderEmptyState()}
        contentContainerStyle={[
          styles.listContent,
          filteredFavourites.length === 0 && styles.emptyListContent,
        ]}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={FavouriteSeparator}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      />

      <ConfirmationSheet
        visible={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleClearFavourites}
        loading={clearPending}
        title="Clear all favourites?"
        message="This will remove all saved dishes and food spots from your favourites list."
        confirmLabel="Clear All"
        cancelLabel="Keep"
        destructive
        icon="heart-dislike-outline"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  emptyListContent: {
    flexGrow: 1,
  },
  loadingText: {
    marginTop: SPACING.md,
    textAlign: 'center',
    fontSize: 13,
  },
  refreshError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  refreshErrorText: {
    flex: 1,
    fontSize: 12,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  unavailableLabel: {
    fontSize: 11,
    marginTop: 3,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: 120,
  },
  listHeader: {
    marginBottom: SPACING.md,
    gap: SPACING.md,
  },
  summaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADII.xl,
    borderWidth: 1,
    gap: SPACING.md,
  },
  summaryIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTextWrap: {
    flex: 1,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  summarySub: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 17,
  },
  cartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADII.full,
  },
  cartPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  separator: {
    height: SPACING.md,
  },
  card: {
    flexDirection: 'row',
    padding: SPACING.md,
    borderRadius: RADII.xl,
    borderWidth: 1,
    gap: SPACING.md,
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  thumbWrap: {
    width: 88,
    height: 88,
    borderRadius: RADII.md,
    overflow: 'hidden',
    position: 'relative',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegWrap: {
    position: 'absolute',
    top: 6,
    left: 6,
  },
  cardBody: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleBlock: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  itemSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 4,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.xs,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '500',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  priceText: {
    fontSize: 16,
    fontWeight: '800',
  },
  originalPrice: {
    fontSize: 12,
    fontWeight: '500',
    textDecorationLine: 'line-through',
  },
  spotTag: {
    fontSize: 13,
    fontWeight: '700',
  },
  addBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: RADII.sm,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: RADII.sm,
  },
  qtyBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  qtyText: {
    fontSize: 13,
    fontWeight: '800',
    minWidth: 18,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
