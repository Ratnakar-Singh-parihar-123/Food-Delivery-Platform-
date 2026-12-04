import AppText from './common/AppText';
import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { View, Modal, StyleSheet, Pressable, Animated, Easing } from "react-native";
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import voiceSearchService from '../services/voiceSearchService';
import { useAppTheme } from '../theme/ThemeContext';

const SUGGESTIONS = ['Biryani', 'Pizza', 'Burger', 'Paneer Tikka', 'Tiffin Thali', 'Momos'];

export default function VoiceSearchModal({
  visible = false,
  onClose,
  onResult,
}) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [status, setStatus] = useState('initializing'); // 'initializing' | 'listening' | 'recognizing' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const [spokenText, setSpokenText] = useState('');
  const spokenTextRef = useRef('');
  const visibleRef = useRef(visible);
  const resultTimeoutRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const onResultRef = useRef(onResult);
  visibleRef.current = visible;
  onCloseRef.current = onClose;
  onResultRef.current = onResult;

  useEffect(
    () => () => {
      visibleRef.current = false;
    },
    [],
  );

  // Animations
  const pulseAnim1 = useRef(new Animated.Value(1)).current;
  const pulseAnim2 = useRef(new Animated.Value(1)).current;
  const opacityAnim1 = useRef(new Animated.Value(0.6)).current;
  const opacityAnim2 = useRef(new Animated.Value(0.4)).current;
  const modalScale = useRef(new Animated.Value(0.92)).current;
  const modalOpacity = useRef(new Animated.Value(0)).current;

  // Pulse animation loop
  const startPulsing = useCallback(() => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim1, {
            toValue: 1.6,
            duration: 1200,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim1, {
            toValue: 1,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(opacityAnim1, {
            toValue: 0,
            duration: 1200,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim1, {
            toValue: 0.6,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.delay(400),
          Animated.timing(pulseAnim2, {
            toValue: 1.9,
            duration: 1200,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim2, {
            toValue: 1,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.delay(400),
          Animated.timing(opacityAnim2, {
            toValue: 0,
            duration: 1200,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim2, {
            toValue: 0.4,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ).start();
  }, [pulseAnim1, pulseAnim2, opacityAnim1, opacityAnim2]);

  const stopPulsing = useCallback(() => {
    pulseAnim1.stopAnimation();
    pulseAnim2.stopAnimation();
    opacityAnim1.stopAnimation();
    opacityAnim2.stopAnimation();
    pulseAnim1.setValue(1);
    pulseAnim2.setValue(1);
    opacityAnim1.setValue(0.6);
    opacityAnim2.setValue(0.4);
  }, [pulseAnim1, pulseAnim2, opacityAnim1, opacityAnim2]);

  const handleClose = useCallback(() => {
    if (resultTimeoutRef.current) {
      clearTimeout(resultTimeoutRef.current);
      resultTimeoutRef.current = null;
    }
    stopPulsing();
    voiceSearchService.cancel();
    onCloseRef.current?.();
  }, [stopPulsing]);

  const handleStartListening = useCallback(async () => {
    setStatus('listening');
    setErrorMessage('');
    setSpokenText('');
    spokenTextRef.current = '';
    startPulsing();

    const started = await voiceSearchService.start({
      onStart: () => {
        if (!visibleRef.current) return;
        setStatus('listening');
      },
      onRecognizing: () => {
        if (!visibleRef.current) return;
        setStatus('recognizing');
      },
      onPartialResults: data => {
        if (!visibleRef.current) return;
        const text = data?.bestResult || data?.results?.[0];
        if (text) {
          spokenTextRef.current = text;
          setSpokenText(text);
        }
      },
      onResults: data => {
        if (!visibleRef.current) return;
        stopPulsing();
        const text =
          data?.bestResult || data?.results?.[0] || spokenTextRef.current;
        if (text && text.trim()) {
          setStatus('success');
          setSpokenText(text.trim());
          spokenTextRef.current = text.trim();
          resultTimeoutRef.current = setTimeout(() => {
            onResultRef.current?.(text.trim());
            handleClose();
          }, 600);
        } else {
          setStatus('error');
          setErrorMessage('No words detected. Please try speaking again.');
        }
      },
      onError: err => {
        if (!visibleRef.current) return;
        stopPulsing();
        setStatus('error');
        setErrorMessage(
          err?.message ||
            'Could not recognize speech. Please tap to try again or pick a suggestion.',
        );
      },
      onEnd: () => {
        if (!visibleRef.current) return;
        stopPulsing();
      },
    });

    if (!started && visibleRef.current) {
      stopPulsing();
      setStatus('error');
    }
  }, [handleClose, startPulsing, stopPulsing]);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(modalScale, {
          toValue: 1,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(modalOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      handleStartListening();
    } else {
      modalScale.setValue(0.92);
      modalOpacity.setValue(0);
      stopPulsing();
      voiceSearchService.cancel();
    }

    return () => {
      if (resultTimeoutRef.current) {
        clearTimeout(resultTimeoutRef.current);
        resultTimeoutRef.current = null;
      }
      stopPulsing();
      voiceSearchService.cancel();
    };
  }, [handleStartListening, modalOpacity, modalScale, stopPulsing, visible]);

  const handleSelectSuggestion = suggestion => {
    stopPulsing();
    voiceSearchService.cancel();
    onResult?.(suggestion);
    onClose?.();
  };

  if (!visible) return null;

  const micColors =
    status === 'success'
      ? [colors.success || '#16A34A', colors.successBorder || '#15803D']
      : status === 'error'
      ? [colors.danger || '#DC2626', '#B91C1C']
      : [colors.primary || '#F97316', colors.primaryDark || '#C2410C'];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <Animated.View
          style={[
            styles.cardContainer,
            {
              opacity: modalOpacity,
              transform: [{ scale: modalScale }],
            },
          ]}
        >
          {/* Header Close Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close voice search"
            hitSlop={12}
            onPress={handleClose}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={20} color={colors.muted} />
          </Pressable>

          {/* Title */}
          <AppText style={styles.modalHeading}>
            {status === 'success'
              ? 'Found it!'
              : status === 'error'
              ? 'Try Again'
              : 'Listening for dishes or restaurants...'}
          </AppText>

          {/* Animated Mic & Pulse Rings */}
          <View style={styles.micWrapper}>
            {(status === 'listening' || status === 'recognizing') && (
              <>
                <Animated.View
                  style={[
                    styles.pulseRing,
                    {
                      transform: [{ scale: pulseAnim1 }],
                      opacity: opacityAnim1,
                      backgroundColor: colors.primary,
                    },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.pulseRing,
                    {
                      transform: [{ scale: pulseAnim2 }],
                      opacity: opacityAnim2,
                      backgroundColor: colors.primary,
                    },
                  ]}
                />
              </>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Microphone button"
              onPress={status === 'error' ? handleStartListening : undefined}
              style={[
                styles.micCircle,
                { shadowColor: micColors[0] },
                status === 'success' && styles.micCircleSuccess,
                status === 'error' && styles.micCircleError,
              ]}
            >
              <LinearGradient colors={micColors} style={styles.micGradient}>
                <Ionicons
                  name={
                    status === 'success'
                      ? 'checkmark'
                      : status === 'error'
                      ? 'refresh'
                      : 'mic'
                  }
                  size={32}
                  color="#FFFFFF"
                />
              </LinearGradient>
            </Pressable>
          </View>

          {/* Spoken Text or Dynamic Prompts */}
          <View style={styles.textOutputContainer}>
            {spokenText ? (
              <AppText style={styles.spokenTextDisplay}>"{spokenText}"</AppText>
            ) : status === 'error' ? (
              <AppText style={styles.errorText}>
                {errorMessage || 'Tap the mic to try again.'}
              </AppText>
            ) : (
              <AppText style={styles.hintText}>
                Say a dish name, restaurant, or cuisine like{' '}
                <AppText style={styles.hintHighlight}>"Biryani"</AppText> or{' '}
                <AppText style={styles.hintHighlight}>"Pizza"</AppText>
              </AppText>
            )}
          </View>

          {/* Quick Suggestions Chips */}
          <View style={styles.suggestionsSection}>
            <AppText style={styles.suggestionsLabel}>Or tap a quick search:</AppText>
            <View style={styles.chipsRow}>
              {SUGGESTIONS.map((item, idx) => (
                <Pressable
                  key={idx}
                  onPress={() => handleSelectSuggestion(item)}
                  style={styles.chip}
                >
                  <AppText style={styles.chipText}>{item}</AppText>
                </Pressable>
              ))}
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.82)' : 'rgba(15, 23, 42, 0.72)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },
    cardContainer: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: colors.surface,
      borderRadius: 28,
      paddingHorizontal: 24,
      paddingTop: 28,
      paddingBottom: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.08)' : colors.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.25,
      shadowRadius: 20,
      elevation: 10,
    },
    closeBtn: {
      position: 'absolute',
      top: 18,
      right: 18,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.elevatedSurface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    modalHeading: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.title,
      textAlign: 'center',
      marginBottom: 28,
      marginTop: 4,
      letterSpacing: -0.2,
    },
    micWrapper: {
      width: 130,
      height: 130,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      marginBottom: 20,
    },
    pulseRing: {
      position: 'absolute',
      width: 80,
      height: 80,
      borderRadius: 40,
    },
    micCircle: {
      width: 76,
      height: 76,
      borderRadius: 38,
      overflow: 'hidden',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 10,
      elevation: 8,
    },
    micCircleSuccess: {},
    micCircleError: {},
    micGradient: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    textOutputContainer: {
      minHeight: 52,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 20,
      paddingHorizontal: 12,
    },
    spokenTextDisplay: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.primary,
      textAlign: 'center',
    },
    hintText: {
      fontSize: 13,
      color: colors.muted,
      textAlign: 'center',
      lineHeight: 18,
    },
    hintHighlight: {
      color: colors.primary,
      fontWeight: '700',
    },
    errorText: {
      fontSize: 13,
      color: colors.danger,
      textAlign: 'center',
      lineHeight: 18,
      fontWeight: '600',
    },
    suggestionsSection: {
      width: '100%',
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
      paddingTop: 16,
      alignItems: 'center',
    },
    suggestionsLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.muted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 10,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 8,
    },
    chip: {
      backgroundColor: colors.elevatedSurface,
      borderWidth: 1,
      borderColor: colors.borderLight,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
    },
  });
