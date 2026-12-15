import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo } from 'react-native';

const FeedbackContext = createContext(null);

const DEFAULT_DURATIONS = {
  success: 2600,
  info: 2800,
  warning: 3400,
  error: 4200,
  loading: 0,
};

const DEDUPE_WINDOW_MS = 1600;
const MAX_VISIBLE_TOASTS = 2;

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const recentKeysRef = useRef(new Map());
  const counterRef = useRef(0);

  const clearTimer = useCallback(id => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    id => {
      if (!id) return;
      clearTimer(id);
      setToasts(current => current.filter(item => item.id !== id));
    },
    [clearTimer],
  );

  const clearToasts = useCallback(() => {
    timersRef.current.forEach(timer => clearTimeout(timer));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(timer => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const scheduleAutoDismiss = useCallback(
    (id, duration) => {
      clearTimer(id);
      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }
    },
    [clearTimer, dismissToast],
  );

  const showToast = useCallback(
    ({
      id: providedId,
      type = 'info',
      title = '',
      message = '',
      duration,
      action = null,
      dedupeKey,
      icon,
    } = {}) => {
      const normalizedType = ['success', 'error', 'warning', 'info', 'loading'].includes(
        type,
      )
        ? type
        : 'info';
      const resolvedTitle = String(title || '').trim();
      const resolvedMessage = String(message || '').trim();
      if (!resolvedTitle && !resolvedMessage) return null;

      const resolvedDuration =
        typeof duration === 'number'
          ? duration
          : DEFAULT_DURATIONS[normalizedType] ?? 2800;

      const now = Date.now();
      const key =
        dedupeKey || `${normalizedType}:${resolvedTitle}:${resolvedMessage}`;

      if (!providedId && normalizedType !== 'loading') {
        const recent = recentKeysRef.current.get(key);
        if (recent && now - recent.timestamp < DEDUPE_WINDOW_MS) {
          scheduleAutoDismiss(recent.id, resolvedDuration);
          return recent.id;
        }
      }

      const id = providedId || `toast_${now}_${++counterRef.current}`;
      const nextToast = {
        id,
        type: normalizedType,
        title: resolvedTitle,
        message: resolvedMessage,
        action,
        icon,
        createdAt: now,
      };

      recentKeysRef.current.set(key, { id, timestamp: now });
      if (recentKeysRef.current.size > 30) {
        for (const [entryKey, entryValue] of recentKeysRef.current.entries()) {
          if (now - entryValue.timestamp > DEDUPE_WINDOW_MS * 2) {
            recentKeysRef.current.delete(entryKey);
          }
        }
      }

      setToasts(current => {
        const exists = current.some(item => item.id === id);
        if (exists) {
          return current.map(item => (item.id === id ? nextToast : item));
        }
        const trimmed = current.slice(-(MAX_VISIBLE_TOASTS - 1));
        return [...trimmed, nextToast];
      });

      scheduleAutoDismiss(id, resolvedDuration);

      if (normalizedType !== 'loading' && AccessibilityInfo?.announceForAccessibility) {
        const announcement = resolvedMessage
          ? `${resolvedTitle}. ${resolvedMessage}`
          : resolvedTitle;
        AccessibilityInfo.announceForAccessibility(announcement);
      }

      return id;
    },
    [scheduleAutoDismiss],
  );

  const showSuccess = useCallback(
    (title, message = '', options = {}) =>
      showToast({ type: 'success', title, message, ...options }),
    [showToast],
  );

  const showError = useCallback(
    (title, message = '', options = {}) =>
      showToast({ type: 'error', title, message, ...options }),
    [showToast],
  );

  const showWarning = useCallback(
    (title, message = '', options = {}) =>
      showToast({ type: 'warning', title, message, ...options }),
    [showToast],
  );

  const showInfo = useCallback(
    (title, message = '', options = {}) =>
      showToast({ type: 'info', title, message, ...options }),
    [showToast],
  );

  const showLoading = useCallback(
    (title, message = '', options = {}) =>
      showToast({ type: 'loading', title, message, duration: 0, ...options }),
    [showToast],
  );

  const value = useMemo(
    () => ({
      toasts,
      showToast,
      showSuccess,
      showError,
      showWarning,
      showInfo,
      showLoading,
      dismissToast,
      clearToasts,
    }),
    [
      toasts,
      showToast,
      showSuccess,
      showError,
      showWarning,
      showInfo,
      showLoading,
      dismissToast,
      clearToasts,
    ],
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
    </FeedbackContext.Provider>
  );
}

const NOOP_FN = () => null;
const NOOP_VOID = () => {};
const NOOP_FEEDBACK = {
  toasts: [],
  showToast: NOOP_FN,
  showSuccess: NOOP_FN,
  showError: NOOP_FN,
  showWarning: NOOP_FN,
  showInfo: NOOP_FN,
  showLoading: NOOP_FN,
  dismissToast: NOOP_VOID,
  clearToasts: NOOP_VOID,
};

export function useFeedback() {
  const context = useContext(FeedbackContext);
  return context || NOOP_FEEDBACK;
}
