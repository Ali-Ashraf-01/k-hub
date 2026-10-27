import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import * as signalR from "@microsoft/signalr";
import { useAuth } from "./AuthContext.jsx";
import { API_BASE_URL, apiRequest } from "../services/api.js";

const NotificationContext = createContext(null);

function normalizeNotification(notification) {
  return {
    ...notification,
    id: notification.id,
    userId: String(notification.userId ?? ""),
    title: notification.title ?? "",
    message: notification.message ?? "",
    type: notification.type ?? "info",
    link: notification.link ?? "/notifications",
    isRead: Boolean(notification.isRead),
  };
}

export function NotificationProvider({ children }) {
  const { user, accessToken } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const refreshNotifications = useCallback(async () => {
    if (!accessToken) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      const [items, countResult] = await Promise.all([
        apiRequest("/api/notifications?unreadOnly=false&take=100", {
          token: accessToken,
        }),
        apiRequest("/api/notifications/unread-count", {
          token: accessToken,
        }),
      ]);
      if (!Array.isArray(items) || !Number.isFinite(countResult?.count)) {
        throw new Error("Unexpected response from notifications API.");
      }
      setNotifications(items.map(normalizeNotification));
      setUnreadCount(countResult.count);
    } catch (requestError) {
      setError(requestError.message || "تعذر تحميل الإشعارات.");
      throw requestError;
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    refreshNotifications().catch((requestError) => {
      console.error("Notification inbox could not be loaded.", requestError);
    });
  }, [refreshNotifications]);

  const addNotification = useCallback(
    (notification) => {
      if (!notification?.userId) {
        return null;
      }
      const nextNotification = normalizeNotification(notification);
      setNotifications((current) => [
        nextNotification,
        ...current.filter((item) => item.id !== nextNotification.id),
      ]);
      if (!nextNotification.isRead) {
        setUnreadCount((count) => count + 1);
      }

      window.dispatchEvent(
        new CustomEvent("khub-notification-created", {
          detail: nextNotification,
        })
      );

      return nextNotification;
    },
    []
  );

  useEffect(() => {
    if (!user?.id || !accessToken) {
      return undefined;
    }

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${API_BASE_URL}/hubs/notifications`, {
        accessTokenFactory: () => accessToken,
      })
      .withAutomaticReconnect()
      .build();
    const handleNotification = (notification) => {
      addNotification(notification);
      refreshNotifications().catch((requestError) => {
        console.error("Could not refresh notifications after SignalR event.", requestError);
      });
    };

    connection.on("NotificationReceived", handleNotification);
    connection.start().catch((connectionError) => {
      console.error("SignalR notification connection failed.", connectionError);
    });

    return () => {
      connection.off("NotificationReceived", handleNotification);
      connection.stop().catch((connectionError) => {
        console.error("SignalR notification connection could not stop.", connectionError);
      });
    };
  }, [accessToken, addNotification, refreshNotifications, user?.id]);

  const markAsRead = useCallback(
    async (notificationId) => {
      try {
        const updated = await apiRequest(
          `/api/notifications/${encodeURIComponent(notificationId)}/read`,
          { token: accessToken, method: "PATCH" }
        );
        const normalized = normalizeNotification(updated);
        setNotifications((current) => current.map((notification) =>
          notification.id === normalized.id ? normalized : notification
        ));
        await refreshNotifications();
      } catch (requestError) {
        setError(requestError.message || "تعذر تعليم الإشعار كمقروء.");
        throw requestError;
      }
    },
    [accessToken, refreshNotifications]
  );

  const markAllAsRead = useCallback(async () => {
    try {
      await apiRequest("/api/notifications/read-all", {
        token: accessToken,
        method: "PATCH",
      });
      await refreshNotifications();
    } catch (requestError) {
      setError(requestError.message || "تعذر تعليم الإشعارات كمقروءة.");
      throw requestError;
    }
  }, [accessToken, refreshNotifications]);

  const removeNotification = useCallback(
    async (notificationId) => {
      try {
        await apiRequest(`/api/notifications/${encodeURIComponent(notificationId)}`, {
          token: accessToken,
          method: "DELETE",
        });
        await refreshNotifications();
      } catch (requestError) {
        setError(requestError.message || "تعذر حذف الإشعار.");
        throw requestError;
      }
    },
    [accessToken, refreshNotifications]
  );

  const clearMyNotifications = useCallback(async () => {
    try {
      await apiRequest("/api/notifications", {
        token: accessToken,
        method: "DELETE",
      });
      setNotifications([]);
      setUnreadCount(0);
    } catch (requestError) {
      setError(requestError.message || "تعذر حذف الإشعارات.");
      throw requestError;
    }
  }, [accessToken]);

  const userNotifications = useMemo(() => {
    if (!user?.id) return [];

    return notifications
      .filter(
        (notification) =>
          String(notification.userId) === String(user.id)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [notifications, user?.id]);

  const value = useMemo(
    () => ({
      notifications,
      userNotifications,
      unreadCount,
      error,
      isLoading,
      refreshNotifications,
      addNotification,
      markAsRead,
      markAllAsRead,
      removeNotification,
      clearMyNotifications,
    }),
    [
      addNotification,
      clearMyNotifications,
      error,
      isLoading,
      markAllAsRead,
      markAsRead,
      notifications,
      removeNotification,
      unreadCount,
      userNotifications,
      refreshNotifications,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotifications must be used inside NotificationProvider"
    );
  }

  return context;
}
