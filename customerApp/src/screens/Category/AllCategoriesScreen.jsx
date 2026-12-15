import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, FlatList, Image, Pressable, StyleSheet, StatusBar, TouchableOpacity, useWindowDimensions } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { getFoodCategories } from '../../api/customerApi';
import { buildImageUrl } from '../../utils/imageUtils';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import EmptyState from '../../components/EmptyState';
import {
  ScalePressable,
  StaggeredItem,
} from '../../components/common/MotionPrimitives';
import { SkeletonBox } from '../../components/common/SkeletonBox';

function CategoryImage({ uri, icon, styles }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [uri]);

  return uri && !imageFailed ? (
    <Image
      source={{ uri }}
      style={styles.image}
      onError={() => setImageFailed(true)}
    />
  ) : (
    <AppText style={styles.emojiText}>{icon || '🍽️'}</AppText>
  );
}

export default function AllCategoriesScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const cardSize = Math.floor((width - 32 - 24) / 3);
  const styles = useMemo(
    () => createStyles(COLORS, isDark, cardSize),
    [COLORS, isDark, cardSize],
  );

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');

  const fetchCategories = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getFoodCategories();
      if (!res?.success) {
        throw new Error(res?.message || 'Category request was not successful.');
      }
      setCategories(Array.isArray(res.data) ? res.data : []);
    } catch (fetchError) {
      console.warn('Categories fetch error:', fetchError);
      setError('Unable to load categories. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return categories;
    const q = searchQuery.toLowerCase();
    return categories.filter(c => c.name?.toLowerCase().includes(q));
  }, [categories, searchQuery]);

  const renderItem = ({ item, index }) => {
    const imageUrl = item.image ? buildImageUrl(item.image) : null;

    return (
      <StaggeredItem index={index} stepMs={35} maxDelay={320} distance={14}>
        <ScalePressable
          scaleTo={0.94}
          style={styles.categoryCard}
          onPress={() =>
            navigation.navigate('CategoryItems', {
              categoryId: item._id,
              categoryName: item.name,
            })
          }
        >
          <View style={styles.imageContainer}>
            <CategoryImage uri={imageUrl} icon={item.icon} styles={styles} />
          </View>
          <AppText style={styles.name} numberOfLines={2}>
            {item.name}
          </AppText>
        </ScalePressable>
      </StaggeredItem>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.surface}
      />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.title} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <AppText style={styles.headerTitle}>All Categories</AppText>
          <AppText style={styles.headerSubtitle}>
            {categories.length} Food categories
          </AppText>
        </View>
        <View style={{ width: 38 }} />
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={COLORS.muted} />
        <AppTextInput
          style={styles.searchInput}
          placeholder="Search categories (e.g. Biryani, Pizza)..."
          placeholderTextColor={COLORS.muted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={COLORS.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Grid */}
      <FlatList
        data={filteredCategories}
        keyExtractor={item => item._id}
        numColumns={3}
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.row}
        showsVerticalScrollIndicator={false}
        renderItem={renderItem}
        ListEmptyComponent={
          loading ? (
            <View style={styles.skeletonGrid}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map(item => (
                <View key={item} style={styles.skeletonCategory}>
                  <SkeletonBox
                    width={cardSize}
                    height={cardSize * 0.78}
                    radius={18}
                  />
                  <SkeletonBox
                    width="68%"
                    height={12}
                    radius={6}
                    style={{ marginTop: 10 }}
                  />
                </View>
              ))}
            </View>
          ) : error ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Categories unavailable"
              subtitle={error}
              actionLabel="Try again"
              onAction={fetchCategories}
            />
          ) : searchQuery.trim() ? (
            <EmptyState
              icon="search-outline"
              title="No matching categories"
              subtitle="Try another cuisine or clear your search."
              actionLabel="Clear Search"
              onAction={() => setSearchQuery('')}
            />
          ) : (
            <EmptyState
              icon="restaurant-outline"
              title="No categories available"
              subtitle="Food categories will appear here when available."
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const createStyles = (COLORS, isDark, cardSize) =>
  StyleSheet.create({
    container: {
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
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: COLORS.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleWrap: {
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: COLORS.title,
    },
    headerSubtitle: {
      fontSize: 11,
      color: COLORS.muted,
      marginTop: 2,
      fontWeight: '500',
    },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      marginHorizontal: 16,
      marginTop: 10,
      marginBottom: 16,
      paddingHorizontal: 14,
      height: 48,
      borderRadius: 16,
      shadowColor: '#4C3322',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 2,
      gap: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: 13,
      color: COLORS.title,
      padding: 0,
    },
    list: {
      paddingHorizontal: 16,
      paddingBottom: 30,
    },
    row: {
      justifyContent: 'space-between',
    },
    categoryCard: {
      width: cardSize,
      alignItems: 'stretch',
      marginBottom: 18,
    },
    categoryCardPressed: {
      opacity: 0.8,
      transform: [{ scale: 0.96 }],
    },
    imageContainer: {
      width: cardSize,
      height: cardSize * 0.78,
      borderRadius: 18,
      backgroundColor: COLORS.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    image: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    emojiText: {
      fontSize: 32,
    },
    name: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.title,
      textAlign: 'left',
      marginTop: 9,
      marginHorizontal: 2,
      lineHeight: 18,
    },
    skeletonGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      paddingTop: 8,
      paddingBottom: 30,
    },
    skeletonCategory: {
      width: cardSize,
      marginBottom: 18,
    },
    skeletonImage: {
      width: cardSize,
      height: cardSize * 0.78,
      borderRadius: 18,
      backgroundColor: COLORS.elevatedSurface,
    },
    skeletonLabel: {
      width: '68%',
      height: 12,
      marginTop: 12,
      marginLeft: 2,
      borderRadius: 6,
      backgroundColor: COLORS.elevatedSurface,
    },
  });
