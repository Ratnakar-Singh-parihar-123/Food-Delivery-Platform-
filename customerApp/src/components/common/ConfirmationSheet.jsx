import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import AppBottomSheet from './AppBottomSheet';
import AppButton from './AppButton';
import AppText from './AppText';
import { useAppTheme } from '../../theme/ThemeContext';
import { SPACING } from '../../theme/theme';

export default function ConfirmationSheet({
  visible,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  icon = 'help-circle-outline',
}) {
  const { colors } = useAppTheme();
  const iconColor = destructive ? colors.danger : colors.primary;
  const iconBg = destructive ? colors.dangerLight : colors.primaryLight;

  return (
    <AppBottomSheet
      visible={visible}
      onClose={loading ? undefined : onClose}
      showCloseButton={false}
    >
      <View style={styles.container}>
        <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
          <Ionicons name={icon} size={28} color={iconColor} />
        </View>

        <AppText style={[styles.title, { color: colors.title }]}>
          {title}
        </AppText>

        {message ? (
          <AppText style={[styles.message, { color: colors.muted }]}>
            {message}
          </AppText>
        ) : null}

        <View style={styles.actions}>
          <AppButton
            title={cancelLabel}
            variant="outline"
            onPress={onClose}
            disabled={loading}
            style={styles.actionBtn}
          />
          <AppButton
            title={confirmLabel}
            variant={destructive ? 'danger' : 'primary'}
            onPress={onConfirm}
            loading={loading}
            style={styles.actionBtn}
          />
        </View>
      </View>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingTop: SPACING.xs,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: SPACING.xs,
  },
  message: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.xl,
    paddingHorizontal: SPACING.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.md,
    width: '100%',
  },
  actionBtn: {
    flex: 1,
  },
});
