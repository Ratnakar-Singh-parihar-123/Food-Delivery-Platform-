import React from 'react';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAppTheme } from '../../theme/ThemeContext';

export default function HomeSkeleton() {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();

  return (
    <View style={styles.container}>
      <View style={styles.sectionHeading}>
        <View
          style={[
            styles.headingLine,
            { backgroundColor: colors.elevatedSurface },
          ]}
        />
        <View
          style={[
            styles.headingAction,
            { backgroundColor: colors.elevatedSurface },
          ]}
        />
      </View>
      <View style={styles.categoryRow}>
        {[1, 2, 3, 4].map(key => (
          <View key={key} style={styles.categoryColumn}>
            <View
              style={[
                styles.categoryTile,
                { backgroundColor: colors.elevatedSurface },
              ]}
            />
            <View
              style={[
                styles.categoryLabel,
                { backgroundColor: colors.elevatedSurface },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.sectionHeading}>
        <View
          style={[
            styles.headingLine,
            { backgroundColor: colors.elevatedSurface },
          ]}
        />
        <View
          style={[
            styles.headingAction,
            { backgroundColor: colors.elevatedSurface },
          ]}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.restaurantRow}
      >
        {[1, 2].map(key => (
          <View
            key={key}
            style={[
              styles.restaurantCard,
              {
                backgroundColor: colors.elevatedSurface,
                width: Math.min(width * 0.76, 340),
              },
            ]}
          >
            <View
              style={[
                styles.restaurantImage,
                { backgroundColor: colors.background },
              ]}
            />
            <View
              style={[
                styles.restaurantName,
                { backgroundColor: colors.background },
              ]}
            />
            <View
              style={[
                styles.restaurantSubline,
                { backgroundColor: colors.background },
              ]}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    marginTop: 12,
  },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  headingLine: {
    width: '43%',
    height: 17,
    borderRadius: 8,
  },
  headingAction: {
    width: 56,
    height: 12,
    borderRadius: 6,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  categoryColumn: {
    alignItems: 'center',
    width: 68,
  },
  categoryTile: {
    width: 58,
    height: 58,
    borderRadius: 17,
  },
  categoryLabel: {
    width: 50,
    height: 8,
    borderRadius: 4,
    marginTop: 8,
  },
  restaurantRow: {
    flexDirection: 'row',
    gap: 12,
  },
  restaurantCard: {
    height: 218,
    borderRadius: 18,
    padding: 9,
  },
  restaurantImage: {
    height: 120,
    borderRadius: 12,
    marginBottom: 12,
  },
  restaurantName: {
    width: '76%',
    height: 13,
    borderRadius: 6,
    marginBottom: 7,
  },
  restaurantSubline: {
    width: '52%',
    height: 10,
    borderRadius: 5,
  },
});
