import React, { useRef, useEffect, useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  View,
  StyleSheet,
  Platform,
  Animated,
  Text,
  Pressable,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import RiderHomeScreen from '../screen/home/RiderHomeScreen';
import RiderOrdersScreen from '../screen/Orders/RiderOrdersScreen';
import RiderEarningsScreen from '../screen/Earnings/RiderEarningsScreen';
import RiderProfileScreen from '../screen/Profile/RiderProfileScreen';
import { riderTheme } from '../theme/riderTheme';

const Tab = createBottomTabNavigator();

const COLORS = {
  primary: riderTheme.primary,
  primaryDark: riderTheme.primaryDark,
  primaryLight: riderTheme.primarySoft,
  title: riderTheme.title,
  muted: riderTheme.muted,
  white: riderTheme.surface || '#FFFFFF',
  badgeBg: riderTheme.danger || '#EF4444',
};

const TAB_CONFIG = {
  Home: {
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
    label: 'Home',
  },
  Orders: {
    activeIcon: 'bicycle',
    inactiveIcon: 'bicycle-outline',
    label: 'Orders',
  },
  Earnings: {
    activeIcon: 'wallet',
    inactiveIcon: 'wallet-outline',
    label: 'Earnings',
  },
  Profile: {
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
    label: 'Profile',
  },
};

const HORIZONTAL_PADDING = 8;

function AnimatedTabButton({ route, isFocused, navigation, badge }) {
  const pressScale = useRef(new Animated.Value(1)).current;
  const activeAnim = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(activeAnim, {
      toValue: isFocused ? 1 : 0,
      friction: 7,
      tension: 90,
      useNativeDriver: true,
    }).start();
  }, [isFocused, activeAnim]);

  const handlePressIn = () => {
    Animated.spring(pressScale, {
      toValue: 0.9,
      friction: 6,
      tension: 180,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      friction: 5,
      tension: 140,
      useNativeDriver: true,
    }).start();
  };

  const onPress = () => {
    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    });
    if (!isFocused && !event.defaultPrevented) {
      navigation.navigate(route.name);
    }
  };

  const config = TAB_CONFIG[route.name] || {
    activeIcon: 'ellipse',
    inactiveIcon: 'ellipse-outline',
    label: route.name,
  };

  const iconTranslateY = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1],
  });

  const iconScale = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.08],
  });

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.tabButton}
      android_ripple={{ color: 'transparent' }}
    >
      <Animated.View
        style={[styles.tabInner, { transform: [{ scale: pressScale }] }]}
      >
        <Animated.View
          style={[
            styles.iconBox,
            {
              transform: [{ translateY: iconTranslateY }, { scale: iconScale }],
            },
          ]}
        >
          <Ionicons
            name={isFocused ? config.activeIcon : config.inactiveIcon}
            size={isFocused ? 20 : 22}
            color={isFocused ? '#FFFFFF' : COLORS.muted}
          />

          {/* Notification Badge */}
          {badge !== undefined && badge !== null && badge > 0 && (
            <View
              style={[styles.badgeContainer, isFocused && styles.badgeOnActive]}
            >
              <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
            </View>
          )}
        </Animated.View>

        <Text
          numberOfLines={1}
          style={[
            styles.labelText,
            isFocused ? styles.activeLabelText : styles.inactiveLabelText,
          ]}
        >
          {config.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const CustomTabBar = ({ state, descriptors, navigation }) => {
  const [barWidth, setBarWidth] = useState(0);
  const slideX = useRef(new Animated.Value(0)).current;

  const tabCount = state.routes.length;
  const innerWidth = Math.max(barWidth - HORIZONTAL_PADDING * 2, 0);
  const tabWidth = tabCount > 0 ? innerWidth / tabCount : 0;

  useEffect(() => {
    if (tabWidth === 0) return;

    Animated.spring(slideX, {
      toValue: state.index * tabWidth,
      damping: 18,
      stiffness: 180,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [state.index, tabWidth, slideX]);

  return (
    <View
      style={styles.tabContainer}
      onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
    >
      {/* ── SMOOTH SLIDING GRADIENT PILL ── */}
      {tabWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingPillWrapper,
            {
              width: tabWidth - 8,
              left: HORIZONTAL_PADDING + 4,
              transform: [{ translateX: slideX }],
            },
          ]}
        >
          <LinearGradient
            colors={[COLORS.primary, COLORS.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.slidingPillGradient}
          />
        </Animated.View>
      )}

      {/* ── TAB BUTTONS ── */}
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const { options } = descriptors[route.key];

        return (
          <AnimatedTabButton
            key={route.key}
            route={route}
            isFocused={isFocused}
            navigation={navigation}
            badge={options.tabBarBadge}
          />
        );
      })}
    </View>
  );
};

export default function RiderTabs() {
  return (
    <Tab.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen name="Home" component={RiderHomeScreen} />
      <Tab.Screen
        name="Orders"
        component={RiderOrdersScreen}
        // Live order count dikhane ke liye uncomment karein:
        // options={{ tabBarBadge: 3 }}
      />
      <Tab.Screen name="Earnings" component={RiderEarningsScreen} />
      <Tab.Screen name="Profile" component={RiderProfileScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabContainer: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 16,
    left: 16,
    right: 16,
    height: 68,
    backgroundColor: COLORS.white,
    borderRadius: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.12,
        shadowRadius: 24,
      },
      android: {
        elevation: 12,
      },
    }),
  },

  /* Sliding Gradient Background Pill */
  slidingPillWrapper: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    borderRadius: 26,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  slidingPillGradient: {
    flex: 1,
    borderRadius: 26,
  },

  /* Tab Button */
  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Labels */
  labelText: {
    fontSize: 10.5,
    letterSpacing: 0.2,
  },
  activeLabelText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  inactiveLabelText: {
    color: COLORS.muted,
    fontWeight: '600',
  },

  /* Notification Badge */
  badgeContainer: {
    position: 'absolute',
    top: -5,
    right: -10,
    backgroundColor: COLORS.badgeBg,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    elevation: 4,
  },
  badgeOnActive: {
    backgroundColor: '#FFFFFF',
    borderColor: COLORS.primary,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
});
