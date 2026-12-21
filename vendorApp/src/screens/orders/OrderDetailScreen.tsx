import React, {useCallback, useEffect, useState} from 'react';
import {Alert, Image, ScrollView, StyleSheet, Text, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {vendorOrdersApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {resolveOrderItemImage} from '../../utils/orderPresentation';
import {AppButton} from '../../components/ui/AppButton';
import {AppInput} from '../../components/ui/AppInput';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

const formatRoadDistance = (meters: unknown) => {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) {
    return null;
  }
  const km = (meters / 1000).toFixed(2).replace(/\.?0+$/, '');
  return `${km} km (${Math.round(meters).toLocaleString('en-IN')} m)`;
};

function OrderItemImage({uri}: {uri: string | null}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.itemImage, styles.imagePlaceholder]}>
        <Ionicons name="restaurant-outline" size={22} color={colors.textTertiary} />
      </View>
    );
  }
  return (
    <Image
      source={{uri}}
      style={styles.itemImage}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

export default function OrderDetailScreen({route, navigation}: any) {
  const {orderId} = route.params;
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actingAction, setActingAction] = useState<'accept' | 'reject' | 'status' | ''>('');
  const [error, setError] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const acting = Boolean(actingAction);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await vendorOrdersApi.detail(orderId);
      setOrder(result?.order || result);
    } catch (err: any) {
      setError(err?.message || 'Unable to load order');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {load();}, [load]);

  const act = async (action: 'accept' | 'reject' | 'status', status?: string) => {
    setActingAction(action);
    try {
      if (action === 'accept') await vendorOrdersApi.accept(orderId);
      if (action === 'reject') await vendorOrdersApi.reject(orderId, rejectionReason.trim());
      if (action === 'status' && status) await vendorOrdersApi.status(orderId, status);
      await load();
    } catch (err: any) {
      Alert.alert('Action failed', err?.message || 'The server rejected this action');
    } finally {
      setActingAction('');
    }
  };

  if (loading) {
    return (
      <ScrollView style={styles.page} contentContainerStyle={styles.loadingContent}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonCard} />
        <Skeleton style={styles.skeletonCard} />
      </ScrollView>
    );
  }
  if (error) return <StateView title="Order unavailable" message={error} onAction={load} />;
  if (!order) return <StateView title="Order not found" />;

  const status = order.status;
  const delivery = order.pricing?.delivery;
  const routeDistance = formatRoadDistance(delivery?.distanceMeters);
  return (
    <ScrollView style={styles.page}>
      <ScreenHeader
        title={`Order #${order.orderNumber || order._id?.slice(-6)}`}
        subtitle={order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Order details'}
        icon="receipt-outline"
        onBack={() => navigation.goBack()}
      />
      <Surface style={styles.statusCard}>
        <Text style={styles.statusLabel}>Current status</Text>
        <Text style={styles.statusValue}>{status?.replaceAll('_', ' ')}</Text>
      </Surface>
      <Surface style={styles.card}>
        <SectionHeading title="Customer" />
        <Text style={styles.line}>{order.customer?.firstName} {order.customer?.lastName}</Text>
        {!!order.customer?.phone && <Text style={styles.muted}>{order.customer.phone}</Text>}
      </Surface>
      <Surface style={styles.card}>
        <SectionHeading title="Items" subtitle={`${(order.items || []).length} line item${(order.items || []).length === 1 ? '' : 's'} in this order`} />
        {(order.items || []).map((item: any, index: number) => (
          <View key={item._id || index} style={styles.item}>
            <OrderItemImage uri={resolveOrderItemImage(item)} />
            <View style={styles.itemBody}>
              <Text style={styles.itemName}>{item.name || item.menuItem?.name}</Text>
              <Text style={styles.itemMeta}>Qty {item.quantity || 1} · ₹{Number(item.unitPrice || 0).toLocaleString('en-IN')} each</Text>
              {item.variant?.value ? <Text style={styles.itemMeta}>{item.variant.name}: {item.variant.value}</Text> : null}
              {!!item.addons?.length && <Text style={styles.itemMeta}>{item.addons.map((addon: any) => `${addon.quantity || 1}× ${addon.name}`).join(', ')}</Text>}
              {!!item.customMessage && <Text style={styles.instructions}>“{item.customMessage}”</Text>}
            </View>
            <Text style={styles.itemPrice}>₹{Number(item.totalPrice || 0).toLocaleString('en-IN')}</Text>
          </View>
        ))}
        {!!order.specialInstructions && <Text style={styles.instructions}>Instructions: {order.specialInstructions}</Text>}
      </Surface>
      {!!order.deliveryAddress && (
        <Surface style={styles.card}>
          <SectionHeading title="Delivery information" />
          <Text style={styles.line}>{order.deliveryAddress.name}</Text>
          <Text style={styles.muted}>{order.deliveryAddress.addressLine}{order.deliveryAddress.landmark ? `, ${order.deliveryAddress.landmark}` : ''}</Text>
          <Text style={styles.muted}>{[order.deliveryAddress.city, order.deliveryAddress.state, order.deliveryAddress.pincode].filter(Boolean).join(', ')}</Text>
          {!!order.deliveryAddress.phone && <Text style={styles.muted}>{order.deliveryAddress.phone}</Text>}
          {routeDistance ? (
            <Text style={styles.muted}>
              Actual road distance: {routeDistance}
            </Text>
          ) : null}
          {Number(delivery?.serviceArea?.radiusMeters) > 0 ? (
            <Text style={styles.muted}>
              Service-area coverage limit: {(Number(delivery.serviceArea.radiusMeters) / 1000).toFixed(1)} km
            </Text>
          ) : null}
        </Surface>
      )}
      <Surface style={styles.card}>
        <SectionHeading title="Payment" />
        <Text style={styles.line}>₹{Number(order.pricing?.grandTotal || 0).toLocaleString('en-IN')}</Text>
        <Text style={styles.muted}>Final payment and settlement status are determined by the server.</Text>
        <Text style={styles.muted}>
          Customer delivery fee: ₹{Number(order.pricing?.deliveryCharge || 0).toFixed(2)}
        </Text>
        {routeDistance ? (
          <Text style={styles.muted}>
            Fee calculation: base ₹{Number(delivery?.baseFee || 0).toFixed(2)} + distance ₹{Number(delivery?.additionalDistanceCharge || 0).toFixed(2)} · minimum ₹{Number(delivery?.minimumFee || 0).toFixed(2)}
          </Text>
        ) : null}
      </Surface>
      {status === 'placed' && (
        <>
          <AppInput
            value={rejectionReason}
            onChangeText={setRejectionReason}
            placeholder="Optional rejection reason"
            multiline
            inputStyle={styles.reasonInput}
            containerStyle={styles.reasonField}
          />
          <View style={styles.actions}>
            <AppButton title="Accept" icon="checkmark" variant="success" loading={actingAction === 'accept'} disabled={acting && actingAction !== 'accept'} onPress={() => act('accept')} style={styles.actionButton} />
            <AppButton title="Reject" icon="close" variant="danger" loading={actingAction === 'reject'} disabled={acting && actingAction !== 'reject'} onPress={() => act('reject')} style={styles.actionButton} />
          </View>
        </>
      )}
      {status === 'preparing' && (
        <AppButton title="Mark ready for pickup" icon="checkmark-circle-outline" loading={acting} onPress={() => act('status', 'ready_for_pickup')} style={styles.actionButton} />
      )}
      {(status === 'ready_for_pickup' || status === 'rider_assigned') && (
        <AppButton title="Confirm rider pickup" icon="bicycle-outline" loading={acting} onPress={() => act('status', 'picked_up')} style={styles.actionButton} />
      )}
      <View style={styles.bottomSpace} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  loadingContent: {paddingTop: spacing.md},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '70%'},
  skeletonCard: {height: 160, marginBottom: spacing.md, width: '100%'},
  statusCard: {backgroundColor: colors.brandSoft, borderColor: colors.brandSoft, marginBottom: spacing.sm},
  statusLabel: {color: colors.brand, fontSize: 11, fontWeight: '800'},
  statusValue: {color: colors.brandPressed, fontSize: 18, fontWeight: '900', marginTop: spacing.xxs, textTransform: 'capitalize'},
  card: {marginBottom: spacing.sm},
  line: {color: colors.text, fontWeight: '700'},
  muted: {color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginTop: spacing.xs},
  item: {alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.sm},
  itemImage: {backgroundColor: colors.surfaceMuted, borderRadius: radii.md, height: 64, width: 64},
  imagePlaceholder: {alignItems: 'center', justifyContent: 'center'},
  itemBody: {flex: 1, minWidth: 0},
  itemName: {color: colors.text, fontWeight: '800'},
  itemMeta: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: 3},
  itemPrice: {color: colors.text, fontSize: 12, fontWeight: '800'},
  instructions: {color: colors.warning, fontSize: 12, lineHeight: 18, marginTop: spacing.sm, fontStyle: 'italic'},
  reasonField: {marginTop: spacing.sm},
  reasonInput: {minHeight: 90, maxHeight: 130, textAlignVertical: 'top'},
  actions: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm},
  actionButton: {flex: 1},
  bottomSpace: {height: spacing.xxl},
});
