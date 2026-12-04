import AppText from './common/AppText';
import React, { useEffect, useMemo, useState } from 'react';
import { AppState, View, StyleSheet, Image, ActivityIndicator, UIManager, Pressable } from "react-native";
import { useIsFocused } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../theme/ThemeContext';

let NativeVideo = null;
try {
  const req = require('react-native-video');
  NativeVideo = req.default || req.Video || req;
} catch (err) {
  NativeVideo = null;
}

const DEFAULT_HEADER_POSTER =
  'https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&fit=crop';
const DEFAULT_PROMO_POSTER =
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&fit=crop';

export default function FoodVideoPlayer({
  source = null,
  poster = null,
  posterFallback = null,
  style,
  resizeMode = 'cover',
  muted = true,
  repeat = true,
  paused = false,
  fallbackType = 'header', // 'header' | 'promo'
  title = '',
  subtitle = '',
  borderRadius = 0,
  showSoundToggle = false,
  children,
}) {
  const { isDark } = useAppTheme();
  const isScreenFocused = useIsFocused();
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [usingPosterFallback, setUsingPosterFallback] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(muted);
  const [isAppActive, setIsAppActive] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setIsAppActive(nextState === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    setVideoLoaded(false);
    setHasError(false);
    setUsingPosterFallback(false);
    setPosterFailed(false);
  }, [poster, posterFallback, source]);

  // Normalize source in case it's an object with .video or a raw require ID
  const normalizedSource = useMemo(() => {
    if (!source) return null;
    if (typeof source === 'object' && source.video) {
      return source.video;
    }
    if (typeof source === 'number') {
      return source;
    }
    if (typeof source === 'string') {
      return { uri: source };
    }
    return source;
  }, [source]);

  // Extract poster
  const posterSource = useMemo(() => {
    if (poster) return poster;
    if (typeof source === 'object' && source.poster) {
      return source.poster;
    }
    return fallbackType === 'header'
      ? DEFAULT_HEADER_POSTER
      : DEFAULT_PROMO_POSTER;
  }, [poster, source, fallbackType]);
  const visiblePosterSource = usingPosterFallback
    ? posterFallback
    : posterSource;

  // Extract title and subtitle
  const displayTitle =
    title || (typeof source === 'object' ? source.title : '') || '';
  const displaySubtitle =
    subtitle || (typeof source === 'object' ? source.subtitle : '') || '';

  // Check if native video component is available in the runtime
  const isNativeSupported = useMemo(() => {
    if (!NativeVideo) return false;
    try {
      if (UIManager && typeof UIManager.getViewManagerConfig === 'function') {
        const config =
          UIManager.getViewManagerConfig('RCTVideo') ||
          UIManager.getViewManagerConfig('VideoView');
        if (config !== null && config !== undefined) return true;
      }
    } catch (e) {
      // Continue to attempt rendering NativeVideo
    }
    return Boolean(NativeVideo);
  }, []);

  const canPlayVideo = Boolean(
    normalizedSource && isNativeSupported && !hasError,
  );

  return (
    <View style={[styles.container, { borderRadius }, style]}>
      {/* ── LAYER 0: Native Video Player ── */}
      {canPlayVideo ? (
        <NativeVideo
          source={normalizedSource}
          style={StyleSheet.absoluteFill}
          resizeMode={resizeMode}
          repeat={repeat}
          muted={isMuted}
          volume={isMuted ? 0 : 1}
          paused={paused || !isScreenFocused || !isAppActive}
          controls={false}
          playInBackground={false}
          playWhenInactive={false}
          ignoreSilentSwitch="ignore"
          disableFocus={true}
          useTextureView={true}
          viewType={0}
          hideShutterView={true}
          shutterColor="transparent"
          onLoadStart={() => setIsBuffering(true)}
          onLoad={() => {
            setIsBuffering(false);
            setVideoLoaded(true);
            setHasError(false);
          }}
          onReadyForDisplay={() => {
            setIsBuffering(false);
            setVideoLoaded(true);
            setHasError(false);
          }}
          onError={e => {
            console.warn('FoodVideoPlayer playback error:', e);
            setHasError(true);
            setIsBuffering(false);
          }}
        />
      ) : null}

      {/* ── FALLBACK POSTER (Visible while loading, on error, or if native video pending) ── */}
      {(!videoLoaded || hasError || !canPlayVideo) && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {visiblePosterSource && !posterFailed ? (
            <Image
              source={
                typeof visiblePosterSource === 'string'
                  ? { uri: visiblePosterSource }
                  : visiblePosterSource
              }
              style={StyleSheet.absoluteFill}
              resizeMode={resizeMode}
              onError={() => {
                if (
                  !usingPosterFallback &&
                  posterFallback &&
                  posterFallback !== posterSource
                ) {
                  setUsingPosterFallback(true);
                  return;
                }
                setPosterFailed(true);
              }}
            />
          ) : fallbackType === 'header' ? (
            <LinearGradient
              colors={['#1E1610', '#2E1F14', '#15100B']}
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <LinearGradient
              colors={['#1F1A24', '#2E1E1E', '#16141A']}
              style={StyleSheet.absoluteFill}
            />
          )}
        </View>
      )}

      {/* ── LAYER 1: Cinematic Warm Gradient Scrim Overlay ── */}
      {fallbackType === 'header' && (
        <LinearGradient
          colors={[
            'rgba(15, 20, 28, 0.45)',
            'rgba(15, 20, 28, 0.65)',
            isDark ? 'rgba(16, 23, 19, 0.95)' : 'rgba(255, 249, 244, 0.95)',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[StyleSheet.absoluteFill, { zIndex: 1 }]}
          pointerEvents="none"
        />
      )}

      {/* ── LAYER 1: Promo Content Overlay (Title, Subtitle, Featured Badge) ── */}
      {fallbackType === 'promo' && (displayTitle || displaySubtitle) && (
        <LinearGradient
          colors={['transparent', 'rgba(15,20,28,0.85)']}
          style={[styles.promoOverlay, { zIndex: 1 }]}
          pointerEvents="none"
        >
          <View style={[styles.playBadge, { backgroundColor: 'rgba(255, 82, 0, 0.9)' }]}>
            <Ionicons name="flash" size={10} color="#FFFFFF" />
            <AppText style={styles.playBadgeText}>FEATURED DELIGHT</AppText>
          </View>
          {displayTitle ? (
            <AppText style={styles.promoTitle} numberOfLines={1}>
              {displayTitle}
            </AppText>
          ) : null}
          {displaySubtitle ? (
            <AppText style={styles.promoSubtitle} numberOfLines={1}>
              {displaySubtitle}
            </AppText>
          ) : null}
        </LinearGradient>
      )}

      {/* Sound Toggle (if enabled) */}
      {showSoundToggle && canPlayVideo && videoLoaded && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isMuted ? 'Unmute video' : 'Mute video'}
          onPress={() => setIsMuted(prev => !prev)}
          style={styles.soundToggleBtn}
        >
          <Ionicons
            name={isMuted ? 'volume-mute' : 'volume-high'}
            size={16}
            color="#FFFFFF"
          />
        </Pressable>
      )}

      {/* ── Loading Spinner Overlay while buffering ── */}
      {isBuffering && !videoLoaded && (
        <View style={styles.bufferingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color="#FFFFFF" />
        </View>
      )}

      {/* ── LAYER 2: Children (Interactive UI Controls: Location, Search, Veg Toggle) ── */}
      {children ? (
        <View style={styles.childrenWrapper}>{children}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'transparent',
  },
  bufferingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  promoOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    gap: 3,
  },
  playBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginBottom: 3,
  },
  playBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  promoTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  promoSubtitle: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 12,
    fontWeight: '600',
  },
  soundToggleBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  childrenWrapper: {
    position: 'relative',
    zIndex: 2,
    flex: 1,
  },
});
