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
  const hubWidth = Math.floor((width - 32 - 10) / 2);

  return (
    <View style={styles.container}>
      {/* 2x2 Quick Hub Skeleton */}
      <View style={styles.hubGrid}>
        {[0, 1, 2, 3].map(key => (
          <SkeletonBox key={key} width={hubWidth} height={58} radius={18} />
        ))}
      </View>

      {/* Banner Skeleton */}
      <SkeletonBox height={164} radius={22} style={{ marginTop: 14 }} />

      {/* Categories */}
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
              style={{ marginTop: 7 }}
            />
          </View>
        ))}
      </View>

      {/* Restaurants */}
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
              style={{ marginBottom: 10 }}
            />
            <SkeletonBox
              width="75%"
              height={13}
              radius={6}
              style={{ marginBottom: 6 }}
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
  hubGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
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
  restaurantRow: {
    flexDirection: 'row',
    gap: 12,
  },
  restaurantCard: {
    borderRadius: 20,
    padding: 9,
  },
});
