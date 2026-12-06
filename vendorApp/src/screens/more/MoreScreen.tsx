import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {Surface} from '../../components/ui/Surface';
import {colors, radii, spacing} from '../../theme/tokens';

const links = [
  {title: 'Earnings & settlements', detail: 'Review sales, commissions, payouts and settlement history', screen: 'Earnings', icon: 'wallet-outline'},
  {title: 'Store profile & settings', detail: 'Manage your store, account, opening hours and security', screen: 'Profile', icon: 'storefront-outline'},
  {title: 'Popular items', detail: 'Submit and manage your popular menu items', screen: 'PopularItems', icon: 'trending-up-outline'},
  {title: 'Customers', detail: 'See customers who have ordered from your store', screen: 'VendorCustomers', icon: 'people-outline'},
  {title: 'Notifications', detail: 'Review and send customer or rider updates', screen: 'VendorNotifications', icon: 'notifications-outline'},
  {title: 'Feature access & plans', detail: 'Review activations, renewals and secure payments', screen: 'VendorSubscriptions', icon: 'card-outline'},
  {title: 'Birthday & event packages', detail: 'Update packages, availability and event requests', screen: 'EventBookings', icon: 'calendar-outline'},
  {title: 'Bakery products', detail: 'Manage bakery products and availability', screen: 'BakeryProducts', icon: 'gift-outline'},
];

export default function MoreScreen({navigation}: any) {
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <ScreenHeader title="More tools" subtitle="Customer engagement and additional store workflows." icon="grid-outline" />
      {links.map(link => (
        <TouchableOpacity key={link.screen} style={styles.card} onPress={() => navigation.navigate(link.screen)} accessibilityRole="button">
          <View style={styles.icon}><Icon name={link.icon} size={21} color={colors.brand} /></View>
          <View style={styles.copy}>
            <Text style={styles.name}>{link.title}</Text>
            <Text style={styles.detail}>{link.detail}</Text>
          </View>
          <Icon name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>
      ))}
      <Surface style={styles.note}>
        <Icon name="shield-checkmark-outline" size={18} color={colors.success} />
        <Text style={styles.noteText}>Features only appear here when the backend provides an authorized vendor workflow.</Text>
      </Surface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1},
  content: {padding: spacing.md, paddingBottom: spacing.xxl},
  card: {alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', marginBottom: spacing.sm, minHeight: 78, padding: spacing.md},
  icon: {alignItems: 'center', backgroundColor: colors.brandSoft, borderRadius: radii.md, height: 44, justifyContent: 'center', width: 44},
  copy: {flex: 1, marginHorizontal: spacing.md, minWidth: 0},
  name: {color: colors.text, fontSize: 14, fontWeight: '900'},
  detail: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: 3},
  note: {alignItems: 'flex-start', backgroundColor: colors.successSoft, flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs, padding: spacing.md},
  noteText: {color: colors.success, flex: 1, fontSize: 12, lineHeight: 18},
});
