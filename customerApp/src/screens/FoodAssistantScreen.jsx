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
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import ImageWithFallback from '../components/common/ImageWithFallback';
import DietaryBadge from '../components/DietaryBadge';
import {
  FadeInView,
  FloatingView,
  ScalePressable,
  StaggeredItem,
} from '../components/common/MotionPrimitives';
import { SkeletonBox } from '../components/common/SkeletonBox';
import {
  askFoodAssistant,
  isFoodAssistantEnabled,
} from '../api/foodAssistantApi';
import { useAppTheme } from '../theme/ThemeContext';
import { getFoodItemImageUri } from '../utils/foodImageHelper';
import { useVegFilter } from '../context/VegFilterContext';

const MOOD_CHIPS = [
  {
    id: 'spicy',
    emoji: '🌶️',
    label: 'Spicy & Bold',
    query: 'Something spicy and flavorful for a satisfying meal',
  },
  {
    id: 'budget',
    emoji: '💰',
    label: 'Under ₹199',
    query: 'Delicious budget-friendly meals under ₹199',
  },
  {
    id: 'light',
    emoji: '🥗',
    label: 'Light & Healthy',
    query: 'A light, healthy, and fresh dinner option',
  },
  {
    id: 'comfort',
    emoji: '🍛',
    label: 'Comfort Thali',
    query: 'A comforting homestyle meal or full thali for lunch',
  },
  {
    id: 'sweet',
    emoji: '🍰',
    label: 'Sweet Treat',
    query: 'Popular desserts or sweet treats nearby',
  },
];

const PROMPT_SUGGESTIONS = [
  {
    icon: 'flame-outline',
    text: 'Something spicy and vegetarian under ₹250',
  },
  {
    icon: 'sunny-outline',
    text: 'A comforting homestyle meal for lunch',
  },
  {
    icon: 'sparkles-outline',
    text: 'कुछ तीखा और शाकाहारी बताओ',
  },
  {
    icon: 'moon-outline',
    text: 'A light, non-oily dinner under ₹200',
  },
];

