import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {AppButton} from '../../components/ui/AppButton';
import {colors, radii, spacing} from '../../theme/tokens';

export default function StateView({
  title,
  message,
  actionLabel,
  onAction,
  icon = 'file-tray-outline',
}: {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: string;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.iconFrame}>
        <Ionicons name={icon} size={27} color={colors.brand} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {!!message && <Text style={styles.message}>{message}</Text>}
      {!!onAction && (
        <AppButton
          title={actionLabel || 'Retry'}
          icon="refresh-outline"
          onPress={onAction}
          style={styles.button}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  iconFrame: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radii.xl,
    height: 66,
    justifyContent: 'center',
    marginBottom: spacing.md,
    width: 66,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    color: colors.textSecondary,
    lineHeight: 20,
    marginTop: spacing.xs,
    maxWidth: 310,
    textAlign: 'center',
  },
  button: {marginTop: spacing.lg, minWidth: 136},
});
