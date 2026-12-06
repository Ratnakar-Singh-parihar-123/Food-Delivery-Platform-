import React, {useCallback, useEffect, useState} from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import RazorpayCheckout, {
  RazorpayPaymentError,
} from 'react-native-razorpay';
import {useAuth} from '../../auth/AuthContext';
import {vendorSubscriptionApi} from '../../api/vendorApi';
import StateView from '../common/StateView';
import {AppButton} from '../../components/ui/AppButton';
import {ScreenHeader} from '../../components/ui/ScreenHeader';
import {SectionHeading, Surface} from '../../components/ui/Surface';
import {Skeleton} from '../../components/ui/Skeleton';
import {colors, radii, spacing} from '../../theme/tokens';

type Subscription = {
  _id: string;
  featureKey: string;
  planType: string;
  amountPaise: number;
  validityDays: number;
  startsAt?: string | null;
  expiresAt?: string | null;
  status: string;
  payment?: {status?: string};
};

const money = (paise: number) =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

const label = (value: string) => value.replace(/_/g, ' ');

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString() : 'Not set';

const getPaymentError = (error: unknown): RazorpayPaymentError & {message?: string} => {
  if (typeof error !== 'object' || error === null) {
    return {};
  }
  const value = error as Record<string, unknown>;
  return {
    code: typeof value.code === 'number' ? value.code : undefined,
    description:
      typeof value.description === 'string' ? value.description : undefined,
    message: typeof value.message === 'string' ? value.message : undefined,
  };
};

