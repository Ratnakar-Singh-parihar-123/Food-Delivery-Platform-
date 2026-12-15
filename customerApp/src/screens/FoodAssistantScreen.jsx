import AppText from '../components/common/AppText';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import ScreenHeader from '../components/ScreenHeader';
import ImageWithFallback from '../components/common/ImageWithFallback';
import {
  FadeInView,
  FloatingView,
} from '../components/common/MotionPrimitives';
import {
  askFoodAssistant,
  isFoodAssistantEnabled,
} from '../api/foodAssistantApi';
import { useAppTheme } from '../theme/ThemeContext';
import { getFoodItemImageUri } from '../utils/foodImageHelper';
import { useVegFilter } from '../context/VegFilterContext';

const PROMPT_SUGGESTIONS = [
  'Something spicy and vegetarian',
  'A comforting meal for lunch',
  'A light dinner',
];

export default function FoodAssistantScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { applyVegFilter, vegFilterEnabled } = useVegFilter();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const recommendations = applyVegFilter(result?.recommendations || []);

  const submitPrompt = async query => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery || loading || !isFoodAssistantEnabled) return;

    setLoading(true);
    setError('');
    setResult(null);
    try {
      const response = await askFoodAssistant(trimmedQuery);
      setResult(response);
    } catch (requestError) {
      if (requestError.response?.status === 404) {
        setError(
          'Food Guide is not available yet. The backend needs to expose POST /customers/food-assistant.',
        );
      } else if (
        requestError.message === 'FoodMitra Food Guide is not configured.'
      ) {
        setError(
          'Food Guide is turned off until its secure backend service is configured.',
        );
      } else {
        console.error('Food Guide request failed:', requestError);
        setError('We could not get recommendations. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const openRecommendation = item => {
    const itemId = item.id || item._id;
    if (!itemId) return;
    navigation.navigate('ItemDetail', {
      item: { ...item, id: itemId },
      vendorId: item.vendorId || item.vendor?._id,
      vendorType:
        item.vendorType ||
        item.vendor?.vendorType ||
        (item.tiffinHouse ? 'tiffinHouse' : 'vendor'),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <ScreenHeader
        navigation={navigation}
        title="Food Guide"
        subtitle="Personalised help finding your next meal"
      />

      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeInView duration={400} distance={14}>
            <LinearGradient
              colors={
                isDark
                  ? ['#2A1D42', '#1C162B']
                  : ['#F5F0FF', '#FFF4EB']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.hero}
            >
              <FloatingView amplitude={4} duration={2400}>
                <LinearGradient
                  colors={['#8B5CF6', '#6D28D9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.heroIcon}
                >
                  <Ionicons name="sparkles" size={24} color="#FFFFFF" />
                </LinearGradient>
              </FloatingView>
              <AppText style={styles.heroTitle}>What sounds good today?</AppText>
              <AppText style={styles.heroDescription}>
                Describe the food you are in the mood for. Recommendations come
                from the FoodMitra service, never from placeholder data.
              </AppText>
            </LinearGradient>
          </FadeInView>

          {!isFoodAssistantEnabled ? (
            <View style={styles.setupNotice}>
              <Ionicons
                name="information-circle-outline"
                size={21}
                color={colors.warning}
              />
              <AppText style={styles.setupText}>
                Food Guide is not connected yet. It needs the authenticated
                backend endpoint and server-side OpenAI configuration before it
                can return real recommendations.
              </AppText>
            </View>
          ) : null}

          <View style={styles.promptCard}>
            <AppText style={styles.promptLabel}>TELL US WHAT YOU WANT</AppText>
            <TextInput
              accessibilityLabel="Describe the food you want"
              editable={isFoodAssistantEnabled && !loading}
              multiline
              maxLength={500}
              onChangeText={setPrompt}
              placeholder="For example: a filling vegetarian lunch under ₹250"
              placeholderTextColor={colors.subtle}
              style={styles.promptInput}
              value={prompt}
            />
            <View style={styles.promptFooter}>
              <AppText style={styles.characterCount}>
                {prompt.length}/500
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Get food recommendations"
                disabled={
                  !isFoodAssistantEnabled || !prompt.trim() || loading
                }
                onPress={() => submitPrompt(prompt)}
                style={({ pressed }) => [
                  styles.submitButton,
                  (!isFoodAssistantEnabled || !prompt.trim() || loading) &&
                    styles.submitButtonDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <>
                    <AppText style={styles.submitButtonText}>Find food</AppText>
                    <Ionicons
                      name="arrow-forward"
                      size={16}
                      color={colors.onPrimary}
                    />
                  </>
                )}
              </Pressable>
            </View>
          </View>

          {isFoodAssistantEnabled && !result ? (
            <View style={styles.suggestions}>
              <AppText style={styles.suggestionsTitle}>Try asking</AppText>
              {PROMPT_SUGGESTIONS.map(suggestion => (
                <Pressable
                  accessibilityRole="button"
                  key={suggestion}
                  onPress={() => setPrompt(suggestion)}
                  style={({ pressed }) => [
                    styles.suggestion,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <AppText style={styles.suggestionText}>{suggestion}</AppText>
                  <Ionicons
                    name="arrow-up"
                    size={15}
                    color={colors.muted}
                  />
                </Pressable>
              ))}
            </View>
          ) : null}

          {error ? (
            <View accessibilityRole="alert" style={styles.errorNotice}>
              <Ionicons
                name="alert-circle-outline"
                size={20}
                color={colors.danger}
              />
              <AppText style={styles.errorText}>{error}</AppText>
            </View>
          ) : null}

          {result ? (
            <View style={styles.resultSection}>
              <View style={styles.answerCard}>
                <AppText style={styles.answerLabel}>FOOD GUIDE</AppText>
                <AppText style={styles.answerText}>{result.answer}</AppText>
              </View>
              {recommendations.length ? (
                <>
                  <AppText style={styles.suggestionsTitle}>
                    Recommended for you
                  </AppText>
                  {recommendations.map((item, index) => {
                    const itemId = item.id || item._id || `recommendation-${index}`;
                    const imageUri = getFoodItemImageUri(item);
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`View ${item.name || 'recommended dish'}`}
                        disabled={!item.id && !item._id}
                        key={`${itemId}:${index}`}
                        onPress={() => openRecommendation(item)}
                        style={({ pressed }) => [
                          styles.recommendation,
                          pressed && styles.pressed,
                        ]}
                      >
                        <ImageWithFallback
                          uri={imageUri}
                          style={styles.recommendationImage}
                          placeholderStyle={styles.recommendationPlaceholder}
                          icon="restaurant-outline"
                          iconColor={colors.primary}
                        />
                        <View style={styles.recommendationInfo}>
                          <AppText
                            numberOfLines={1}
                            style={styles.recommendationName}
                          >
                            {item.name || 'Dish'}
                          </AppText>
                          <AppText style={styles.recommendationVendor}>
                            {item.vendorName ||
                              item.vendor?.businessName ||
                              'FoodMitra kitchen'}
                          </AppText>
                          <AppText style={styles.recommendationPrice}>
                            {Number.isFinite(Number(item.price))
                              ? `₹${Number(item.price)}`
                              : 'Price unavailable'}
                          </AppText>
                        </View>
                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color={colors.muted}
                        />
                      </Pressable>
                    );
                  })}
                </>
              ) : vegFilterEnabled && result.recommendations.length ? (
                <AppText style={styles.recommendationVendor}>
                  No recommendations are marked vegetarian. Turn off the veg
                  filter to see unclassified and other dishes.
                </AppText>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = colors =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    keyboardArea: { flex: 1 },
    content: { padding: 18, paddingBottom: 36 },
    hero: {
      padding: 20,
      borderRadius: 24,
      backgroundColor: colors.primaryLight,
    },
    heroIcon: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
    },
    heroTitle: {
      marginTop: 16,
      color: colors.title,
      fontSize: 23,
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    heroDescription: {
      marginTop: 7,
      color: colors.muted,
      fontSize: 14,
      lineHeight: 21,
    },
    setupNotice: {
      marginTop: 14,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'flex-start',
      borderWidth: 1,
      borderColor: colors.warning,
      borderRadius: 16,
      backgroundColor: colors.warningLight,
    },
    setupText: {
      flex: 1,
      marginLeft: 9,
      color: colors.text,
      fontSize: 13,
      lineHeight: 19,
    },
    promptCard: {
      marginTop: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    promptLabel: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1,
    },
    promptInput: {
      minHeight: 94,
      marginTop: 10,
      padding: 0,
      color: colors.text,
      fontSize: 15,
      lineHeight: 22,
      textAlignVertical: 'top',
    },
    promptFooter: {
      marginTop: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    characterCount: { color: colors.subtle, fontSize: 11 },
    submitButton: {
      minHeight: 44,
      paddingHorizontal: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: 14,
      backgroundColor: colors.primary,
    },
    submitButtonDisabled: { opacity: 0.45 },
    submitButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: '800',
    },
    pressed: { opacity: 0.78 },
    suggestions: { marginTop: 24 },
    suggestionsTitle: {
      marginBottom: 10,
      color: colors.title,
      fontSize: 17,
      fontWeight: '800',
    },
    suggestion: {
      minHeight: 48,
      marginBottom: 8,
      paddingHorizontal: 13,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.borderLight,
      borderRadius: 15,
      backgroundColor: colors.surface,
    },
    suggestionText: {
      flex: 1,
      marginHorizontal: 10,
      color: colors.text,
      fontSize: 13,
    },
    errorNotice: {
      marginTop: 16,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'flex-start',
      borderRadius: 15,
      backgroundColor: colors.dangerLight,
    },
    errorText: {
      flex: 1,
      marginLeft: 9,
      color: colors.danger,
      fontSize: 13,
      lineHeight: 19,
    },
    resultSection: { marginTop: 24 },
    answerCard: {
      marginBottom: 22,
      padding: 16,
      borderRadius: 18,
      backgroundColor: colors.elevatedSurface,
    },
    answerLabel: {
      marginBottom: 7,
      color: colors.primary,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1,
    },
    answerText: { color: colors.text, fontSize: 14, lineHeight: 21 },
    recommendation: {
      minHeight: 92,
      marginBottom: 10,
      padding: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 18,
      backgroundColor: colors.surface,
    },
    recommendationImage: {
      width: 70,
      height: 70,
      borderRadius: 13,
      backgroundColor: colors.primaryLight,
    },
    recommendationPlaceholder: {
      width: 70,
      height: 70,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 13,
      backgroundColor: colors.primaryLight,
    },
    recommendationInfo: { flex: 1, marginHorizontal: 12 },
    recommendationName: {
      color: colors.title,
      fontSize: 14,
      fontWeight: '800',
    },
    recommendationVendor: {
      marginTop: 3,
      color: colors.muted,
      fontSize: 11,
    },
    recommendationPrice: {
      marginTop: 5,
      color: colors.primary,
      fontSize: 13,
      fontWeight: '800',
    },
  });
