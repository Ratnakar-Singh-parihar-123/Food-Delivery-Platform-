import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { riderTheme as C } from '../theme/riderTheme';

export function RiderPage({ children, navigation, title, subtitle, right, contentStyle, safe = true }) {
  const Body = (
    <>
      <StatusBar barStyle="dark-content" backgroundColor={C.background} />
      <View style={styles.header}>
        {navigation ? (
          <Pressable onPress={() => navigation.goBack()} style={styles.back} accessibilityRole="button">
            <Ionicons name="chevron-back" size={23} color={C.title} />
          </Pressable>
        ) : <View style={styles.backSpacer} />}
        <View style={styles.headerCopy}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {!!subtitle && <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>}
        </View>
        {right || <View style={styles.backSpacer} />}
      </View>
      {children}
    </>
  );
  if (!safe) return <View style={[styles.safe, contentStyle]}>{Body}</View>;
  return <SafeAreaView style={[styles.safe, contentStyle]}>{Body}</SafeAreaView>;
}

export function RiderScroll({ children, refreshControl, contentStyle }) {
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.scrollContent, contentStyle]}
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function RiderCard({ children, style, onPress, accessibilityLabel }) {
  const content = <View style={[styles.card, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

export function RiderSectionTitle({ title, action, onAction }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {!!action && (
        <Pressable onPress={onAction} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function RiderState({ icon = 'information-circle-outline', title, subtitle, actionLabel, onAction, compact = false }) {
  return (
    <View style={[styles.state, compact && styles.stateCompact]}>
      <View style={styles.stateIcon}>
        <Ionicons name={icon} size={compact ? 28 : 36} color={C.primary} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      {!!subtitle && <Text style={styles.stateSubtitle}>{subtitle}</Text>}
      {!!actionLabel && (
        <Pressable style={styles.primaryAction} onPress={onAction} accessibilityRole="button">
          <Text style={styles.primaryActionText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function RiderPill({ icon, label, tone = 'neutral', style }) {
  const colors = {
    neutral: [C.canvas, C.text],
    success: [C.successSoft, C.success],
    warning: [C.warningSoft, C.warning],
    danger: [C.dangerSoft, C.danger],
    info: [C.infoSoft, C.info],
  };
  const [backgroundColor, color] = colors[tone] || colors.neutral;
  return (
    <View style={[styles.pill, { backgroundColor }, style]}>
      {!!icon && <Ionicons name={icon} size={13} color={color} />}
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({ label, onPress, loading = false, disabled = false, icon, style }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.primaryBtn,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {!!icon && !loading && <Ionicons name={icon} size={18} color={C.surface} />}
      <Text style={styles.primaryBtnText}>{loading ? 'Please wait…' : label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, disabled = false, icon, style }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.secondaryBtn,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {!!icon && <Ionicons name={icon} size={18} color={C.title} />}
      <Text style={styles.secondaryBtnText}>{label}</Text>
    </Pressable>
  );
}

export function LoadingSkeleton({ height = 18, width = '100%', radius = 10, style }) {
  return (
    <View
      style={[
        {
          height,
          width,
          borderRadius: radius,
          backgroundColor: '#E8EDF3',
        },
        style,
      ]}
    />
  );
}

const DELIVERY_STEPS = [
  { key: 'rider_assigned', label: 'Order Accepted', icon: 'bicycle-outline' },
  { key: 'picked_up', label: 'Picked Up', icon: 'bag-check-outline' },
  { key: 'on_the_way', label: 'Out for Delivery', icon: 'navigate-outline' },
  { key: 'delivered', label: 'Delivered', icon: 'checkmark-done-outline' },
];

export function DeliveryStatusTimeline({ status }) {
  const activeIdx = Math.max(
    0,
    DELIVERY_STEPS.findIndex(s => s.key === status),
  );
  return (
    <View style={styles.timelineWrap}>
      {DELIVERY_STEPS.map((step, idx) => {
        const done = status === 'delivered' || idx < activeIdx;
        const current = status !== 'delivered' && idx === activeIdx;
        return (
          <View key={step.key} style={styles.timelineStep}>
            <View style={styles.timelineTopRow}>
              <View
                style={[
                  styles.timelineDot,
                  done && styles.timelineDotDone,
                  current && styles.timelineDotCurrent,
                ]}
              >
                <Ionicons
                  name={done ? 'checkmark' : step.icon}
                  size={13}
                  color={done || current ? C.surface : C.muted}
                />
              </View>
              {idx < DELIVERY_STEPS.length - 1 && (
                <View
                  style={[
                    styles.timelineLine,
                    done && styles.timelineLineDone,
                  ]}
                />
              )}
            </View>
            <Text
              style={[
                styles.timelineLabel,
                (done || current) && styles.timelineLabelActive,
              ]}
              numberOfLines={2}
            >
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function RiderStatTile({ label, value, icon, tone = 'primary', style }) {
  const palettes = {
    primary: [C.primarySoft, C.primaryDark],
    success: [C.successSoft, C.success],
    warning: [C.warningSoft, C.warning],
    info: [C.infoSoft, C.info],
    danger: [C.dangerSoft, C.danger],
  };
  const [bg, fg] = palettes[tone] || palettes.primary;
  return (
    <View style={[styles.statTile, style]}>
      <View style={[styles.statIcon, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={18} color={fg} />
      </View>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function RiderBarChart({ data = [], height = 96 }) {
  const max = Math.max(...data.map(d => Number(d.value || 0)), 1);
  return (
    <View style={styles.chartWrap}>
      {data.map((item, idx) => {
        const val = Math.max(0, Number(item.value || 0));
        const barHeight = Math.max(6, Math.round((val / max) * height));
        return (
          <View key={item.label || idx} style={styles.chartCol}>
            <Text style={styles.chartVal}>
              {val > 0 ? `₹${Math.round(val)}` : '—'}
            </Text>
            <View style={[styles.chartTrack, { height }]}>
              <View
                style={[
                  styles.chartBar,
                  {
                    height: barHeight,
                    backgroundColor: item.highlight ? C.primary : '#FDBA74',
                  },
                ]}
              />
            </View>
            <Text style={styles.chartLabel}>{item.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function RiderBannerCarousel({
  banners = [],
  serverOrigin = '',
  horizontalPadding = 16,
  onBannerPress,
  autoPlayIntervalMs = 4500,
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [failedImages, setFailedImages] = useState({});
  const listRef = useRef(null);

  const cardWidth = Math.max(260, windowWidth - horizontalPadding * 2);
  // Responsive promotional aspect ratio (~2.25:1) clamped for small/large devices
  const cardHeight = Math.round(Math.min(176, Math.max(132, cardWidth / 2.25)));

  const safeBanners = Array.isArray(banners) ? banners : [];
  const multiple = safeBanners.length > 1;

  useEffect(() => {
    if (!multiple || isDragging) return undefined;
    const timer = setInterval(() => {
      setActiveIndex(prev => {
        const next = (prev + 1) % safeBanners.length;
        try {
          listRef.current?.scrollToIndex({ index: next, animated: true });
        } catch {
          // ignore out-of-range during layout transitions
        }
        return next;
      });
    }, autoPlayIntervalMs);
    return () => clearInterval(timer);
  }, [multiple, isDragging, safeBanners.length, autoPlayIntervalMs]);

  if (safeBanners.length === 0) return null;

  const resolveUri = image => {
    if (!image) return null;
    if (/^https?:\/\//i.test(image)) return image;
    if (!serverOrigin) return null;
    return `${serverOrigin}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  const handlePress = banner => {
    const url = banner?.action?.url || banner?.redirectUrl;
    if (onBannerPress) {
      onBannerPress(banner);
      return;
    }
    if (url && /^https?:\/\//i.test(url)) {
      Linking.openURL(url).catch(() => {});
    }
  };

  return (
    <View style={styles.bannerSection}>
      <FlatList
        ref={listRef}
        data={safeBanners}
        keyExtractor={(item, idx) => item._id || item.title || String(idx)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + 12}
        snapToAlignment="start"
        contentContainerStyle={{ gap: 12 }}
        onScrollBeginDrag={() => setIsDragging(true)}
        onScrollEndDrag={() => setIsDragging(false)}
        onMomentumScrollEnd={e => {
          const offsetX = e.nativeEvent.contentOffset.x;
          const nextIdx = Math.round(offsetX / (cardWidth + 12));
          setActiveIndex(
            Math.max(0, Math.min(safeBanners.length - 1, nextIdx)),
          );
        }}
        getItemLayout={(_, index) => ({
          length: cardWidth + 12,
          offset: (cardWidth + 12) * index,
          index,
        })}
        renderItem={({ item: banner }) => {
          const key = banner._id || banner.title;
          const uri = resolveUri(banner.image || banner.imageUrl);
          const hasImage = Boolean(uri && !failedImages[key]);
          const hasCopy = Boolean(banner.title || banner.subtitle);
          const clickable = Boolean(
            onBannerPress || banner?.action?.url || banner?.redirectUrl,
          );

          return (
            <Pressable
              disabled={!clickable}
              onPress={() => handlePress(banner)}
              accessibilityRole={clickable ? 'button' : 'image'}
              style={({ pressed }) => [
                styles.bannerCard,
                { width: cardWidth, height: cardHeight },
                clickable && pressed && styles.pressed,
              ]}
            >
              {hasImage ? (
                <Image
                  source={{ uri }}
                  style={styles.bannerImage}
                  resizeMode="cover"
                  onError={() =>
                    setFailedImages(prev => ({ ...prev, [key]: true }))
                  }
                />
              ) : (
                <LinearGradient
                  colors={[C.primarySoft, '#FFEDD5']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.bannerFallback}
                >
                  <Ionicons
                    name="megaphone-outline"
                    size={28}
                    color={C.primary}
                  />
                </LinearGradient>
              )}

              {hasCopy && (
                <LinearGradient
                  colors={[
                    'rgba(15, 23, 42, 0)',
                    'rgba(15, 23, 42, 0.72)',
                  ]}
                  style={styles.bannerOverlay}
                >
                  {!!banner.title && (
                    <Text style={styles.bannerTitle} numberOfLines={1}>
                      {banner.title}
                    </Text>
                  )}
                  {!!banner.subtitle && (
                    <Text style={styles.bannerSubtitle} numberOfLines={1}>
                      {banner.subtitle}
                    </Text>
                  )}
                </LinearGradient>
              )}
            </Pressable>
          );
        }}
      />

      {multiple && (
        <View style={styles.bannerDots}>
          {safeBanners.map((b, idx) => (
            <View
              key={b._id || idx}
              style={[
                styles.bannerDot,
                idx === activeIndex && styles.bannerDotActive,
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export function RiderConfirmModal({ visible, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', destructive = false, busy = false, onCancel, onConfirm }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalScrim}>
        <View style={styles.modalCard}>
          <View style={[styles.modalIcon, destructive && styles.modalIconDanger]}>
            <Ionicons name={destructive ? 'log-out-outline' : 'help-circle-outline'} size={25} color={destructive ? C.danger : C.primary} />
          </View>
          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.modalMessage}>{message}</Text>
          <View style={styles.modalActions}>
            <Pressable onPress={onCancel} disabled={busy} style={styles.modalCancel}>
              <Text style={styles.modalCancelText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable onPress={onConfirm} disabled={busy} style={[styles.modalConfirm, destructive && styles.modalConfirmDanger, busy && styles.disabled]}>
              <Text style={styles.modalConfirmText}>{busy ? 'Please wait…' : confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.background },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 120 },
  header: { height: 66, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' },
  back: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  backSpacer: { width: 42, height: 42 },
  headerCopy: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  title: { color: C.title, fontSize: 18, fontWeight: '900', letterSpacing: -0.2 },
  subtitle: { color: C.muted, fontSize: 11, fontWeight: '600', marginTop: 2 },
  card: { backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 16, shadowColor: C.title, shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  section: { marginTop: 18, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: C.title, fontSize: 17, fontWeight: '900' },
  sectionAction: { color: C.primaryDark, fontSize: 12, fontWeight: '800' },
  state: { minHeight: 220, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderRadius: 22, borderWidth: 1, borderColor: C.border, padding: 24 },
  stateCompact: { minHeight: 150, padding: 18 },
  stateIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primarySoft, marginBottom: 14 },
  stateTitle: { color: C.title, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  stateSubtitle: { color: C.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6, maxWidth: 300 },
  primaryAction: { height: 44, marginTop: 16, paddingHorizontal: 18, borderRadius: 13, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  primaryActionText: { color: C.surface, fontSize: 13, fontWeight: '900' },
  pill: { minHeight: 28, paddingHorizontal: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillText: { fontSize: 11, fontWeight: '900' },
  statTile: { flex: 1, backgroundColor: C.surface, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 14, minWidth: '45%' },
  statIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  statValue: { color: C.title, fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  statLabel: { color: C.muted, fontSize: 11, fontWeight: '700', marginTop: 2 },
  chartWrap: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: 10, gap: 8 },
  chartCol: { flex: 1, alignItems: 'center' },
  chartVal: { color: C.muted, fontSize: 10, fontWeight: '700', marginBottom: 4 },
  chartTrack: { width: '100%', maxWidth: 42, justifyContent: 'flex-end', backgroundColor: C.canvas, borderRadius: 10, overflow: 'hidden' },
  chartBar: { width: '100%', borderRadius: 10 },
  chartLabel: { color: C.text, fontSize: 11, fontWeight: '800', marginTop: 6 },
  bannerSection: { width: '100%' },
  bannerCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: C.primarySoft,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: C.title,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  bannerImage: { width: '100%', height: '100%' },
  bannerFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bannerOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 22,
    paddingBottom: 11,
  },
  bannerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: -0.2 },
  bannerSubtitle: { color: '#F1F5F9', fontSize: 12, fontWeight: '600', marginTop: 2 },
  bannerDots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  bannerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  bannerDotActive: {
    width: 18,
    backgroundColor: C.primary,
  },
  modalScrim: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.48)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 420, backgroundColor: C.surface, borderRadius: 24, padding: 22, alignItems: 'center' },
  modalIcon: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primarySoft },
  modalIconDanger: { backgroundColor: C.dangerSoft },
  modalTitle: { color: C.title, fontSize: 19, fontWeight: '900', marginTop: 14, textAlign: 'center' },
  modalMessage: { color: C.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 7 },
  modalActions: { width: '100%', flexDirection: 'row', gap: 10, marginTop: 20 },
  modalCancel: { flex: 1, height: 46, borderRadius: 14, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  modalCancelText: { color: C.text, fontSize: 13, fontWeight: '800' },
  modalConfirm: { flex: 1, height: 46, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  modalConfirmDanger: { backgroundColor: C.danger },
  modalConfirmText: { color: C.surface, fontSize: 13, fontWeight: '900' },
  disabled: { opacity: 0.6 },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: C.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  primaryBtnText: { color: C.surface, fontSize: 14, fontWeight: '900' },
  secondaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  secondaryBtnText: { color: C.title, fontSize: 14, fontWeight: '800' },
  timelineWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  timelineStep: { flex: 1, alignItems: 'center' },
  timelineTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    justifyContent: 'center',
  },
  timelineDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.canvas,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  timelineDotDone: { backgroundColor: C.success, borderColor: C.success },
  timelineDotCurrent: { backgroundColor: C.primary, borderColor: C.primary },
  timelineLine: {
    position: 'absolute',
    left: '50%',
    right: '-50%',
    height: 2,
    backgroundColor: C.border,
    zIndex: 1,
  },
  timelineLineDone: { backgroundColor: C.success },
  timelineLabel: {
    marginTop: 6,
    fontSize: 10,
    fontWeight: '700',
    color: C.muted,
    textAlign: 'center',
    paddingHorizontal: 2,
  },
  timelineLabelActive: { color: C.title, fontWeight: '800' },
});
