import AppText from '../../components/common/AppText';
import React, { useCallback, useMemo, useRef, useState } from 'react';

import { ActivityIndicator, Animated, FlatList, Modal, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, View, useWindowDimensions } from "react-native";

import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import Ionicons from '@react-native-vector-icons/ionicons';

import ScreenHeader from '../../components/ScreenHeader';
import { SkeletonBox } from '../../components/common/SkeletonBox';

import {
  getCustomerNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../../api/notificationsApi';
import { socket } from '../../services/socket';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import { normalizeCustomerNotification } from '../../utils/notificationUtils';
import { useNotificationBadge } from '../../context/NotificationBadgeContext';

const PAGE_SIZE = 20;

const getTypeConfig = (type, COLORS) => ({
  general: {
    icon: 'notifications-outline',
    label: 'General',
    color: COLORS.info,
    background: COLORS.infoLight,
  },
  promotion: {
    icon: 'megaphone-outline',
    label: 'Promotion',
    color: COLORS.primary,
    background: COLORS.primaryLight,
  },
  offer: {
    icon: 'pricetag-outline',
    label: 'Offer',
    color: COLORS.success,
    background: COLORS.successLight,
  },
  system: {
    icon: 'settings-outline',
    label: 'System',
    color: COLORS.info,
    background: COLORS.infoLight,
  },
  warning: {
    icon: 'warning-outline',
    label: 'Important',
    color: COLORS.danger,
    background: COLORS.dangerLight,
  },
}[type] || {
  icon: 'notifications-outline',
  label: 'General',
  color: COLORS.info,
  background: COLORS.infoLight,
});

const getPriorityConfig = (priority, COLORS) => ({
  low: { label: 'Low', color: COLORS.muted },
  normal: { label: 'Normal', color: COLORS.info },
  high: { label: 'High', color: COLORS.primary },
  urgent: { label: 'Urgent', color: COLORS.danger },
}[priority] || { label: 'Normal', color: COLORS.info });

const formatNotificationDate = date => {
  if (!date) return '';

  const notificationDate = new Date(date);

  if (Number.isNaN(notificationDate.getTime())) {
    return '';
  }

  const now = new Date();
  const diff = now.getTime() - notificationDate.getTime();

  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;

  return notificationDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getDiscountText = offer => {
  if (!offer) return '';

  const { discountType, discountValue } = offer;

  if (!discountValue || discountType === 'none') return '';

  if (discountType === 'percentage') return `${discountValue}% OFF`;
  if (discountType === 'flat') return `₹${discountValue} OFF`;

  return '';
};

export default function NotificationsScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const { height: screenHeight } = useWindowDimensions();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(
    () => createStyles(COLORS, screenHeight),
    [COLORS, screenHeight],
  );
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const { markNotificationRead, markNotificationsRead } =
    useNotificationBadge();

  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const requestSequence = useRef(0);
  const pageOneLoading = useRef(false);
  const loadingMoreRef = useRef(false);
  const liveNotifications = useRef(new Map());

  const fetchNotifications = useCallback(async (requestedPage = 1) => {
    if (requestedPage > 1 && (pageOneLoading.current || loadingMoreRef.current)) {
      return;
    }
    const requestId = ++requestSequence.current;
    if (requestedPage === 1) {
      pageOneLoading.current = true;
      loadingMoreRef.current = false;
      setLoadingMore(false);
      setError('');
    } else {
      loadingMoreRef.current = true;
      setLoadingMore(true);
    }
    try {
      const response = await getCustomerNotifications({
        page: requestedPage,
        limit: PAGE_SIZE,
      });
      if (requestId !== requestSequence.current) return;

      const responseNotifications = response?.data?.notifications;
      if (!Array.isArray(responseNotifications)) {
        throw new Error('Notifications response did not contain a list.');
      }

      const notificationData = responseNotifications
        .map(normalizeCustomerNotification)
        .filter(Boolean);
      if (notificationData.length !== responseNotifications.length) {
        console.warn('Ignored malformed customer notification records.');
        setError('Some notifications could not be displayed. Refresh to retry.');
      }

      setNotifications(previous => {
        const unique =
          requestedPage === 1
            ? new Map(liveNotifications.current)
            : new Map(previous.map(item => [item._id, item]));
        notificationData.forEach(item => unique.set(item._id, item));
        return [...unique.values()].sort(
          (left, right) => {
            const rightTime = Date.parse(right.createdAt || '');
            const leftTime = Date.parse(left.createdAt || '');
            return (
              (Number.isFinite(rightTime) ? rightTime : 0) -
              (Number.isFinite(leftTime) ? leftTime : 0)
            );
          },
        );
      });

      const pagination = response?.data?.pagination;
      const totalPages =
        pagination?.pages ??
        Math.ceil((pagination?.total ?? notificationData.length) / PAGE_SIZE);
      setPage(requestedPage);
      setHasMore(requestedPage < totalPages);
    } catch (fetchError) {
      console.error('Get customer notifications error:', fetchError);
      if (requestId === requestSequence.current) {
        setError(
          fetchError?.response?.data?.message ||
            fetchError.message ||
            'Unable to load notifications. Check your connection and retry.',
        );
      }
    } finally {
      if (requestId === requestSequence.current) {
        if (requestedPage === 1) {
          pageOneLoading.current = false;
          setLoading(false);
          setRefreshing(false);
        } else {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        }
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const handleNewNotification = payload => {
        const notification = normalizeCustomerNotification(payload);
        if (!notification) {
          console.warn('Ignored malformed live customer notification.');
          setError('A live notification could not be displayed. Refresh to retry.');
          return;
        }

        const normalized = { ...notification, isRead: false };
        liveNotifications.current.set(normalized._id, normalized);
        setNotifications(previous => [
          normalized,
          ...previous.filter(item => item._id !== normalized._id),
        ]);
      };

      socket.on('notification:new', handleNewNotification);
      fetchNotifications();
      return () => {
        requestSequence.current += 1;
        socket.off('notification:new', handleNewNotification);
      };
    }, [fetchNotifications]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    fetchNotifications(1);
  };

  const loadMore = () => {
    if (
      !hasMore ||
      loadingMore ||
      loading ||
      refreshing ||
      pageOneLoading.current ||
      loadingMoreRef.current
    ) {
      return;
    }
    fetchNotifications(page + 1);
  };

  const unreadCount = notifications.filter(item => !item.isRead).length;

  const openNotification = async notification => {
    setSelectedNotification(notification);
    setModalVisible(true);

    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start();

    if (!notification.isRead) {
      try {
        await markNotificationAsRead(notification._id);

        setNotifications(previous =>
          previous.map(item =>
            item._id === notification._id ? { ...item, isRead: true } : item,
          ),
        );
        markNotificationRead(notification._id);
        liveNotifications.current.delete(notification._id);

        setSelectedNotification(previous =>
          previous ? { ...previous, isRead: true } : previous,
        );
      } catch (markReadError) {
        console.log(
          'Mark notification read error:',
          markReadError?.response?.data || markReadError,
        );
      }
    }
  };

  const closeNotification = () => {
    Animated.timing(slideAnim, {
      toValue: screenHeight,
      duration: 250,
      useNativeDriver: true,
    }).start(() => {
      setModalVisible(false);
      setSelectedNotification(null);
    });
  };

  const handleMarkAllRead = async () => {
    const unreadNotifications = notifications.filter(item => !item.isRead);

    if (!unreadNotifications.length) return;

    const ids = unreadNotifications.map(item => item._id).filter(Boolean);

    try {
      await markAllNotificationsAsRead(ids);

      setNotifications(previous =>
        previous.map(item => ({ ...item, isRead: true })),
      );
      markNotificationsRead(ids);
      liveNotifications.current.clear();
    } catch (markAllReadError) {
      console.log(
        'Mark all notifications read error:',
        markAllReadError?.response?.data || markAllReadError,
      );
    }
  };

  const renderNotification = ({ item }) => {
    const typeConfig = getTypeConfig(item.type, COLORS);
    const discountText = getDiscountText(item.offer);

    return (
      <Pressable
        onPress={() => openNotification(item)}
        style={({ pressed }) => [
          styles.card,
          !item.isRead && styles.cardUnread,
          pressed && styles.cardPressed,
        ]}
      >
        <View style={styles.iconWrap}>
          <View
            style={[styles.iconBox, { backgroundColor: typeConfig.background }]}
          >
            <Ionicons
              name={typeConfig.icon}
              size={20}
              color={typeConfig.color}
            />
          </View>

          {!item.isRead && <View style={styles.unreadDot} />}
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <AppText
              numberOfLines={1}
              style={[styles.cardTitle, !item.isRead && styles.cardTitleUnread]}
            >
              {item.title || 'Notification'}
            </AppText>

            <AppText style={styles.cardTime}>
              {formatNotificationDate(item.createdAt)}
            </AppText>
          </View>

          <AppText numberOfLines={2} style={styles.cardMessage}>
            {item.message || ''}
          </AppText>

          <View style={styles.cardBottomRow}>
            <View
              style={[
                styles.typePill,
                { backgroundColor: typeConfig.background },
              ]}
            >
              <AppText style={[styles.typePillText, { color: typeConfig.color }]}>
                {typeConfig.label}
              </AppText>
            </View>

            {discountText ? (
              <View style={styles.offerPill}>
                <Ionicons
                  name="pricetag"
                  size={11}
                  color={COLORS.primaryDark}
                />
                <AppText style={styles.offerPillText}>{discountText}</AppText>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  const renderEmpty = () => {
    if (loading) return null;

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIcon}>
          <Ionicons
            name="notifications-off-outline"
            size={40}
            color={COLORS.primary}
          />
        </View>

        <AppText style={styles.emptyTitle}>
          {error ? 'Notifications unavailable' : 'No notifications yet'}
        </AppText>

        <AppText style={styles.emptyMessage}>
          {error ||
            'Admin and restaurant updates will appear here when available.'}
        </AppText>
        {error ? (
          <Pressable onPress={handleRefresh} style={styles.retryButton}>
            <AppText style={styles.retryButtonText}>Try again</AppText>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const selectedTypeConfig = getTypeConfig(selectedNotification?.type, COLORS);
  const selectedPriorityConfig = getPriorityConfig(
    selectedNotification?.priority,
    COLORS,
  );
  const selectedDiscountText = getDiscountText(selectedNotification?.offer);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="Notifications"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}`
            : "You're all caught up"
        }
      />

      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.headerIcon}>
            <Ionicons name="notifications" size={16} color={COLORS.primary} />
          </View>
          <AppText style={styles.headerTitle}>Your Updates</AppText>
        </View>

        {unreadCount > 0 && (
          <Pressable
            onPress={handleMarkAllRead}
            style={({ pressed }) => [
              styles.markAllButton,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons
              name="checkmark-done"
              size={15}
              color={COLORS.primaryDark}
            />
            <AppText style={styles.markAllText}>
              {hasMore ? 'Mark loaded read' : 'Mark all read'}
            </AppText>
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={{ padding: 16, gap: 12 }}>
          {[0, 1, 2, 3].map(item => (
            <SkeletonBox key={item} height={88} radius={16} />
          ))}
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item, index) => item?._id || `notification-${index}`}
          renderItem={renderNotification}
          contentContainerStyle={[
            styles.listContent,
            notifications.length === 0 && styles.emptyListContent,
          ]}
          showsVerticalScrollIndicator={false}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListHeaderComponent={
            error && notifications.length > 0 ? (
              <Pressable onPress={handleRefresh} style={styles.inlineError}>
                <AppText style={styles.inlineErrorText}>
                  {error} Tap to retry.
                </AppText>
              </Pressable>
            ) : null
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={styles.listFooter}
                color={COLORS.primary}
              />
            ) : null
          }
          ListEmptyComponent={renderEmpty}
        />
      )}

      <Modal
        visible={modalVisible}
        transparent
        animationType="none"
        onRequestClose={closeNotification}
      >
        <View style={styles.modalRoot}>
          <Pressable style={styles.modalBackdrop} onPress={closeNotification} />

          <Animated.View
            style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]}
          >
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View
                style={[
                  styles.sheetIconBox,
                  { backgroundColor: selectedTypeConfig.background },
                ]}
              >
                <Ionicons
                  name={selectedTypeConfig.icon}
                  size={19}
                  color={selectedTypeConfig.color}
                />
              </View>

              <View style={styles.sheetHeaderText}>
                <AppText style={styles.sheetTitle}>Notification Details</AppText>
                <AppText style={styles.sheetSubtitle}>
                  {formatNotificationDate(selectedNotification?.createdAt)}
                </AppText>
              </View>

              <Pressable
                onPress={closeNotification}
                style={styles.sheetClose}
                hitSlop={8}
              >
                <Ionicons name="close" size={19} color={COLORS.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.detailContent}
            >
              {selectedNotification ? (
                <>
                  <View
                    style={[
                      styles.detailBadge,
                      { backgroundColor: selectedTypeConfig.background },
                    ]}
                  >
                    <Ionicons
                      name={selectedTypeConfig.icon}
                      size={14}
                      color={selectedTypeConfig.color}
                    />
                    <AppText
                      style={[
                        styles.detailBadgeText,
                        { color: selectedTypeConfig.color },
                      ]}
                    >
                      {selectedTypeConfig.label}
                    </AppText>
                  </View>

                  <AppText style={styles.detailTitle}>
                    {selectedNotification.title || 'Notification'}
                  </AppText>

                  <AppText style={styles.detailMessage}>
                    {selectedNotification.message || 'No message available.'}
                  </AppText>

                  <View style={styles.infoCard}>
                    <View style={styles.infoRow}>
                      <AppText style={styles.infoLabel}>Priority</AppText>
                      <View
                        style={[
                          styles.priorityPill,
                          {
                            backgroundColor: `${selectedPriorityConfig.color}15`,
                          },
                        ]}
                      >
                        <AppText
                          style={[
                            styles.priorityPillText,
                            { color: selectedPriorityConfig.color },
                          ]}
                        >
                          {selectedPriorityConfig.label}
                        </AppText>
                      </View>
                    </View>

                    <View style={styles.infoDivider} />

                    <View style={styles.infoRow}>
                      <AppText style={styles.infoLabel}>Status</AppText>
                      <View style={styles.readStatus}>
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={COLORS.green}
                        />
                        <AppText style={styles.readStatusText}>Read</AppText>
                      </View>
                    </View>

                    <View style={styles.infoDivider} />

                    <View style={styles.infoRow}>
                      <AppText style={styles.infoLabel}>Received</AppText>
                      <AppText style={styles.infoValue}>
                        {selectedNotification.createdAt
                          ? new Date(
                              selectedNotification.createdAt,
                            ).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </AppText>
                    </View>
                  </View>

                  {selectedDiscountText ? (
                    <View style={styles.offerCard}>
                      <View style={styles.offerIconBox}>
                        <Ionicons
                          name="pricetag"
                          size={20}
                          color={COLORS.primary}
                        />
                      </View>

                      <View style={styles.offerBody}>
                        <AppText style={styles.offerTitle}>Special Offer</AppText>
                        <AppText style={styles.offerDiscount}>
                          {selectedDiscountText}
                        </AppText>

                        {selectedNotification.offer?.couponCode ? (
                          <View style={styles.couponBox}>
                            <AppText style={styles.couponLabel}>COUPON</AppText>
                            <AppText style={styles.couponCode}>
                              {selectedNotification.offer.couponCode}
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  ) : null}

                  {selectedNotification.action?.label ? (
                    <View style={styles.actionCard}>
                      <View style={styles.actionIconBox}>
                        <Ionicons
                          name="arrow-forward-circle"
                          size={22}
                          color={COLORS.primary}
                        />
                      </View>

                      <View style={styles.actionBody}>
                        <AppText style={styles.actionTitle}>Available Action</AppText>
                        <AppText style={styles.actionLabel}>
                          {selectedNotification.action.label}
                        </AppText>
                      </View>
                    </View>
                  ) : null}
                </>
              ) : null}
            </ScrollView>

            <View style={styles.sheetFooter}>
              <Pressable
                onPress={closeNotification}
                style={({ pressed }) => [
                  styles.doneButton,
                  pressed && styles.doneButtonPressed,
                ]}
              >
                <AppText style={styles.doneButtonText}>Done</AppText>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (COLORS, screenHeight) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  /* ---------- Header row ---------- */
  headerRow: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  headerIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: COLORS.lightOrange,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.text,
  },

  markAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: COLORS.lightOrange,
  },

  markAllText: {
    marginLeft: 5,
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },

  /* ---------- List ---------- */
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 30,
  },
  listFooter: {
    marginVertical: 18,
  },
  inlineError: {
    padding: 12,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: COLORS.dangerLight,
  },
  inlineErrorText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '600',
  },

  emptyListContent: {
    flexGrow: 1,
  },

  /* ---------- Card ---------- */
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 21,
    padding: 16,
    marginBottom: 13,

    shadowColor: COLORS.shadowColor,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.045,
    shadowRadius: 12,
    elevation: 2,
  },

  cardUnread: {
    backgroundColor: COLORS.unreadBg,
    borderColor: COLORS.unreadBorder,
  },

  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },

  iconWrap: {
    position: 'relative',
    marginRight: 12,
  },

  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },

  unreadDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.white,
  },

  cardBody: {
    flex: 1,
    minWidth: 0,
  },

  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  cardTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.text,
  },

  cardTitleUnread: {
    fontWeight: '900',
  },

  cardTime: {
    marginLeft: 8,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },

  cardMessage: {
    marginTop: 5,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.secondaryText,
  },

  cardBottomRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },

  typePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },

  typePillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  offerPill: {
    marginLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },

  offerPillText: {
    marginLeft: 4,
    fontSize: 10,
    fontWeight: '900',
    color: COLORS.primaryDark,
  },

  /* ---------- Loading / Empty ---------- */
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: COLORS.secondaryText,
  },

  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },

  emptyIcon: {
    width: 84,
    height: 84,
    borderRadius: 28,
    backgroundColor: COLORS.lightOrange,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },

  emptyMessage: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    color: COLORS.secondaryText,
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
  },
  retryButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },

  /* ---------- Modal ---------- */
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },

  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.scrim,
  },

  sheet: {
    height: screenHeight * 0.88,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
  },

  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 4,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 6,
  },

  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  sheetIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  sheetHeaderText: {
    flex: 1,
  },

  sheetTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: COLORS.text,
  },

  sheetSubtitle: {
    marginTop: 2,
    fontSize: 11,
    color: COLORS.muted,
  },

  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: COLORS.softGray,
    alignItems: 'center',
    justifyContent: 'center',
  },

  detailContent: {
    padding: 18,
    paddingBottom: 28,
  },

  detailBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 12,
  },

  detailBadgeText: {
    marginLeft: 5,
    fontSize: 11,
    fontWeight: '800',
  },

  detailTitle: {
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '900',
    color: COLORS.text,
  },

  detailMessage: {
    marginTop: 10,
    fontSize: 14.5,
    lineHeight: 22,
    color: COLORS.secondaryText,
  },

  infoCard: {
    marginTop: 18,
    backgroundColor: COLORS.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 15,
  },

  infoRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  infoLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.secondaryText,
  },

  infoValue: {
    maxWidth: '65%',
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'right',
  },

  infoDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  priorityPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },

  priorityPillText: {
    fontSize: 11,
    fontWeight: '800',
  },

  readStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  readStatusText: {
    marginLeft: 5,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.green,
  },

  offerCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 18,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    flexDirection: 'row',
  },

  offerIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  offerBody: {
    flex: 1,
  },

  offerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondaryText,
  },

  offerDiscount: {
    marginTop: 2,
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.primaryDark,
  },

  couponBox: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.white,
  },

  couponLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.muted,
    marginRight: 7,
  },

  couponCode: {
    fontSize: 11,
    fontWeight: '900',
    color: COLORS.text,
    letterSpacing: 0.5,
  },

  actionCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
  },

  actionIconBox: {
    marginRight: 12,
  },

  actionBody: {
    flex: 1,
  },

  actionTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },

  actionLabel: {
    marginTop: 3,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },

  sheetFooter: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 22,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.white,
  },

  doneButton: {
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  doneButtonPressed: {
    backgroundColor: COLORS.primaryDark,
  },

  doneButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.onPrimary,
  },
});
