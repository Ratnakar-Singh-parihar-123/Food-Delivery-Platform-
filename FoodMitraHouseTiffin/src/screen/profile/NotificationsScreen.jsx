import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';
import { connectTiffinHouseSocket } from '../../api/tiffinHouseSocket';

const formatDate = value =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Date(value).toLocaleString()
    : 'Date unavailable';

const NotificationsScreen = ({ navigation }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updating, setUpdating] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const response = await tiffinHouseApi.getNotifications();
      setNotifications(response.data?.data || []);
    } catch (error) {
      Alert.alert('Notifications unavailable', error.message || 'Unable to load notifications');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    let active = true;
    let currentSocket;
    const handleNotification = () => {
      if (active) loadNotifications();
    };

    connectTiffinHouseSocket()
      .then(socket => {
        if (!active || !socket) return;
        currentSocket = socket;
        socket.on('notification:new', handleNotification);
      })
      .catch(error => {
        if (active) {
          Alert.alert('Live notifications unavailable', error.message || 'Socket connection failed');
        }
      });

    return () => {
      active = false;
      currentSocket?.off('notification:new', handleNotification);
    };
  }, [loadNotifications]);

  const markAsRead = async notification => {
    if (notification.isRead || updating) return;
    setUpdating(true);
    try {
      await tiffinHouseApi.markNotificationRead(notification._id);
      setNotifications(current =>
        current.map(item =>
          item._id === notification._id ? { ...item, isRead: true } : item,
        ),
      );
    } catch (error) {
      Alert.alert('Could not update notification', error.message || 'Please try again');
    } finally {
      setUpdating(false);
    }
  };

  const markAllAsRead = async () => {
    if (updating || !notifications.some(item => !item.isRead)) return;
    setUpdating(true);
    try {
      await tiffinHouseApi.markAllNotificationsRead();
      setNotifications(current => current.map(item => ({ ...item, isRead: true })));
    } catch (error) {
      Alert.alert('Could not update notifications', error.message || 'Please try again');
    } finally {
      setUpdating(false);
    }
  };

  const renderItem = ({ item }) => (
    <Pressable
      style={[styles.notifCard, item.isRead && styles.readCard]}
      onPress={() => markAsRead(item)}
      disabled={updating}
    >
      <View style={styles.notifContent}>
        <Text style={styles.notifTitle}>{item.title}</Text>
        <Text style={styles.notifMessage}>{item.message}</Text>
        <Text style={styles.notifTime}>{formatDate(item.createdAt)}</Text>
      </View>
      {!item.isRead && <View style={styles.unreadDot} />}
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.title} />
        </Pressable>
        <Text style={styles.headerTitle}>Notifications</Text>
        <Pressable onPress={markAllAsRead} disabled={updating}>
          <Text style={styles.markAllText}>Mark all</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => item._id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.emptyText}>No notifications</Text>}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadNotifications();
              }}
              colors={[COLORS.primary]}
            />
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: COLORS.title },
  markAllText: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  listContent: { paddingHorizontal: 16, paddingBottom: 20, flexGrow: 1 },
  notifCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  readCard: { opacity: 0.6 },
  notifContent: { flex: 1 },
  notifTitle: { fontSize: 15, fontWeight: '700', color: COLORS.title },
  notifMessage: { fontSize: 13, color: COLORS.text, marginTop: 2 },
  notifTime: { fontSize: 11, color: COLORS.muted, marginTop: 4 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary, marginLeft: 8 },
  emptyText: { textAlign: 'center', marginTop: 40, color: COLORS.muted },
  loader: { flex: 1, marginTop: 40 },
});

export default NotificationsScreen;
