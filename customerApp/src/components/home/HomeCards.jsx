import AppText from '../common/AppText';
import React, { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import DietaryBadge from '../DietaryBadge';
import QuantityStepper from '../QuantityStepper';
import RatingBadge from '../RatingBadge';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { getCartItemIdentity } from '../../context/AppUIContext';
import {
  getActiveOrderSummary,
  getTrackableOrders,
  getOrderTrackingStatus,
} from '../../utils/activeOrderUtils';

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

function ActiveOrderThumbnail({ item, extraCount, styles }) {
  const [imageFailed, setImageFailed] = useState(false);
  const foodImageUri = item ? getFoodItemImageUri(item) : null;
  useEffect(() => setImageFailed(false), [foodImageUri]);

  return (
    <View style={styles.activeOrderFoodThumb}>
      {foodImageUri && !imageFailed ? (
        <Image
          source={{ uri: foodImageUri }}
          style={styles.activeOrderFoodImage}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <View style={styles.activeOrderFoodThumbFallback}>
          <Ionicons name="fast-food-outline" size={19} color="#FF6B00" />
        </View>
      )}
      {extraCount > 0 && (
        <View style={styles.activeOrderMoreOverlay}>
          <AppText style={styles.activeOrderMoreText}>+{extraCount}</AppText>
        </View>
      )}
    </View>
  );
}

export function ActiveOrderCard({ order, colors, styles, onPress }) {
  if (!order) return null;

  const summary = getActiveOrderSummary(order);
  const status = getOrderTrackingStatus(order.status);
  const statusColor = {
    primary: colors.primary,
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
    muted: colors.muted,
  }[status.tone];
  const items = summary.items.slice(0, 3);
  const estimatedDeliveryAt = order.estimatedDeliveryAt
    ? new Date(order.estimatedDeliveryAt)
    : null;
  const estimatedDeliveryTime =
    estimatedDeliveryAt && Number.isFinite(estimatedDeliveryAt.getTime())
      ? estimatedDeliveryAt.toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })
      : null;
  const orderNumber = order.orderNumber
    ? `Order #${order.orderNumber}`
    : null;
  const statusSteps = [0, 1, 2, 3];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Track order ${order.orderNumber || ''}`.trim()}
      style={({ pressed }) => [
        styles.activeOrderCard,
        pressed && styles.activeOrderPressed,
      ]}
      onPress={onPress}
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
            {status.label}
          </AppText>
        </View>
        {estimatedDeliveryTime ? (
          <AppText style={styles.activeOrderEtaText}>
            ETA {estimatedDeliveryTime}
          </AppText>
        ) : null}
      </View>
      <View style={styles.activeOrderBody}>
        <View style={styles.activeOrderFoodThumbs}>
          {(items.length ? items : [null]).map((item, index) => (
            <ActiveOrderThumbnail
              key={`${item?._id || item?.id || 'order-item'}-${index}`}
              item={item}
              extraCount={index === 2 ? Math.max(summary.items.length - 3, 0) : 0}
              styles={styles}
            />
          ))}
        </View>
        <View style={styles.activeOrderDetails}>
          {orderNumber ? (
            <AppText numberOfLines={1} style={styles.activeOrderNumber}>
              {orderNumber}
            </AppText>
          ) : null}
          <AppText numberOfLines={1} style={styles.activeOrderVendorName}>
            {summary.vendorName}
          </AppText>
          <AppText numberOfLines={1} style={styles.activeOrderItemsText}>
            {summary.itemsSummary}
          </AppText>
        </View>
      </View>
      {status.progress !== null ? (
        <View
          accessibilityLabel={`${status.label}; order progress`}
          style={styles.activeOrderProgress}
        >
          {statusSteps.map(step => (
            <View
              key={step}
              style={[
                styles.activeOrderProgressSegment,
                step < status.progress && { backgroundColor: statusColor },
              ]}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.activeOrderFooter}>
        <View style={styles.activeOrderActionBtn}>
          <AppText style={styles.activeOrderActionText}>Track order</AppText>
          <Ionicons name="arrow-forward" size={14} color={colors.primary} />
        </View>
      </View>
    </Pressable>
  );
}

export function ActiveOrdersSection({
  orders,
  colors,
  styles,
  onPressOrder,
}) {
  const trackableOrders = getTrackableOrders(orders);
  if (trackableOrders.length === 0) return null;

  return (
    <View style={styles.activeOrderSection}>
      <View style={styles.activeOrderSectionHeader}>
        <AppText style={styles.activeOrderSectionTitle}>Track your orders</AppText>
        <AppText style={styles.activeOrderCount}>
          {trackableOrders.length}{' '}
          {trackableOrders.length === 1 ? 'active order' : 'active orders'}
        </AppText>
      </View>
      <FlatList
        data={trackableOrders}
        horizontal
        pagingEnabled
        snapToInterval={styles.activeOrderCard.width}
        decelerationRate="fast"
        keyExtractor={(order, index) =>
          String(order?._id || order?.id || order?.orderNumber || index)
        }
        showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => (
          <ActiveOrderCard
            order={item}
            colors={colors}
            styles={styles}
            onPress={() => onPressOrder?.(item)}
          />
        )}
      />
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
  const food = item.menuItem || item.product || {};
  const vendor = item.vendor || {};
  const vendorId =
    vendor._id || food?.vendorId || food?.vendor?._id || item?.vendorId;
  const foodId = food?._id || food?.id;
  const imageUrl = getFoodItemImageUri(food);
  useEffect(() => setImageFailed(false), [imageUrl]);
  const foodName = typeof food.name === 'string' ? food.name : 'Food item';
  const vendorName = vendor?.businessName || food?.vendorName || 'Kitchen';
  const price = Number(food?.price);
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
              accessibilityLabel={`View ${foodName}`}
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
            <FavoriteButton
              active={isFavorite}
              label={
                isFavorite
                  ? `Remove ${foodName} from favorites`
                  : `Add ${foodName} to favorites`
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
              {foodName}
            </AppText>
            <AppText numberOfLines={1} style={styles.foodVendor}>
              {vendorName}
            </AppText>
          </Pressable>
          <View style={styles.foodBottomRow}>
            <AppText style={styles.foodPrice}>
              {Number.isFinite(price) && price >= 0
                ? `₹${price.toLocaleString('en-IN')}`
                : 'Price unavailable'}
            </AppText>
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
  useEffect(() => setImageFailed(false), [item.image]);

  return (
    <View style={styles.restaurantDiscoveryCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${item.name || 'restaurant'}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.restaurantDiscoveryMain,
          pressed && styles.cardPressed,
        ]}
      >
        <View style={styles.restaurantDiscoveryImageWrap}>
          {item.image && !imageFailed ? (
            <Image
              source={{ uri: item.image }}
              style={styles.restaurantDiscoveryImage}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={styles.restaurantDiscoveryImageFallback}>
              <Ionicons
                name="restaurant-outline"
                size={28}
                color={colors.primary}
              />
            </View>
          )}
        </View>
        <View style={styles.restaurantDiscoveryContent}>
          <AppText numberOfLines={1} style={styles.restaurantDiscoveryName}>
            {item.name || 'Restaurant'}
          </AppText>
          {item.categoryLabel ? (
            <AppText
              numberOfLines={1}
              style={styles.restaurantDiscoveryTypeLabel}
            >
              {item.categoryLabel}
            </AppText>
          ) : null}
          <View style={styles.restaurantDiscoveryMeta}>
            {item.rating ? (
              <RatingBadge
                rating={item.rating}
                count={item.ratingCount}
                size="sm"
              />
            ) : null}
            {item.distance ? (
              <View style={styles.restaurantDiscoveryMetaItem}>
                <Ionicons
                  name="location-outline"
                  size={12}
                  color={colors.muted}
                />
                <AppText style={styles.restaurantDiscoveryMetaText}>
                  {item.distance}
                </AppText>
              </View>
            ) : null}
          </View>
          {item.time ? (
            <View style={styles.restaurantDiscoveryPrep}>
              <Ionicons name="time-outline" size={12} color={colors.primary} />
              <AppText style={styles.restaurantDiscoveryPrepText}>
                {item.time}
              </AppText>
            </View>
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
        style={styles.restaurantDiscoveryFavorite}
      />
    </View>
  );
}

export function FeaturedRestaurantCard({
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
  useEffect(() => setImageFailed(false), [item.image]);

  return (
    <View style={styles.featuredRestaurantCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View featured restaurant ${item.name || ''}`.trim()}
        onPress={onPress}
        style={({ pressed }) => pressed && styles.cardPressed}
      >
        <View style={styles.featuredRestaurantImageWrap}>
          {item.image && !imageFailed ? (
            <Image
              source={{ uri: item.image }}
              style={styles.featuredRestaurantImage}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={styles.featuredRestaurantFallback}>
              <Ionicons
                name="restaurant-outline"
                size={30}
                color="rgba(255,255,255,0.82)"
              />
            </View>
          )}
          <View style={styles.featuredRestaurantBadge}>
            <Ionicons name="sparkles" size={10} color="#FFFFFF" />
            <AppText style={styles.featuredRestaurantBadgeText}>
              FEATURED
            </AppText>
          </View>
        </View>
        <View style={styles.featuredRestaurantCopy}>
          <AppText
            numberOfLines={1}
            style={styles.featuredRestaurantName}
          >
            {item.name || 'Restaurant'}
          </AppText>
          {item.categoryLabel ? (
            <AppText
              numberOfLines={1}
              style={styles.featuredRestaurantTypeLabel}
            >
              {item.categoryLabel}
            </AppText>
          ) : null}
          <View style={styles.featuredRestaurantMeta}>
            {item.rating ? (
              <RatingBadge
                rating={item.rating}
                count={item.ratingCount}
                size="sm"
              />
            ) : null}
            {item.distance ? (
              <View style={styles.featuredRestaurantMetaItem}>
                <Ionicons name="location-outline" size={11} color="#8D7666" />
                <AppText style={styles.featuredRestaurantMetaText}>
                  {item.distance}
                </AppText>
              </View>
            ) : null}
            {item.time ? (
              <View style={styles.featuredRestaurantMetaItem}>
                <Ionicons name="time-outline" size={11} color="#8D7666" />
                <AppText style={styles.featuredRestaurantMetaText}>
                  {item.time}
                </AppText>
              </View>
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
        style={styles.featuredRestaurantFavorite}
      />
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
            {Number.isFinite(item.startingPrice) ? (
              <AppText style={styles.tiffinPrice}>
                From ₹{item.startingPrice.toLocaleString('en-IN')}
              </AppText>
            ) : null}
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
              {Number.isFinite(item.availableMeals) && item.availableMeals > 0 ? (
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
        accessibilityLabel={`Quick prep at ${item.name}`}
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
