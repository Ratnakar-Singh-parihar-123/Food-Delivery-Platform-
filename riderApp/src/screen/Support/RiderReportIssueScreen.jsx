import React, { useState } from 'react';
import { TextInput, Text, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { RiderPage, RiderScroll, RiderCard } from '../../components/RiderUI';
import { riderTheme as C } from '../../theme/riderTheme';

export default function RiderReportIssueScreen({ navigation }) {
  const [category, setCategory] = useState('Order');
  const [details, setDetails] = useState('');
  const [message, setMessage] = useState('');
  const categories = ['Order', 'Payment', 'GPS', 'Account', 'App bug'];

  const submit = () => {
    if (details.trim().length < 10) {
      setMessage('Please describe the issue in at least 10 characters.');
      return;
    }
    setMessage('Your report has not been sent. Rider support ticket submission is not available in the backend yet. You can keep this description and try again when support is connected.');
  };

  return (
    <RiderPage navigation={navigation} title="Report an Issue" subtitle="Backend ticket submission is pending">
      <RiderScroll>
        <RiderCard>
          <Text style={styles.label}>Issue category</Text>
          <View style={styles.categories}>
            {categories.map(item => (
              <Pressable key={item} onPress={() => setCategory(item)} style={[styles.category, category === item && styles.categoryActive]}>
                <Text style={[styles.categoryText, category === item && styles.categoryTextActive]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.label, { marginTop: 18 }]}>Details</Text>
          <TextInput
            value={details}
            onChangeText={value => {
              setDetails(value);
              setMessage('');
            }}
            placeholder="Describe what happened..."
            placeholderTextColor={C.muted}
            multiline
            maxLength={1500}
            accessibilityLabel="Issue details"
            style={styles.input}
          />
          {message ? (
            <View style={styles.notice}>
              <Ionicons name="information-circle-outline" size={18} color={C.warning} />
              <Text style={styles.noticeText}>{message}</Text>
            </View>
          ) : null}
          <Pressable style={styles.submit} onPress={submit}>
            <Text style={styles.submitText}>Check submission availability</Text>
          </Pressable>
        </RiderCard>
      </RiderScroll>
    </RiderPage>
  );
}

const styles = StyleSheet.create({
  label: { color: C.title, fontSize: 12, fontWeight: '900', marginBottom: 8 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  category: { borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: C.canvas, paddingHorizontal: 12, height: 36, justifyContent: 'center' },
  categoryActive: { borderColor: C.primary, backgroundColor: C.primarySoft },
  categoryText: { color: C.muted, fontSize: 12, fontWeight: '800' },
  categoryTextActive: { color: C.primaryDark },
  input: { minHeight: 150, borderWidth: 1, borderColor: C.border, borderRadius: 16, backgroundColor: C.canvas, padding: 14, color: C.title, textAlignVertical: 'top' },
  submit: { height: 48, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  submitText: { color: C.surface, fontSize: 14, fontWeight: '900' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: 12, backgroundColor: C.warningSoft, marginTop: 12 },
  noticeText: { flex: 1, color: C.text, fontSize: 12, lineHeight: 18 },
});
