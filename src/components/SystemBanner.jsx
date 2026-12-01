import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Database, Wrench } from 'lucide-react';
import { fetchHealth } from '@/lib/api';
import { cn } from '@/lib/utils';

const STATUS_CONFIG = {
  operational: {
    label: 'Operational',
    message: 'All systems normal',
    wrapper: 'border-emerald-200 bg-emerald-50/80 text-emerald-950',
    pill: 'bg-emerald-700 text-white',
    icon: CheckCircle2,
  },
  degraded: {
    label: 'Degraded',
    message: 'Elevated latency detected',
    wrapper: 'border-amber-200 bg-amber-50/80 text-amber-950',
    pill: 'bg-amber-700 text-white',
    icon: AlertTriangle,
  },
  maintenance: {
    label: 'Maintenance',
    message: 'Scheduled maintenance active',
    wrapper: 'border-zinc-300 bg-zinc-100 text-zinc-900',
    pill: 'bg-zinc-900 text-white',
    icon: Wrench,
  },
};

/**
 * Compact dynamic System Banner showing app name, environment, MongoDB status, and live time.
 */
export default function SystemBanner({
  appName = 'PulseWorks-AI',
  environment = import.meta.env.MODE === 'production' ? 'Prod' : 'Dev',
  initialStatus = 'operational',
}) {
  const [systemStatus, setSystemStatus] = useState(
    STATUS_CONFIG[initialStatus] ? initialStatus : 'operational'
  );
  const [dbState, setDbState] = useState('checking');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((res) => {
        if (!active) return;
        setDbState(res?.database === 'connected' ? 'connected' : 'disconnected');
      })
      .catch(() => {
        if (active) setDbState('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const current = STATUS_CONFIG[systemStatus] || STATUS_CONFIG.operational;
  const StatusIcon = current.icon;

  const formattedTime = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('border-b px-4 py-2 text-xs sm:px-6', current.wrapper)}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium',
              current.pill
            )}
          >
            <StatusIcon className="size-3" aria-hidden="true" />
            {current.label}
          </span>
          <span className="font-medium">
            {appName} ({environment})
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300/80 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
            <Database className="size-3" aria-hidden="true" />
            DB: {dbState}
          </span>
          <span className="text-zinc-600">
            &mdash;{' '}
            {systemStatus === 'operational' && current.message}
            {systemStatus === 'degraded' && current.message}
            {systemStatus === 'maintenance' && current.message}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-600">
            <Clock className="size-3" aria-hidden="true" />
            {formattedTime}
          </span>

          <div
            className="inline-flex rounded-full border border-zinc-200 bg-white/80 p-0.5"
            aria-label="System status switcher"
          >
            {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSystemStatus(key)}
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-medium transition',
                  systemStatus === key
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                )}
              >
                {cfg.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
