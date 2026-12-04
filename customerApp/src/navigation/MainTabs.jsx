import React from 'react';

import { StyleSheet, View } from 'react-native';

import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import CustomerHomeScreen from '../screens/CustomerHomeScreen';
import SearchScreen from '../screens/SearchScreen';
import OrdersScreen from '../screens/OrdersScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import FloatingCartBar from '../screens/FloatingCartBar';
import AllCategoriesScreen from '../screens/Category/AllCategoriesScreen';

import BottomTabBar from '../components/BottomTabBar';

const Tab = createBottomTabNavigator();
const renderTabBar = props => <BottomTabBar {...props} />;

export default function MainTabs() {
  return (
    <View style={styles.container}>
      <Tab.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerShown: false,
          lazy: true,
        }}
        tabBar={renderTabBar}
      >
        <Tab.Screen name="Home" component={CustomerHomeScreen} />
        <Tab.Screen name="Search" component={SearchScreen} />
        <Tab.Screen name="Orders" component={OrdersScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
        <Tab.Screen name="Categories" component={AllCategoriesScreen} />
      </Tab.Navigator>
      <FloatingCartBar />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
