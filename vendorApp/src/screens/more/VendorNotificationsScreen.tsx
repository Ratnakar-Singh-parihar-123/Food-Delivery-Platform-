import React, {useCallback, useEffect, useState} from 'react';
import {Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {vendorEngagementApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

export default function VendorNotificationsScreen() {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'all_customers' | 'all_riders'>('all_customers');
  const [discountType, setDiscountType] = useState<'none' | 'percentage' | 'fixed'>('none');
  const [discountValue, setDiscountValue] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [search, setSearch] = useState('');
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'all_customers' | 'all_riders'>('all');
  const [senderFilter, setSenderFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await vendorEngagementApi.notifications();
      setItems(result?.notifications || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load notifications');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {load();}, [load]);

  const send = async () => {
    if (!title.trim() || !message.trim()) {
      Alert.alert('Add a title and message', 'Both fields are required.');
      return;
    }
    const discount = Number(discountValue);
    if (discountType === 'percentage' && (!Number.isFinite(discount) || discount < 1 || discount > 100)) {
      Alert.alert('Invalid percentage', 'Enter a percentage from 1 to 100.');
      return;
    }
    if (discountType === 'fixed' && (!Number.isFinite(discount) || discount <= 0)) {
      Alert.alert('Invalid flat discount', 'Enter a flat discount greater than zero.');
      return;
    }
    setBusy(true);
    try {
      await vendorEngagementApi.sendNotification({
        title: title.trim(),
        message: message.trim(),
        audience,
        discountType,
        discountValue: discountType === 'none' ? 0 : discount,
        couponCode: discountType === 'none' ? '' : couponCode.trim().toUpperCase(),
      });
      setTitle('');
      setMessage('');
      setDiscountType('none');
      setDiscountValue('');
      setCouponCode('');
      Alert.alert('Notification sent', 'The server accepted the notification.');
      await load();
    } catch (err: any) {
      Alert.alert('Unable to send', err?.message || 'The server rejected this notification');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonForm} />
        <Skeleton style={styles.skeletonRow} />
      </View>
    );
  }
  if (error && !items.length) return <StateView title="Notifications unavailable" message={error} onAction={load} />;

  const filteredItems = items.filter(item => {
    const query = search.trim().toLowerCase();
    const senderName = item.sender?.name || item.senderName || '';
    const senderType = item.sender?.type || item.senderType || '';
    const matchesSearch = !query || `${item.title || ''} ${item.message || ''} ${senderName}`.toLowerCase().includes(query);
    const roles = item.audience?.roles || [];
    const target = item.audience?.type === 'vendor_customers'
      ? 'all_customers'
      : roles.includes('rider') ? 'all_riders' : '';
    return matchesSearch &&
      (audienceFilter === 'all' || target === audienceFilter) &&
      (!senderFilter || senderType === senderFilter) &&
      (!typeFilter || String(item.type || '') === typeFilter);
  });
  const senderOptions = Array.from(new Set(items.map(item => String(item.sender?.type || item.senderType || '')).filter(Boolean)));
  const typeOptions = Array.from(new Set(items.map(item => String(item.type || '')).filter(Boolean)));

  return (
    <View style={styles.page}>
      <ScreenHeader title="Notifications" subtitle="Send relevant updates and review notification history." icon="notifications-outline" />
      <Surface style={styles.form}>
        <SectionHeading title="Send an update" />
        <View style={styles.audiences}>
          {(['all_customers', 'all_riders'] as const).map(value => (
            <TouchableOpacity key={value} onPress={() => setAudience(value)} style={[styles.audience, audience === value && styles.audienceActive]}>
              <Text style={[styles.audienceText, audience === value && styles.audienceTextActive]}>{value === 'all_customers' ? 'All customers' : 'All riders'}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <AppInput value={title} onChangeText={setTitle} placeholder="Notification title" maxLength={100} containerStyle={styles.field} />
        <AppInput inputStyle={styles.message} value={message} onChangeText={setMessage} placeholder="Write a concise update" multiline maxLength={1000} containerStyle={styles.field} />
        <Text style={styles.offerLabel}>Optional offer</Text>
        <View style={styles.audiences}>
          {([
            {value: 'none', label: 'No discount'},
            {value: 'percentage', label: '% Off'},
            {value: 'fixed', label: 'Flat amount'},
          ] as const).map(option => (
            <TouchableOpacity key={option.value} onPress={() => setDiscountType(option.value)} style={[styles.audience, discountType === option.value && styles.audienceActive]}>
              <Text style={[styles.audienceText, discountType === option.value && styles.audienceTextActive]}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {discountType !== 'none' && (
          <>
            <AppInput value={discountValue} onChangeText={setDiscountValue} placeholder={discountType === 'percentage' ? 'Discount percentage (1–100)' : 'Discount amount (₹)'} keyboardType="decimal-pad" containerStyle={styles.field} />
            <AppInput value={couponCode} onChangeText={value => setCouponCode(value.toUpperCase())} placeholder="Coupon code (optional)" maxLength={30} autoCapitalize="characters" containerStyle={styles.field} />
          </>
        )}
        <AppButton title="Send notification" icon="paper-plane-outline" loading={busy} onPress={send} style={styles.send} />
        <Text style={styles.notice}>The server validates the audience and offer. This mobile form supports all customers and all riders; selecting individual customers is not exposed here.</Text>
      </Surface>
      <SectionHeading title="Notification history" style={styles.historyHeading} />
      <AppInput icon="search-outline" value={search} onChangeText={setSearch} placeholder="Search title or message" containerStyle={styles.field} />
      <View style={styles.audiences}>
        {([
          {value: 'all', label: 'All'},
          {value: 'all_customers', label: 'Customers'},
          {value: 'all_riders', label: 'Riders'},
        ] as const).map(option => (
          <TouchableOpacity key={option.value} onPress={() => setAudienceFilter(option.value)} style={[styles.audience, audienceFilter === option.value && styles.audienceActive]}>
            <Text style={[styles.audienceText, audienceFilter === option.value && styles.audienceTextActive]}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.audiences}>
        {[{value: '', label: 'Any sender'}, ...senderOptions.map(value => ({value, label: value}))].map(option => (
          <TouchableOpacity key={`sender-${option.value || 'all'}`} onPress={() => setSenderFilter(option.value)} style={[styles.audience, senderFilter === option.value && styles.audienceActive]}>
            <Text style={[styles.audienceText, senderFilter === option.value && styles.audienceTextActive]}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.audiences}>
        {[{value: '', label: 'Any type'}, ...typeOptions.map(value => ({value, label: value.replaceAll('_', ' ')}))].map(option => (
          <TouchableOpacity key={`type-${option.value || 'all'}`} onPress={() => setTypeFilter(option.value)} style={[styles.audience, typeFilter === option.value && styles.audienceActive]}>
            <Text style={[styles.audienceText, typeFilter === option.value && styles.audienceTextActive]}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <FlatList
        data={filteredItems}
        keyExtractor={(item, index) => String(item._id || index)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {setRefreshing(true); load();}} />}
        renderItem={({item}) => (
          <TouchableOpacity
            style={styles.historyRow}
            accessibilityRole="button"
            onPress={() => Alert.alert(item.title || 'Notification', [
              item.message || '',
              `Sender: ${item.sender?.name || item.senderName || 'Unavailable'} (${item.sender?.type || item.senderType || 'unknown'})`,
              `Type: ${item.type || 'unknown'}`,
              `Audience: ${item.audience?.type || item.audience || 'unavailable'}`,
              item.offer?.discountType && item.offer.discountType !== 'none'
                ? `Offer: ${item.offer.discountValue}${item.offer.discountType === 'percentage' ? '%' : ' ₹'}${item.offer.couponCode ? ` · ${item.offer.couponCode}` : ''}`
                : '',
              `Status: ${item.status || 'sent'}`,
              `Sent: ${item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Date unavailable'}`,
            ].filter(Boolean).join('\n'))}            >
            <View style={{flex: 1}}>
              <Text style={styles.historyTitle}>{item.title || 'Notification'}</Text>
              <Text style={styles.historyMessage} numberOfLines={2}>{item.message}</Text>
              <Text style={styles.historyMeta}>{item.audience?.type || item.audience || 'Audience unavailable'} · {item.sender?.type || item.senderType || 'Unknown sender'} · {item.type || 'Unknown type'}</Text>
            </View>
            <Text style={styles.status}>{item.status || 'sent'}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>{items.length ? 'No notifications match these filters.' : 'No notifications yet.'}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '75%'},
  skeletonForm: {height: 280, marginBottom: spacing.md, width: '100%'},
  skeletonRow: {height: 110, width: '100%'},
  form: {marginTop: spacing.sm, padding: spacing.md},
  historyHeading: {marginTop: spacing.lg},
  audiences: {flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm},
  audience: {borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  audienceActive: {backgroundColor: colors.brandSoft, borderColor: colors.brand},
  audienceText: {color: colors.textSecondary, fontSize: 11, fontWeight: '700'},
  audienceTextActive: {color: colors.brand},
  field: {marginBottom: spacing.sm},
  message: {minHeight: 90, paddingTop: spacing.sm, textAlignVertical: 'top'},
  offerLabel: {color: colors.text, fontWeight: '800', marginBottom: spacing.sm},
  send: {marginTop: spacing.xs},
  notice: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.sm},
  historyRow: {backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm, padding: spacing.md},
  historyTitle: {color: colors.text, fontWeight: '900'},
  historyMessage: {color: colors.textSecondary, lineHeight: 18, marginTop: spacing.xs},
  historyMeta: {color: colors.textSecondary, fontSize: 10, lineHeight: 15, marginTop: spacing.xs},
  status: {color: colors.success, fontSize: 10, fontWeight: '900', textTransform: 'capitalize'},
  empty: {color: colors.textSecondary, padding: spacing.lg, textAlign: 'center'},
});
