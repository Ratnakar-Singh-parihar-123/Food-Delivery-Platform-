import React, { useState } from 'react';
import { RefreshControl, Pressable, View, Text } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { RiderPage, RiderScroll, RiderState, RiderCard } from '../../components/RiderUI';
import { riderTheme as C } from '../../theme/riderTheme';

export default function RiderNotificationsScreen({ navigation }) {
  const [refreshing, setRefreshing] = useState(false);
  const [notifications] = useState([]);

  const refresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  };

  return (
    <RiderPage navigation={navigation} title="Notifications" subtitle="Orders and account alerts">
      <RiderScroll refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />}>
        {notifications.length ? notifications.map(() => null) : (
          <RiderState
            icon="notifications-outline"
            title="You're all caught up"
            subtitle="New delivery, earnings and verification updates will appear here."
          />
        )}
        <RiderCard style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="settings-outline" size={22} color={C.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.title, fontSize: 14, fontWeight: '900' }}>Notification preferences</Text>
              <Text style={{ color: C.muted, fontSize: 12, marginTop: 3 }}>Manage delivery alerts and sounds.</Text>
            </View>
            <Pressable onPress={() => navigation.navigate('RiderSettings')} accessibilityRole="button">
              <Ionicons name="chevron-forward" size={20} color={C.muted} />
            </Pressable>
          </View>
        </RiderCard>
      </RiderScroll>
    </RiderPage>
  );
}
