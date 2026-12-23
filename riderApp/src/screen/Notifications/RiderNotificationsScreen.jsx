import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { RiderCard, RiderPage, RiderPill, RiderScroll, RiderState } from '../../components/RiderUI';
import { getRiderNotifications } from '../../api/riderApi';
import { riderTheme as C } from '../../theme/riderTheme';

export default function RiderNotificationsScreen({ navigation }) {
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState([]);

  const loadNotifications = useCallback(async () => {
    try {
      setError('');
      const res = await getRiderNotifications();
      const list =
        res?.data?.notifications ||
        res?.notifications ||
        (Array.isArray(res?.data) ? res.data : []);
      setNotifications(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(
        err?.response?.data?.message || 'Unable to load notifications right now.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    loadNotifications();
  };

  return (
    <RiderPage
      navigation={navigation}
      title="Notifications"
      subtitle="Orders, payouts & announcements"
    >
      <RiderScroll
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.primary}
            colors={[C.primary]}
          />
        }
      >
        {loading ? (
          <RiderState
            icon="notifications-outline"
            title="Loading notifications..."
            subtitle="Fetching your latest delivery and payout updates."
          />
        ) : error ? (
          <RiderState
            icon="cloud-offline-outline"
            title="Couldn't load notifications"
            subtitle={error}
            actionLabel="Try again"
            onAction={loadNotifications}
          />
        ) : notifications.length === 0 ? (
          <RiderState
            icon="notifications-off-outline"
            title="All caught up"
            subtitle="New order alerts, payout settlements, and announcements will appear here."
          />
        ) : (
          <View style={styles.list}>
            {notifications.map((item, idx) => (
              <RiderCard key={item._id || item.id || idx} style={styles.card}>
                <View style={styles.row}>
                  <View style={styles.iconWrap}>
                    <Ionicons
                      name={item.type?.includes('payout') ? 'wallet-outline' : 'notifications-outline'}
                      size={20}
                      color={C.primary}
                    />
                  </View>
                  <View style={styles.copy}>
                    <Text style={styles.title}>{item.title || 'Update'}</Text>
                    {!!item.message && (
                      <Text style={styles.message}>{item.message}</Text>
                    )}
                    <View style={styles.meta}>
                      {!!item.type && (
                        <RiderPill label={item.type.replace(/_/g, ' ')} tone="info" />
                      )}
                      {!!item.createdAt && (
                        <Text style={styles.time}>
                          {new Date(item.createdAt).toLocaleString()}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>
              </RiderCard>
            ))}
          </View>
        )}
      </RiderScroll>
    </RiderPage>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 8 },
  card: { padding: 14 },
  row: { flexDirection: 'row', gap: 12 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1 },
  title: { color: C.title, fontSize: 15, fontWeight: '900' },
  message: { color: C.text, fontSize: 13, lineHeight: 19, marginTop: 4 },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },
  time: { color: C.muted, fontSize: 11, fontWeight: '600' },
});
