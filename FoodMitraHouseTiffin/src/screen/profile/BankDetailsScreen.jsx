// screens/partner/BankDetailsScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  StatusBar,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';

const BankDetailsScreen = ({ navigation }) => {
  const [bank, setBank] = useState({
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    upiId: '',
  });
  const [hasBankDetails, setHasBankDetails] = useState(false);
  const [accountNumberLast4, setAccountNumberLast4] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadBankDetails = async () => {
    setLoading(true);
    try {
      const response = await tiffinHouseApi.getBankDetails();
      const data = response.data?.data || {};
      setBank({
        accountHolderName: data.accountHolderName || '',
        bankName: data.bankName || '',
        accountNumber: '',
        ifscCode: data.ifscCode || '',
        upiId: data.upiId || '',
      });
      setAccountNumberLast4(data.accountNumberLast4 || '');
      setHasBankDetails(Boolean(data.hasAccountNumber || data.upiId));
      setIsVerified(Boolean(data.isVerified));
    } catch (error) {
      Alert.alert('Bank details unavailable', error.message || 'Unable to load details');
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    loadBankDetails();
  }, []);

  const handleSave = async () => {
    if (
      !bank.accountHolderName.trim() ||
      (!accountNumberLast4 && !bank.accountNumber.trim()) ||
      !bank.ifscCode.trim()
    ) {
      Alert.alert(
        'Missing details',
        'Account holder, account number and IFSC are required.',
      );
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...bank,
        accountNumber: bank.accountNumber.trim() || undefined,
      };
      const response = await tiffinHouseApi.saveBankDetails(payload, hasBankDetails);
      const savedDetails = response.data?.data || {};
      setAccountNumberLast4(savedDetails.accountNumberLast4 || accountNumberLast4);
      setBank(current => ({ ...current, accountNumber: '' }));
      setHasBankDetails(Boolean(savedDetails.hasAccountNumber || savedDetails.upiId));
      setIsVerified(Boolean(response.data?.data?.isVerified));
      Alert.alert('Saved', 'Bank details saved. Provider verification has not been confirmed.');
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Unable to save bank details');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <Text style={styles.headerTitle}>Bank / UPI</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={styles.loader} />
      ) : (
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.field}>
            <Text style={styles.label}>Account Holder Name</Text>
            <TextInput
              style={styles.input}
              value={bank.accountHolderName}
              onChangeText={text => setBank({ ...bank, accountHolderName: text })}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Bank Name</Text>
            <TextInput
              style={styles.input}
              value={bank.bankName}
              onChangeText={text => setBank({ ...bank, bankName: text })}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Account Number</Text>
            {accountNumberLast4 ? (
              <Text style={styles.accountHint}>
                Current account ends in {accountNumberLast4}. Leave blank to keep it.
              </Text>
            ) : null}
            <TextInput
              style={styles.input}
              value={bank.accountNumber}
              onChangeText={text => setBank({ ...bank, accountNumber: text })}
              keyboardType="numeric"
              secureTextEntry
              placeholder={accountNumberLast4 ? 'Enter a new account number' : ''}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>IFSC Code</Text>
            <TextInput
              style={styles.input}
              value={bank.ifscCode}
              onChangeText={text => setBank({ ...bank, ifscCode: text })}
              autoCapitalize="characters"
            />
          </View>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>UPI ID</Text>
            <TextInput
              style={styles.input}
              value={bank.upiId}
              onChangeText={text => setBank({ ...bank, upiId: text })}
              placeholder="e.g. name@upi"
            />
          </View>

          <Text style={styles.verificationStatus}>
            Provider verification: {isVerified ? 'Verified' : 'Not verified'}
          </Text>

          <Pressable
            style={styles.saveBtn}
            onPress={handleSave}
            disabled={saving}
          >
            <Text style={styles.saveText}>
              {saving ? 'Saving...' : 'Save Details'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: COLORS.title },
  container: { flex: 1, paddingHorizontal: 16 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 20,
  },
  field: { marginBottom: 14 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    backgroundColor: '#faf8f7',
  },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#e5e7eb' },
  dividerText: { paddingHorizontal: 12, color: COLORS.muted, fontSize: 12 },
  saveBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  saveText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  verificationStatus: { color: COLORS.muted, fontSize: 13, marginTop: 4 },
  accountHint: { color: COLORS.muted, fontSize: 12, marginBottom: 6 },
  loader: { flex: 1, marginTop: 40 },
});

export default BankDetailsScreen;
