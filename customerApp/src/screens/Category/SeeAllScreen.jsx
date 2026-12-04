import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useMemo, useState, useEffect } from 'react';
import { View, FlatList, Pressable, StyleSheet, StatusBar } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Ionicons from '@react-native-vector-icons/ionicons';

import { getCartItemIdentity, useAppUI } from '../../context/AppUIContext';
import { getFoodCategories, getDishesByCategory } from '../../api/customerApi';
import { buildImageUrl } from '../../utils/imageUtils';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import ScreenHeader from '../../components/ScreenHeader';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import DietaryBadge from '../../components/DietaryBadge';
import RatingBadge from '../../components/RatingBadge';
import QuantityStepper from '../../components/QuantityStepper';
import EmptyState from '../../components/EmptyState';
import { useAppTheme } from '../../theme/ThemeContext';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { useVegFilter } from '../../context/VegFilterContext';
import VegFilterToggle from '../../components/VegFilterToggle';

export default function SeeAllScreen() {
  const navigation = useNavigation();
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { addToCart, decreaseCartItem, removeFromCart, cartItems } = useAppUI();
  const { applyVegFilter, vegFilterEnabled } = useVegFilter();

  const [categories, setCategories] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dishesLoading, setDishesLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const res = await getFoodCategories();
      if (res.success && res.data.length > 0) {
        setCategories(res.data);
        setSelectedCategoryId(res.data[0]._id);
      }
    } catch (error) {
      console.warn('Failed to fetch categories:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCategoryId) {
      fetchDishes(selectedCategoryId);
    }
  }, [selectedCategoryId]);

  const fetchDishes = async categoryId => {
    try {
      setDishesLoading(true);
      const res = await getDishesByCategory(categoryId);
      if (res.success) {
        setDishes(res.data || []);
      }
    } catch (error) {
      console.warn('Failed to fetch dishes:', error);
    } finally {
      setDishesLoading(false);
    }
  };

  const filteredDishes = useMemo(
    () =>
      applyVegFilter(dishes).filter(d =>
        (d.name || '').toLowerCase().includes(searchQuery.toLowerCase()),
      ),
    [applyVegFilter, dishes, searchQuery],
  );

  const renderCategoryItem = ({ item }) => {
    const isActive = item._id === selectedCategoryId;
    return (
      <Pressable
        accessibilityRole="button"
        style={[styles.categoryItem, isActive && styles.categoryItemActive]}
        onPress={() => setSelectedCategoryId(item._id)}
      >
        <View style={styles.categoryIconWrap}>
          {item.image ? (
            <ImageWithFallback
              uri={buildImageUrl(item.image)}
              style={styles.categoryImg}
              icon="fast-food-outline"
              iconColor={colors.primary}
              iconSize={18}
            />
          ) : (
            <AppText style={{ fontSize: 18 }}>{item.icon || '🍛'}</AppText>
          )}
        </View>
        <AppText
          numberOfLines={1}
          style={[styles.categoryLabel, isActive && styles.categoryLabelActive]}
        >
          {item.name}
        </AppText>
      </Pressable>
    );
  };

  const renderDishItem = ({ item }) => {
    const fId = item._id || item.id;
    const identity = getCartItemIdentity({
      id: fId,
      vendorId: item.vendorId || item.vendor?._id,
      vendorType: item.vendorType || 'vendor',
    });
    const quantity =
      cartItems.find(cartItem => getCartItemIdentity(cartItem) === identity)
        ?.quantity || 0;
    const imageUrl = getFoodItemImageUri(item);
    const isVeg = getFoodIsVegetarian(item);

    return (
      <Pressable
        style={styles.dishCard}
        onPress={() => navigation.navigate('ItemDetail', { item })}
      >
        <View style={styles.dishImageWrap}>
          <ImageWithFallback
            uri={imageUrl}
            style={styles.dishImage}
            placeholderStyle={styles.dishPlaceholder}
            icon="fast-food-outline"
            iconColor={colors.primary}
            iconSize={28}
          />
          {isVeg !== null && (
            <View style={styles.dietBadge}>
              <DietaryBadge isVeg={isVeg} size={14} />
            </View>
          )}
        </View>

        <View style={styles.dishInfo}>
          <AppText numberOfLines={1} style={styles.dishTitle}>
            {item.name}
          </AppText>
          <AppText numberOfLines={1} style={styles.dishVendor}>
            {item.vendor?.businessName || 'Kitchen'}
          </AppText>

          <View style={styles.dishPriceRow}>
            <AppText style={styles.dishPrice}>₹{item.price}</AppText>
            {item.rating ? (
              <RatingBadge rating={item.rating} size="sm" />
            ) : null}
          </View>
        </View>

        <View style={styles.stepperWrap}>
          <QuantityStepper
            quantity={quantity}
            onAdd={() =>
              addToCart({
                ...item,
                id: fId,
                vendorId: item.vendorId || item.vendor?._id,
              })
            }
            onDecrease={() => {
              const cartItem = {
                ...item,
                id: fId,
                vendorId: item.vendorId || item.vendor?._id,
              };
              if (quantity <= 1) removeFromCart(cartItem);
              else decreaseCartItem(cartItem);
            }}
            size="sm"
          />
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title="Menu & Categories"
        subtitle="Explore all available dishes"
      />

      {/* Search Input */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.primary} />
        <AppTextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Filter dishes..."
          placeholderTextColor={colors.subtle}
          style={styles.searchInput}
        />
        {searchQuery ? (
          <Pressable onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={17} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.filterRow}>
        <AppText style={styles.filterSummary}>
          {vegFilterEnabled ? 'Dishes marked vegetarian' : 'All dishes'}
        </AppText>
        <VegFilterToggle />
      </View>

      {/* Horizontal Category Pill Bar */}
      <View style={styles.categoryBarWrap}>
        <FlatList
          data={categories}
          keyExtractor={item => item._id}
          renderItem={renderCategoryItem}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryBarList}
        />
      </View>

      {/* Dishes List */}
      {loading || dishesLoading ? (
        <View style={styles.loadingList}>
          {[0, 1, 2, 3].map(item => (
            <View key={item} style={styles.loadingRow}>
              <View style={styles.loadingImage} />
              <View style={styles.loadingCopy}>
                <View style={styles.loadingTitle} />
                <View style={styles.loadingMeta} />
                <View style={styles.loadingPrice} />
              </View>
              <View style={styles.loadingButton} />
            </View>
          ))}
        </View>
      ) : filteredDishes.length === 0 ? (
        <EmptyState
          icon="restaurant-outline"
          title="No dishes in this category"
          subtitle="Try selecting another category or clear search."
        />
      ) : (
        <FlatList
          data={filteredDishes}
          keyExtractor={item => item._id || item.id}
          renderItem={renderDishItem}
          contentContainerStyle={styles.dishesList}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.elevatedSurface,
      marginHorizontal: 16,
      marginBottom: 10,
      paddingHorizontal: 12,
      height: 48,
      borderRadius: 16,
    },
    searchInput: {
      flex: 1,
      marginLeft: 8,
      fontSize: 14,
      fontWeight: '500',
      color: colors.title,
    },
    filterRow: {
      minHeight: 40,
      marginHorizontal: 16,
      marginBottom: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    filterSummary: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '700',
    },
    categoryBarWrap: {
      paddingBottom: 6,
    },
    categoryBarList: {
      paddingHorizontal: 12,
      gap: 8,
    },
    categoryItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
      backgroundColor: colors.elevatedSurface,
    },
    categoryItemActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    categoryIconWrap: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 6,
    },
    categoryImg: {
      width: '100%',
      height: '100%',
      borderRadius: 12,
    },
    categoryLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.title,
    },
    categoryLabelActive: {
      color: '#FFFFFF',
    },
    dishesList: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 100,
    },
    dishCard: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 4,
      paddingVertical: 12,
      marginBottom: 4,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.borderLight,
    },
    dishImageWrap: {
      width: 84,
      height: 84,
      borderRadius: 18,
      overflow: 'hidden',
      backgroundColor: colors.elevatedSurface,
    },
    dishImage: {
      width: '100%',
      height: '100%',
    },
    dishPlaceholder: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    dietBadge: {
      position: 'absolute',
      top: 6,
      left: 6,
      backgroundColor: colors.surface,
      borderRadius: 4,
      padding: 2,
    },
    dishInfo: {
      flex: 1,
      marginLeft: 12,
      marginRight: 8,
    },
    dishTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.title,
      letterSpacing: -0.2,
    },
    dishVendor: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
    },
    dishPriceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
    },
    dishPrice: {
      fontSize: 15,
      fontWeight: '900',
      color: colors.title,
    },
    stepperWrap: {
      alignItems: 'flex-end',
    },
    loadingList: {
      paddingHorizontal: 20,
      paddingTop: 8,
    },
    loadingRow: {
      minHeight: 100,
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.borderLight,
    },
    loadingImage: {
      width: 84,
      height: 84,
      borderRadius: 18,
      backgroundColor: colors.elevatedSurface,
    },
    loadingCopy: {
      flex: 1,
      paddingHorizontal: 12,
      gap: 8,
    },
    loadingTitle: {
      width: '84%',
      height: 13,
      borderRadius: 6,
      backgroundColor: colors.elevatedSurface,
    },
    loadingMeta: {
      width: '58%',
      height: 9,
      borderRadius: 5,
      backgroundColor: colors.elevatedSurface,
    },
    loadingPrice: {
      width: '38%',
      height: 12,
      borderRadius: 6,
      backgroundColor: colors.elevatedSurface,
    },
    loadingButton: {
      width: 50,
      height: 30,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
    },
  });
