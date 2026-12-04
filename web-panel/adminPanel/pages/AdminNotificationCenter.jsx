import { useCallback, useEffect, useState } from "react";
import { Bell, Check, LoaderCircle, RefreshCw } from "lucide-react";
import {
  getAdminNotificationInbox,
  markAdminNotificationReadApi,
  markAdminNotificationsReadApi,
} from "../../src/api/adminApi";
import { socket } from "../../src/socket/socket";
import {
  AdminPageHeader,
  AdminSurface,
  AdminEmptyState,
  AdminErrorBanner,
  fmBtnPrimary,
  fmBtnSecondary,
} from "../components/ui/AdminUI";

export default function AdminNotificationCenter() {
  const [notifications, setNotifications] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    try {
      const response = await getAdminNotificationInbox({ page, limit: 20 });
      setError("");
      setNotifications(response?.data?.notifications || []);
      setPagination(
        response?.data?.pagination || { page: 1, pages: 1, total: 0 },
      );
    } catch (loadError) {
      setError(
        loadError?.response?.data?.message ||
          "Unable to load notifications. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    socket.on("notification:new", loadNotifications);
    socket.on("notification:read", loadNotifications);
    socket.on("notification:read-all", loadNotifications);
    return () => {
      socket.off("notification:new", loadNotifications);
      socket.off("notification:read", loadNotifications);
      socket.off("notification:read-all", loadNotifications);
    };
  }, [loadNotifications]);

  const markRead = async (notificationId) => {
    try {
      setActionLoading(String(notificationId));
      await markAdminNotificationReadApi(notificationId);
      setNotifications((current) =>
        current.map((notification) =>
          String(notification._id) === String(notificationId)
            ? { ...notification, isRead: true }
            : notification,
        ),
      );
    } catch (actionError) {
      setError(
        actionError?.response?.data?.message ||
          "Unable to mark the notification as read.",
      );
    } finally {
      setActionLoading("");
    }
  };

  const markAllRead = async () => {
    try {
      setActionLoading("all");
      await markAdminNotificationsReadApi();
      setNotifications((current) =>
        current.map((notification) => ({ ...notification, isRead: true })),
      );
    } catch (actionError) {
      setError(
        actionError?.response?.data?.message ||
          "Unable to mark notifications as read.",
      );
    } finally {
      setActionLoading("");
    }
  };

  const hasUnread = notifications.some(({ isRead }) => !isRead);

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <AdminPageHeader
        badge="Alerts"
        icon={Bell}
        title="Notifications"
        subtitle="Orders, Tiffin House registrations, and important vendor events."
        actions={
          <>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadNotifications();
            }}
            disabled={loading}
            className={fmBtnSecondary}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={markAllRead}
            disabled={!hasUnread || Boolean(actionLoading)}
            className={fmBtnPrimary}
          >
            {actionLoading === "all" ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            Mark all read
          </button>
          </>
        }
      />

      <AdminErrorBanner
        message={error}
        onRetry={() => {
          setLoading(true);
          loadNotifications();
        }}
      />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="py-16 text-center text-slate-500">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-orange-500" />
            <span className="mt-2 block">Loading notifications…</span>
          </div>
        ) : notifications.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 font-semibold text-slate-800">
              No notifications yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              New orders and vendor events will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {notifications.map((notification) => (
              <li
                key={notification._id}
                className={`flex items-start gap-4 px-4 py-4 sm:px-6 ${
                  notification.isRead ? "bg-white" : "bg-orange-50/50"
                }`}
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-orange-600 ring-1 ring-slate-200">
                  <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-slate-900">
                      {notification.title}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {notification.type}
                    </span>
                    {!notification.isRead && (
                      <span className="h-2 w-2 rounded-full bg-orange-500" />
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {notification.message}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {notification.createdAt
                      ? new Date(notification.createdAt).toLocaleString()
                      : "—"}
                    {notification.relatedEntityType &&
                      ` · ${notification.relatedEntityType}`}
                  </p>
                </div>
                {!notification.isRead && (
                  <button
                    type="button"
                    onClick={() => markRead(notification._id)}
                    disabled={Boolean(actionLoading)}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {actionLoading === String(notification._id)
                      ? "Saving…"
                      : "Mark read"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!loading && pagination.pages > 1 && (
          <footer className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
            <p className="text-xs text-slate-500">
              {pagination.total} notifications · Page {page} of {pagination.pages}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setPage((current) => Math.max(current - 1, 1));
                }}
                disabled={page <= 1}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setPage((current) => Math.min(current + 1, pagination.pages));
                }}
                disabled={page >= pagination.pages}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </footer>
        )}
      </div>
    </section>
  );
}