export default function VendorSubscriptionsScreen() {
  const {vendor} = useAuth();
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payingId, setPayingId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await vendorSubscriptionApi.list();
      setSubscriptions(response?.subscriptions || []);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load feature subscriptions';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pay = async (subscription: Subscription) => {
    setPayingId(subscription._id);
    try {
      const order = await vendorSubscriptionApi.createPaymentOrder(
        subscription._id,
      );
      if (
        !order?.razorpayOrderId ||
        !order?.keyId ||
        !Number.isFinite(Number(order.amount))
      ) {
        throw new Error('The server returned incomplete payment details');
      }

      const result = await RazorpayCheckout.open({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: Number(order.amount),
        currency: order.currency || 'INR',
        name: 'FoodMitra',
        description: `${label(subscription.featureKey)} feature access`,
        prefill: {
          name: [vendor?.ownerFirstName, vendor?.ownerLastName]
            .filter(Boolean)
            .join(' '),
          email: vendor?.email || '',
          contact: vendor?.phone || '',
        },
        theme: {color: colors.brand},
      });

      await vendorSubscriptionApi.verifyPayment(subscription._id, {
        razorpayOrderId: result.razorpay_order_id,
        razorpayPaymentId: result.razorpay_payment_id,
        razorpaySignature: result.razorpay_signature,
      });
      await load();
      Alert.alert('Payment verified', 'Feature access has been activated.');
    } catch (paymentError) {
      const errorDetails = getPaymentError(paymentError);
      const cancelled =
        errorDetails.code === 2 ||
        /cancelled|closed/i.test(errorDetails.description || '');
      if (!cancelled) {
        const message =
          errorDetails.message ||
          errorDetails.description ||
          (paymentError instanceof Error ? paymentError.message : '') ||
          'Payment was not completed';
        Alert.alert(
          'Payment not confirmed',
          `${message}. Refresh the list to check the latest server status.`,
        );
        await load();
      }
    } finally {
      setPayingId('');
    }
  };

  if (loading) {
    return (
      <View style={styles.page}>
        <Skeleton style={styles.skeletonHeader} />
        <Skeleton style={styles.skeletonCard} />
        <Skeleton style={styles.skeletonCard} />
      </View>
    );
  }
  if (error && !subscriptions.length) {
    return (
      <StateView
        title="Feature plans unavailable"
        message={error}
        onAction={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  const active = subscriptions.filter(item => item.status === 'active');
  const inactive = subscriptions.filter(item => item.status !== 'active');

  return (
    <FlatList
      style={styles.page}
      contentContainerStyle={styles.content}
      data={inactive}
      keyExtractor={item => item._id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          tintColor={colors.brand}
        />
      }
      ListHeaderComponent={
        <View>
          <ScreenHeader title="Feature access & plans" subtitle="Review activations and payment status configured by FoodMitra Admin." icon="card-outline" />
          <SectionHeading title="Active features" style={styles.sectionHeading} />
          {active.length ? (
            active.map(item => (
              <Surface key={item._id} style={[styles.card, styles.activeCard]}>
                <View style={styles.cardHeading}>
                  <View style={styles.featureIcon}>
                    <Icon name="checkmark-circle" size={21} color={colors.success} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.feature}>{label(item.featureKey)}</Text>
                    <Text style={styles.meta}>
                      {label(item.planType)} · {money(item.amountPaise)} ·{' '}
                      {item.payment?.status || 'paid'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.validity}>
                  Valid through {formatDate(item.expiresAt)}
                </Text>
              </Surface>
            ))
          ) : (
            <Text style={styles.empty}>
              No active feature subscriptions. Contact Admin for feature access.
            </Text>
          )}
          <SectionHeading title="Plans and renewal history" style={styles.sectionHeading} />
        </View>
      }
      renderItem={({item}) => (
        <Surface style={styles.card}>
          <View style={styles.cardHeading}>
            <View style={styles.featureIcon}>
              <Icon name="ribbon-outline" size={20} color={colors.brand} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.feature}>{label(item.featureKey)}</Text>
              <Text style={styles.meta}>
                {label(item.planType)} · {item.validityDays} days ·{' '}
                {money(item.amountPaise)}
              </Text>
            </View>
            <Text style={styles.status}>{label(item.status)}</Text>
          </View>
          <Text style={styles.paymentMeta}>
            {item.startsAt
              ? `${formatDate(item.startsAt)} – ${formatDate(item.expiresAt)}`
              : 'Validity starts after successful payment'}
            {' · Payment: '}
            {label(item.payment?.status || 'not_required')}
          </Text>
          {item.status === 'pending_payment' ? (
            <AppButton
              title={payingId === item._id ? 'Waiting for payment' : 'Pay securely'}
              icon="lock-closed-outline"
              loading={payingId === item._id}
              disabled={Boolean(payingId) && payingId !== item._id}
              onPress={() => pay(item)}
              style={styles.payButton}
            />
          ) : null}
        </Surface>
      )}
      ListEmptyComponent={
        <Text style={styles.empty}>No pending or past subscription records.</Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  page: {backgroundColor: colors.canvas, flex: 1, padding: spacing.md},
  content: {flexGrow: 1, padding: spacing.md, paddingBottom: spacing.xxl},
  skeletonHeader: {height: 58, marginBottom: spacing.md, width: '80%'},
  skeletonCard: {height: 140, marginBottom: spacing.sm, width: '100%'},
  sectionHeading: {marginTop: spacing.md},
  card: {marginBottom: spacing.sm, padding: spacing.md},
  activeCard: {borderColor: colors.success},
  cardHeading: {alignItems: 'center', flexDirection: 'row', gap: spacing.sm},
  featureIcon: {
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radii.md,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  flex: {flex: 1, minWidth: 0},
  feature: {color: colors.text, fontSize: 14, fontWeight: '900', textTransform: 'capitalize'},
  meta: {color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: spacing.xs, textTransform: 'capitalize'},
  validity: {color: colors.text, fontSize: 12, marginTop: spacing.md},
  paymentMeta: {color: colors.textSecondary, fontSize: 11, lineHeight: 17, marginTop: spacing.md},
  status: {color: colors.warning, fontSize: 10, fontWeight: '800', textTransform: 'capitalize'},
  payButton: {marginTop: spacing.md},
  empty: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    overflow: 'hidden',
    padding: spacing.md,
    textAlign: 'center',
  },
});