export default function FoodAssistantScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { applyVegFilter, vegFilterEnabled } = useVegFilter();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const recommendations = applyVegFilter(result?.recommendations || []);

  const submitPrompt = async query => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery || loading || !isFoodAssistantEnabled) return;

    setPrompt(trimmedQuery);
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
      } else if (requestError.response?.data?.message) {
        setError(requestError.response.data.message);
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

  const handleReset = () => {
    setPrompt('');
    setResult(null);
    setError('');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* Custom Sleek Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          activeOpacity={0.75}
        >
          <Ionicons name="arrow-back" size={20} color={colors.title} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <View style={styles.headerTitleRow}>
            <AppText style={styles.headerTitle}>Food Guide</AppText>
            <View style={styles.aiPill}>
              <Ionicons name="sparkles" size={10} color="#FFFFFF" />
              <AppText style={styles.aiPillText}>AI</AppText>
            </View>
          </View>
          <AppText style={styles.headerSubtitle}>
            Personalised meal discovery
          </AppText>
        </View>

        {result || prompt.length > 0 ? (
          <TouchableOpacity
            onPress={handleReset}
            style={styles.resetBtn}
            activeOpacity={0.75}
          >
            <Ionicons name="refresh" size={16} color={colors.primary} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 38 }} />
        )}
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Concierge Hero Banner */}
          <FadeInView duration={400} distance={14}>
            <LinearGradient
              colors={isDark ? ['#281B3E', '#191426'] : ['#F4EEFF', '#FFF3E8']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.hero}
            >
              <View style={styles.heroTopRow}>
                <FloatingView amplitude={3} duration={2400}>
                  <LinearGradient
                    colors={['#8B5CF6', '#6D28D9']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroIcon}
                  >
                    <Ionicons name="sparkles" size={22} color="#FFFFFF" />
                  </LinearGradient>
                </FloatingView>

                <View style={styles.heroBadge}>
                  <AppText style={styles.heroBadgeText}>
                    SMART MEAL CONCIERGE
                  </AppText>
                </View>
              </View>

              <AppText style={styles.heroTitle}>
                What sounds delicious right now?
              </AppText>
              <AppText style={styles.heroDescription}>
                Tell us your craving, spice level, or budget—we will match real
                dishes from kitchens near you.
              </AppText>
            </LinearGradient>
          </FadeInView>

          {!isFoodAssistantEnabled ? (
            <View style={styles.setupNotice}>
              <Ionicons
                name="information-circle-outline"
                size={20}
                color={colors.warning}
              />
              <AppText style={styles.setupText}>
                Food Guide is not connected yet. It needs the authenticated
                backend endpoint before it can return real recommendations.
              </AppText>
            </View>
          ) : null}

          {/* Horizontal Mood Quick-Picks */}
          {isFoodAssistantEnabled ? (
            <View style={styles.moodSection}>
              <AppText style={styles.microSectionLabel}>QUICK MOODS</AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.moodScroll}
              >
                {MOOD_CHIPS.map(mood => (
                  <TouchableOpacity
                    key={mood.id}
                    disabled={loading}
                    onPress={() => submitPrompt(mood.query)}
                    activeOpacity={0.8}
                    style={styles.moodChip}
                  >
                    <AppText style={styles.moodEmoji}>{mood.emoji}</AppText>
                    <AppText style={styles.moodLabel}>{mood.label}</AppText>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Prompt Composer Card */}
          <View style={styles.promptCard}>
            <View style={styles.promptHeader}>
              <AppText style={styles.promptLabel}>
                DESCRIBE YOUR CRAVING
              </AppText>
              {prompt.length > 0 && !loading ? (
                <TouchableOpacity
                  onPress={() => setPrompt('')}
                  hitSlop={8}
                  style={styles.clearPromptBtn}
                >
                  <Ionicons
                    name="close-circle"
                    size={16}
                    color={colors.muted}
                  />
                  <AppText style={styles.clearPromptText}>Clear</AppText>
                </TouchableOpacity>
              ) : null}
            </View>

            <TextInput
              accessibilityLabel="Describe the food you want"
              editable={isFoodAssistantEnabled && !loading}
              multiline
              maxLength={500}
              onChangeText={setPrompt}
              placeholder="e.g. A filling vegetarian lunch under ₹250, or spicy paneer..."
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
                disabled={!isFoodAssistantEnabled || !prompt.trim() || loading}
                onPress={() => submitPrompt(prompt)}
                style={({ pressed }) => [
                  styles.submitButton,
                  (!isFoodAssistantEnabled || !prompt.trim() || loading) &&
                    styles.submitButtonDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {loading ? (
                  <>
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                    <AppText style={styles.submitButtonText}>
                      Finding...
                    </AppText>
                  </>
                ) : (
                  <>
                    <Ionicons
                      name="sparkles"
                      size={14}
                      color={colors.onPrimary}
                    />
                    <AppText style={styles.submitButtonText}>Ask Guide</AppText>
                    <Ionicons
                      name="arrow-forward"
                      size={15}
                      color={colors.onPrimary}
                    />
                  </>
                )}
              </Pressable>
            </View>
          </View>

          {/* Try Asking Suggestions */}
          {isFoodAssistantEnabled && !result && !loading ? (
            <View style={styles.suggestions}>
              <AppText style={styles.suggestionsTitle}>Try asking</AppText>
              <View style={styles.suggestionsList}>
                {PROMPT_SUGGESTIONS.map((suggestion, idx) => (
                  <StaggeredItem
                    key={suggestion.text}
                    index={idx}
                    stepMs={45}
                    distance={10}
                  >
                    <ScalePressable
                      scaleTo={0.985}
                      onPress={() => submitPrompt(suggestion.text)}
                      style={styles.suggestion}
                    >
                      <View style={styles.suggestionIconBox}>
                        <Ionicons
                          name={suggestion.icon}
                          size={15}
                          color={colors.primary}
                        />
                      </View>
                      <AppText style={styles.suggestionText}>
                        {suggestion.text}
                      </AppText>
                      <Ionicons
                        name="arrow-forward-circle"
                        size={19}
                        color={colors.primary}
                      />
                    </ScalePressable>
                  </StaggeredItem>
                ))}
              </View>
            </View>
          ) : null}

          {/* Loading State */}
          {loading ? (
            <View style={styles.loadingSection}>
              <SkeletonBox height={96} radius={20} />
              <SkeletonBox height={94} radius={20} />
              <SkeletonBox height={94} radius={20} />
            </View>
          ) : null}

          {/* Error Notice */}
          {error ? (
            <View accessibilityRole="alert" style={styles.errorNotice}>
              <Ionicons name="alert-circle" size={20} color={colors.danger} />
              <AppText style={styles.errorText}>{error}</AppText>
            </View>
          ) : null}

          {/* AI Response & Gourmet Dish Cards */}
          {result ? (
            <View style={styles.resultSection}>
              {/* Concierge Answer Bubble */}
              <FadeInView duration={340} distance={12}>
                <View style={styles.answerCard}>
                  <View style={styles.answerHeader}>
                    <View style={styles.answerBadge}>
                      <Ionicons
                        name="sparkles"
                        size={12}
                        color={colors.primary}
                      />
                      <AppText style={styles.answerLabel}>
                        CHEF&apos;S PICK SUMMARY
                      </AppText>
                    </View>
                  </View>
                  <AppText style={styles.answerText}>{result.answer}</AppText>
                </View>
              </FadeInView>

              {recommendations.length ? (
                <>
                  <View style={styles.recHeaderRow}>
                    <AppText style={styles.suggestionsTitle}>
                      Matched Dishes ({recommendations.length})
                    </AppText>
                  </View>

                  {recommendations.map((item, index) => {
                    const itemId =
                      item.id || item._id || `recommendation-${index}`;
                    const imageUri = getFoodItemImageUri(item);
                    const isVeg =
                      item.isVeg ??
                      (item.dietary
                        ? item.dietary === 'veg'
                        : item.foodType
                        ? item.foodType === 'veg'
                        : null);
                    const parsedPrice = Number(item.price);

                    return (
                      <StaggeredItem
                        key={`${itemId}:${index}`}
                        index={index}
                        stepMs={50}
                        distance={12}
                      >
                        <ScalePressable
                          scaleTo={0.985}
                          disabled={!item.id && !item._id}
                          onPress={() => openRecommendation(item)}
                          style={styles.recommendation}
                        >
                          <ImageWithFallback
                            uri={imageUri}
                            style={styles.recommendationImage}
                            placeholderStyle={styles.recommendationPlaceholder}
                            icon="restaurant-outline"
                            iconColor={colors.primary}
                            iconSize={26}
                          />

                          <View style={styles.recommendationInfo}>
                            <View style={styles.recTopMeta}>
                              {typeof isVeg === 'boolean' ? (
                                <DietaryBadge isVeg={isVeg} size={13} />
                              ) : null}
                              <AppText
                                numberOfLines={1}
                                style={styles.recommendationVendor}
                              >
                                {item.vendorName ||
                                  item.vendor?.businessName ||
                                  'FoodMitra Kitchen'}
                              </AppText>
                            </View>

                            <AppText
                              numberOfLines={1}
                              style={styles.recommendationName}
                            >
                              {item.name || 'Dish'}
                            </AppText>

                            <View style={styles.recBottomRow}>
                              <AppText style={styles.recommendationPrice}>
                                {Number.isFinite(parsedPrice)
                                  ? `₹${parsedPrice}`
                                  : 'Price unavailable'}
                              </AppText>

                              <View style={styles.viewDishChip}>
                                <AppText style={styles.viewDishText}>
                                  View Dish
                                </AppText>
                                <Ionicons
                                  name="chevron-forward"
                                  size={12}
                                  color={colors.primary}
                                />
                              </View>
                            </View>
                          </View>
                        </ScalePressable>
                      </StaggeredItem>
                    );
                  })}
                </>
              ) : vegFilterEnabled && result.recommendations?.length ? (
                <View style={styles.vegFilterNote}>
                  <Ionicons
                    name="leaf-outline"
                    size={16}
                    color={colors.muted}
                  />
                  <AppText style={styles.vegFilterNoteText}>
                    No recommendations are marked vegetarian. Turn off the veg
                    filter to see other matched dishes.
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 10,
      backgroundColor: colors.background,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.borderLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerCenter: {
      alignItems: 'center',
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '900',
      color: colors.title,
      letterSpacing: -0.3,
    },
    aiPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: '#7C3AED',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    aiPillText: {
      color: '#FFFFFF',
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 0.4,
    },
    headerSubtitle: {
      fontSize: 11,
      color: colors.muted,
      marginTop: 1,
      fontWeight: '500',
    },
    resetBtn: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    keyboardArea: { flex: 1 },
    content: { padding: 16, paddingBottom: 42 },

    /* Hero Banner */
    hero: {
      padding: 18,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: isDark
        ? 'rgba(139, 92, 246, 0.25)'
        : 'rgba(139, 92, 246, 0.14)',
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroIcon: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#7C3AED',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.28,
      shadowRadius: 8,
      elevation: 4,
    },
    heroBadge: {
      backgroundColor: isDark
        ? 'rgba(255,255,255,0.1)'
        : 'rgba(255,255,255,0.8)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 9,
    },
    heroBadgeText: {
      fontSize: 9.5,
      fontWeight: '900',
      letterSpacing: 0.7,
      color: isDark ? '#C4B5FD' : '#6D28D9',
    },
    heroTitle: {
      marginTop: 14,
      color: colors.title,
      fontSize: 21,
      fontWeight: '900',
      letterSpacing: -0.4,
    },
    heroDescription: {
      marginTop: 5,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      fontWeight: '500',
    },

    setupNotice: {
      marginTop: 14,
      padding: 13,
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
      fontSize: 12.5,
      lineHeight: 18,
    },

    /* Quick Mood Pills */
    moodSection: {
      marginTop: 18,
    },
    microSectionLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: colors.muted,
      marginBottom: 8,
    },
    moodScroll: {
      gap: 8,
      paddingRight: 8,
    },
    moodChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 20,
    },
    moodEmoji: {
      fontSize: 14,
    },
    moodLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.title,
    },

    /* Prompt Composer Card */
    promptCard: {
      marginTop: 14,
      padding: 15,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
      borderRadius: 22,
      backgroundColor: colors.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 10,
      elevation: 2,
    },
    promptHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    promptLabel: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.9,
    },
    clearPromptBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    clearPromptText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.muted,
    },
    promptInput: {
      minHeight: 84,
      marginTop: 8,
      padding: 0,
      color: colors.text,
      fontSize: 14.5,
      lineHeight: 21,
      textAlignVertical: 'top',
    },
    promptFooter: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.borderLight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    characterCount: {
      color: colors.subtle,
      fontSize: 11,
      fontWeight: '600',
    },
    submitButton: {
      minHeight: 42,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: 13,
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.28,
      shadowRadius: 6,
      elevation: 3,
    },
    submitButtonDisabled: {
      opacity: 0.45,
      shadowOpacity: 0,
      elevation: 0,
    },
    submitButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: '800',
    },
    pressed: { opacity: 0.8 },

    /* Suggestions */
    suggestions: { marginTop: 22 },
    suggestionsTitle: {
      marginBottom: 10,
      color: colors.title,
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: -0.2,
    },
    suggestionsList: {
      gap: 9,
    },
    suggestion: {
      minHeight: 50,
      paddingHorizontal: 12,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
      borderRadius: 16,
      backgroundColor: colors.surface,
    },
    suggestionIconBox: {
      width: 30,
      height: 30,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    suggestionText: {
      flex: 1,
      marginHorizontal: 10,
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },

    loadingSection: {
      marginTop: 18,
      gap: 12,
    },
    errorNotice: {
      marginTop: 16,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'flex-start',
      borderRadius: 16,
      backgroundColor: colors.dangerLight,
    },
    errorText: {
      flex: 1,
      marginLeft: 9,
      color: colors.danger,
      fontSize: 13,
      lineHeight: 19,
      fontWeight: '600',
    },

    /* Results & Gourmet Dish Cards */
    resultSection: { marginTop: 22 },
    answerCard: {
      marginBottom: 20,
      padding: 16,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: isDark
        ? 'rgba(139, 92, 246, 0.28)'
        : 'rgba(139, 92, 246, 0.16)',
    },
    answerHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    answerBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 7,
    },
    answerLabel: {
      color: colors.primary,
      fontSize: 9.5,
      fontWeight: '900',
      letterSpacing: 0.7,
    },
    answerText: {
      color: colors.text,
      fontSize: 14,
      lineHeight: 21,
      fontWeight: '500',
    },
    recHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    recommendation: {
      marginBottom: 11,
      padding: 11,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)',
      borderRadius: 19,
      backgroundColor: colors.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.18 : 0.04,
      shadowRadius: 8,
      elevation: 2,
    },
    recommendationImage: {
      width: 82,
      height: 82,
      borderRadius: 15,
      backgroundColor: colors.primaryLight,
    },
    recommendationPlaceholder: {
      width: 82,
      height: 82,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 15,
      backgroundColor: colors.primaryLight,
    },
    recommendationInfo: {
      flex: 1,
      marginLeft: 12,
      justifyContent: 'space-between',
      minHeight: 78,
    },
    recTopMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    recommendationVendor: {
      flex: 1,
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '600',
    },
    recommendationName: {
      color: colors.title,
      fontSize: 15.5,
      fontWeight: '800',
      marginTop: 2,
    },
    recBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
    },
    recommendationPrice: {
      color: colors.title,
      fontSize: 15,
      fontWeight: '900',
    },
    viewDishChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 9,
      paddingVertical: 4.5,
      borderRadius: 8,
    },
    viewDishText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.primary,
    },
    vegFilterNote: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 13,
      borderRadius: 14,
      backgroundColor: colors.surfaceSubtle,
    },
    vegFilterNoteText: {
      flex: 1,
      fontSize: 12.5,
      color: colors.muted,
      lineHeight: 18,
    },
  });
