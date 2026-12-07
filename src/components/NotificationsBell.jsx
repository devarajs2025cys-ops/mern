import { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSocket } from '@/hooks/useSocket';
import { cn } from '@/lib/utils';

const CATEGORY_VARIANT = {
  Admin: 'neutral',
  Team: 'secondary',
  Project: 'outline',
  Task: 'warning',
  Comment: 'success',
};

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function NotificationsBell() {
  const { connected, notifications, unreadCount, markAsRead, markAllRead } = useSocket();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex size-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-900"
      >
        <Bell className="size-4" aria-hidden="true" />
        <span
          aria-hidden="true"
          title={connected ? 'Real-time connected' : 'Offline'}
          className={cn(
            'absolute bottom-0.5 right-0.5 size-2 rounded-full border border-white',
            connected ? 'bg-emerald-500' : 'bg-zinc-300'
          )}
        />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="User notifications"
          className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-zinc-900">Notifications</p>
              <p className="text-[11px] text-zinc-500">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void markAllRead()}
                className="h-7 gap-1 px-2 text-xs text-zinc-700 hover:bg-zinc-100"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                Mark all read
              </Button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-zinc-100">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-zinc-500">
                No notifications yet. Live updates appear here automatically.
              </p>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'flex items-start justify-between gap-3 px-4 py-3 text-xs',
                    !item.read ? 'bg-zinc-50' : 'bg-white'
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={CATEGORY_VARIANT[item.category] || 'outline'}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {item.category}
                      </Badge>
                      <span className="text-[11px] text-zinc-400">
                        {formatTime(item.timestamp)}
                      </span>
                      {!item.read && (
                        <span
                          className="size-1.5 rounded-full bg-zinc-900"
                          aria-label="Unread"
                        />
                      )}
                    </div>
                    <p
                      className={cn(
                        'leading-snug',
                        !item.read ? 'font-medium text-zinc-900' : 'text-zinc-600'
                      )}
                    >
                      {item.message}
                    </p>
                  </div>

                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => void markAsRead(item.id)}
                      aria-label="Mark notification as read"
                      className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-900"
                    >
                      <Check className="size-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
