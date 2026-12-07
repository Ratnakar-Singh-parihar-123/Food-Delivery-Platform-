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
        {[0, 1, 2].map(key => (
          <View
            key={key}
            style={[
              styles.restaurantCard,
              {
                backgroundColor: colors.elevatedSurface,
                width: Math.min((width - 48) / 2, 188),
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
      <View style={styles.sectionHeading}>
        <View
          style={[
            styles.headingLine,
            { backgroundColor: colors.elevatedSurface },
          ]}
        />
      </View>
      <View style={styles.nearbyRow}>
        {[1, 2].map(key => (
          <View
            key={key}
            style={[
              styles.nearbyCard,
              { backgroundColor: colors.elevatedSurface },
            ]}
          >
            <View
              style={[
                styles.nearbyImage,
                { backgroundColor: colors.background },
              ]}
            />
            <View style={styles.nearbyCopy}>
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
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    marginTop: 4,
  },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8,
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
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  categoryLabel: {
    width: 50,
    height: 8,
    borderRadius: 4,
    marginTop: 8,
  },
  restaurantRow: {
    flexDirection: 'row',
    gap: 10,
  },
  restaurantCard: {
    height: 166,
    borderRadius: 16,
    padding: 8,
  },
  restaurantImage: {
    height: 92,
    borderRadius: 12,
    marginBottom: 8,
  },
  restaurantName: {
    width: '76%',
    height: 12,
    borderRadius: 6,
    marginBottom: 6,
  },
  restaurantSubline: {
    width: '52%',
    height: 9,
    borderRadius: 5,
  },
  nearbyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  nearbyCard: {
    flex: 1,
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 14,
  },
  nearbyImage: {
    width: 62,
    height: 62,
    borderRadius: 11,
  },
  nearbyCopy: {
    flex: 1,
    gap: 8,
    marginLeft: 9,
  },
});
