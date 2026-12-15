import React, { useState } from 'react';
import { Text, View, StyleSheet, Pressable } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { RiderPage, RiderScroll, RiderCard, RiderSectionTitle } from '../../components/RiderUI';
import { riderTheme as C } from '../../theme/riderTheme';

const FAQS = [
  ['How do I accept an order?', 'Keep the app online, open a new order request and accept it within the countdown.'],
  ['Where do I verify a delivery?', 'Enter the 6-digit OTP shared by the customer after reaching the delivery location.'],
  ['When does COD become payable?', 'Collected COD appears in your Earnings ledger and can be settled through the app.'],
];

export default function RiderSupportScreen({ navigation }) {
  const [openFaq, setOpenFaq] = useState(null);
  return (
    <RiderPage navigation={navigation} title="Help & Support" subtitle="FoodMitra Rider Support">
      <RiderScroll>
        <RiderCard>
          <View style={styles.heroIcon}><Ionicons name="headset-outline" size={28} color={C.primary} /></View>
          <Text style={styles.heroTitle}>How can we help?</Text>
          <Text style={styles.heroText}>Browse common answers or contact support for order and account issues.</Text>
        </RiderCard>

        <RiderSectionTitle title="Quick actions" />
        <RiderCard style={styles.unavailable}>
          <Ionicons name="information-circle-outline" size={20} color={C.warning} />
          <Text style={styles.unavailableText}>Direct support contact is not configured in this app yet. No phone number or email is shown to avoid sending you to an unverified contact.</Text>
        </RiderCard>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('RiderReportIssue')}
          style={({ pressed }) => [styles.reportAction, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="alert-circle-outline" size={20} color={C.surface} />
          <Text style={styles.reportActionText}>Report an issue</Text>
          <Ionicons name="arrow-forward" size={17} color={C.surface} />
        </Pressable>

        <RiderSectionTitle title="FAQs" />
        {FAQS.map(([question, answer], index) => (
          <RiderCard key={question} style={{ marginBottom: 10, paddingVertical: 12 }} onPress={() => setOpenFaq(openFaq === index ? null : index)}>
            <View style={styles.faqHeader}>
              <Text style={styles.faqQuestion}>{question}</Text>
              <Ionicons name={openFaq === index ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
            </View>
            {openFaq === index && <Text style={styles.faqAnswer}>{answer}</Text>}
          </RiderCard>
        ))}
      </RiderScroll>
    </RiderPage>
  );
}

const styles = StyleSheet.create({
  heroIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: C.title, fontSize: 20, fontWeight: '900', marginTop: 12 },
  heroText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  unavailable: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 12, backgroundColor: C.warningSoft },
  unavailableText: { flex: 1, color: C.text, fontSize: 12, lineHeight: 18 },
  reportAction: { height: 50, backgroundColor: C.primary, borderRadius: 16, marginTop: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  reportActionText: { color: C.surface, fontSize: 13, fontWeight: '900', flex: 1 },
  faqHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  faqQuestion: { flex: 1, color: C.title, fontSize: 13, fontWeight: '900' },
  faqAnswer: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 8, paddingRight: 20 },
});
