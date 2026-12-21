import AppText from './common/AppText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOrderBadge } from '../context/OrderBadgeContext.jsx';
import { useAppTheme } from '../theme/ThemeContext';

// ------------------------------------------
// TAB CONFIGURATION
// ------------------------------------------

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

const BAR_HEIGHT = 64;
const PILL_HEIGHT = 48;
const MAX_PILL_WIDTH = 68;

// ------------------------------------------
// TAB ITEM
// ------------------------------------------

function TabItem({ route, active, onPress, onLongPress, badge = 0, colors }) {
  const config = TAB_CONFIG[route.name];

  const pressScale = useRef(new Animated.Value(1)).current;
  const activeProgress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(activeProgress, {
      toValue: active ? 1 : 0,
      damping: 20,
      stiffness: 260,
      mass: 0.48,
      useNativeDriver: true,
    }).start();
  }, [active, activeProgress]);

  if (!config) return null;

  const iconScale = activeProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.16, 1.06],
  });

  const iconTranslateY = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, -1.5],
  });

  const inactiveOpacity = activeProgress.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [1, 0.2, 0],
  });

  const activeOpacity = activeProgress.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 0.6, 1],
  });

  const labelTranslateY = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, -0.5],
  });

  const labelOpacity = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.68, 1],
  });

  const handlePressIn = () => {
    Animated.spring(pressScale, {
      toValue: 0.86,
      damping: 16,
      stiffness: 420,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      damping: 14,
      stiffness: 260,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        badge > 0
          ? `${config.label} tab, ${badge} active`
          : `${config.label} tab`
      }
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.tabButton}
    >
      <Animated.View
        style={[styles.tabContent, { transform: [{ scale: pressScale }] }]}
      >
        <View style={styles.iconWrapper}>
          <Animated.View
            style={[
              styles.iconStack,
              {
                transform: [
                  { scale: iconScale },
                  { translateY: iconTranslateY },
                ],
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

          {badge > 0 ? (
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
          ) : null}
        </View>

        <Animated.View
          style={{
            opacity: labelOpacity,
            transform: [{ translateY: labelTranslateY }],
          }}
        >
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
      </Animated.View>
    </Pressable>
  );
}

// ------------------------------------------
// SLIDING LIQUID PILL + TOP INDICATOR
// ------------------------------------------

function SlidingPill({ activeIndex, tabWidth, colors }) {
  const translateX = useRef(new Animated.Value(0)).current;
  const pillScaleX = useRef(new Animated.Value(1)).current;
  const pillScaleY = useRef(new Animated.Value(1)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const lastIndex = useRef(activeIndex);
  const initialized = useRef(false);

  const pillWidth = Math.max(0, Math.min(MAX_PILL_WIDTH, tabWidth - 8));

  useEffect(() => {
    if (tabWidth <= 0 || activeIndex < 0) return;

    const targetX = tabWidth * activeIndex + (tabWidth - pillWidth) / 2;

    if (!initialized.current) {
      translateX.setValue(targetX);
      pillOpacity.setValue(1);
      lastIndex.current = activeIndex;
      initialized.current = true;
      return;
    }

    const distance = Math.abs(activeIndex - lastIndex.current);
    lastIndex.current = activeIndex;

    // Distance-aware liquid stretch: bigger jump = smoother elastic stretch
    const stretchX = Math.min(1 + distance * 0.06, 1.24);
    const squashY = Math.max(1 - distance * 0.03, 0.9);

    Animated.parallel([
      Animated.spring(translateX, {
        toValue: targetX,
        damping: 21,
        stiffness: 200,
        mass: 0.52,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pillScaleX, {
            toValue: stretchX,
            duration: 100,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(pillScaleY, {
            toValue: squashY,
            duration: 100,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.spring(pillScaleX, {
            toValue: 1,
            damping: 14,
            stiffness: 230,
            useNativeDriver: true,
          }),
          Animated.spring(pillScaleY, {
            toValue: 1,
            damping: 14,
            stiffness: 230,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();
  }, [
    activeIndex,
    pillWidth,
    tabWidth,
    translateX,
    pillScaleX,
    pillScaleY,
    pillOpacity,
  ]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.slidingPillContainer,
        {
          width: pillWidth,
          opacity: pillOpacity,
          transform: [
            { translateX },
            { scaleX: pillScaleX },
            { scaleY: pillScaleY },
          ],
        },
      ]}
    >
      <View
        style={[
          styles.slidingPill,
          {
            backgroundColor: colors.primaryLight,
            borderColor: colors.primaryBorder,
          },
        ]}
      />
      <View
        style={[styles.topIndicator, { backgroundColor: colors.primary }]}
      />
    </Animated.View>
  );
}

// ------------------------------------------
// MAIN TAB BAR
// ------------------------------------------

export default function BottomTabBar({ state, navigation }) {
  const insets = useSafeAreaInsets();
  const { badgeCount, fetchActiveOrdersCount } = useOrderBadge();
  const { colors, isDark } = useAppTheme();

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
          shadowColor: isDark ? '#000000' : colors.shadowColor,
          shadowOpacity: isDark ? 0.38 : 0.11,
        },
      ]}
    >
      <View
        style={[
          styles.barSurface,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderLight || colors.border,
          },
        ]}
      >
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
    borderRadius: 28,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    elevation: 12,
  },

  barSurface: {
    height: BAR_HEIGHT,
    borderRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 6,
    overflow: 'hidden',
  },

  navInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
  },

  slidingPillContainer: {
    position: 'absolute',
    top: (BAR_HEIGHT - PILL_HEIGHT) / 2,
    left: 0,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },

  slidingPill: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },

  topIndicator: {
    position: 'absolute',
    top: -8,
    width: 20,
    height: 3.5,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },

  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },

  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconWrapper: {
    position: 'relative',
    width: 28,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginTop: 2,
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
    top: -3,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },

  badgeText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '800',
    includeFontPadding: false,
  },
});
