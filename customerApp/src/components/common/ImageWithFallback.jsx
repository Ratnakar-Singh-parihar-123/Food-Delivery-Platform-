import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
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
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setFailed(false);
    setShowingFallback(false);
    setLoading(false);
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
    <View
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.imageContainer, style]}
    >
      <Image
        accessible={false}
        source={{ uri: imageUri }}
        style={StyleSheet.absoluteFill}
        resizeMode={resizeMode}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onError={() => {
          setLoading(false);
          if (uri && !showingFallback && fallbackUri && fallbackUri !== uri) {
            setShowingFallback(true);
            return;
          }
          setFailed(true);
        }}
      />
      {loading ? (
        <View pointerEvents="none" style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={iconColor} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  imageContainer: {
    overflow: 'hidden',
    backgroundColor: '#FFF5EB',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF5EB',
  },
});
