import React from 'react';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAppTheme } from '../../theme/ThemeContext';
import { SkeletonBox } from '../common/SkeletonBox';

export default function HomeSkeleton() {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();

  const shortcutSize = Math.min(60, Math.max(48, Math.floor((width - 64) / 5)));

  return (
    <View style={styles.container}>
      {/* Promotional Banner Skeleton */}
      <SkeletonBox height={164} radius={22} style={styles.banner} />

      {/* Quick Discovery Shortcuts Skeleton */}
      <View style={styles.quickHubRow}>
        {[0, 1, 2, 3].map(key => (
          <View key={key} style={styles.quickHubItem}>
            <SkeletonBox
              width={shortcutSize}
              height={shortcutSize}
              radius={21}
            />
            <SkeletonBox
              width="88%"
              height={10}
              radius={5}
              style={styles.shortcutLabel}
            />
          </View>
        ))}
      </View>

      {/* Categories Section */}
      <View style={styles.sectionHeading}>
        <SkeletonBox width="45%" height={17} radius={8} />
        <SkeletonBox width={52} height={12} radius={6} />
      </View>

      <View style={styles.categoryRow}>
        {[1, 2, 3, 4].map(key => (
          <View key={key} style={styles.categoryColumn}>
            <SkeletonBox width={60} height={60} radius={22} />
            <SkeletonBox
              width={48}
              height={9}
              radius={4}
              style={styles.categoryLabel}
            />
          </View>
        ))}
      </View>

      {/* Restaurants Section */}
      <View style={styles.sectionHeading}>
        <SkeletonBox width="42%" height={17} radius={8} />
        <SkeletonBox width={52} height={12} radius={6} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.restaurantRow}
      >
        {[0, 1].map(key => (
          <View
            key={key}
            style={[
              styles.restaurantCard,
              {
                backgroundColor: colors.surface,
                width: Math.min((width - 44) / 1.8, 196),
              },
            ]}
          >
            <SkeletonBox
              height={102}
              radius={14}
              style={styles.restaurantImage}
            />
            <SkeletonBox
              width="75%"
              height={13}
              radius={6}
              style={styles.restaurantTitle}
            />
            <SkeletonBox width="50%" height={10} radius={5} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },

  banner: {
    marginBottom: 0,
  },

  quickHubRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingTop: 17,
    paddingBottom: 18,
    columnGap: 6,
  },

  quickHubItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },

  shortcutLabel: {
    marginTop: 10,
  },

  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 10,
  },

  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  categoryColumn: {
    alignItems: 'center',
    width: 72,
  },

  categoryLabel: {
    marginTop: 7,
  },

  restaurantRow: {
    flexDirection: 'row',
    gap: 12,
  },

  restaurantCard: {
    borderRadius: 20,
    padding: 9,
  },

  restaurantImage: {
    marginBottom: 10,
  },

  restaurantTitle: {
    marginBottom: 6,
  },
});
