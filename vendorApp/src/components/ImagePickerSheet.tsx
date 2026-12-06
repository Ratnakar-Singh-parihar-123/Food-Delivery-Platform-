import React, {useState} from 'react';
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Asset,
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, radii, spacing} from '../theme/tokens';

type ImagePickerSheetProps = {
  visible: boolean;
  title?: string;
  multiple?: boolean;
  maxSelection?: number;
  onClose: () => void;
  onSelected: (assets: Asset[]) => void;
};

export function ImagePickerSheet({
  visible,
  title = 'Add a photo',
  multiple = false,
  maxSelection = 12,
  onClose,
  onSelected,
}: ImagePickerSheetProps) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  const selectImages = async (source: 'camera' | 'gallery') => {
    setBusy(true);
    try {
      const commonOptions = {
        mediaType: 'photo' as const,
        quality: 0.8 as const,
        maxWidth: 1800,
        maxHeight: 1800,
      };
      const result =
        source === 'camera'
          ? await launchCamera(commonOptions)
          : await launchImageLibrary({
              ...commonOptions,
              selectionLimit: multiple ? maxSelection : 1,
            });

      if (result.didCancel) {
        onClose();
        return;
      }
      if (result.errorCode) {
        throw new Error(result.errorMessage || 'The photo could not be selected.');
      }
      if (result.assets?.length) {
        onSelected(result.assets);
        onClose();
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Please check camera or photo-library permissions and try again.';
      Alert.alert('Photo selection failed', message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close photo options"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.sheet, {paddingBottom: Math.max(insets.bottom, spacing.md)}]}>
          <View style={styles.handle} />
          <View style={styles.heading}>
            <View style={styles.copy}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>
                {multiple
                  ? `Choose up to ${maxSelection} photos or take one now.`
                  : 'Choose an existing photo or take a new one.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              disabled={busy}
              onPress={onClose}
              style={styles.closeButton}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{busy}}
            disabled={busy}
            onPress={() => selectImages('gallery')}
            style={({pressed}) => [styles.option, pressed && styles.pressed]}>
            <View style={styles.optionIcon}>
              <Ionicons name="images-outline" size={21} color={colors.brand} />
            </View>
            <Text style={styles.optionLabel}>Choose from gallery</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{busy}}
            disabled={busy}
            onPress={() => selectImages('camera')}
            style={({pressed}) => [styles.option, pressed && styles.pressed]}>
            <View style={styles.optionIcon}>
              <Ionicons name="camera-outline" size={21} color={colors.brand} />
            </View>
            <Text style={styles.optionLabel}>Take a photo</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onClose}
            style={({pressed}) => [styles.cancel, pressed && styles.pressed]}>
            <Text style={styles.cancelLabel}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: 'rgba(20, 29, 42, 0.42)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    backgroundColor: colors.line,
    borderRadius: radii.pill,
    height: 4,
    marginBottom: spacing.lg,
    width: 40,
  },
  heading: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  copy: {flex: 1},
  title: {color: colors.text, fontSize: 18, fontWeight: '800'},
  subtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.xxs,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.pill,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  option: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
    minHeight: 62,
    paddingHorizontal: spacing.md,
  },
  optionIcon: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radii.md,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  optionLabel: {color: colors.text, flex: 1, fontSize: 14, fontWeight: '700'},
  cancel: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    justifyContent: 'center',
    marginTop: spacing.md,
    minHeight: 48,
  },
  cancelLabel: {color: colors.textSecondary, fontSize: 14, fontWeight: '700'},
  pressed: {opacity: 0.7},
});
