import AppText from './common/AppText';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import Ionicons from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOrderBadge } from '../context/OrderBadgeContext.jsx';
import { useAppTheme } from '../theme/ThemeContext';

// ------------------------------------------
// TAB CONFIGURATION

const TAB_CONFIG = {
  Home: { label: 'Home', activeIcon: 'home', inactiveIcon: 'home-outline' },
  Categories: {
    label: 'Explore',
    activeIcon: 'compass',
    inactiveIcon: 'compass-outline',
  },
  Explore: {
    label: 'Explore',
    activeIcon: 'compass',
    inactiveIcon: 'compass-outline',
  },
  Search: {
    label: 'Search',
    activeIcon: 'search',
    inactiveIcon: 'search-outline',
  },
  Orders: {
    label: 'Orders',
    activeIcon: 'receipt',
    inactiveIcon: 'receipt-outline',
  },
  Profile: {
    label: 'Profile',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
};

const PILL_WIDTH = 52;
const PILL_HEIGHT = 40;

// ------------------------------------------
// TAB ITEM
// ------------------------------------------

function TabItem({
  route,
  active,
  onPress,
  onLongPress,
  badge = 0,
  colors,
}) {
  const config = TAB_CONFIG[route.name];

  const pressScale = useRef(new Animated.Value(1)).current;
  const activeProgress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(activeProgress, {
      toValue: active ? 1 : 0,
      damping: 20,
      stiffness: 200,
      mass: 0.5,
      useNativeDriver: true,
    }).start();
  }, [active, activeProgress]);

  if (!config) return null;

  // Icon pop with overshoot on activation
  const iconScale = activeProgress.interpolate({
    inputRange: [0, 0.6, 1],
    outputRange: [1, 1.12, 1.08],
  });

  const iconTranslateY = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1.5],
  });

  const inactiveOpacity = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  const activeOpacity = activeProgress;

  const onPressIn = () => {
    Animated.spring(pressScale, {
      toValue: 0.9,
      damping: 15,
      stiffness: 340,
      useNativeDriver: true,
    }).start();
  };

  const onPressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      damping: 15,
      stiffness: 260,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${config.label} tab`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={styles.tabButton}
    >
      <Animated.View
        style={[styles.tabContent, { transform: [{ scale: pressScale }] }]}
      >
        <Animated.View
          style={[
            styles.iconStack,
            {
              transform: [{ scale: iconScale }, { translateY: iconTranslateY }],
            },
          ]}
        >
          <Animated.View
            style={[styles.inactiveIcon, { opacity: inactiveOpacity }]}
            pointerEvents="none"
          >
            <Ionicons
              name={config.inactiveIcon}
              size={21}
              color={colors.muted}
            />
          </Animated.View>

          <Animated.View style={{ opacity: activeOpacity }}>
            <Ionicons
              name={config.activeIcon}
              size={21}
              color={colors.primary}
            />
          </Animated.View>
        </Animated.View>

        {badge > 0 && (
          <View
            style={[
              styles.badge,
              {
                backgroundColor: colors.danger,
                borderColor: colors.surface,
              },
            ]}
          >
            <AppText style={styles.badgeText}>
              {badge > 9 ? '9+' : badge}
            </AppText>
          </View>
        )}

        <AppText
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[
            styles.label,
            {
              color: active ? colors.primary : colors.muted,
            },
            active ? styles.labelActive : styles.labelInactive,
          ]}
        >
          {config.label}
        </AppText>
      </Animated.View>
    </Pressable>
  );
}

// ------------------------------------------
// SLIDING GLASS PILL
// ------------------------------------------

function SlidingPill({ activeIndex, tabWidth, colors }) {
  const translateX = useRef(new Animated.Value(0)).current;
  const pillScale = useRef(new Animated.Value(1)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const initialized = useRef(false);
  const pillWidth = Math.max(0, Math.min(PILL_WIDTH, tabWidth - 8));

  useEffect(() => {
    if (tabWidth <= 0 || activeIndex < 0) return;

    const targetX = tabWidth * activeIndex + (tabWidth - pillWidth) / 2;

    if (!initialized.current) {
      translateX.setValue(targetX);
      pillOpacity.setValue(1);
      initialized.current = true;
      return;
    }

    // Smooth glide + micro squash-stretch
    Animated.parallel([
      Animated.spring(translateX, {
        toValue: targetX,
        damping: 24,
        stiffness: 180,
        mass: 0.55,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(pillScale, {
          toValue: 0.94,
          duration: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(pillScale, {
          toValue: 1,
          damping: 14,
          stiffness: 200,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(pillOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeIndex, pillWidth, tabWidth, translateX, pillScale, pillOpacity]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.slidingPill,
        {
          backgroundColor: colors.primaryLight,
          borderColor: colors.primaryBorder,
          opacity: pillOpacity,
          width: pillWidth,
          transform: [{ translateX }, { scale: pillScale }],
        },
      ]}
    />
  );
}

// ------------------------------------------
// MAIN TAB BAR
// ------------------------------------------

export default function BottomTabBar({ state, navigation }) {
  const insets = useSafeAreaInsets();

  const { badgeCount, fetchActiveOrdersCount } = useOrderBadge();
  const { colors } = useAppTheme();

  const [barWidth, setBarWidth] = useState(0);

  useEffect(() => {
    fetchActiveOrdersCount();
  }, [fetchActiveOrdersCount]);

  const routes = useMemo(() => {
    const findRoute = (...names) =>
      state.routes.find(r => names.includes(r.name));

    return {
      home: findRoute('Home'),
      explore: findRoute('Categories', 'Explore'),
      search: findRoute('Search'),
      orders: findRoute('Orders'),
      profile: findRoute('Profile'),
    };
  }, [state.routes]);

  const tabList = useMemo(
    () =>
      [
        { key: 'home', route: routes.home },
        { key: 'explore', route: routes.explore },
        { key: 'search', route: routes.search },
        { key: 'orders', route: routes.orders },
        { key: 'profile', route: routes.profile },
      ].filter(t => t.route),
    [routes],
  );

  const activeIndex = useMemo(() => {
    const currentKey = state.routes[state.index]?.key;
    return tabList.findIndex(t => t.route.key === currentKey);
  }, [tabList, state]);

  const tabWidth = tabList.length ? barWidth / tabList.length : 0;

  const handlePress = route => {
    if (!route) return;

    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    });

    if (
      state.routes[state.index]?.key !== route.key &&
      !event.defaultPrevented
    ) {
      navigation.navigate(route.name);
    }
  };

  const handleLongPress = route => {
    if (!route) return;
    navigation.emit({ type: 'tabLongPress', target: route.key });
  };

  return (
    <View
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, 12),
          backgroundColor: colors.surface,
          shadowColor: colors.shadowColor,
        },
      ]}
    >
      <View
        style={[
          styles.barSurface,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.navContent}>
          <View
            style={styles.navInner}
            onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
          >
            {activeIndex >= 0 && tabWidth > 0 && (
              <SlidingPill
                activeIndex={activeIndex}
                tabWidth={tabWidth}
                colors={colors}
              />
            )}

            {tabList.map(({ key, route }) => (
              <TabItem
                key={key}
                route={route}
                active={state.routes[state.index]?.key === route.key}
                onPress={() => handlePress(route)}
                onLongPress={() => handleLongPress(route)}
                badge={key === 'orders' ? badgeCount : 0}
                colors={colors}
              />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

// ------------------------------------------
// STYLES
// ------------------------------------------

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
    borderRadius: 24,
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 12,
    elevation: 6,
  },

  barSurface: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },

  navContent: {
    height: 68,
    paddingHorizontal: 6,
  },

  navInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
  },

  slidingPill: {
    position: 'absolute',
    top: 14,
    left: 0,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },

  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },

  tabContent: {
    width: '100%',
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },

  iconStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactiveIcon: {
    position: 'absolute',
  },

  label: {
    fontSize: 10,
    marginTop: 4,
    letterSpacing: 0.15,
  },
  labelActive: {
    fontWeight: '800',
  },
  labelInactive: {
    fontWeight: '500',
  },

  badge: {
    position: 'absolute',
    top: 4,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  badgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
  },
});
