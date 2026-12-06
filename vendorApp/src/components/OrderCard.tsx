import React, {useState} from 'react';
import {Image, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {getOrderItemPreview, getVendorOrderCustomerName, resolveOrderItemImage} from '../utils/orderPresentation';
import {colors, radii, spacing} from '../theme/tokens';

function OrderThumbnail({uri}: {uri: string | null}) {
  const [failed, setFailed] = useState(false);

  if (!uri || failed) {
    return (
      <View style={styles.imagePlaceholder}>
        <Icon name="restaurant-outline" size={18} color={colors.textTertiary} />
      </View>
    );
  }
  return (
    <Image
      source={{uri}}
      style={styles.thumbnail}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

export default function OrderCard({
  order,
  onPress,
  isNew = false,
}: {
  order: any;
  onPress: () => void;
  isNew?: boolean;
}) {
  const {visibleItems, remainingCount, itemCount} = getOrderItemPreview(order.items || []);
  const statusTone =
    order.status === 'placed'
      ? {color: colors.warning, backgroundColor: colors.warningSoft}
      : order.status === 'preparing'
        ? {color: colors.info, backgroundColor: colors.infoSoft}
        : order.status === 'delivered'
          ? {color: colors.success, backgroundColor: colors.successSoft}
          : order.status === 'cancelled' || order.status === 'rejected'
            ? {color: colors.danger, backgroundColor: colors.dangerSoft}
            : {color: colors.textSecondary, backgroundColor: colors.surfaceMuted};

  return (
    <TouchableOpacity
      style={[styles.card, isNew && styles.newCard]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.orderNumber || ''}, ${getVendorOrderCustomerName(order)}, ${order.status}`}>
      <View style={styles.top}>
        <View style={styles.customerBlock}>
          <Text style={styles.customer} numberOfLines={1}>{getVendorOrderCustomerName(order)}</Text>
          <Text style={styles.orderId}>#{order.orderNumber || String(order._id || '').slice(-6)}</Text>
        </View>
        <View style={styles.amountBlock}>
          <Text style={styles.amount}>₹{Number(order.pricing?.grandTotal || 0).toLocaleString('en-IN')}</Text>
          <Text style={[styles.status, statusTone]}>{String(order.status || 'unknown').replaceAll('_', ' ')}</Text>
        </View>
      </View>
      <View style={styles.previewStrip}>
        {visibleItems.map((item, index) => (
          <OrderThumbnail
            key={`preview-${item.product || item.name}-${index}`}
            uri={resolveOrderItemImage(item)}
          />
        ))}
        {remainingCount > 0 ? (
          <View style={styles.moreThumbnail}>
            <Text style={styles.moreThumbnailText}>+{remainingCount}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.itemList}>
        {visibleItems.map((item, index) => {
          return (
            <View key={`${item.product || item.name}-${index}`} style={styles.itemRow}>
              <Text style={styles.quantity}>{item.quantity || 1}×</Text>
              <Text style={styles.itemName} numberOfLines={1}>{item.name || 'Menu item'}</Text>
            </View>
          );
        })}
        {remainingCount > 0 && (
          <Text style={styles.more}>
            +{remainingCount} more item{remainingCount === 1 ? '' : 's'}
          </Text>
        )}
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerMeta}>{itemCount} item{itemCount === 1 ? '' : 's'}</Text>
        <Text style={styles.footerMeta}>{order.createdAt ? new Date(order.createdAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) : 'Time unavailable'}</Text>
        {!!order.deliveryAddress?.city && <Text style={styles.address} numberOfLines={1}>{order.deliveryAddress.city}</Text>}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    elevation: 1,
    marginBottom: spacing.sm,
    padding: spacing.md,
    shadowColor: '#182230',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.035,
    shadowRadius: 10,
  },
  newCard: {borderColor: colors.brand, borderWidth: 1.5},
  top: {alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between'},
  customerBlock: {flex: 1, minWidth: 0},
  customer: {color: colors.text, fontSize: 15, fontWeight: '800'},
  orderId: {color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 3},
  amountBlock: {alignItems: 'flex-end', marginLeft: spacing.sm},
  amount: {color: colors.text, fontSize: 16, fontWeight: '900'},
  status: {
    borderRadius: radii.pill,
    fontSize: 10,
    fontWeight: '800',
    marginTop: spacing.xs,
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    textTransform: 'capitalize',
  },
  previewStrip: {alignItems: 'center', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md},
  itemList: {marginTop: spacing.sm, gap: spacing.xxs},
  itemRow: {alignItems: 'center', flexDirection: 'row', minHeight: 25},
  thumbnail: {backgroundColor: colors.surfaceMuted, borderRadius: radii.sm, height: 44, width: 44},
  imagePlaceholder: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.sm,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  moreThumbnail: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radii.sm,
    height: 44,
    justifyContent: 'center',
    minWidth: 44,
    paddingHorizontal: spacing.xs,
  },
  moreThumbnailText: {color: colors.brand, fontSize: 12, fontWeight: '800'},
  quantity: {color: colors.brand, fontSize: 12, fontWeight: '900', minWidth: 32, textAlign: 'left'},
  itemName: {color: colors.textSecondary, flex: 1, fontSize: 12, fontWeight: '600'},
  more: {color: colors.brand, fontSize: 11, fontWeight: '800', marginLeft: 32},
  footer: {
    alignItems: 'center',
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
  },
  footerMeta: {color: colors.textSecondary, fontSize: 11, fontWeight: '700'},
  address: {color: colors.textSecondary, fontSize: 11, marginLeft: 'auto', maxWidth: '40%'},
});
