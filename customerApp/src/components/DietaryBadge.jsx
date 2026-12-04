import AppText from './common/AppText';
import React from 'react';
import { StyleSheet, View } from "react-native";

/**
 * DietaryBadge: Standard Veg / Non-Veg / Egg indicator
 * @param {boolean|string} isVeg - boolean or string ('veg', 'nonveg', 'egg')
 * @param {number} size - box size in pixels (default: 16)
 * @param {boolean} showLabel - whether to show "VEG" / "NON-VEG" text
 */
export default function DietaryBadge({
  isVeg = true,
  size = 15,
  showLabel = false,
  style,
}) {
  const isVegetarian =
    isVeg === true ||
    isVeg === 'veg' ||
    isVeg === 'pure_veg' ||
    isVeg === 'vegetarian';

  const color = isVegetarian ? '#16A34A' : '#DC2626';
  const dotSize = Math.round(size * 0.44);

  return (
    <View style={[styles.container, style]}>
      <View
        style={[
          styles.badgeBox,
          {
            width: size,
            height: size,
            borderColor: color,
            borderRadius: Math.round(size * 0.22),
          },
        ]}
      >
        {isVegetarian ? (
          <View
            style={[
              styles.circleDot,
              {
                width: dotSize,
                height: dotSize,
                borderRadius: dotSize / 2,
                backgroundColor: color,
              },
            ]}
          />
        ) : (
          <View
            style={[
              styles.triangleDot,
              {
                borderBottomWidth: dotSize,
                borderLeftWidth: dotSize * 0.55,
                borderRightWidth: dotSize * 0.55,
                borderBottomColor: color,
              },
            ]}
          />
        )}
      </View>
      {showLabel && (
        <AppText
          style={[
            styles.labelText,
            { color, fontSize: Math.max(9, Math.round(size * 0.65)) },
          ]}
        >
          {isVegetarian ? 'VEG' : 'NON-VEG'}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeBox: {
    borderWidth: 1.5,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleDot: {},
  triangleDot: {
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  labelText: {
    fontWeight: '800',
    letterSpacing: 0.5,
    marginLeft: 5,
  },
});
