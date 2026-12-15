import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View, ScrollView, StatusBar } from 'react-native';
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
});
