import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SocketContext } from '@/context/SocketContextValue';
import { useAuth } from '@/hooks/useAuth';
import {
  fetchActivities,
  fetchNotifications,
  fetchSocketToken,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/api';

const EMPTY_SOCKET_STATE = {
  ownerKey: '',
  notifications: [],
  unreadCount: 0,
  activities: [],
  loading: false,
};

const REALTIME_EVENTS = [
  'task:created',
  'task:updated',
  'task:deleted',
  'user:created',
  'user:updated',
  'user:deleted',
  'team:created',
  'team:updated',
  'project:created',
  'project:updated',
];

export function SocketProvider({ children }) {
  const { user, loading: authLoading, isAuthenticated, logout } = useAuth();
  const [feedState, setFeedState] = useState(EMPTY_SOCKET_STATE);
  const [connected, setConnected] = useState(false);
  const [latestToast, setLatestToast] = useState(null);
  const listenersRef = useRef(new Map());
  const socketRef = useRef(null);

  const activeOwnerKey = user?.id ? `${user.id}:${user.role || 'Employee'}` : '';
  const isSynced = Boolean(activeOwnerKey) && feedState.ownerKey === activeOwnerKey;

  const notifications = isSynced ? feedState.notifications : [];
  const unreadCount = isSynced ? feedState.unreadCount : 0;
  const activities = isSynced ? feedState.activities : [];
  const loading = Boolean(authLoading || (isAuthenticated && !isSynced));

  const subscribe = useCallback((eventName, handler) => {
    const map = listenersRef.current;
    if (!map.has(eventName)) {
      map.set(eventName, new Set());
    }
    map.get(eventName).add(handler);
    return () => {
      const set = map.get(eventName);
      if (set) {
        set.delete(handler);
        if (set.size === 0) map.delete(eventName);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || authLoading || !isAuthenticated || !activeOwnerKey) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return undefined;
    }

    let active = true;

    Promise.all([
      fetchNotifications({ limit: 30 }),
      fetchActivities({ limit: 30 }),
    ])
      .then(([notifRes, actRes]) => {
        if (!active) return;
        setFeedState({
          ownerKey: activeOwnerKey,
          notifications: Array.isArray(notifRes?.notifications)
            ? notifRes.notifications
            : [],
          unreadCount: Number(notifRes?.unreadCount) || 0,
          activities: Array.isArray(actRes?.activities) ? actRes.activities : [],
          loading: false,
        });
      })
      .catch(() => {
        if (!active) return;
        setFeedState({
          ...EMPTY_SOCKET_STATE,
          ownerKey: activeOwnerKey,
        });
      });

    const socketUrl = import.meta.env.VITE_SOCKET_URL || '/';
    let isCrossOriginSocket = false;
    if (/^https?:\/\//i.test(socketUrl)) {
      try {
        isCrossOriginSocket = new URL(socketUrl).origin !== window.location.origin;
      } catch {
        isCrossOriginSocket = false;
      }
    }

    const socket = io(socketUrl, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      ...(isCrossOriginSocket
        ? {
            auth: (cb) => {
              fetchSocketToken()
                .then((data) => cb({ token: data?.socketToken || '' }))
                .catch(() => cb({}));
            },
          }
        : {}),
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (active) setConnected(true);
    });

    socket.on('disconnect', () => {
      if (active) setConnected(false);
    });

    socket.on('notification:new', (incoming) => {
      if (!active || !incoming?.id) return;
      setFeedState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        if (prev.notifications.some((n) => n.id === incoming.id)) {
          return prev;
        }
        return {
          ...prev,
          notifications: [{ ...incoming, read: false }, ...prev.notifications].slice(0, 50),
          unreadCount: prev.unreadCount + 1,
        };
      });
      setLatestToast(incoming);
    });

    socket.on('activity:new', (incoming) => {
      if (!active || !incoming?.id) return;
      setFeedState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        if (prev.activities.some((a) => a.id === incoming.id)) {
          return prev;
        }
        return {
          ...prev,
          activities: [incoming, ...prev.activities].slice(0, 50),
        };
      });
    });

    socket.on('account:deactivated', () => {
      if (active) {
        void logout();
      }
    });

    for (const eventName of REALTIME_EVENTS) {
      socket.on(eventName, (payload) => {
        const handlers = listenersRef.current.get(eventName);
        if (!handlers) return;
        for (const fn of handlers) {
          fn(payload);
        }
      });
    }

    return () => {
      active = false;
      setConnected(false);
      setLatestToast(null);
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [activeOwnerKey, authLoading, isAuthenticated, logout]);

  const markAsRead = useCallback(
    async (notificationId) => {
      if (!notificationId || !activeOwnerKey) return;
      await markNotificationRead(notificationId);
      setFeedState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        let decremented = 0;
        const nextList = prev.notifications.map((n) => {
          if (n.id === notificationId && !n.read) {
            decremented = 1;
            return { ...n, read: true };
          }
          return n;
        });
        return {
          ...prev,
          notifications: nextList,
          unreadCount: Math.max(0, prev.unreadCount - decremented),
        };
      });
    },
    [activeOwnerKey]
  );

  const markAllRead = useCallback(async () => {
    if (!activeOwnerKey) return;
    await markAllNotificationsRead();
    setFeedState((prev) => {
      if (prev.ownerKey !== activeOwnerKey) return prev;
      return {
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
        unreadCount: 0,
      };
    });
  }, [activeOwnerKey]);

  const dismissToast = useCallback(() => {
    setLatestToast(null);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        connected: Boolean(isAuthenticated && connected),
        loading,
        notifications,
        unreadCount,
        activities,
        latestToast,
        dismissToast,
        markAsRead,
        markAllRead,
        subscribe,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}
