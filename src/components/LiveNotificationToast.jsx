import { useEffect } from 'react';
import { Bell, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useSocket } from '@/hooks/useSocket';

export default function LiveNotificationToast() {
  const { latestToast, dismissToast } = useSocket();

  useEffect(() => {
    if (!latestToast) return undefined;
    const timer = setTimeout(() => {
      dismissToast();
    }, 5000);
    return () => clearTimeout(timer);
  }, [latestToast, dismissToast]);

  if (!latestToast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-80 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-lg sm:w-96"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white">
            <Bell className="size-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
                {latestToast.category}
              </Badge>
              <span className="text-[11px] font-medium text-zinc-500">Live update</span>
            </div>
            <p className="text-xs font-medium leading-snug text-zinc-900">
              {latestToast.message}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={dismissToast}
          aria-label="Dismiss notification"
          className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
