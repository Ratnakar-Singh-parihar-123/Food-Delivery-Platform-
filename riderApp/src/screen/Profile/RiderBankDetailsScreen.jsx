import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  StatusBar,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { getBankDetails, addBankDetails } from '../../api/riderApi';
import { riderTheme } from '../../theme/riderTheme';

const COLORS = {
  primary: riderTheme.primary || '#FF5722',
  primaryDark: riderTheme.primaryDark || '#E64A19',
  primarySoft: '#FFF0EA',
  primaryBorder: '#FFD6C4',
  background: '#F8FAFC',
  white: '#FFFFFF',
  title: '#1E293B',
  text: '#334155',
  muted: '#64748B',
  lightMuted: '#94A3B8',
  border: '#E2E8F0',
  inputBg: '#F8FAFC',
  success: '#10B981',
  successBg: '#ECFDF5',
  successBorder: '#A7F3D0',
};

export default function RiderBankDetailsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('bank'); // 'bank' or 'upi'
  const [focusedInput, setFocusedInput] = useState(null);
  const [accountNumberLast4, setAccountNumberLast4] = useState('');
  const [showAccNumber, setShowAccNumber] = useState(false);

  const [form, setForm] = useState({
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    upiId: '',
  });

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    fetchBankDetails();
  }, []);

  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 380,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 18,
          stiffness: 150,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [loading, fadeAnim, slideAnim]);

  const fetchBankDetails = async () => {
    try {
      setLoading(true);
      const res = await getBankDetails();
      const bankDetails = res?.data?.bankDetails || {};
      if (res?.data) {
        setForm({
          accountHolderName: bankDetails.accountHolderName || '',
          accountNumber: '',
          ifscCode: bankDetails.ifscCode || '',
          bankName: bankDetails.bankName || '',
          upiId: bankDetails.upiId || '',
        });
        setAccountNumberLast4(bankDetails.accountNumberLast4 || '');
      }
    } catch (error) {
      Alert.alert(
        'Bank details unavailable',
        error.response?.data?.message || 'Unable to load payout details.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (activeTab === 'bank') {
      const { accountHolderName, accountNumber, ifscCode, bankName } = form;
      if (
        !accountHolderName.trim() ||
        (!accountNumberLast4 && !accountNumber.trim()) ||
        !ifscCode.trim() ||
        !bankName.trim()
      ) {
        Alert.alert(
          'Incomplete Form',
          'Please fill all required bank account fields.',
        );
        return;
      }
    } else {
      if (!form.upiId.trim() || !form.upiId.includes('@')) {
        Alert.alert(
          'Invalid UPI ID',
          'Please enter a valid UPI ID (e.g. name@okaxis).',
        );
        return;
      }
    }

    try {
      setSaving(true);
      await addBankDetails({
        ...form,
        accountHolderName: form.accountHolderName.trim(),
        accountNumber: form.accountNumber.trim() || undefined,
        ifscCode: form.ifscCode.trim().toUpperCase(),
        bankName: form.bankName.trim(),
        upiId: form.upiId.trim(),
      });
      Alert.alert('Success', 'Payout details updated successfully!');
      navigation.goBack();
    } catch (error) {
      Alert.alert(
        'Update Failed',
        error.response?.data?.message || 'Failed to save bank details',
      );
    } finally {
      setSaving(false);
    }
  };

  const maskAccountNumber = accNo => {
    if (showAccNumber && accNo) {
      return accNo.replace(/(.{4})/g, '$1 ').trim();
    }
    if (!accNo || accNo.length < 4) {
      return accountNumberLast4
        ? `••••  ••••  ${accountNumberLast4}`
        : '••••  ••••  ••••';
    }
    return `••••  ••••  ${accNo.slice(-4)}`;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading payout settings...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* ── TOP HEADER ── */}
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.btnPressed,
          ]}
        >
          <Ionicons name="arrow-back" size={21} color={COLORS.title} />
        </Pressable>
        <Text style={styles.headerTitle}>Payout Settings</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
          >
            {/* ── LIVE VIRTUAL CARD PREVIEW ── */}
            <LinearGradient
              colors={
                activeTab === 'bank'
                  ? ['#1E293B', '#0F172A']
                  : [COLORS.primary, '#D84315']
              }
              style={styles.virtualCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              {/* Decorative Card Circles */}
              <View pointerEvents="none" style={styles.cardCircleOne} />
              <View pointerEvents="none" style={styles.cardCircleTwo} />

              <View style={styles.cardHeader}>
                <View style={styles.chipRow}>
                  <Ionicons
                    name={
                      activeTab === 'bank'
                        ? 'hardware-chip-outline'
                        : 'flash-outline'
                    }
                    size={26}
                    color={activeTab === 'bank' ? '#FBBF24' : '#FFFFFF'}
                  />
                  <Text style={styles.cardTypeTag}>
                    {activeTab === 'bank' ? 'BANK PAYOUT' : 'INSTANT UPI'}
                  </Text>
                </View>
                <Text style={styles.bankNameText} numberOfLines={1}>
                  {activeTab === 'bank'
                    ? form.bankName
                      ? form.bankName.toUpperCase()
                      : 'YOUR BANK'
                    : 'DIRECT TRANSFER'}
                </Text>
              </View>

              {activeTab === 'bank' ? (
                <>
                  <Text style={styles.cardNumberText}>
                    {maskAccountNumber(form.accountNumber)}
                  </Text>

                  <View style={styles.cardFooter}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={styles.cardLabel}>ACCOUNT HOLDER</Text>
                      <Text style={styles.cardHolderText} numberOfLines={1}>
                        {form.accountHolderName
                          ? form.accountHolderName.toUpperCase()
                          : 'NAME NOT ADDED'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.cardLabel}>IFSC CODE</Text>
                      <Text style={styles.cardIfscText}>
                        {form.ifscCode
                          ? form.ifscCode.toUpperCase()
                          : '--------'}
                      </Text>
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.upiPreviewBody}>
                  <Text style={styles.cardLabel}>REGISTERED UPI ID</Text>
                  <Text style={styles.upiIdPreview} numberOfLines={1}>
                    {form.upiId || 'yourname@upi'}
                  </Text>
                  <Text style={styles.upiNote}>
                    Fast settlements directly to your bank via UPI
                  </Text>
                </View>
              )}
            </LinearGradient>

            {/* ── TAB SWITCHER ── */}
            <View style={styles.tabBar}>
              <Pressable
                style={[
                  styles.tabItem,
                  activeTab === 'bank' && styles.activeTabItem,
                ]}
                onPress={() => setActiveTab('bank')}
              >
                <Ionicons
                  name={activeTab === 'bank' ? 'card' : 'card-outline'}
                  size={17}
                  color={activeTab === 'bank' ? COLORS.primary : COLORS.muted}
                />
                <Text
                  style={[
                    styles.tabText,
                    activeTab === 'bank' && styles.activeTabText,
                  ]}
                >
                  Bank Account
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.tabItem,
                  activeTab === 'upi' && styles.activeTabItem,
                ]}
                onPress={() => setActiveTab('upi')}
              >
                <Ionicons
                  name={activeTab === 'upi' ? 'qr-code' : 'qr-code-outline'}
                  size={17}
                  color={activeTab === 'upi' ? COLORS.primary : COLORS.muted}
                />
                <Text
                  style={[
                    styles.tabText,
                    activeTab === 'upi' && styles.activeTabText,
                  ]}
                >
                  Instant UPI
                </Text>
              </Pressable>
            </View>

            {/* ── FORM CARD ── */}
            <View style={styles.formContainer}>
              {activeTab === 'bank' ? (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Account Holder Name</Text>
                    <View
                      style={[
                        styles.inputWrapper,
                        focusedInput === 'name' && styles.focusedInputWrapper,
                      ]}
                    >
                      <Ionicons
                        name="person-outline"
                        size={19}
                        color={
                          focusedInput === 'name'
                            ? COLORS.primary
                            : COLORS.muted
                        }
                      />
                      <TextInput
                        style={styles.input}
                        value={form.accountHolderName}
                        onFocus={() => setFocusedInput('name')}
                        onBlur={() => setFocusedInput(null)}
                        onChangeText={t =>
                          setForm({ ...form, accountHolderName: t })
                        }
                        placeholder="e.g. Rahul Sharma"
                        placeholderTextColor={COLORS.lightMuted}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Account Number</Text>
                    <View
                      style={[
                        styles.inputWrapper,
                        focusedInput === 'accNo' && styles.focusedInputWrapper,
                      ]}
                    >
                      <Ionicons
                        name="keypad-outline"
                        size={19}
                        color={
                          focusedInput === 'accNo'
                            ? COLORS.primary
                            : COLORS.muted
                        }
                      />
                      <TextInput
                        style={styles.input}
                        value={form.accountNumber}
                        onFocus={() => setFocusedInput('accNo')}
                        onBlur={() => setFocusedInput(null)}
                        onChangeText={t =>
                          setForm({
                            ...form,
                            accountNumber: t.replace(/[^0-9]/g, ''),
                          })
                        }
                        placeholder={
                          accountNumberLast4
                            ? `Saved ending in ${accountNumberLast4}`
                            : 'Enter account number'
                        }
                        placeholderTextColor={COLORS.lightMuted}
                        keyboardType="number-pad"
                        secureTextEntry={!showAccNumber}
                      />
                      <Pressable
                        onPress={() => setShowAccNumber(prev => !prev)}
                        hitSlop={10}
                      >
                        <Ionicons
                          name={
                            showAccNumber ? 'eye-off-outline' : 'eye-outline'
                          }
                          size={19}
                          color={COLORS.muted}
                        />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.rowFields}>
                    <View style={[styles.inputGroup, { flex: 1 }]}>
                      <Text style={styles.label}>IFSC Code</Text>
                      <View
                        style={[
                          styles.inputWrapper,
                          focusedInput === 'ifsc' && styles.focusedInputWrapper,
                        ]}
                      >
                        <TextInput
                          style={[styles.input, { letterSpacing: 0.6 }]}
                          value={form.ifscCode}
                          onFocus={() => setFocusedInput('ifsc')}
                          onBlur={() => setFocusedInput(null)}
                          onChangeText={t =>
                            setForm({ ...form, ifscCode: t.toUpperCase() })
                          }
                          placeholder="SBIN0001234"
                          placeholderTextColor={COLORS.lightMuted}
                          autoCapitalize="characters"
                          maxLength={11}
                        />
                      </View>
                    </View>

                    <View style={[styles.inputGroup, { flex: 1 }]}>
                      <Text style={styles.label}>Bank Name</Text>
                      <View
                        style={[
                          styles.inputWrapper,
                          focusedInput === 'bank' && styles.focusedInputWrapper,
                        ]}
                      >
                        <TextInput
                          style={styles.input}
                          value={form.bankName}
                          onFocus={() => setFocusedInput('bank')}
                          onBlur={() => setFocusedInput(null)}
                          onChangeText={t => setForm({ ...form, bankName: t })}
                          placeholder="e.g. SBI, HDFC"
                          placeholderTextColor={COLORS.lightMuted}
                        />
                      </View>
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>VPA / UPI ID</Text>
                  <View
                    style={[
                      styles.inputWrapper,
                      focusedInput === 'upi' && styles.focusedInputWrapper,
                    ]}
                  >
                    <Ionicons
                      name="at-outline"
                      size={20}
                      color={
                        focusedInput === 'upi' ? COLORS.primary : COLORS.muted
                      }
                    />
                    <TextInput
                      style={styles.input}
                      value={form.upiId}
                      onFocus={() => setFocusedInput('upi')}
                      onBlur={() => setFocusedInput(null)}
                      onChangeText={t => setForm({ ...form, upiId: t.trim() })}
                      placeholder="e.g. 9876543210@ybl"
                      placeholderTextColor={COLORS.lightMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                  <Text style={styles.helperText}>
                    Daily and weekly earnings will be automatically settled to
                    this UPI ID.
                  </Text>
                </View>
              )}

              {/* Security Assurance Badge */}
              <View style={styles.securityBadge}>
                <Ionicons
                  name="shield-checkmark"
                  size={18}
                  color={COLORS.success}
                />
                <Text style={styles.securityText}>
                  256-bit encrypted & verified payout gateway
                </Text>
              </View>
            </View>
          </Animated.View>
        </ScrollView>

        {/* ── STICKY SAVE CTA ── */}
        <View style={styles.footerBar}>
          <Pressable
            style={({ pressed }) => [
              styles.saveBtnContainer,
              saving && styles.disabledBtn,
              pressed && !saving && styles.btnPressed,
            ]}
            onPress={handleSave}
            disabled={saving}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              style={styles.saveGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              {saving ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Text style={styles.saveText}>
                    {activeTab === 'bank' ? 'Save Bank Details' : 'Save UPI ID'}
                  </Text>
                  <Ionicons name="checkmark-circle" size={19} color="#FFF" />
                </>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    gap: 10,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 24,
  },

  /* Header */
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'ios' ? 6 : 12,
    paddingBottom: 14,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.title,
    letterSpacing: -0.2,
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },

  /* Virtual Card Preview */
  virtualCard: {
    borderRadius: 22,
    padding: 20,
    marginBottom: 18,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.22,
        shadowRadius: 16,
      },
      android: { elevation: 7 },
    }),
  },
  cardCircleOne: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.06)',
    top: -40,
    right: -30,
  },
  cardCircleTwo: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.04)',
    bottom: -30,
    left: -20,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 22,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTypeTag: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.8)',
    letterSpacing: 1,
  },
  bankNameText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.8,
    maxWidth: 140,
  },
  cardNumberText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1.5,
    marginBottom: 22,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  cardLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.9,
    marginBottom: 3,
  },
  cardHolderText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cardIfscText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  upiPreviewBody: {
    paddingTop: 6,
    paddingBottom: 6,
  },
  upiIdPreview: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
    letterSpacing: 0.3,
  },
  upiNote: {
    fontSize: 11.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.8)',
    marginTop: 8,
  },

  /* Tab Bar */
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 16,
    padding: 4,
    marginBottom: 18,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 12,
  },
  activeTabItem: {
    backgroundColor: COLORS.white,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
      },
      android: { elevation: 2 },
    }),
  },
  tabText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  activeTabText: {
    color: COLORS.primary,
  },

  /* Form Container */
  formContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.03,
        shadowRadius: 10,
      },
      android: { elevation: 2 },
    }),
  },
  rowFields: {
    flexDirection: 'row',
    gap: 12,
  },
  inputGroup: {
    marginBottom: 15,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
    marginLeft: 2,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: COLORS.inputBg,
  },
  focusedInputWrapper: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.title,
    paddingVertical: 0,
  },
  helperText: {
    fontSize: 11.5,
    color: COLORS.muted,
    marginTop: 7,
    lineHeight: 16,
    fontWeight: '500',
  },

  /* Security Badge */
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 4,
  },
  securityText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#065F46',
  },

  /* Sticky Footer CTA */
  footerBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 8 : 16,
    backgroundColor: COLORS.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  saveBtnContainer: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  saveGradient: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabledBtn: {
    opacity: 0.65,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
