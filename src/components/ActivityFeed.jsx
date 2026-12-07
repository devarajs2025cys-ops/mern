import { useState } from 'react';
import { Activity as ActivityIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useSocket } from '@/hooks/useSocket';
import { cn } from '@/lib/utils';

const CATEGORIES = ['All', 'Task', 'Comment', 'Project', 'Team', 'Admin'];

const CATEGORY_VARIANTS = {
  Admin: 'neutral',
  Team: 'secondary',
  Project: 'outline',
  Task: 'warning',
  Comment: 'success',
};

function formatActivityTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ActivityFeed({
  title = 'Activity Feed',
  description = 'Real-time workspace audit trail via Socket.IO',
  maxItems = 25,
}) {
  const { activities, connected, loading } = useSocket();
  const [selectedCategory, setSelectedCategory] = useState('All');

  const visibleActivities =
    selectedCategory === 'All'
      ? activities.slice(0, maxItems)
      : activities.filter((item) => item.category === selectedCategory).slice(0, maxItems);

  return (
    <Card className="border-zinc-200 bg-white shadow-xs">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
              <ActivityIcon className="size-4 text-zinc-700" aria-hidden="true" />
              {title}
            </CardTitle>
            <CardDescription className="text-xs text-zinc-500">
              {description}
            </CardDescription>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
              connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-zinc-200 bg-zinc-50 text-zinc-500'
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-1.5 rounded-full',
                connected ? 'bg-emerald-500' : 'bg-zinc-400'
              )}
            />
            {connected ? 'Live' : 'Connecting'}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                selectedCategory === cat
                  ? 'bg-zinc-900 text-white'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="space-y-2.5" aria-label="Loading activities">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-10 animate-pulse rounded-lg bg-zinc-100" />
            ))}
          </div>
        ) : visibleActivities.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            No {selectedCategory === 'All' ? '' : `${selectedCategory.toLowerCase()} `}
            activity recorded yet.
          </p>
        ) : (
          <ul className="max-h-72 divide-y divide-zinc-100 overflow-y-auto">
            {visibleActivities.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-zinc-800">{item.message}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {item.performedByName ? `${item.performedByName} • ` : ''}
                    {formatActivityTime(item.timestamp)}
                  </p>
                </div>
                <Badge
                  variant={CATEGORY_VARIANTS[item.category] || 'outline'}
                  className="shrink-0 text-[10px]"
                >
                  {item.category}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
