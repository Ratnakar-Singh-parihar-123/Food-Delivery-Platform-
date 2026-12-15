import React from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {StyleSheet, View} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {useAuth} from '../auth/AuthContext';
import LoginScreen from '../screens/auth/LoginScreen';
import PasswordRecoveryScreen from '../screens/auth/PasswordRecoveryScreen';
import VendorRegistrationScreen from '../screens/auth/VendorRegistrationScreen';
import RegistrationVerificationScreen from '../screens/auth/RegistrationVerificationScreen';
import VendorRegistrationStatusScreen from '../screens/auth/VendorRegistrationStatusScreen';
import DashboardScreen from '../screens/dashboard/DashboardScreen';
import OrdersScreen from '../screens/orders/OrdersScreen';
import OrderDetailScreen from '../screens/orders/OrderDetailScreen';
import MenuScreen from '../screens/menu/MenuScreen';
import MenuEditScreen from '../screens/menu/MenuEditScreen';
import CategoryManagementScreen from '../screens/menu/CategoryManagementScreen';
import ImportScreen from '../screens/import/ImportScreen';
import ImportDetailScreen from '../screens/import/ImportDetailScreen';
import BookingsScreen from '../screens/bookings/BookingsScreen';
import EarningsScreen from '../screens/earnings/EarningsScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import VendorGalleryScreen from '../screens/profile/VendorGalleryScreen';
import MoreScreen from '../screens/more/MoreScreen';
import VendorCustomersScreen from '../screens/more/VendorCustomersScreen';
import VendorNotificationsScreen from '../screens/more/VendorNotificationsScreen';
import VendorSubscriptionsScreen from '../screens/more/VendorSubscriptionsScreen';
import PopularItemsScreen from '../screens/more/PopularItemsScreen';
import BakeryProductsScreen from '../screens/more/BakeryProductsScreen';
import HotelRoomsScreen from '../screens/bookings/HotelRoomsScreen';
import EventBookingsScreen from '../screens/bookings/EventBookingsScreen';
import TableScheduleScreen from '../screens/bookings/TableScheduleScreen';
import LoadingScreen from '../screens/common/LoadingScreen';
import {colors, radii, spacing} from '../theme/tokens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    elevation: 14,
    height: 72,
    paddingBottom: 7,
    paddingTop: 5,
    shadowColor: '#182230',
    shadowOffset: {width: 0, height: -3},
    shadowOpacity: 0.06,
    shadowRadius: 10,
  },
  tabItem: {paddingHorizontal: spacing.xxs},
  tabLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  tabIcon: {
    alignItems: 'center',
    borderRadius: radii.md,
    height: 31,
    justifyContent: 'center',
    width: 48,
  },
  tabIconFocused: {backgroundColor: colors.brandSoft},
});

function TabIcon({
  name,
  color,
  size,
  focused,
}: {
  name: string;
  color: string;
  size: number;
  focused: boolean;
}) {
  const icons: Record<string, string> = {
    Home: focused ? 'home' : 'home-outline',
    Orders: focused ? 'receipt' : 'receipt-outline',
    Menu: focused ? 'fast-food' : 'fast-food-outline',
    Bookings: focused ? 'calendar' : 'calendar-outline',
    More: focused ? 'grid' : 'grid-outline',
  };
  return (
    <View style={[styles.tabIcon, focused && styles.tabIconFocused]}>
      <Icon name={icons[name] || 'ellipse-outline'} size={size} color={color} />
    </View>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({route}) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: styles.tabItem,
        tabBarIcon: ({color, size, focused}) => (
          <TabIcon
            name={route.name}
            color={color}
            size={size}
            focused={focused}
          />
        ),
      })}>
      <Tab.Screen name="Home" component={DashboardScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen name="Menu" component={MenuScreen} />
      <Tab.Screen name="Bookings" component={BookingsScreen} />
      <Tab.Screen name="More" component={MoreScreen} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const {loading, token, vendor} = useAuth();
  if (loading) return <LoadingScreen />;

  return (
    <Stack.Navigator screenOptions={{headerShown: false}}>
      {token && vendor?.approvalStatus === 'approved' ? (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="Earnings" component={EarningsScreen} />
          <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
          <Stack.Screen name="MenuEdit" component={MenuEditScreen} />
          <Stack.Screen name="CategoryManagement" component={CategoryManagementScreen} />
          <Stack.Screen name="MenuImport" component={ImportScreen} />
          <Stack.Screen name="MenuImportDetail" component={ImportDetailScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="VendorGallery" component={VendorGalleryScreen} />
          <Stack.Screen name="VendorCustomers" component={VendorCustomersScreen} />
          <Stack.Screen name="VendorNotifications" component={VendorNotificationsScreen} />
          <Stack.Screen name="VendorSubscriptions" component={VendorSubscriptionsScreen} />
          <Stack.Screen name="PopularItems" component={PopularItemsScreen} />
          <Stack.Screen name="BakeryProducts" component={BakeryProductsScreen} />
          <Stack.Screen name="HotelRooms" component={HotelRoomsScreen} />
          <Stack.Screen name="EventBookings" component={EventBookingsScreen} />
          <Stack.Screen name="TableSchedule" component={TableScheduleScreen} />
        </>
      ) : token ? (
        <Stack.Screen name="RegistrationStatus" component={VendorRegistrationStatusScreen} />
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="PasswordRecovery" component={PasswordRecoveryScreen} />
          <Stack.Screen name="VendorRegistration" component={VendorRegistrationScreen} />
          <Stack.Screen name="RegistrationVerification" component={RegistrationVerificationScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}
