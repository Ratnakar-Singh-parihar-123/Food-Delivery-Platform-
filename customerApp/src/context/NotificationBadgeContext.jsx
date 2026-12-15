import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { getCustomerNotifications } from '../api/notificationsApi';
import { useFeedback } from './FeedbackContext';
import { socket } from '../services/socket';
import {
  getCustomerToken,
  subscribeToCustomerSession,
} from '../utils/authStorage';
import { normalizeCustomerNotification } from '../utils/notificationUtils';
import {
  initializeCustomerMessaging,
  refreshCustomerPushTokenRegistration,
} from '../services/firebaseMessaging';

const NotificationBadgeContext = createContext(null);
const NOTIFICATION_PAGE_SIZE = 100;

const getNotificationPayload = response => response?.data || response;

export function NotificationBadgeProvider({ children }) {
  const { showInfo } = useFeedback();
  const [unreadCount, setUnreadCount] = useState(0);
  const unreadIds = useRef(new Set());
  const liveUnreadNotifications = useRef(new Map());
  const requestSequence = useRef(0);

  const refreshUnreadCount = useCallback(async () => {
    const requestId = ++requestSequence.current;

    try {
      const token = await getCustomerToken();
      if (!token) {
        if (requestId === requestSequence.current) {
          unreadIds.current = new Set();
          liveUnreadNotifications.current.clear();
          setUnreadCount(0);
        }
        return;
      }

      const firstResponse = await getCustomerNotifications({
        page: 1,
        limit: NOTIFICATION_PAGE_SIZE,
      });
      const firstPayload = getNotificationPayload(firstResponse);
      if (!Array.isArray(firstPayload?.notifications)) {
        throw new Error('Notifications response did not contain a list.');
      }

      const totalPages = Math.max(
        1,
        Number(firstPayload.pagination?.pages) ||
          Math.ceil(
            Number(firstPayload.pagination?.total || firstPayload.notifications.length) /
              NOTIFICATION_PAGE_SIZE,
          ),
      );
      const remainingPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) =>
          getCustomerNotifications({
            page: index + 2,
            limit: NOTIFICATION_PAGE_SIZE,
          }),
        ),
      );

      if (requestId !== requestSequence.current) return;

      const pages = [
        firstPayload.notifications,
        ...remainingPages.map(response => {
          const payload = getNotificationPayload(response);
          if (!Array.isArray(payload?.notifications)) {
            throw new Error('Notifications response did not contain a list.');
          }
          return payload.notifications;
        }),
      ];
      const nextUnreadIds = new Set();

      pages.flat().forEach(value => {
        const notification = normalizeCustomerNotification(value);
        if (notification && !notification.isRead) {
          nextUnreadIds.add(notification._id);
        }
      });
      liveUnreadNotifications.current.forEach(notification => {
        nextUnreadIds.add(notification._id);
      });

      unreadIds.current = nextUnreadIds;
      setUnreadCount(nextUnreadIds.size);
    } catch (error) {
      if (requestId === requestSequence.current) {
        console.warn('Unable to refresh unread notification count:', error);
      }
    }
  }, []);

  const markNotificationRead = useCallback(notificationId => {
    if (!notificationId) return;
    const id = String(notificationId);
    liveUnreadNotifications.current.delete(id);
    if (!unreadIds.current.delete(id)) return;
    setUnreadCount(unreadIds.current.size);
  }, []);

  const markNotificationsRead = useCallback(notificationIds => {
    if (!Array.isArray(notificationIds)) return;
    notificationIds.forEach(notificationId => {
      const id = String(notificationId || '');
      if (!id) return;
      liveUnreadNotifications.current.delete(id);
      unreadIds.current.delete(id);
    });
    setUnreadCount(unreadIds.current.size);
  }, []);

  useEffect(() => {
    let activeSessionToken = null;
    let messagingCleanup = null;
    let sessionSequence = 0;
    const syncMessagingSession = async token => {
      if (token === activeSessionToken) return;
      activeSessionToken = token;
      const currentSequence = ++sessionSequence;
      messagingCleanup?.();
      messagingCleanup = null;
      if (!token) return;
      try {
        const cleanup = await initializeCustomerMessaging(remoteMessage => {
          refreshUnreadCount();
          const title = remoteMessage?.notification?.title;
          const message = remoteMessage?.notification?.body;
          if (title || message) showInfo(title || 'FoodMitra', message || '');
        });
        if (currentSequence === sessionSequence) {
          messagingCleanup = cleanup;
        } else {
          cleanup();
        }
      } catch (error) {
        console.warn(
          'Customer push notifications are unavailable:',
          error?.code ||
            (error?.message
              ? `${error?.name || 'Error'}: ${String(error.message).slice(0, 120)}`
              : error?.name || 'unknown error'),
        );
      }
    };
    const handleNewNotification = payload => {
      const notification = normalizeCustomerNotification(payload);
      if (!notification) {
        console.warn('Ignored malformed live customer notification.');
        return;
      }

      const normalized = { ...notification, isRead: false };
      liveUnreadNotifications.current.set(normalized._id, normalized);
      unreadIds.current.add(normalized._id);
      setUnreadCount(unreadIds.current.size);
    };
    const handleSocketConnect = () => {
      refreshUnreadCount();
    };
    const handleAppStateChange = state => {
      if (state === 'active') {
        refreshUnreadCount();
        refreshCustomerPushTokenRegistration().catch(error => {
          console.warn(
            'Unable to refresh customer push registration:',
            error?.code || error?.name || 'unknown error',
          );
        });
      }
    };
    const unsubscribeSession = subscribeToCustomerSession(syncMessagingSession);

    socket.on('notification:new', handleNewNotification);
    socket.on('connect', handleSocketConnect);
    const appStateSubscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );
    getCustomerToken().then(syncMessagingSession).catch(error => {
      console.warn(
        'Unable to check customer messaging session:',
        error?.message || 'storage error',
      );
    });
    refreshUnreadCount();

    return () => {
      requestSequence.current += 1;
      sessionSequence += 1;
      messagingCleanup?.();
      unsubscribeSession();
      socket.off('notification:new', handleNewNotification);
      socket.off('connect', handleSocketConnect);
      appStateSubscription.remove();
    };
  }, [refreshUnreadCount, showInfo]);

  const value = useMemo(
    () => ({
      unreadCount,
      refreshUnreadCount,
      markNotificationRead,
      markNotificationsRead,
    }),
    [
      unreadCount,
      refreshUnreadCount,
      markNotificationRead,
      markNotificationsRead,
    ],
  );

  return (
    <NotificationBadgeContext.Provider value={value}>
      {children}
    </NotificationBadgeContext.Provider>
  );
}

export function useNotificationBadge() {
  const context = useContext(NotificationBadgeContext);
  if (!context) {
    throw new Error(
      'useNotificationBadge must be used within NotificationBadgeProvider.',
    );
  }
  return context;
}
