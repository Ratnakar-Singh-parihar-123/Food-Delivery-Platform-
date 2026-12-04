import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

export default function ImageWithFallback({
  uri,
  fallbackUri,
  style,
  placeholderStyle,
  icon = 'restaurant-outline',
  iconSize = 26,
  iconColor = '#FF6B00',
  resizeMode = 'cover',
  accessibilityLabel,
}) {
  const [failed, setFailed] = useState(false);
  const [showingFallback, setShowingFallback] = useState(false);

  useEffect(() => {
    setFailed(false);
    setShowingFallback(false);
  }, [fallbackUri, uri]);

  const imageUri = !uri || showingFallback ? fallbackUri : uri;

  if (!imageUri || failed) {
    return (
      <View
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={[styles.placeholder, style, placeholderStyle]}
      >
        <Ionicons name={icon} size={iconSize} color={iconColor} />
      </View>
    );
  }

  return (
    <Image
      accessibilityLabel={accessibilityLabel}
      source={{ uri: imageUri }}
      style={style}
      resizeMode={resizeMode}
      onError={() => {
        if (uri && !showingFallback && fallbackUri && fallbackUri !== uri) {
          setShowingFallback(true);
          return;
        }
        setFailed(true);
      }}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF5EB',
  },
});
