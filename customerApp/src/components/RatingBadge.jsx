import AppText from './common/AppText';
import React from 'react';
import { StyleSheet, View } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';

/**
 * RatingBadge: Crisp, colored rating pill (Green for >= 4.0, Gold for >= 3.0, Muted for lower)
 * @param {number|string} rating - score e.g. 4.3
 * @param {number|string} count - optional review count e.g. 250
 * @param {string} size - 'sm' | 'md' | 'lg'
 */
export default function RatingBadge({
  rating,
  count,
  size = 'md',
  style,
  textColor,
}) {
  const numericRating = parseFloat(rating);
  if (!Number.isFinite(numericRating) || numericRating <= 0) return null;

  const formattedRating = numericRating.toFixed(1);

  let bg = '#16A34A'; // emerald
  if (numericRating < 3.8 && numericRating >= 3.0) bg = '#D97706'; // amber
  else if (numericRating < 3.0) bg = '#6B7280'; // gray

  const isSmall = size === 'sm';
  const isLarge = size === 'lg';

  const iconSize = isSmall ? 9 : isLarge ? 13 : 11;
  const fontSize = isSmall ? 10 : isLarge ? 13 : 11;
  const paddingH = isSmall ? 5 : isLarge ? 8 : 6;
  const paddingV = isSmall ? 2 : isLarge ? 4 : 3;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: bg,
          paddingHorizontal: paddingH,
          paddingVertical: paddingV,
          borderRadius: 6,
        },
        style,
      ]}
    >
      <Ionicons name="star" size={iconSize} color="#FFFFFF" style={styles.star} />
      <AppText
        style={[
          styles.text,
          { fontSize, color: textColor || '#FFFFFF' },
        ]}
      >
        {formattedRating}
      </AppText>
      {count ? (
        <AppText style={[styles.countText, { fontSize: fontSize - 1 }]}>
          ({count})
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  star: {
    marginRight: 3,
  },
  text: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  countText: {
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '600',
    marginLeft: 3,
  },
});
