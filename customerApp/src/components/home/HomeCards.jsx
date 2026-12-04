import AppText from '../common/AppText';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import DietaryBadge from '../DietaryBadge';
import QuantityStepper from '../QuantityStepper';
import RatingBadge from '../RatingBadge';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { getCartItemIdentity } from '../../context/AppUIContext';

function FavoriteButton({ active, label, onPress, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.favoriteButton,
        style,
        pressed && styles.favoriteButtonPressed,
      ]}
    >
      <Ionicons
        name={active ? 'heart' : 'heart-outline'}
        size={18}
        color={active ? '#E84B3C' : '#53483F'}
      />
    </Pressable>
  );
}

const getRestaurantFavorite = (item, vendorType = 'vendor') => {
  const id = item.id || item._id;
  return {
    ...item,
    id,
    vendorId: id,
    vendorType,
    favoriteType: 'restaurant',
    name: item.name || item.businessName || 'Kitchen',
    businessName: item.businessName || item.name || 'Kitchen',
    image: item.image || item.profileImage || null,
  };
};

export function ActiveOrderCard({ order, colors, isDark, styles, onPress }) {
  const [imageFailed, setImageFailed] = useState(false);
  const firstItem = order?.items?.[0];
  const foodImageUri = firstItem ? getFoodItemImageUri(firstItem) : null;
  useEffect(() => setImageFailed(false), [foodImageUri]);
  if (!order) return null;

  const vendorName =
    order.vendors?.[0]?.vendorId?.businessName ||
    order.vendor?.businessName ||
    order.vendorName ||
    'FoodMitra Kitchen';
  const status = (order.status || 'placed').toLowerCase();
  let statusLabel = 'Order Placed';
  let statusColor = colors.primary;
  let statusIcon = 'checkmark-circle';

  if (
    status.includes('prep') ||
    status.includes('accept') ||
    status.includes('confirm')
  ) {
    statusLabel = 'Kitchen Preparing';
    statusColor = '#F59E0B';
    statusIcon = 'flame';
  } else if (
    status.includes('out') ||
    status.includes('deliver') ||
    status.includes('transit')
  ) {
    statusLabel = 'Out for Delivery';
    statusColor = '#10B981';
    statusIcon = 'bicycle';
  } else if (status.includes('ready')) {
    statusLabel = 'Food Ready';
    statusColor = '#3B82F6';
    statusIcon = 'restaurant';
  }

  const itemsSummary =
    order.items
      ?.map(
        item =>
          `${item.quantity || 1}x ${
            item.name || item.menuItem?.name || 'Dish'
          }`,
      )
      .join(', ') || 'Your meal';

  return (
    <View style={styles.activeOrderCardShadow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Track active order"
        style={({ pressed }) => [
          styles.activeOrderCard,
          pressed && styles.cardPressed,
        ]}
        onPress={onPress}
      >
        <LinearGradient
          colors={
            isDark
              ? ['rgba(255,107,0,0.18)', colors.surface]
              : ['#FFF5EB', '#FFFFFF']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.activeOrderGradient}
        >
          <View style={styles.activeOrderTopRow}>
            <View style={styles.activeOrderPulseWrap}>
              <View
                style={[
                  styles.activeOrderBeaconDot,
                  { backgroundColor: statusColor },
                ]}
              />
              <AppText
                style={[styles.activeOrderStatusText, { color: statusColor }]}
              >
                {statusLabel.toUpperCase()}
              </AppText>
            </View>
            <AppText style={styles.activeOrderEtaText}>
              View live updates
            </AppText>
          </View>
          <View style={styles.activeOrderBody}>
            {foodImageUri && !imageFailed ? (
              <Image
                source={{ uri: foodImageUri }}
                style={styles.activeOrderFoodThumb}
                resizeMode="cover"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <View
                style={[
                  styles.activeOrderFoodThumb,
                  styles.activeOrderFoodThumbFallback,
                ]}
              >
                <Ionicons name="fast-food-outline" size={23} color="#FF6B00" />
              </View>
            )}
            <View style={styles.activeOrderDetails}>
              <AppText numberOfLines={1} style={styles.activeOrderVendorName}>
                {vendorName}
              </AppText>
              <AppText numberOfLines={1} style={styles.activeOrderItemsText}>
                {itemsSummary}
              </AppText>
              <View style={styles.activeOrderSubRow}>
                <Ionicons name={statusIcon} size={13} color={statusColor} />
                <AppText
                  style={[styles.activeOrderSubStatus, { color: colors.muted }]}
                >
                  Live order in progress
                </AppText>
              </View>
            </View>
            <View style={styles.activeOrderActionBtn}>
              <AppText style={styles.activeOrderActionText}>Track</AppText>
              <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />
            </View>
          </View>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

export function PopularFoodCard({
  item,
  cartItems,
  styles,
  isFavourite,
  onToggleFavourite,
  onSelect,
  onAdd,
  onDecrease,
  onRemove,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const food = item.menuItem || item;
  const vendor = item.vendor || {};
  const vendorId =
    vendor._id || food?.vendorId || food?.vendor?._id || item?.vendorId;
  const foodId = food?._id || food?.id || item?._id || item?.id;
  const imageUrl = getFoodItemImageUri(food);
  useEffect(() => setImageFailed(false), [imageUrl]);
  const vendorName = vendor?.businessName || food?.vendorName || 'Kitchen';
  const rawDeliveryTime =
    food?.deliveryTime ||
    item?.deliveryTime ||
    vendor?.deliveryTime ||
    (Number.isFinite(vendor?.averagePreparationTime) &&
    vendor.averagePreparationTime > 0
      ? `${vendor.averagePreparationTime} min prep`
      : null);
  const deliveryTime =
    typeof rawDeliveryTime === 'number'
      ? `${rawDeliveryTime} min`
      : rawDeliveryTime;
  const rating = food?.rating || item?.rating || vendor?.rating;
  const quantity =
    cartItems.find(
      cartItem =>
        getCartItemIdentity(cartItem) ===
        getCartItemIdentity({ id: foodId, vendorId, vendorType: 'vendor' }),
    )?.quantity || 0;
  const dietaryType = getFoodIsVegetarian(food);
  const cartItem = {
    ...food,
    id: foodId,
    vendorId,
    vendorType:
      food?.vendorType || vendor?.vendorType || item?.vendorType || 'vendor',
    vendorName,
  };
  const favoriteItem = {
    ...cartItem,
    name: food?.name || 'Food item',
    image: food?.image || item?.image || null,
    rating,
    deliveryTime,
  };
  const isFavorite = Boolean(isFavourite?.(favoriteItem));
  const openItem = () => onSelect(food, vendor, vendorId);

  return (
    <View style={styles.foodCardShadow}>
      <View style={styles.foodCard}>
        <View style={styles.foodCardMain}>
          <View style={styles.foodImageContainer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View ${food.name}`}
              onPress={openItem}
              style={StyleSheet.absoluteFill}
            >
              {!imageUrl || imageFailed ? (
                <View style={styles.foodImageFallback}>
                  <Ionicons
                    name="fast-food-outline"
                    size={30}
                    color="#FF6B00"
                  />
                </View>
              ) : (
                <Image
                  source={{ uri: imageUrl }}
                  style={styles.foodImage}
                  resizeMode="cover"
                  onError={() => setImageFailed(true)}
                />
              )}
            </Pressable>
            {dietaryType !== null ? (
              <View style={styles.foodDietBadge}>
                <DietaryBadge isVeg={dietaryType} size={15} />
              </View>
            ) : null}
            {rating ? (
              <View style={styles.foodRatingBadge}>
                <RatingBadge rating={rating} size="sm" />
              </View>
            ) : null}
            {deliveryTime ? (
              <View style={styles.foodDeliveryBadge}>
                <Ionicons name="time-outline" size={11} color="#FFFFFF" />
                <AppText style={styles.foodDeliveryText}>
                  {deliveryTime}
                </AppText>
              </View>
            ) : null}
            <FavoriteButton
              active={isFavorite}
              label={
                isFavorite
                  ? `Remove ${food.name} from favorites`
                  : `Add ${food.name} to favorites`
              }
              onPress={() => onToggleFavourite?.(favoriteItem)}
              style={styles.foodFavoriteButton}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={openItem}
            style={styles.foodInfo}
          >
            <AppText numberOfLines={1} style={styles.foodName}>
              {food.name}
            </AppText>
            <AppText numberOfLines={1} style={styles.foodVendor}>
              {vendorName}
            </AppText>
          </Pressable>
          <View style={styles.foodBottomRow}>
            <AppText style={styles.foodPrice}>₹{food.price}</AppText>
            <QuantityStepper
              quantity={quantity}
              onAdd={() => onAdd(cartItem)}
              onDecrease={() => {
                if (quantity <= 1) onRemove(foodId);
                else onDecrease(foodId);
              }}
              primaryColor="#FF6B00"
              size="sm"
            />
          </View>
        </View>
      </View>
    </View>
  );
}

export function RestaurantCard({
  item,
  colors,
  styles,
  isFavourite,
  onToggleFavourite,
  onPress,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const favoriteItem = getRestaurantFavorite(item);
  const isFavorite = Boolean(isFavourite?.(favoriteItem));
  const featuredLabel =
    typeof item.badge === 'string' && item.badge.trim()
      ? item.badge
      : item.promoted
      ? 'FEATURED'
      : null;

  return (
    <View style={styles.vendorCardShadow}>
      <View style={styles.vendorCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${item.name}`}
          style={({ pressed }) => pressed && styles.cardPressed}
          onPress={onPress}
        >
          <View style={styles.vendorImageContainer}>
            {item.image && !imageFailed ? (
              <Image
                source={{ uri: item.image }}
                style={styles.vendorImage}
                resizeMode="cover"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <View style={styles.vendorImagePlaceholder}>
                <Ionicons
                  name="restaurant-outline"
                  size={36}
                  color={colors.primary}
                />
              </View>
            )}
            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.68)']}
              style={styles.vendorGradient}
              pointerEvents="none"
            />
            {featuredLabel ? (
              <View style={styles.promotedBadge}>
                <AppText style={styles.promotedText}>{featuredLabel}</AppText>
              </View>
            ) : null}
            {item.rating || item.time || item.distance ? (
              <View style={styles.vendorImagePills}>
                <RatingBadge
                  rating={item.rating}
                  count={item.ratingCount}
                  size="sm"
                />
                {item.time || item.distance ? (
                  <View style={styles.timeDistancePill}>
                    {item.time ? (
                      <>
                        <Ionicons
                          name="time-outline"
                          size={12}
                          color="#FFFFFF"
                        />
                        <AppText style={styles.timeDistanceText}>
                          {item.time}
                        </AppText>
                      </>
                    ) : null}
                    {item.time && item.distance ? (
                      <AppText style={styles.pillDot}>•</AppText>
                    ) : null}
                    {item.distance ? (
                      <>
                        <Ionicons
                          name="location-outline"
                          size={11}
                          color="#FFFFFF"
                        />
                        <AppText style={styles.timeDistanceText}>
                          {item.distance}
                        </AppText>
                      </>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
          <View style={styles.vendorInfo}>
            <AppText numberOfLines={1} style={styles.vendorName}>
              {item.name}
            </AppText>
            <AppText numberOfLines={1} style={styles.vendorCuisine}>
              {item.cuisine}
            </AppText>
            {item.minimumOrder ? (
              <AppText style={styles.vendorSub}>
                Minimum order {item.minimumOrder}
              </AppText>
            ) : null}
          </View>
        </Pressable>
        <FavoriteButton
          active={isFavorite}
          label={
            isFavorite
              ? `Remove ${favoriteItem.name} from favorites`
              : `Add ${favoriteItem.name} to favorites`
          }
          onPress={() => onToggleFavourite?.(favoriteItem)}
          style={styles.vendorFavoriteButton}
        />
      </View>
    </View>
  );
}

export function TiffinHouseCard({
  item,
  colors,
  styles,
  isFavourite,
  onToggleFavourite,
  onPress,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const favoriteItem = getRestaurantFavorite(item, 'tiffinHouse');
  const isFavorite = Boolean(isFavourite?.(favoriteItem));

  return (
    <View style={styles.tiffinCardShadow}>
      <View style={styles.tiffinCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${item.name}`}
          style={({ pressed }) => pressed && styles.cardPressed}
          onPress={onPress}
        >
          <View style={styles.tiffinImageWrap}>
            {item.image && !imageFailed ? (
              <Image
                source={{ uri: item.image }}
                style={styles.tiffinImg}
                resizeMode="cover"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <View style={styles.tiffinPlaceholder}>
                <Ionicons name="home-outline" size={30} color="#FF6B00" />
              </View>
            )}
            <View style={styles.tiffinTag}>
              <Ionicons name="heart" size={10} color="#FFFFFF" />
              <AppText style={styles.tiffinTagText}>HOMELY MEALS</AppText>
            </View>
          </View>
          <View style={styles.tiffinInfo}>
            <AppText numberOfLines={1} style={styles.tiffinName}>
              {item.name}
            </AppText>
            <AppText numberOfLines={1} style={styles.tiffinCuisine}>
              {item.cuisine}
            </AppText>
            <View style={styles.tiffinMetaRow}>
              {item.rating ? (
                <RatingBadge rating={item.rating} size="sm" />
              ) : null}
              {item.distance ? (
                <AppText style={styles.tiffinMetaText}>{item.distance}</AppText>
              ) : null}
              {item.time ? (
                <AppText style={styles.tiffinMetaText}>{item.time}</AppText>
              ) : null}
              {Number.isFinite(item.availableMeals) ? (
                <AppText style={styles.tiffinMetaText}>
                  {item.availableMeals} meals
                </AppText>
              ) : null}
            </View>
          </View>
        </Pressable>
        <FavoriteButton
          active={isFavorite}
          label={
            isFavorite
              ? `Remove ${favoriteItem.name} from favorites`
              : `Add ${favoriteItem.name} to favorites`
          }
          onPress={() => onToggleFavourite?.(favoriteItem)}
          style={styles.tiffinFavoriteButton}
        />
      </View>
    </View>
  );
}

export function FastDeliveryCard({
  item,
  colors,
  styles,
  isFavourite,
  onToggleFavourite,
  onPress,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const favoriteItem = getRestaurantFavorite(item);
  const isFavorite = Boolean(isFavourite?.(favoriteItem));

  return (
    <View style={styles.fastDeliveryCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Fast delivery from ${item.name}`}
        onPress={onPress}
        style={({ pressed }) => pressed && styles.cardPressed}
      >
        <View style={styles.fastDeliveryImageWrap}>
          {item.image && !imageFailed ? (
            <Image
              source={{ uri: item.image }}
              style={styles.fastDeliveryImg}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={styles.fastDeliveryPlaceholder}>
              <Ionicons name="flash" size={24} color={colors.primary} />
            </View>
          )}
          {item.time ? (
            <View style={styles.fastDeliveryTimeBadge}>
              <Ionicons name="time-outline" size={11} color="#FFFFFF" />
              <AppText style={styles.fastDeliveryTimeText}>{item.time}</AppText>
            </View>
          ) : null}
          {item.rating ? (
            <RatingBadge
              rating={item.rating}
              size="sm"
              style={styles.fastDeliveryRatingBadge}
            />
          ) : null}
        </View>
        <AppText numberOfLines={1} style={styles.fastDeliveryName}>
          {item.name}
        </AppText>
      </Pressable>
      <FavoriteButton
        active={isFavorite}
        label={
          isFavorite
            ? `Remove ${favoriteItem.name} from favorites`
            : `Add ${favoriteItem.name} to favorites`
        }
        onPress={() => onToggleFavourite?.(favoriteItem)}
        style={styles.fastDeliveryFavoriteButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  favoriteButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: '#3E2818',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  favoriteButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.92 }],
  },
});
