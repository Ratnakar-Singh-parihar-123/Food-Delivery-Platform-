import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { riderTheme } from '../theme/riderTheme';

const COLORS = {
  primary: riderTheme.primary,
  title: riderTheme.title,
  muted: riderTheme.muted,
  border: '#FED7AA',
  background: riderTheme.primarySoft,
  white: riderTheme.surface,
};

export default function DevelopmentOtpCard({ otp }) {
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  useEffect(() => {
    setCopied(false);
  }, [otp]);

  const handleCopy = () => {
    try {
      Clipboard.setString(otp);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      Alert.alert('Copy unavailable', 'Please copy the OTP manually.');
    }
  };

  return (
    <View style={styles.card} accessibilityLabel="Development OTP card">
      <View style={styles.headingRow}>
        <View style={styles.iconWrap}>
          <Ionicons name="code-slash-outline" size={18} color={COLORS.primary} />
        </View>
        <Text style={styles.heading}>Development OTP</Text>
      </View>
      <Text style={styles.digits} selectable>
        {otp}
      </Text>
      <Pressable
        onPress={handleCopy}
        style={({ pressed }) => [styles.copyButton, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={copied ? 'OTP copied' : 'Copy OTP'}
      >
        <Ionicons
          name={copied ? 'checkmark' : 'copy-outline'}
          size={16}
          color={COLORS.white}
        />
        <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy OTP'}</Text>
      </Pressable>
      <Text style={styles.disclaimer}>
        For testing only – Not visible in production.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.background,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
    marginRight: 9,
  },
  heading: {
    color: COLORS.title,
    fontSize: 14,
    fontWeight: '800',
  },
  digits: {
    color: COLORS.primary,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 7,
    textAlign: 'center',
    marginVertical: 8,
  },
  copyButton: {
    minHeight: 40,
    paddingHorizontal: 15,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 7,
  },
  pressed: {
    opacity: 0.8,
  },
  copyText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },
  disclaimer: {
    marginTop: 10,
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
  },
});
