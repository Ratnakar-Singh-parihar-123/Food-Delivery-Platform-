import AppText from './common/AppText';
import AppTextInput from './common/AppTextInput';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";

import Ionicons from '@react-native-vector-icons/ionicons';
import { useAppTheme } from '../theme/ThemeContext';

export default function EditProfileModal({
  visible,
  profile,
  onClose,
  onSave,
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const translateY = useRef(new Animated.Value(-520)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const [form, setForm] = useState(profile);

  useEffect(() => {
    if (visible) {
      setForm(profile);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 72,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, profile, backdropOpacity, translateY]);

  const close = () => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -520,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(onClose);
  };

  const updateField = (key, value) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable onPress={close} style={StyleSheet.absoluteFill} />
        </Animated.View>

        <Animated.View
          style={[
            styles.card,
            {
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <View>
              <AppText style={styles.eyebrow}>EDIT PROFILE</AppText>
              <AppText style={styles.title}>Personal details</AppText>
              <AppText style={styles.subtitle}>
                Apni profile information update karein
              </AppText>
            </View>

            <Pressable onPress={close} style={styles.closeButton}>
              <Ionicons name="close" size={21} color={colors.title} />
            </Pressable>
          </View>

          <Field
            colors={colors}
            styles={styles}
            icon="person-outline"
            label="Full name"
            value={form?.name || ''}
            onChangeText={value => updateField('name', value)}
          />

          <Field
            colors={colors}
            styles={styles}
            icon="call-outline"
            label="Mobile number"
            value={form?.phone || ''}
            onChangeText={value => updateField('phone', value)}
            keyboardType="phone-pad"
          />

          <Field
            colors={colors}
            styles={styles}
            icon="mail-outline"
            label="Email address"
            value={form?.email || ''}
            onChangeText={value => updateField('email', value)}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <View style={styles.actionRow}>
            <Pressable onPress={close} style={styles.cancelButton}>
              <AppText style={styles.cancelText}>Cancel</AppText>
            </Pressable>

            <Pressable onPress={() => onSave(form)} style={styles.saveButton}>
              <AppText style={styles.saveText}>Save changes</AppText>
              <Ionicons name="checkmark" size={17} color={colors.onPrimary} />
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ icon, label, colors, styles, ...inputProps }) {
  return (
    <View style={styles.field}>
      <View style={styles.fieldIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>

      <View style={styles.fieldContent}>
        <AppText style={styles.fieldLabel}>{label}</AppText>
        <AppTextInput
          {...inputProps}
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
      </View>
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  root: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
  },
  card: {
    paddingHorizontal: 18,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    backgroundColor: colors.background,
    shadowColor: colors.shadowColor,
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 0.25,
    shadowRadius: 25,
    elevation: 20,
  },
  handle: {
    width: 46,
    height: 5,
    marginTop: 10,
    alignSelf: 'center',
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  header: {
    marginTop: 18,
    marginBottom: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: { marginTop: 4, color: colors.title, fontSize: 21, fontWeight: '900' },
  subtitle: { marginTop: 5, color: colors.muted, fontSize: 11 },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  field: {
    minHeight: 66,
    marginBottom: 11,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fieldIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  fieldContent: { flex: 1, marginLeft: 11 },
  fieldLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  input: {
    marginTop: 1,
    paddingVertical: 2,
    color: colors.title,
    fontSize: 14,
    fontWeight: '800',
  },
  actionRow: { marginTop: 8, flexDirection: 'row', gap: 10 },
  cancelButton: {
    flex: 1,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryLight,
  },
  cancelText: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  saveButton: {
    flex: 1.3,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
  saveText: {
    marginRight: 6,
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
});
